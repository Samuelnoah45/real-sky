<script setup lang="ts">
import { Receipt } from 'lucide-vue-next';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { DueInstallment, Page, Payment, PaymentSummary } from '@/api/types';
import PageNav from '@/components/PageNav.vue';
import PaymentTable from '@/components/sales/PaymentTable.vue';
import { day, placeText } from '@/lib/format';
import { INSTALLMENT_STATUSES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import { useSitesStore } from '@/stores/sites';

// Finance starts with the receipts to check, salespeople with what was sent back or is due.
const auth = useAuthStore();
const sites = useSitesStore();
const route = useRoute();
const summary = ref<PaymentSummary | null>(null);
const payments = ref<Page<Payment> | null>(null);
const due = ref<Page<DueInstallment> | null>(null);
const error = ref('');
const VIEWS = computed(() => [
  { value: 'pending_confirmation', label: 'To check', count: summary.value?.waiting.count },
  { value: 'rejected', label: 'Sent back', count: summary.value?.sentBack.count },
  { value: 'confirmed', label: 'Confirmed', count: undefined },
  { value: 'overdue', label: 'Overdue', count: undefined },
  { value: 'soon', label: 'Due in 30 days', count: undefined },
]);
const start = VIEWS.value.some((v) => v.value === route.query.view) ? String(route.query.view) : 'pending_confirmation';
const filters = reactive({ view: start, q: '', siteId: '', page: 1 });

let latest = 0;
async function load() {
  const run = ++latest;
  error.value = '';
  const { view, ...rest } = filters;
  const owed = view === 'overdue' || view === 'soon';
  try {
    const [list, totals] = await Promise.all([
      api.get<Page<Payment | DueInstallment>>(owed ? `/installments${query({ ...rest, view })}` : `/payments${query({ ...rest, status: view })}`),
      api.get<PaymentSummary>('/payments/summary'),
    ]);
    if (run !== latest) return;
    due.value = owed ? (list as Page<DueInstallment>) : null;
    payments.value = owed ? null : (list as Page<Payment>);
    summary.value = totals;
  } catch (e) {
    if (run === latest) error.value = errorText(e);
  }
}
let typing: ReturnType<typeof setTimeout>;
watch(() => filters.q, () => {
  clearTimeout(typing);
  typing = setTimeout(() => ((filters.page = 1), load()), 300);
});
watch(() => [filters.view, filters.siteId], () => ((filters.page = 1), load()));
onMounted(() => Promise.all([load(), sites.load()]).catch((e) => (error.value = errorText(e))));
const page = computed(() => payments.value ?? due.value);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Payments</h2>
        <p class="muted">A payment counts once finance has checked its receipt.</p>
      </div>
    </div>
    <div class="chips">
      <button v-for="v in VIEWS" :key="v.value" class="chip" :class="{ active: filters.view === v.value }" @click="filters.view = v.value">
        {{ v.label }} <span class="muted">{{ v.count }}</span>
      </button>
    </div>
    <div class="toolbar">
      <input v-model="filters.q" type="search" :placeholder="due ? 'Search buyer, phone or home' : 'Search buyer, home, bank or reference'" />
      <select v-model="filters.siteId" aria-label="Site">
        <option value="">All sites</option>
        <option v-for="s in sites.sites" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
    </div>
    <p v-if="error" class="error">{{ error }}</p>
    <div v-if="page" class="card flush">
      <div v-if="!page.data.length" class="empty">
        <Receipt class="icon" />
        <strong>{{ filters.view === 'pending_confirmation' ? 'No receipts to check' : 'Nothing here' }}</strong>
        <span>Receipts are uploaded from the buyer's sale or reservation.</span>
      </div>
      <PaymentTable v-else-if="payments" :items="payments.data" show-customer @changed="load" />
      <table v-else-if="due">
        <thead><tr><th>Buyer</th><th>Payment</th><th>Due</th><th class="num">Left to pay (ETB)</th><th>Status</th><th>Salesperson</th></tr></thead>
        <tbody>
          <tr v-for="i in due.data" :key="i.id">
            <td><RouterLink :to="`/sales/${i.saleId}`">{{ i.customer.fullName }}</RouterLink><div class="muted small"><a v-if="i.customer.phone" :href="`tel:${i.customer.phone}`">{{ i.customer.phone }}</a></div></td>
            <td>{{ i.label }}<div class="muted small">{{ placeText(i) }}</div></td>
            <td class="nowrap">{{ day(i.dueOn) }}</td>
            <td class="num">{{ i.leftAmount.toLocaleString('en-US', { maximumFractionDigits: 2 }) }}</td>
            <td><span class="badge" :class="`badge-${i.status}`">{{ INSTALLMENT_STATUSES[i.status] }}</span></td>
            <td>{{ i.ownerName }}</td>
          </tr>
        </tbody>
      </table>
      <PageNav v-bind="page.meta" @go="(p) => ((filters.page = p), load())" />
    </div>
  </div>
</template>
