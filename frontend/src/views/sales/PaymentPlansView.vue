<script setup lang="ts">
import { CalendarRange, Plus } from 'lucide-vue-next';
import { computed, onMounted, reactive, ref } from 'vue';
import { api, errorText } from '@/api/client';
import type { PaymentPlan, PlanStage, WaitingMilestone } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { newStage, stageBody, totalPercent, whenText } from '@/components/sales/plan';
import PlanStages from '@/components/sales/PlanStages.vue';
import { exactMoney, money, santim, todayInAddis } from '@/lib/format';
import { useAuthStore } from '@/stores/auth';
import { useSitesStore } from '@/stores/sites';

const auth = useAuthStore();
const sites = useSitesStore();
const canManage = computed(() => auth.can('payment_plans.manage'));
const canSet = computed(() => auth.can('company.manage'));
const plans = ref<PaymentPlan[] | null>(null);
const waiting = ref<WaitingMilestone[]>([]);
const error = ref('');
const notice = ref('');

async function load() {
  [plans.value, waiting.value] = await Promise.all([api.get<PaymentPlan[]>('/payment-plans'), canManage.value ? api.get<WaitingMilestone[]>('/milestones') : []]);
}
async function loadTerms() {
  const { settings } = await api.get<{ settings: { reservationDays?: number; reservationFee?: number } }>('/company');
  Object.assign(terms, { reservationDays: settings.reservationDays ?? 0, reservationFee: settings.reservationFee ?? 0 });
}
const terms = reactive({ reservationDays: 0, reservationFee: 0 });
onMounted(() => Promise.all([load(), loadTerms(), sites.load()]).catch((e) => (error.value = errorText(e))));

type Dialog = { kind: 'plan'; item?: PaymentPlan } | { kind: 'terms' } | { kind: 'reached'; item: WaitingMilestone };
const dialog = ref<Dialog | null>(null);
const form = reactive({ name: '', description: '', siteId: '', isActive: true });
const stages = ref<PlanStage[]>([]);
const dueOn = ref('');
const complete = computed(() => santim(totalPercent(stages.value)) === 10_000);

