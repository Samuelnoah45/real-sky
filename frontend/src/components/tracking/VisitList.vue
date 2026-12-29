<script setup lang="ts">
import { reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { Visit } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dateTime, dropBlank, placeText } from '@/lib/format';
import { INTEREST, VISIT_KINDS, VISIT_STATUSES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import NextFollowUp from './NextFollowUp.vue';
import { newNext, nextBody } from './next';
import VisitForm from './VisitForm.vue';

// Visits with their result, and the buttons to close or move the ones still booked.
const props = defineProps<{ items: Visit[]; showCustomer?: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const auth = useAuthStore();
type How = 'complete' | 'no-show' | 'cancel';
const TITLES: Record<How, string> = { complete: 'How did the visit go?', 'no-show': "They didn't come", cancel: 'Cancel visit' };
const editing = ref<Visit | null>(null);
const closing = ref<{ item: Visit; how: How } | null>(null);
const form = reactive({ interest: '', partySize: '', text: '' });
const next = ref(newNext(true));
const error = ref('');

const started = (v: Visit) => new Date(v.scheduledAt) <= new Date();

function openClose(item: Visit, how: How) {
  Object.assign(form, { interest: '', partySize: '', text: '' });
  next.value = newNext(true);
  error.value = '';
  closing.value = { item, how };
}

async function confirm() {
  const { item, how } = closing.value!;
  error.value = '';
  const result = how === 'complete' ? { interest: Number(form.interest) || '', partySize: Number(form.partySize) || '', feedback: form.text } : { reason: form.text };
  try {
    await api.post(`/visits/${item.id}/${how}`, { ...dropBlank(result), nextFollowUp: nextBody(next.value) });
    closing.value = null;
    emit('changed');
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <ul class="items">
    <li v-for="v in props.items" :key="v.id" :class="{ late: v.unreported }">
      <div>
        <strong>{{ dateTime(v.scheduledAt) }}</strong>
        <span class="badge" :class="`badge-${v.unreported ? 'unreported' : v.status}`">{{ v.unreported ? 'Needs a result' : VISIT_STATUSES[v.status] }}</span>
        <span v-if="v.rescheduledCount && v.status === 'scheduled'" class="muted small"> moved {{ v.rescheduledCount }}×</span>
        <div class="muted small">
          {{ VISIT_KINDS[v.kind] }}<template v-if="placeText(v)"> · {{ placeText(v) }}</template><template v-if="v.meetingPoint"> · {{ v.meetingPoint }}</template> · {{ v.ownerName }}
          <template v-if="props.showCustomer">
            · <RouterLink :to="v.leadId ? `/leads/${v.leadId}` : `/customers/${v.customerId}`">{{ v.customer.fullName }}</RouterLink>
            <a v-if="v.customer.phone" :href="`tel:${v.customer.phone}`"> {{ v.customer.phone }}</a>
          </template>
        </div>
        <p v-if="v.interest" class="small">Interest {{ v.interest }}/5: {{ INTEREST[v.interest] }}<template v-if="v.partySize"> · {{ v.partySize }} people</template></p>
        <p v-if="v.feedback || v.notes" class="small">{{ v.feedback ?? v.notes }}</p>
      </div>
      <div v-if="v.status === 'scheduled' && auth.can('visits.manage')" class="row wrap">
        <template v-if="started(v)">
          <button class="btn" @click="openClose(v, 'complete')">Say how it went</button>
          <button class="btn-link" @click="openClose(v, 'no-show')">Didn't come</button>
        </template>
        <button class="btn-link" @click="editing = v">Change</button>
        <button class="btn-link danger" @click="openClose(v, 'cancel')">Cancel</button>
      </div>
    </li>
  </ul>

  <VisitForm v-if="editing" :visit="editing" @close="editing = null" @saved="((editing = null), emit('changed'))" />
  <AppModal v-if="closing" :title="TITLES[closing.how]" @close="closing = null">
    <form class="form" @submit.prevent="confirm">
      <template v-if="closing.how === 'complete'">
        <label>
          How interested were they
          <select v-model="form.interest" required>
            <option value="" disabled>Pick one</option>
            <option v-for="n in 5" :key="n" :value="String(n)">{{ n }}: {{ INTEREST[n] }}</option>
          </select>
        </label>
        <label>How many people came <input v-model="form.partySize" type="number" min="1" max="100" /></label>
      </template>
      <label>{{ closing.how === 'complete' ? 'What they said' : 'Why' }} <textarea v-model="form.text" rows="3" /></label>
      <NextFollowUp v-model="next" />
      <p v-if="error" class="error">{{ error }}</p>
      <div class="actions"><button class="btn btn-primary">Save</button></div>
    </form>
  </AppModal>
</template>
