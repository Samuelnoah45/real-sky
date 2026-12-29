<script setup lang="ts">
import { reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import AppModal from '@/components/AppModal.vue';
import { dropBlank, exactMoney } from '@/lib/format';
import { LOST_REASONS } from '@/lib/labels';

// Cancels a reservation or a sale, and asks whether the buyer is still looking.
const props = defineProps<{ path: string; what: 'reservation' | 'sale'; home: string; paid: number }>();
const emit = defineEmits<{ close: []; done: [] }>();
const form = reactive({ reason: '', lostReason: '' });
const error = ref('');
async function save() {
  error.value = '';
  try {
    await api.post(`${props.path}/cancel`, dropBlank(form));
    emit('done');
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <AppModal :title="`Cancel the ${props.what} of ${props.home}`" @close="emit('close')">
    <form class="form" @submit.prevent="save">
      <p>{{ props.home }} becomes available for other buyers.</p>
      <p v-if="props.paid > 0" class="error">{{ exactMoney(props.paid) }} was received. It stays on record; giving any of it back happens outside Real Estate Sky.</p>
      <label>Why <textarea v-model="form.reason" rows="2" required /></label>
      <label>
        Is the buyer still interested?
        <select v-model="form.lostReason">
          <option value="">Yes, keep the lead open</option>
          <option v-for="(label, reason) in LOST_REASONS" :key="reason" :value="reason">No: {{ label.toLowerCase() }}</option>
        </select>
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="actions">
        <button type="button" class="btn" @click="emit('close')">Keep it</button>
        <button class="btn btn-danger">Cancel the {{ props.what }}</button>
      </div>
    </form>
  </AppModal>
</template>
