<script setup lang="ts">
import { reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { Payment, PaymentMethod } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { exactMoney, todayInAddis } from '@/lib/format';
import { BANKS, PAYMENT_METHODS } from '@/lib/labels';

// Records a payment from the receipt a buyer brought in, or corrects one finance sent back.
const props = defineProps<{ saleId?: string; reservationId?: string; customerName: string; suggested?: number | null; left?: number | null; payment?: Payment }>();
const emit = defineEmits<{ close: []; saved: [payment: Payment] }>();
const old = props.payment;
const form = reactive({
  amount: old?.amount ?? props.suggested ?? '',
  method: (old?.method ?? 'bank_transfer') as PaymentMethod,
  bank: old?.bank ?? '',
  reference: old?.reference ?? '',
  paidOn: old?.paidOn ?? todayInAddis(),
  note: old?.note ?? '',
});
const file = ref<File | null>(null);
const error = ref('');
const saving = ref(false);
const pick = (e: Event) => (file.value = (e.target as HTMLInputElement).files?.[0] ?? null);

async function save() {
  error.value = '';
  if (file.value && file.value.size > 10 * 1024 * 1024) {
    error.value = 'The file is larger than 10 MB. Take a smaller photo.';
    return;
  }
  saving.value = true;
  const body = new FormData();
  for (const [key, value] of Object.entries(form)) body.set(key, String(value));
  if (props.saleId && !old) body.set('saleId', props.saleId);
  if (props.reservationId && !old) body.set('reservationId', props.reservationId);
  if (file.value) body.set('receipt', file.value);
  try {
    emit('saved', await api.form<Payment>(old ? `/payments/${old.id}/resubmit` : '/payments', body));
  } catch (e) {
    error.value = errorText(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal :title="old ? `Correct ${props.customerName}'s payment` : `Payment from ${props.customerName}`" @close="emit('close')">
    <form class="form grid-2" @submit.prevent="save">
      <p v-if="old?.rejectedReason" class="error span-2">Finance sent it back: {{ old.rejectedReason }}</p>
      <label class="span-2">
        {{ old ? 'New receipt, if the old one was wrong' : 'Receipt, as a photo or PDF' }}
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" :required="!old" @change="pick" />
        <small class="muted">JPG, PNG, WebP or PDF, up to 10 MB. Only people who can see this buyer's payments can open it.</small>
      </label>
      <label>
        Amount on the receipt (ETB)
        <input v-model="form.amount" type="number" min="0.01" step="0.01" required />
        <small v-if="props.left" class="muted">{{ exactMoney(props.left) }} left to pay</small>
      </label>
      <label>Paid on <input v-model="form.paidOn" type="date" :max="todayInAddis()" required /></label>
      <label>
        How they paid
        <select v-model="form.method"><option v-for="(label, method) in PAYMENT_METHODS" :key="method" :value="method">{{ label }}</option></select>
      </label>
      <label>
        {{ form.method === 'mobile_money' ? 'Service' : 'Bank' }}
        <input v-model="form.bank" list="banks" maxlength="80" :required="form.method !== 'cash'" />
        <datalist id="banks"><option v-for="b in BANKS" :key="b" :value="b" /></datalist>
      </label>
      <label class="span-2">
        Reference number on the receipt
        <input v-model="form.reference" maxlength="80" :required="form.method !== 'cash'" autocomplete="off" />
      </label>
      <label class="span-2">Note for finance <textarea v-model="form.note" rows="2" placeholder="Optional" /></label>
      <p class="muted small span-2">It counts as paid once finance has checked the receipt.</p>
      <p v-if="error" class="error span-2">{{ error }}</p>
      <div class="actions span-2">
        <button type="button" class="btn" @click="emit('close')">Cancel</button>
        <button class="btn btn-primary" :disabled="saving">{{ saving ? 'Sending…' : 'Send to finance' }}</button>
      </div>
    </form>
  </AppModal>
</template>
