<script setup lang="ts">
import { reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { Reservation } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { fromInput, toInput } from '@/lib/format';

// Gives a reservation more time, or another fee.
const props = defineProps<{ reservation: Reservation }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const form = reactive({ until: props.reservation.expiresAt ? toInput(props.reservation.expiresAt) : '', feeAmount: props.reservation.feeAmount, notes: props.reservation.notes ?? '' });
const error = ref('');
async function save() {
  error.value = '';
  const { until, ...rest } = form;
  // An unchanged time that has already passed isn't sent again, so the rest can still be saved.
  const same = props.reservation.expiresAt && until === toInput(props.reservation.expiresAt);
  try {
    await api.patch(`/reservations/${props.reservation.id}`, { ...rest, notes: rest.notes || null, ...(same ? {} : { expiresAt: until ? fromInput(until) : null }) });
    emit('saved');
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <AppModal :title="`Reservation of ${props.reservation.unit?.code}`" @close="emit('close')">
    <form class="form grid-2" @submit.prevent="save">
      <label>Held until <input v-model="form.until" type="datetime-local" /><small class="muted">Leave empty for no end date</small></label>
      <label>Reservation fee (ETB) <input v-model.number="form.feeAmount" type="number" min="0" step="0.01" required /></label>
      <label class="span-2">Notes <textarea v-model="form.notes" rows="2" /></label>
      <p v-if="error" class="error span-2">{{ error }}</p>
      <div class="actions span-2">
        <button type="button" class="btn" @click="emit('close')">Cancel</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  </AppModal>
</template>
