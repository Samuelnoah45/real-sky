<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { Lead, LeadStage } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dropBlank } from '@/lib/format';
import { HOME_STAGES, LOST_REASONS, STAGES } from '@/lib/labels';
import PlacePicker from './PlacePicker.vue';

// Moves a lead to a stage, asking only for what that stage needs.
const props = defineProps<{ lead: Lead; stage: LeadStage }>();
const emit = defineEmits<{ close: []; saved: [lead: Lead] }>();
const place = ref({ siteId: props.lead.siteId ?? '', buildingId: props.lead.buildingId ?? '', unitId: props.lead.unitId ?? '' });
const form = reactive({ lostReason: '', note: '' });
const error = ref('');
const needsHome = computed(() => HOME_STAGES.includes(props.stage));
const freesHome = computed(() => HOME_STAGES.includes(props.lead.stage) && !needsHome.value);

async function save() {
  error.value = '';
  try {
    emit('saved', await api.patch<Lead>(`/leads/${props.lead.id}/stage`, { stage: props.stage, ...dropBlank(form), ...(needsHome.value ? { unitId: place.value.unitId } : {}) }));
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <AppModal :title="`${props.lead.customer.fullName}: ${STAGES[props.lead.stage]} → ${STAGES[props.stage]}`" @close="emit('close')">
    <form class="form" @submit.prevent="save">
      <PlacePicker v-if="needsHome" v-model="place" home-required />
      <p v-if="props.stage === 'reserved'" class="muted small">The home shows as reserved for everyone until this lead moves on or is lost.</p>
      <p v-if="freesHome" class="muted small">{{ props.lead.unit?.code }} goes back to available.</p>
      <label v-if="props.stage === 'lost'">
        Why
        <select v-model="form.lostReason" required>
          <option value="" disabled>Pick a reason</option>
          <option v-for="(label, reason) in LOST_REASONS" :key="reason" :value="reason">{{ label }}</option>
        </select>
      </label>
      <p v-if="props.stage === 'lost'" class="muted small">Open follow-ups and booked visits for this lead are cancelled.</p>
      <label>Note <textarea v-model="form.note" rows="2" placeholder="Optional" /></label>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="actions">
        <button type="button" class="btn" @click="emit('close')">Cancel</button>
        <button class="btn" :class="props.stage === 'lost' ? 'btn-danger' : 'btn-primary'">Move to {{ STAGES[props.stage] }}</button>
      </div>
    </form>
  </AppModal>
</template>
