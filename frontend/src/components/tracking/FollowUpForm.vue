<script setup lang="ts">
import { reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { FollowUp } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { fromInput, laterDay, toInput } from '@/lib/format';
import { FOLLOW_UP_TYPES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import PersonSelect from './PersonSelect.vue';

// Plans a follow-up for a lead or customer, or changes one.
const props = defineProps<{ followUp?: FollowUp; leadId?: string; customerId?: string; siteId?: string }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const auth = useAuthStore();
const f = props.followUp;
const form = reactive({ type: f?.type ?? 'call', title: f?.title ?? '', notes: f?.notes ?? '', dueAt: f ? toInput(f.dueAt) : laterDay(1, 9), important: f?.important ?? false, ownerUserId: f?.ownerUserId ?? '' });
const error = ref('');

async function save() {
  error.value = '';
  const body = { type: form.type, title: form.title || undefined, notes: form.notes, dueAt: fromInput(form.dueAt), important: form.important, ownerUserId: form.ownerUserId || undefined };
  try {
    if (f) await api.patch(`/follow-ups/${f.id}`, body);
    else await api.post('/follow-ups', { ...body, leadId: props.leadId, customerId: props.customerId });
    emit('saved');
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <AppModal :title="f ? 'Change follow-up' : 'Plan a follow-up'" @close="emit('close')">
    <form class="form grid-2" @submit.prevent="save">
      <label>
        What
        <select v-model="form.type">
          <option v-for="(label, type) in FOLLOW_UP_TYPES" :key="type" :value="type">{{ label }}</option>
        </select>
      </label>
      <label>When <input v-model="form.dueAt" type="datetime-local" required /></label>
      <label class="span-2">Title <input v-model="form.title" maxlength="160" placeholder="Filled in for you if left empty" /></label>
      <label class="span-2">Notes <textarea v-model="form.notes" rows="2" /></label>
      <label v-if="auth.can('follow_ups.manage', 'team')">Who does it <PersonSelect v-model="form.ownerUserId" :site-id="props.siteId" empty="Me" /></label>
      <label class="check"><input v-model="form.important" type="checkbox" /> Important</label>
      <p v-if="error" class="error span-2">{{ error }}</p>
      <div class="actions span-2">
        <button type="button" class="btn" @click="emit('close')">Cancel</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  </AppModal>
</template>
