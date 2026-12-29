<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { Lead, Page, Payment, Reservation, Sale } from '@/api/types';
import { dateTime, day, exactMoney, money } from '@/lib/format';
import { SALE_STAGES, SALE_STATUSES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import EndDeal from './EndDeal.vue';
import PaidBar from './PaidBar.vue';
import PaymentForm from './PaymentForm.vue';
import PaymentTable from './PaymentTable.vue';
import ReservationTerms from './ReservationTerms.vue';
import SaleForm from './SaleForm.vue';

// The reservation or sale of one lead, on the lead's page.
const props = defineProps<{ lead: Lead; version: number }>();
const emit = defineEmits<{ changed: [] }>();
const auth = useAuthStore();
const router = useRouter();
const sale = ref<Sale | null>(null);
const reservation = ref<Reservation | null>(null);
const payments = ref<Payment[]>([]);
const error = ref('');
const dialog = ref<'pay' | 'sale' | 'terms' | 'end' | null>(null);
const canSell = computed(() => auth.can('sales.create') && auth.can('leads.update'));

async function load() {
  error.value = '';
  try {
    const [sales, held] = await Promise.all([api.get<Page<Sale>>(`/sales${query({ leadId: props.lead.id })}`), api.get<Page<Reservation>>(`/reservations${query({ leadId: props.lead.id, status: 'active' })}`)]);
    sale.value = sales.data.find((s) => s.status !== 'cancelled') ?? null;
    reservation.value = held.data[0] ?? null;
    payments.value = reservation.value && auth.can('payments.read') ? (await api.get<Page<Payment>>(`/payments${query({ reservationId: reservation.value.id })}`)).data : [];
  } catch (e) {
    error.value = errorText(e);
  }
}
watch(() => [props.lead.id, props.version], load, { immediate: true });
function done() {
  dialog.value = null;
  emit('changed');
}
const feeLeft = computed(() => Math.max(0, (reservation.value?.feeAmount ?? 0) - (reservation.value?.paidAmount ?? 0) - (reservation.value?.waitingAmount ?? 0)));
const show = computed(() => sale.value || reservation.value || error.value || (canSell.value && !props.lead.closedAt && (props.lead.stage === 'site_visit' || SALE_STAGES.includes(props.lead.stage))));
</script>

<template>
  <div v-if="show" class="card">
    <p v-if="error" class="error">{{ error }}</p>
    <template v-else-if="sale">
      <div class="page-header">
        <h3>Sale of {{ sale.unit?.code }} <span class="badge" :class="`badge-${sale.status}`">{{ SALE_STATUSES[sale.status] }}</span></h3>
        <RouterLink :to="`/sales/${sale.id}`" class="btn">Open the sale</RouterLink>
      </div>
      <PaidBar :price="sale.finalPrice" :paid="sale.paidAmount" :waiting="sale.waitingAmount" />
      <p>{{ exactMoney(sale.paidAmount) }} of {{ exactMoney(sale.finalPrice) }} paid</p>
      <p v-if="sale.overdueAmount" class="error">{{ exactMoney(sale.overdueAmount) }} is overdue</p>
      <p v-else-if="sale.nextDueOn" class="muted">Next: {{ exactMoney(sale.nextDueAmount) }} by {{ day(sale.nextDueOn) }}</p>
    </template>
    <template v-else-if="reservation">
      <div class="page-header">
        <h3>{{ reservation.unit?.code }} is reserved <span v-if="reservation.timeUp" class="badge badge-time_up">Time is up</span></h3>
        <button v-if="canSell" class="btn btn-primary" @click="dialog = 'sale'">Record the sale</button>
      </div>
      <dl class="facts">
        <dt>Held until</dt><dd>{{ reservation.expiresAt ? dateTime(reservation.expiresAt) : 'No end date' }}</dd>
        <dt>Price</dt><dd>{{ money(reservation.price) }}</dd>
        <dt>Reservation fee</dt><dd>{{ reservation.feeAmount ? exactMoney(reservation.feeAmount) : 'None' }}</dd>
        <template v-if="reservation.paidAmount || reservation.waitingAmount"><dt>Received</dt><dd>{{ exactMoney(reservation.paidAmount) }}{{ reservation.waitingAmount ? `, and ${exactMoney(reservation.waitingAmount)} waiting for finance` : '' }}</dd></template>
        <template v-if="reservation.notes"><dt>Notes</dt><dd>{{ reservation.notes }}</dd></template>
      </dl>
      <PaymentTable v-if="payments.length" :items="payments" @changed="done" />
      <div class="actions">
        <button v-if="auth.can('leads.update')" class="btn btn-danger" @click="dialog = 'end'">Cancel it</button>
        <button v-if="auth.can('sales.update')" class="btn" @click="dialog = 'terms'">Change time or fee</button>
        <button v-if="auth.can('payments.record')" class="btn" @click="dialog = 'pay'">Upload a receipt</button>
      </div>
    </template>
    <template v-else>
      <div class="page-header">
        <h3>{{ SALE_STAGES.includes(props.lead.stage) ? 'This sale has no payment schedule yet' : 'Ready to sign?' }}</h3>
        <button class="btn" @click="dialog = 'sale'">Record the sale</button>
      </div>
      <p class="muted">The sale keeps the price, the payment plan and every receipt together.</p>
    </template>

    <SaleForm v-if="dialog === 'sale'" :lead="props.lead" @close="dialog = null" @saved="(s) => router.push(`/sales/${s.id}`)" />
    <template v-if="reservation">
      <PaymentForm v-if="dialog === 'pay'" :reservation-id="reservation.id" :customer-name="props.lead.customer.fullName" :suggested="feeLeft || null" @close="dialog = null" @saved="done" />
      <ReservationTerms v-if="dialog === 'terms'" :reservation="reservation" @close="dialog = null" @saved="done" />
      <EndDeal v-if="dialog === 'end'" :path="`/reservations/${reservation.id}`" what="reservation" :home="reservation.unit?.code ?? ''" :paid="reservation.paidAmount" @close="dialog = null" @done="done" />
    </template>
  </div>
</template>
