<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { api, errorText } from '@/api/client';
import type { Payment } from '@/api/types';
import { dateTime } from '@/lib/format';

// Shows a payment's receipt. The file is fetched with the person's own access and kept only
// while it's on screen.
const props = defineProps<{ payment: Payment }>();
const index = ref(0);
const url = ref('');
const error = ref('');

function forget() {
  if (url.value) URL.revokeObjectURL(url.value);
  url.value = '';
}
let latest = 0;
watch(
  () => [props.payment.id, index.value, props.payment.receipts.length],
  async () => {
    const run = ++latest;
    forget();
    error.value = '';
    const receipt = props.payment.receipts[index.value];
    if (!receipt) return;
    try {
      const file = await api.file(`/payments/${props.payment.id}/receipts/${receipt.id}`);
      if (run === latest) url.value = URL.createObjectURL(new Blob([file], { type: receipt.mimeType }));
    } catch (e) {
      if (run === latest) error.value = errorText(e);
    }
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  latest++;
  forget();
});
</script>

<template>
  <div v-if="payment.receipts.length">
    <div v-if="payment.receipts.length > 1" class="chips">
      <button v-for="(r, i) in payment.receipts" :key="r.id" type="button" class="chip" :class="{ active: i === index }" @click="index = i">{{ i === 0 ? 'Newest' : 'Earlier' }}: {{ dateTime(r.uploadedAt) }}</button>
    </div>
    <div class="receipt">
      <p v-if="error" class="error">{{ error }}</p>
      <p v-else-if="!url" class="muted">Opening the receipt…</p>
      <iframe v-else-if="payment.receipts[index]?.mimeType === 'application/pdf'" :src="url" title="Receipt" />
      <img v-else :src="url" :alt="`Receipt from ${payment.customer.fullName}`" />
    </div>
    <p v-if="url" class="small"><a :href="url" target="_blank" rel="noopener">Open in a new tab</a> <span class="muted">{{ payment.receipts[index]?.fileName }}</span></p>
  </div>
</template>
