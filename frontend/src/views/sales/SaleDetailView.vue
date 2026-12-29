<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { Page, Payment, SaleDetail } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import EndDeal from '@/components/sales/EndDeal.vue';
import PaidBar from '@/components/sales/PaidBar.vue';
import PaymentForm from '@/components/sales/PaymentForm.vue';
import PaymentTable from '@/components/sales/PaymentTable.vue';
import ScheduleForm from '@/components/sales/ScheduleForm.vue';
import { day, exactMoney, nullIfBlank, placeText, todayInAddis } from '@/lib/format';
import { INSTALLMENT_STATUSES, SALE_STATUSES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';

const props = defineProps<{ id: string }>();
const auth = useAuthStore();
const sale = ref<SaleDetail | null>(null);
const payments = ref<Payment[]>([]);
const error = ref('');
const dialog = ref<'pay' | 'schedule' | 'edit' | 'hand-over' | 'cancel' | null>(null);
const live = computed(() => sale.value && sale.value.status !== 'cancelled');
const canPay = computed(() => live.value && sale.value!.can.record && sale.value!.leftAmount - sale.value!.waitingAmount > 0);

async function load() {
  error.value = '';
  try {
    const [s, p] = await Promise.all([api.get<SaleDetail>(`/sales/${props.id}`), auth.can('payments.read') ? api.get<Page<Payment>>(`/payments${query({ saleId: props.id, pageSize: 100 })}`) : null]);
    sale.value = s;
    payments.value = p?.data ?? [];
  } catch (e) {
    error.value = errorText(e);
  }
}
watch(() => props.id, load, { immediate: true });
function done() {
  dialog.value = null;
  return load();
}

const form = reactive({ contractNumber: '', notes: '', handedOverOn: todayInAddis() });
function edit() {
  Object.assign(form, { contractNumber: sale.value!.contractNumber ?? '', notes: sale.value!.notes ?? '' });
  dialog.value = 'edit';
}
async function run(action: () => Promise<unknown>) {
  error.value = '';
  try {
    await action();
    await done();
  } catch (e) {
    error.value = errorText(e);
  }
}
const save = () => run(() => api.patch(`/sales/${props.id}`, nullIfBlank({ contractNumber: form.contractNumber, notes: form.notes })));
const handOver = () => run(() => api.post(`/sales/${props.id}/hand-over`, { handedOverOn: form.handedOverOn }));
const takeBack = () => confirm('Take back the hand-over? Do this only if it was recorded by mistake.') && run(() => api.post(`/sales/${props.id}/hand-over`, { handedOverOn: null }));
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
</script>

<template>
  <div>
    <p><RouterLink to="/sales">← All sales</RouterLink></p>
    <p v-if="error && !dialog" class="error">{{ error }}</p>
    <template v-if="sale">
      <div class="page-header">
        <div>
          <h2>{{ sale.unit?.code }}, {{ sale.customer.fullName }} <span class="badge" :class="`badge-${sale.status}`">{{ SALE_STATUSES[sale.status] }}</span></h2>
          <p class="muted">
            {{ placeText(sale) }} · signed {{ day(sale.signedOn) }}
            <template v-if="sale.customer.phone"> · <a :href="`tel:${sale.customer.phone}`">{{ sale.customer.phone }}</a></template>
            <template v-if="auth.can('leads.read')"> · <RouterLink :to="`/leads/${sale.leadId}`">Lead</RouterLink></template>
          </p>
        </div>
        <div class="row wrap">
          <button v-if="live && sale.can.update" class="btn" @click="edit">Edit</button>
          <button v-if="live && sale.can.update && !sale.handedOverOn" class="btn" @click="dialog = 'hand-over'">Hand over</button>
          <button v-if="live && sale.can.cancel && !sale.handedOverOn" class="btn btn-danger" @click="dialog = 'cancel'">Cancel sale</button>
          <button v-if="canPay" class="btn btn-primary" @click="dialog = 'pay'">Upload a receipt</button>
        </div>
      </div>
      <p v-if="sale.cancelledAt" class="error">Cancelled on {{ day(sale.cancelledAt) }}: {{ sale.cancelledReason }}</p>

      <div class="columns">
        <div class="stack">
          <div class="card">
            <div class="page-header">
              <h3>Payment schedule</h3>
              <button v-if="live && sale.can.changeTerms" class="btn" @click="dialog = 'schedule'">Change</button>
            </div>
            <table>
              <thead><tr><th>Payment</th><th>Due</th><th class="num">Amount (ETB)</th><th class="num">Paid (ETB)</th><th>Status</th></tr></thead>
              <tbody>
                <tr v-for="i in sale.installments" :key="i.id">
                  <td class="cell-title">{{ i.label }}</td>
                  <td>{{ i.dueOn ? day(i.dueOn) : i.milestone }}<div v-if="i.dueOn && i.milestone" class="muted small">{{ i.milestone }}</div></td>
                  <td class="num">{{ num(i.amount) }}</td>
                  <td class="num">{{ num(i.paidAmount) }}</td>
                  <td><span class="badge" :class="`badge-${i.status}`">{{ INSTALLMENT_STATUSES[i.status] }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="auth.can('payments.read')" class="card">
            <h3>Payments and receipts</h3>
            <p v-if="!payments.length" class="muted">Nothing paid yet. Upload the receipt when the buyer brings it.</p>
            <PaymentTable v-else :items="payments" @changed="load" />
          </div>
        </div>

        <div class="stack">
          <div class="card">
            <h3>Where it stands</h3>
            <PaidBar :price="sale.finalPrice" :paid="sale.paidAmount" :waiting="sale.waitingAmount" />
            <br />
            <dl class="facts">
              <dt>Price</dt><dd>{{ exactMoney(sale.finalPrice) }}</dd>
              <dt>Paid</dt><dd>{{ exactMoney(sale.paidAmount) }}</dd>
              <template v-if="sale.waitingAmount"><dt>Finance is checking</dt><dd>{{ exactMoney(sale.waitingAmount) }}</dd></template>
              <template v-if="live"><dt>Left to pay</dt><dd>{{ exactMoney(sale.leftAmount) }}</dd></template>
              <template v-if="sale.overdueAmount"><dt>Overdue</dt><dd class="error">{{ exactMoney(sale.overdueAmount) }}</dd></template>
              <template v-if="sale.nextDueOn"><dt>Next payment</dt><dd>{{ exactMoney(sale.nextDueAmount) }} by {{ day(sale.nextDueOn) }}</dd></template>
            </dl>
          </div>
          <div class="card">
            <h3>Contract</h3>
            <dl class="facts">
              <dt>Number</dt><dd>{{ sale.contractNumber ?? '—' }}</dd>
              <dt>Payment plan</dt><dd>{{ sale.planName }}</dd>
              <dt>List price</dt><dd>{{ exactMoney(sale.listPrice) }}</dd>
              <template v-if="sale.discountAmount"><dt>{{ sale.discountAmount > 0 ? 'Discount' : 'Above list price' }}</dt><dd>{{ exactMoney(Math.abs(sale.discountAmount)) }}</dd></template>
              <dt>Sold by</dt><dd>{{ sale.soldByName ?? '—' }}</dd>
              <template v-if="sale.ownerName !== sale.soldByName"><dt>Looked after by</dt><dd>{{ sale.ownerName ?? '—' }}</dd></template>
              <template v-if="sale.handedOverOn"><dt>Handed over</dt><dd>{{ day(sale.handedOverOn) }} <button v-if="sale.can.update" class="btn-link" @click="takeBack">Take back</button></dd></template>
              <template v-if="sale.notes"><dt>Notes</dt><dd>{{ sale.notes }}</dd></template>
            </dl>
          </div>
        </div>
      </div>

      <PaymentForm v-if="dialog === 'pay'" :sale-id="sale.id" :customer-name="sale.customer.fullName" :suggested="sale.nextDueAmount" :left="sale.leftAmount - sale.waitingAmount" @close="dialog = null" @saved="done" />
      <ScheduleForm v-if="dialog === 'schedule'" :sale="sale" @close="dialog = null" @saved="done" />
      <EndDeal v-if="dialog === 'cancel'" :path="`/sales/${sale.id}`" what="sale" :home="sale.unit?.code ?? ''" :paid="sale.paidAmount" @close="dialog = null" @done="done" />
      <AppModal v-if="dialog === 'edit'" title="Edit the contract details" @close="dialog = null">
        <form class="form" @submit.prevent="save">
          <label>Contract number <input v-model="form.contractNumber" maxlength="80" /></label>
          <label>Notes <textarea v-model="form.notes" rows="3" /></label>
          <p v-if="error" class="error">{{ error }}</p>
          <div class="actions"><button class="btn btn-primary">Save</button></div>
        </form>
      </AppModal>
      <AppModal v-if="dialog === 'hand-over'" :title="`Hand ${sale.unit?.code} over`" @close="dialog = null">
        <form class="form" @submit.prevent="handOver">
          <p v-if="sale.leftAmount" class="error">{{ exactMoney(sale.leftAmount) }} is still left to pay.</p>
          <label>Handed over on <input v-model="form.handedOverOn" type="date" :max="todayInAddis()" required /></label>
          <p v-if="error" class="error">{{ error }}</p>
          <div class="actions"><button class="btn btn-primary">Record the hand-over</button></div>
        </form>
      </AppModal>
    </template>
  </div>
</template>
