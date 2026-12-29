<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { LeadDetail, LeadStage } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import LeadDeal from '@/components/sales/LeadDeal.vue';
import FollowUpForm from '@/components/tracking/FollowUpForm.vue';
import FollowUpList from '@/components/tracking/FollowUpList.vue';
import HistoryList from '@/components/tracking/HistoryList.vue';
import LeadBadges from '@/components/tracking/LeadBadges.vue';
import LeadForm from '@/components/tracking/LeadForm.vue';
import NextFollowUp from '@/components/tracking/NextFollowUp.vue';
import { newNext, nextBody } from '@/components/tracking/next';
import PersonSelect from '@/components/tracking/PersonSelect.vue';
import StageModal from '@/components/tracking/StageModal.vue';
import VisitForm from '@/components/tracking/VisitForm.vue';
import VisitList from '@/components/tracking/VisitList.vue';
import { day, dropBlank, fromInput, money, placeText, toInput } from '@/lib/format';
import { CONTACT_TYPES, LOST_REASONS, OUTCOMES, SOURCES, STAGE_ORDER, STAGES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';

const props = defineProps<{ id: string }>();
const auth = useAuthStore();
const router = useRouter();
const lead = ref<LeadDetail | null>(null);
const error = ref('');
const version = ref(0);
const dialog = ref<'edit' | 'assign' | 'follow-up' | 'visit' | 'past-visit' | null>(null);
const moveTo = ref<LeadStage | null>(null);
const canWork = computed(() => auth.can('leads.update'));
const openFollowUps = computed(() => lead.value?.followUps.filter((f) => f.status === 'open') ?? []);

async function load() {
  error.value = '';
  try {
    lead.value = await api.get<LeadDetail>(`/leads/${props.id}`);
    version.value++;
  } catch (e) {
    error.value = errorText(e);
  }
}
watch(() => props.id, load, { immediate: true });
function changed() {
  dialog.value = null;
  moveTo.value = null;
  return load();
}

// ---------- logging a call, message or note ----------
const log = reactive({ type: 'call', body: '', outcome: 'reached', direction: 'outbound', occurredAt: '' });
const next = ref(newNext(false));
const logError = ref('');
async function saveLog() {
  logError.value = '';
  const isNote = log.type === 'note';
  try {
    await api.post(`/leads/${props.id}/activities`, {
      type: log.type,
      body: log.body,
      ...(isNote ? {} : { direction: log.direction }),
      ...(log.type === 'call' ? { outcome: log.outcome } : {}),
      ...dropBlank({ occurredAt: log.occurredAt && fromInput(log.occurredAt) }),
      nextFollowUp: nextBody(next.value),
    });
    Object.assign(log, { body: '', occurredAt: '' });
    next.value = newNext(false);
    await load();
  } catch (e) {
    logError.value = errorText(e);
  }
}

// ---------- hand-over and delete ----------
const handOver = reactive({ userId: '', note: '' });
async function assign() {
  error.value = '';
  try {
    await api.post(`/leads/${props.id}/assign`, dropBlank(handOver));
    dialog.value = null;
  } catch (e) {
    error.value = errorText(e);
    return;
  }
  // Giving a lead away can take it out of your own view.
  try {
    lead.value = await api.get<LeadDetail>(`/leads/${props.id}`);
    version.value++;
  } catch {
    router.push('/leads');
  }
}
async function remove() {
  if (!confirm(`Delete this lead for ${lead.value?.customer.fullName}? The customer and their history stay.`)) return;
  try {
    await api.delete(`/leads/${props.id}`);
    router.push('/leads');
  } catch (e) {
    error.value = errorText(e);
  }
}
</script>

<template>
  <div>
    <p><RouterLink to="/leads">← All leads</RouterLink></p>
    <p v-if="error && dialog !== 'assign'" class="error">{{ error }}</p>
    <template v-if="lead">
      <div class="page-header">
        <div>
          <h2>{{ lead.customer.fullName }}</h2>
          <p class="muted">
            <a v-if="lead.customer.phone" :href="`tel:${lead.customer.phone}`">{{ lead.customer.phone }}</a>
            <template v-if="lead.customer.email"> · {{ lead.customer.email }}</template>
            <template v-if="lead.canOpenCustomer"> · <RouterLink :to="`/customers/${lead.customerId}`">Customer page</RouterLink></template>
            <LeadBadges :lead="lead" />
          </p>
        </div>
        <div class="row wrap">
          <button v-if="canWork" class="btn" @click="dialog = 'edit'">Edit</button>
          <button v-if="auth.can('leads.assign')" class="btn" @click="dialog = 'assign'">Hand over</button>
          <button v-if="auth.can('leads.delete')" class="btn btn-danger" @click="remove">Delete</button>
        </div>
      </div>

      <ol class="steps" aria-label="Stage">
        <li v-for="s in STAGE_ORDER" :key="s" :class="{ current: lead.stage === s, done: lead.stage !== 'lost' && s !== 'lost' && STAGE_ORDER.indexOf(s) < STAGE_ORDER.indexOf(lead.stage), lost: s === 'lost' }">
          <button :disabled="!canWork || lead.stage === s" :aria-current="lead.stage === s ? 'step' : undefined" @click="moveTo = s">{{ STAGES[s] }}</button>
        </li>
      </ol>
      <p v-if="lead.lostReason" class="muted">Lost on {{ day(lead.closedAt) }}: {{ LOST_REASONS[lead.lostReason].toLowerCase() }}.</p>

      <div class="columns">
        <div class="stack">
          <div v-if="canWork" class="card">
            <h3>Add to the history</h3>
            <form class="form grid-2" @submit.prevent="saveLog">
              <div class="chips span-2">
                <button v-for="(label, type) in CONTACT_TYPES" :key="type" type="button" class="chip" :class="{ active: log.type === type }" @click="log.type = type">{{ label }}</button>
              </div>
              <label v-if="log.type === 'call'">
                Result
                <select v-model="log.outcome">
                  <option v-for="(label, outcome) in OUTCOMES" :key="outcome" :value="outcome">{{ label }}</option>
                </select>
              </label>
              <label v-if="log.type !== 'note'">
                Who started it
                <select v-model="log.direction"><option value="outbound">We did</option><option value="inbound">The customer did</option></select>
              </label>
              <label>When <input v-model="log.occurredAt" type="datetime-local" :max="toInput(new Date())" title="Leave empty for now" /></label>
              <label class="span-2">What was said <textarea v-model="log.body" rows="2" required /></label>
              <NextFollowUp v-model="next" />
              <p v-if="logError" class="error span-2">{{ logError }}</p>
              <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
            </form>
          </div>
          <div class="card">
            <h3>History</h3>
            <HistoryList :path="`/leads/${lead.id}/activities`" :version="version" />
          </div>
        </div>

        <div class="stack">
          <LeadDeal v-if="auth.can('sales.read')" :lead="lead" :version="version" @changed="changed" />
          <div class="card">
            <div class="page-header">
              <h3>Follow-ups</h3>
              <button v-if="auth.can('follow_ups.manage')" class="btn" @click="dialog = 'follow-up'">Plan one</button>
            </div>
            <p v-if="!openFollowUps.length" class="muted">Nothing planned.</p>
            <FollowUpList :items="openFollowUps" @changed="changed" />
          </div>
          <div class="card">
            <div class="page-header">
              <h3>Visits</h3>
              <div v-if="auth.can('visits.manage')" class="row">
                <button class="btn" @click="dialog = 'visit'">Book one</button>
                <button class="btn-link" @click="dialog = 'past-visit'">Record a past one</button>
              </div>
            </div>
            <p v-if="!lead.visits.length" class="muted">No visits yet.</p>
            <VisitList :items="lead.visits" @changed="changed" />
          </div>
          <div class="card">
            <h3>Details</h3>
            <dl class="facts">
              <dt>Wants</dt><dd>{{ placeText(lead) || 'Not decided' }}</dd>
              <template v-if="lead.unit"><dt>Price</dt><dd>{{ money(lead.unit.price) }}</dd></template>
              <dt>Budget</dt><dd>{{ money(lead.budget) }}</dd>
              <dt>Bedrooms</dt><dd>{{ lead.bedrooms ?? '—' }}</dd>
              <dt>Area they like</dt><dd>{{ lead.preferredArea ?? '—' }}</dd>
              <template v-if="lead.requirements"><dt>Looking for</dt><dd>{{ lead.requirements }}</dd></template>
              <dt>Salesperson</dt><dd>{{ lead.ownerName }}</dd>
              <dt>Brought in by</dt><dd>{{ lead.broughtInByName ?? 'The company' }}</dd>
              <dt>Came from</dt><dd>{{ SOURCES[lead.source] }}<template v-if="lead.referredBy"> ({{ lead.referredBy }})</template></dd>
              <dt>Added</dt><dd>{{ day(lead.createdAt) }}</dd>
              <template v-if="lead.expectedCloseOn"><dt>Expected to sign</dt><dd>{{ day(lead.expectedCloseOn) }}</dd></template>
              <template v-if="lead.wonAt"><dt>Contract signed</dt><dd>{{ day(lead.wonAt) }}</dd></template>
            </dl>
          </div>
        </div>
      </div>

      <LeadForm v-if="dialog === 'edit'" :lead="lead" @close="dialog = null" @saved="changed" />
      <StageModal v-if="moveTo" :lead="lead" :stage="moveTo" @close="moveTo = null" @saved="changed" />
      <FollowUpForm v-if="dialog === 'follow-up'" :lead-id="lead.id" :site-id="lead.siteId ?? undefined" @close="dialog = null" @saved="changed" />
      <VisitForm v-if="dialog === 'visit' || dialog === 'past-visit'" :lead-id="lead.id" :place="lead" :happened="dialog === 'past-visit'" @close="dialog = null" @saved="changed" />
      <AppModal v-if="dialog === 'assign'" title="Hand over this lead" @close="dialog = null">
        <form class="form" @submit.prevent="assign">
          <label>New salesperson <PersonSelect v-model="handOver.userId" :site-id="lead.siteId ?? undefined" required /></label>
          <label>Note for them <textarea v-model="handOver.note" rows="2" /></label>
          <p class="muted small">Open follow-ups and booked visits go along. {{ lead.broughtInByName ? `${lead.broughtInByName} stays on record as the one who brought this customer in.` : '' }}</p>
          <p v-if="error" class="error">{{ error }}</p>
          <div class="actions"><button class="btn btn-primary">Hand over</button></div>
        </form>
      </AppModal>
    </template>
  </div>
</template>