function openPlan(item?: PaymentPlan, copy = false) {
  Object.assign(form, { name: copy ? `${item!.name} (copy)` : item?.name ?? '', description: item?.description ?? '', siteId: item?.siteId ?? '', isActive: item?.isActive ?? true });
  stages.value = item ? item.stages.map((s) => ({ ...newStage(), ...s })) : [{ ...newStage(100), label: 'Down payment' }];
  error.value = '';
  dialog.value = { kind: 'plan', item: copy ? undefined : item };
}
async function run(action: () => Promise<unknown>, done: string) {
  error.value = '';
  notice.value = '';
  try {
    await action();
    dialog.value = null;
    notice.value = done;
    await load();
  } catch (e) {
    error.value = errorText(e);
  }
}
const savePlan = (item?: PaymentPlan) => {
  const body = { ...form, description: form.description || null, siteId: form.siteId || null, stages: stages.value.map(stageBody) };
  return run(() => (item ? api.patch(`/payment-plans/${item.id}`, body) : api.post('/payment-plans', body)), 'Saved.');
};
const remove = (p: PaymentPlan) => confirm(`Delete ${p.name}? Sales that use it keep their schedule.`) && run(() => api.delete(`/payment-plans/${p.id}`), `Deleted ${p.name}.`);
const saveTerms = () => run(() => api.patch('/company', { settings: { ...terms } }), 'Saved. New reservations use this from now on.');
const reached = (m: WaitingMilestone) =>
  run(() => api.post('/milestones/reached', { siteId: m.siteId, buildingId: m.buildingId, milestone: m.milestone, dueOn: dueOn.value }), `Everyone waiting for "${m.milestone}" now has a due date.`);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Payment plans</h2>
        <p class="muted">How your buyers pay: your own stages, percentages and dates.</p>
      </div>
      <button v-if="canManage" class="btn btn-primary" @click="openPlan()"><Plus class="icon" /> New plan</button>
    </div>
    <p v-if="error && !dialog" class="error">{{ error }}</p>
    <p v-if="notice" class="success">{{ notice }}</p>

    <div class="stack">
      <div v-if="plans && !plans.length" class="card">
        <div class="empty">
          <CalendarRange class="icon" />
          <strong>No payment plans yet</strong>
          <span>Build the plans you offer, such as 20% on signing and the rest over 24 months.</span>
          <button v-if="canManage" class="btn btn-primary" @click="openPlan()">Build the first one</button>
        </div>
      </div>
      <div v-for="p in plans ?? []" :key="p.id" class="card">
        <div class="page-header">
          <div>
            <h3>{{ p.name }} <span v-if="!p.isActive" class="badge badge-deactivated">Switched off</span></h3>
            <p class="muted">{{ p.siteName ? `Only at ${p.siteName}` : 'At every site' }} · used in {{ p.saleCount }} {{ p.saleCount === 1 ? 'sale' : 'sales' }}{{ p.description ? ` · ${p.description}` : '' }}</p>
          </div>
          <div v-if="canManage" class="row wrap">
            <button class="btn-link" @click="openPlan(p)">Edit</button>
            <button class="btn-link" @click="openPlan(p, true)">Copy</button>
            <button class="btn-link danger" @click="remove(p)">Delete</button>
          </div>
        </div>
        <ul class="rows">
          <li v-for="(s, i) in p.stages.slice(0, 6)" :key="i"><span>{{ s.label }} <span class="muted">{{ whenText(s) }}</span></span><span class="count">{{ s.percent }}%</span></li>
          <li v-if="p.stages.length > 6" class="muted">and {{ p.stages.length - 6 }} more, up to {{ whenText(p.stages[p.stages.length - 1]!) }}</li>
        </ul>
      </div>

      <div v-if="canManage && waiting.length" class="card">
        <h3>Waiting for the building</h3>
        <p class="muted">When a building reaches a stage, mark it here and the buyers waiting for it get a due date.</p>
        <table>
          <thead><tr><th>Building</th><th>Stage</th><th class="num">Payments</th><th class="num">Amount (ETB)</th><th></th></tr></thead>
          <tbody>
            <tr v-for="m in waiting" :key="`${m.siteId}${m.buildingId}${m.milestone}`">
              <td>{{ m.siteName }}<div v-if="m.buildingName && m.buildingName !== m.siteName" class="muted small">{{ m.buildingName }}</div></td>
              <td>{{ m.milestone }}</td>
              <td class="num">{{ m.installments }}</td>
              <td class="num">{{ m.amount.toLocaleString('en-US') }}</td>
              <td><button class="btn" @click="((error = ''), (dueOn = todayInAddis()), (dialog = { kind: 'reached', item: m }))">Reached</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="page-header">
          <h3>Reservations</h3>
          <button v-if="canSet" class="btn" @click="((error = ''), (dialog = { kind: 'terms' }))">Change</button>
        </div>
        <dl class="facts">
          <dt>A home is held for</dt><dd>{{ terms.reservationDays ? `${terms.reservationDays} ${terms.reservationDays === 1 ? 'day' : 'days'}` : 'As long as needed' }}</dd>
          <dt>Fee</dt><dd>{{ terms.reservationFee ? `${money(terms.reservationFee)}, counted towards the price` : 'None' }}</dd>
        </dl>
        <p class="muted small">When the time runs out, the home becomes available again. A home with money on it stays held until someone decides.</p>
      </div>
    </div>

    <AppModal v-if="dialog?.kind === 'plan'" :title="dialog.item ? `Edit ${dialog.item.name}` : 'New payment plan'" wide @close="dialog = null">
      <form class="form grid-2" @submit.prevent="savePlan(dialog.item)">
        <label>Name <input v-model="form.name" required maxlength="120" placeholder="20% now, rest in 24 months" /></label>
        <label>
          Offered at
          <select v-model="form.siteId"><option value="">Every site</option><option v-for="s in sites.sites" :key="s.id" :value="s.id">{{ s.name }}</option></select>
        </label>
        <PlanStages v-model="stages" />
        <label class="span-2">Description <textarea v-model="form.description" rows="2" placeholder="Optional" /></label>
        <label class="check span-2"><input v-model="form.isActive" type="checkbox" /> Can be picked for new sales</label>
        <p v-if="dialog.item?.saleCount" class="muted small span-2">Signed sales keep the schedule they were signed with.</p>
        <p v-if="error" class="error span-2">{{ error }}</p>
        <div class="actions span-2">
          <button type="button" class="btn" @click="dialog = null">Cancel</button>
          <button class="btn btn-primary" :disabled="!complete">Save plan</button>
        </div>
      </form>
    </AppModal>

    <AppModal v-if="dialog?.kind === 'terms'" title="Reservations" @close="dialog = null">
      <form class="form grid-2" @submit.prevent="saveTerms">
        <label>Days a home is held <input v-model.number="terms.reservationDays" type="number" min="0" max="365" required /><small class="muted">0 for no end date</small></label>
        <label>Reservation fee (ETB) <input v-model.number="terms.reservationFee" type="number" min="0" step="0.01" required /><small class="muted">0 for no fee</small></label>
        <p v-if="error" class="error span-2">{{ error }}</p>
        <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
      </form>
    </AppModal>

    <AppModal v-if="dialog?.kind === 'reached'" :title="dialog.item.milestone" @close="dialog = null">
      <form class="form" @submit.prevent="reached(dialog.item)">
        <p>{{ dialog.item.installments }} {{ dialog.item.installments === 1 ? 'payment' : 'payments' }} at {{ dialog.item.buildingName ?? dialog.item.siteName }} become due, {{ exactMoney(dialog.item.amount) }} in all.</p>
        <label>Buyers pay by <input v-model="dueOn" type="date" required /></label>
        <p v-if="error" class="error">{{ error }}</p>
        <div class="actions"><button class="btn btn-primary">Set the due date</button></div>
      </form>
    </AppModal>
  </div>
</template>
