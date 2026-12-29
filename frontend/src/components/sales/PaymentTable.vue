<script setup lang="ts">
import { ref } from 'vue';
import type { Payment } from '@/api/types';
import { day, exactMoney, placeText } from '@/lib/format';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '@/lib/labels';
import PaymentCheck from './PaymentCheck.vue';
import PaymentForm from './PaymentForm.vue';

// Payments with their receipts. Opening one shows the receipt, and what can be done with it.
const props = defineProps<{ items: Payment[]; showCustomer?: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const open = ref<Payment | null>(null);
const correcting = ref<Payment | null>(null);
function done() {
  open.value = null;
  correcting.value = null;
  emit('changed');
}
</script>

<template>
  <table>
    <thead>
      <tr><th v-if="props.showCustomer">Buyer</th><th>Paid on</th><th class="num">Amount (ETB)</th><th>How</th><th>Status</th><th></th></tr>
    </thead>
    <tbody>
      <tr v-for="p in props.items" :key="p.id">
        <td v-if="props.showCustomer"><span class="cell-title">{{ p.customer.fullName }}</span><div class="muted small">{{ placeText(p) }}</div></td>
        <td class="nowrap">{{ day(p.paidOn) }}</td>
        <td class="num">{{ p.amount.toLocaleString('en-US', { maximumFractionDigits: 2 }) }}</td>
        <td>{{ PAYMENT_METHODS[p.method] }}<div class="muted small">{{ [p.bank, p.reference].filter(Boolean).join(' · ') }}</div></td>
        <td>
          <span v-if="p.reversesPaymentId" class="badge badge-reversed">Undoes a payment</span>
          <span v-else class="badge" :class="`badge-${p.status}`">{{ PAYMENT_STATUSES[p.status] }}</span>
          <span v-if="p.sameReference" class="badge badge-same_reference">Same reference</span>
          <div v-if="p.rejectedReason || p.reversesPaymentId" class="small">{{ p.rejectedReason ?? p.note }}</div>
        </td>
        <td class="nowrap">
          <button v-if="p.receipts.length" class="btn-link" :aria-label="`Open the receipt for ${exactMoney(p.amount)}`" @click="open = p">Receipt</button>
          <button v-if="p.canCorrect" class="btn-link" @click="correcting = p">Correct</button>
        </td>
      </tr>
    </tbody>
  </table>
  <PaymentCheck v-if="open" :payment="open" @close="open = null" @changed="done" @correct="(p) => ((open = null), (correcting = p))" />
  <PaymentForm v-if="correcting" :payment="correcting" :customer-name="correcting.customer.fullName" @close="correcting = null" @saved="done" />
</template>
