<script setup lang="ts">
import { reactive, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { FollowUp } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dateTime, dropBlank } from '@/lib/format';
import { FOLLOW_UP_TYPES, OUTCOMES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import FollowUpForm from './FollowUpForm.vue';
import NextFollowUp from './NextFollowUp.vue';
import { newNext, nextBody } from './next';

// Follow-ups with Done, Change and Cancel. Used on the follow-ups page, a lead and a customer.
const props = defineProps<{ items: FollowUp[]; showCustomer?: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const auth = useAuthStore();
const editing = ref<FollowUp | null>(null);
const closing = ref<{ item: FollowUp; how: 'complete' | 'cancel' } | null>(null);
const form = reactive({ text: '', outcome: '' });
const next = ref(newNext(true));
const error = ref('');

function openClose(item: FollowUp, how: 'complete' | 'cancel') {
  Object.assign(form, { text: '', outcome: item.type === 'call' ? 'reached' : '' });
  next.value = newNext(how === 'complete');
  error.value = '';
  closing.value = { item, how };
}

async function confirm() {
  const { item, how } = closing.value!;
  error.value = '';
  try {
    await api.post(`/follow-ups/${item.id}/${how}`, how === 'complete' ? { ...dropBlank({ result: form.text, outcome: form.outcome }), nextFollowUp: nextBody(next.value) } : dropBlank({ reason: form.text }));
    closing.value = null;
    emit('changed');
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <ul class="items">
    <li v-for="f in props.items" :key="f.id" :class="{ late: f.overdue, closed: f.status !== 'open' }">
      <div>
        <strong>{{ f.title }}</strong>
        <span v-if="f.important && f.status === 'open'" class="badge badge-important">Important</span>
        <span v-if="f.status === 'cancelled'" class="badge badge-cancelled">Cancelled</span>
        <div class="muted small">
          {{ FOLLOW_UP_TYPES[f.type] }} ·
          <span :class="{ error: f.overdue }">{{ f.status === 'open' ? dateTime(f.dueAt) : `Closed ${dateTime(f.closedAt)}` }}</span>
          · {{ f.ownerName }}
          <template v-if="props.showCustomer">
            · <RouterLink :to="f.leadId ? `/leads/${f.leadId}` : `/customers/${f.customerId}`">{{ f.customer.fullName }}</RouterLink>
            <a v-if="f.customer.phone" :href="`tel:${f.customer.phone}`"> {{ f.customer.phone }}</a>
          </template>
        </div>
        <p v-if="f.notes" class="small">{{ f.notes }}</p>
        <p v-if="f.result" class="small">→ {{ f.result }}</p>
      </div>
      <div v-if="f.status === 'open' && auth.can('follow_ups.manage')" class="row">
        <button class="btn" @click="openClose(f, 'complete')">Done</button>
        <button class="btn-link" @click="editing = f">Change</button>
        <button class="btn-link danger" @click="openClose(f, 'cancel')">Cancel</button>
      </div>
    </li>
  </ul>

  <FollowUpForm v-if="editing" :follow-up="editing" @close="editing = null" @saved="((editing = null), emit('changed'))" />
  <AppModal v-if="closing" :title="closing.how === 'complete' ? `Done: ${closing.item.title}` : `Cancel: ${closing.item.title}`" @close="closing = null">
    <form class="form" @submit.prevent="confirm">
      <label v-if="closing.how === 'complete'">
        Did you reach {{ closing.item.customer.fullName }}?
        <select v-model="form.outcome">
          <option value="">Doesn't apply</option>
          <option v-for="(label, outcome) in OUTCOMES" :key="outcome" :value="outcome">{{ label }}</option>
        </select>
      </label>
      <label>{{ closing.how === 'complete' ? 'What came of it' : 'Why' }} <textarea v-model="form.text" rows="2" /></label>
      <NextFollowUp v-if="closing.how === 'complete'" v-model="next" />
      <p v-if="error" class="error">{{ error }}</p>
      <div class="actions"><button class="btn btn-primary">{{ closing.how === 'complete' ? 'Mark as done' : 'Cancel follow-up' }}</button></div>
    </form>
  </AppModal>
</template>
