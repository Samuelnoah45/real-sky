<script setup lang="ts">
import { reactive, ref } from 'vue';
import { api, ApiError, errorText } from '@/api/client';
import type { Place, Visit } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dropBlank, fromInput, laterDay, nullIfBlank, toInput } from '@/lib/format';
import { INTEREST, VISIT_KINDS } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import PersonSelect from './PersonSelect.vue';
import PlacePicker from './PlacePicker.vue';

// Books a visit, changes one, or records one that already took place.
const props = defineProps<{ visit?: Visit; leadId?: string; customerId?: string; place?: Place; happened?: boolean }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const auth = useAuthStore();
const v = props.visit;
const from = v ?? props.place;
const place = ref({ siteId: from?.site?.id ?? '', buildingId: from?.building?.id ?? '', unitId: from?.unit?.id ?? '' });
const form = reactive({
  scheduledAt: v ? toInput(v.scheduledAt) : props.happened ? toInput(new Date(Date.now() - 3_600_000)) : laterDay(1, 10),
  durationMinutes: v?.durationMinutes ?? 60,
  kind: v?.kind ?? 'site',
  meetingPoint: v?.meetingPoint ?? '',
  notes: v?.notes ?? '',
  ownerUserId: v?.ownerUserId ?? '',
  interest: '',
  feedback: '',
  partySize: '',
});
const error = ref('');
const clash = ref(false);

async function save(allowClash = false) {
  error.value = '';
  clash.value = false;
  const body = {
    scheduledAt: fromInput(form.scheduledAt),
    durationMinutes: form.durationMinutes,
    kind: form.kind,
    meetingPoint: form.meetingPoint || null,
    notes: form.notes || null,
    ownerUserId: form.ownerUserId || undefined,
    allowClash,
    ...nullIfBlank(place.value),
  };
  try {
    if (v) await api.patch(`/visits/${v.id}`, body);
    else {
      const result = props.happened ? { happened: true, ...dropBlank({ interest: Number(form.interest) || '', feedback: form.feedback, partySize: Number(form.partySize) || '' }) } : {};
      await api.post('/visits', { ...body, ...result, leadId: props.leadId, customerId: props.customerId });
    }
    emit('saved');
  } catch (e) {
    error.value = errorText(e);
    clash.value = e instanceof ApiError && e.code === 'VISIT_CLASH';
  }
}
</script>

<template>
  <AppModal :title="v ? 'Change visit' : props.happened ? 'Record a past visit' : 'Book a visit'" @close="emit('close')">
    <form class="form grid-2" @submit.prevent="save()">
      <label>When <input v-model="form.scheduledAt" type="datetime-local" required /></label>
      <label>Minutes <input v-model.number="form.durationMinutes" type="number" min="5" max="1440" step="5" required /></label>
      <label>
        Where
        <select v-model="form.kind">
          <option v-for="(label, kind) in VISIT_KINDS" :key="kind" :value="kind">{{ label }}</option>
        </select>
      </label>
      <PlacePicker v-model="place" />
      <label v-if="!props.happened">Meeting point <input v-model="form.meetingPoint" placeholder="For example: main gate" /></label>
      <label v-if="auth.can('visits.manage', 'team')">Salesperson <PersonSelect v-model="form.ownerUserId" :site-id="place.siteId" empty="Me" /></label>
      <template v-if="props.happened">
        <label>
          How interested were they
          <select v-model="form.interest">
            <option value="">Not sure</option>
            <option v-for="n in 5" :key="n" :value="String(n)">{{ n }}: {{ INTEREST[n] }}</option>
          </select>
        </label>
        <label>How many people came <input v-model="form.partySize" type="number" min="1" max="100" /></label>
        <label class="span-2">What they said <textarea v-model="form.feedback" rows="2" /></label>
      </template>
      <label v-else class="span-2">Notes <textarea v-model="form.notes" rows="2" /></label>
      <p v-if="error" class="error span-2">{{ error }}</p>
      <div class="actions span-2">
        <button v-if="clash" type="button" class="btn" @click="save(true)">Book it anyway</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  </AppModal>
</template>
