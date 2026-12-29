<script setup lang="ts">
import { HandCoins } from 'lucide-vue-next';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { Page, Reservation, Sale, SalesSummary } from '@/api/types';
import PageNav from '@/components/PageNav.vue';
import PaidBar from '@/components/sales/PaidBar.vue';
import { dateTime, day, money, placeText, shortMoney } from '@/lib/format';
import { SALE_STATUSES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';
import { useSitesStore } from '@/stores/sites';

const auth = useAuthStore();
const org = useOrgStore();
const sites = useSitesStore();
const VIEWS = [
  { value: 'running', label: 'Being paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'reserved', label: 'Reserved' },
  { value: 'completed', label: 'Fully paid' },
  { value: 'cancelled', label: 'Cancelled' },
];
const filters = reactive({ view: 'running', q: '', siteId: '', ownerUserId: '', page: 1 });
const sales = ref<Page<Sale> | null>(null);
const held = ref<Page<Reservation> | null>(null);
const summary = ref<SalesSummary | null>(null);
const error = ref('');
const seesOthers = computed(() => auth.can('sales.read', 'team'));

let latest = 0;
async function load() {
  const run = ++latest;
  error.value = '';
  const { view, ...rest } = filters;
  const reserved = view === 'reserved';
  try {
    const [list, totals] = await Promise.all([
      api.get<Page<Sale | Reservation>>(reserved ? `/reservations${query({ ...rest, status: 'active' })}` : `/sales${query({ ...rest, view })}`),
      api.get<SalesSummary>(`/sales/summary${query({ siteId: filters.siteId, ownerUserId: filters.ownerUserId })}`),
    ]);
    // Typing fast sends several requests; only the last one counts.
    if (run !== latest) return;
    held.value = reserved ? (list as Page<Reservation>) : null;
    sales.value = reserved ? null : (list as Page<Sale>);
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
watch(() => [filters.view, filters.siteId, filters.ownerUserId], () => ((filters.page = 1), load()));
onMounted(() => Promise.all([load(), sites.load(), seesOthers.value ? org.load() : null]).catch((e) => (error.value = errorText(e))));
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Sales</h2>
        <p class="muted">Reserve a home or record a sale from the buyer's lead.</p>
      </div>
    </div>

    <div v-if="summary" class="stats">
      <div class="card"><div class="muted">Sold</div><div class="stat-value">{{ shortMoney(summary.sold) }}</div><div class="stat-note">{{ summary.sales }} {{ summary.sales === 1 ? 'home' : 'homes' }}</div></div>
      <div class="card"><div class="muted">Paid</div><div class="stat-value">{{ shortMoney(summary.paid) }}</div><div class="stat-note">{{ shortMoney(summary.waiting) }} waiting for finance</div></div>
      <div class="card"><div class="muted">Left to pay</div><div class="stat-value">{{ shortMoney(summary.left) }}</div><div class="stat-note">{{ shortMoney(summary.dueSoon) }} due in 30 days</div></div>
      <div class="card"><div class="muted">Overdue</div><div class="stat-value">{{ shortMoney(summary.overdue) }}</div><div class="stat-note">{{ summary.overdueSales }} {{ summary.overdueSales === 1 ? 'buyer' : 'buyers' }}</div></div>
    </div>
    <br />

    <div class="chips">
      <button v-for="v in VIEWS" :key="v.value" class="chip" :class="{ active: filters.view === v.value }" @click="filters.view = v.value">{{ v.label }}</button>
    </div>
    <div class="toolbar">
      <input v-model="filters.q" type="search" placeholder="Search buyer, phone, home or contract" />
      <select v-model="filters.siteId" aria-label="Site">
        <option value="">All sites</option>
        <option v-for="s in sites.sites" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
      <select v-if="seesOthers" v-model="filters.ownerUserId" aria-label="Salesperson">
        <option value="">Everyone</option>
        <option v-for="p in org.people" :key="p.id" :value="p.id">{{ p.fullName }}</option>
      </select>
    </div>
    <p v-if="error" class="error">{{ error }}</p>

    <div v-if="held" class="card flush">
      <div v-if="!held.data.length" class="empty"><HandCoins class="icon" /><strong>No homes reserved</strong><span>Move a lead to Reserved to hold a home for them.</span></div>
      <table v-else>
        <thead><tr><th>Buyer</th><th>Home</th><th>Held until</th><th class="num">Fee paid</th><th>Salesperson</th></tr></thead>
        <tbody>
          <tr v-for="r in held.data" :key="r.id">
            <td><RouterLink :to="`/leads/${r.leadId}`">{{ r.customer.fullName }}</RouterLink><div class="muted small">{{ r.customer.phone }}</div></td>
            <td>{{ placeText(r) }}<div class="muted small">{{ money(r.price) }}</div></td>
            <td class="nowrap">{{ r.expiresAt ? dateTime(r.expiresAt) : 'No end date' }} <span v-if="r.timeUp" class="badge badge-time_up">Time is up</span></td>
            <td class="num">{{ r.feeAmount ? `${r.paidAmount.toLocaleString('en-US')} of ${money(r.feeAmount)}` : r.paidAmount ? money(r.paidAmount) : 'No fee' }}<div v-if="r.waitingAmount" class="muted small">{{ money(r.waitingAmount) }} with finance</div></td>
            <td>{{ r.ownerName }}</td>
          </tr>
        </tbody>
      </table>
      <PageNav v-bind="held.meta" @go="(p) => ((filters.page = p), load())" />
    </div>

    <div v-else-if="sales" class="card flush">
      <div v-if="!sales.data.length" class="empty"><HandCoins class="icon" /><strong>No sales here</strong><span>Open a lead and record the sale once the contract is signed.</span></div>
      <table v-else>
        <thead><tr><th>Buyer</th><th>Home</th><th>Paid</th><th>Next payment</th><th>Status</th><th>Salesperson</th></tr></thead>
        <tbody>
          <tr v-for="s in sales.data" :key="s.id">
            <td><RouterLink :to="`/sales/${s.id}`">{{ s.customer.fullName }}</RouterLink><div class="muted small">Signed {{ day(s.signedOn) }}</div></td>
            <td>{{ placeText(s) }}<div class="muted small">{{ money(s.finalPrice) }}</div></td>
            <td><PaidBar :price="s.finalPrice" :paid="s.paidAmount" :waiting="s.waitingAmount" /><div class="muted small">{{ money(s.paidAmount) }}</div></td>
            <td class="nowrap">{{ s.nextDueOn ? day(s.nextDueOn) : '—' }}<div v-if="s.nextDueAmount" class="muted small">{{ money(s.nextDueAmount) }}</div></td>
            <td><span class="badge" :class="`badge-${s.status}`">{{ SALE_STATUSES[s.status] }}</span> <span v-if="s.overdueAmount" class="badge badge-overdue">Overdue</span></td>
            <td>{{ s.ownerName }}</td>
          </tr>
        </tbody>
      </table>
      <PageNav v-bind="sales.meta" @go="(p) => ((filters.page = p), load())" />
    </div>
  </div>
</template>
