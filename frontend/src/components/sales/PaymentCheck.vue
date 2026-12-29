<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { Payment } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dateTime, day, exactMoney, placeText } from '@/lib/format';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import ReceiptFile from './ReceiptFile.vue';

// One payment next to its receipt. Finance confirms it or sends it back here.
const props = defineProps<{ payment: Payment }>();
const emit = defineEmits<{ close: []; changed: [payment: Payment]; correct: [payment: Payment] }>();
const auth = useAuthStore();
const canCheck = computed(() => auth.can('payments.confirm'));
const asking = ref<'reject' | 'reverse' | null>(null);
const reason = ref('');
const error = ref('');
const busy = ref(false);

async function run(action: 'confirm' | 'reject' | 'reverse') {
  error.value = '';
  busy.value = true;
  try {
    emit('changed', await api.post<Payment>(`/payments/${props.payment.id}/${action}`, action === 'confirm' ? {} : { reason: reason.value }));
  } catch (e) {
    error.value = errorText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AppModal :title="`${exactMoney(payment.amount)} from ${payment.customer.fullName}`" wide @close="emit('close')">
    <div class="receipt-check">
      <ReceiptFile :payment="payment" />
      <div class="stack">
        <p><span class="badge" :class="`badge-${payment.status}`">{{ PAYMENT_STATUSES[payment.status] }}</span></p>
        <p v-if="payment.sameReference" class="error">Another payment has this reference number, with another bank. Compare the two before confirming.</p>
        <p v-if="payment.rejectedReason" class="error">Sent back: {{ payment.rejectedReason }}</p>
        <dl class="facts">
          <dt>Amount</dt><dd><strong>{{ exactMoney(payment.amount) }}</strong></dd>
          <dt>Paid on</dt><dd>{{ day(payment.paidOn) }}</dd>
          <dt>How</dt><dd>{{ PAYMENT_METHODS[payment.method] }}{{ payment.bank ? `, ${payment.bank}` : '' }}</dd>
          <dt>Reference</dt><dd>{{ payment.reference ?? '—' }}</dd>
          <dt>For</dt>
          <dd>
            <RouterLink v-if="payment.saleId" :to="`/sales/${payment.saleId}`">{{ placeText(payment) }}</RouterLink>
            <RouterLink v-else :to="`/leads/${payment.leadId}`">{{ placeText(payment) }}, reservation</RouterLink>
          </dd>
          <dt>Uploaded by</dt><dd>{{ payment.uploadedByName }}, {{ dateTime(payment.createdAt) }}</dd>
          <template v-if="payment.checkedByName"><dt>Checked by</dt><dd>{{ payment.checkedByName }}, {{ dateTime(payment.checkedAt) }}</dd></template>
          <template v-if="payment.note"><dt>Note</dt><dd>{{ payment.note }}</dd></template>
        </dl>
        <form v-if="asking" class="form" @submit.prevent="run(asking)">
          <label>
            {{ asking === 'reject' ? 'What is wrong with it' : 'Why it has to be undone' }}
            <textarea v-model="reason" rows="3" required :placeholder="asking === 'reject' ? 'The salesperson sees this and corrects it' : ''" />
          </label>
          <div class="actions">
            <button type="button" class="btn" @click="asking = null">Back</button>
            <button class="btn btn-danger" :disabled="busy">{{ asking === 'reject' ? 'Send back' : 'Undo the payment' }}</button>
          </div>
        </form>
        <p v-if="error" class="error">{{ error }}</p>
        <div v-if="!asking" class="actions">
          <button v-if="payment.canCorrect" class="btn btn-primary" @click="emit('correct', payment)">Correct it</button>
          <template v-if="canCheck && payment.status === 'pending_confirmation'">
            <button class="btn btn-danger" @click="asking = 'reject'">Send back</button>
            <button class="btn btn-primary" :disabled="busy" @click="run('confirm')">Confirm payment</button>
          </template>
          <button v-if="canCheck && payment.status === 'confirmed' && !payment.reversesPaymentId" class="btn btn-danger" @click="asking = 'reverse'">Undo</button>
        </div>
      </div>
    </div>
  </AppModal>
</template>
