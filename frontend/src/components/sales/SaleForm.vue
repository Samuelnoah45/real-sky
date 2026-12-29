<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { Lead, Page, PaymentPlan, PlanStage, Reservation, SaleDetail, ScheduledPart } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import PlacePicker from '@/components/tracking/PlacePicker.vue';
import { day, dropBlank, exactMoney, money, santim, todayInAddis } from '@/lib/format';
import { useAuthStore } from '@/stores/auth';
import { useSitesStore } from '@/stores/sites';
import { newStage, stageBody, totalPercent } from './plan';
import PlanStages from './PlanStages.vue';

// Records a signed contract for a lead: the home, the price and how it will be paid.
const props = defineProps<{ lead: Lead }>();
const emit = defineEmits<{ close: []; saved: [sale: SaleDetail] }>();
const auth = useAuthStore();
const sites = useSitesStore();
const OWN = 'own';

const place = ref({ siteId: props.lead.siteId ?? '', buildingId: props.lead.buildingId ?? '', unitId: props.lead.unitId ?? '' });
const plans = ref<PaymentPlan[] | null>(null);
const reservation = ref<Reservation | null>(null);
const form = reactive({ planId: '', signedOn: todayInAddis(), contractNumber: '', finalPrice: '' as number | '', notes: '' });
const own = ref<PlanStage[]>([{ ...newStage(100), label: 'Down payment' }]);
const parts = ref<ScheduledPart[]>([]);
const error = ref('');
const saving = ref(false);
const canChangeTerms = computed(() => auth.can('sales.change_terms'));

onMounted(async () => {
  try {
    const [all, held] = await Promise.all([api.get<PaymentPlan[]>('/payment-plans'), api.get<Page<Reservation>>(`/reservations${query({ leadId: props.lead.id, status: 'active' })}`)]);
    plans.value = all;
    reservation.value = held.data[0] ?? null;
  } catch (e) {
    error.value = errorText(e);
  }
});

const offered = computed(() => (plans.value ?? []).filter((p) => p.isActive && (!p.siteId || p.siteId === place.value.siteId)));
watch(offered, (list) => {
  if (form.planId !== OWN && !list.some((p) => p.id === form.planId)) form.planId = list.length === 1 ? list[0]!.id : '';
});
const home = computed(() => sites.homes[place.value.siteId]?.find((u) => u.id === place.value.unitId));
// A reserved home keeps the price it had when it was reserved.
const listPrice = computed(() => (reservation.value?.unit?.id === place.value.unitId ? reservation.value.price : null) ?? home.value?.price ?? null);
const price = computed(() => (form.finalPrice === '' ? listPrice.value : Number(form.finalPrice)));
const stages = computed(() => (form.planId === OWN ? own.value : offered.value.find((p) => p.id === form.planId)?.stages ?? []));

// The schedule comes from the API, so what's shown is exactly what will be saved.
let latest = 0;
watch(
  () => JSON.stringify([stages.value, price.value, form.signedOn]),
  () => {
    const run = ++latest;
    if (!price.value || !form.signedOn || !stages.value.length || santim(totalPercent(stages.value)) !== 10_000) return (parts.value = []);
    setTimeout(async () => {
      if (run !== latest) return;
      try {
        const got = await api.post<ScheduledPart[]>('/payment-plans/preview', { stages: stages.value.map(stageBody), price: price.value, signedOn: form.signedOn });
        if (run === latest) parts.value = got;
      } catch {
        // A stage that is still being filled in has no schedule yet.
        if (run === latest) parts.value = [];
      }
    }, 250);
  },
  { immediate: true },
);

async function save() {
  error.value = '';
  saving.value = true;
  try {
    emit(
      'saved',
      await api.post<SaleDetail>('/sales', {
        leadId: props.lead.id,
        unitId: place.value.unitId,
        ...(form.planId === OWN ? { stages: own.value.map(stageBody) } : { paymentPlanId: form.planId }),
        ...dropBlank({ signedOn: form.signedOn, contractNumber: form.contractNumber, notes: form.notes, finalPrice: form.finalPrice }),
      }),
    );
  } catch (e) {
    error.value = errorText(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal :title="`Record the sale to ${props.lead.customer.fullName}`" :wide="form.planId === OWN" @close="emit('close')">
    <div v-if="plans && !plans.some((p) => p.isActive) && !canChangeTerms" class="empty">
      <strong>No payment plan yet</strong>
      <span>Your company needs a payment plan before a sale can be recorded.</span>
    </div>
    <form v-else class="form grid-2" @submit.prevent="save">
      <PlacePicker v-model="place" home-required />
      <label>Contract signed on <input v-model="form.signedOn" type="date" :max="todayInAddis()" required /></label>
      <label>Contract number <input v-model="form.contractNumber" maxlength="80" placeholder="Optional" /></label>
      <label>
        Price (ETB)
        <input v-if="canChangeTerms" v-model="form.finalPrice" type="number" min="1" step="0.01" :placeholder="listPrice?.toLocaleString('en-US') ?? ''" :required="!listPrice" />
        <input v-else :value="money(listPrice)" disabled />
        <small class="muted">{{ reservation?.price && reservation.unit?.id === place.unitId ? 'The price when it was reserved' : 'The list price' }}: {{ money(listPrice) }}</small>
      </label>
      <label class="span-2">
        Payment plan
        <select v-model="form.planId" required>
          <option value="" disabled>Pick a plan</option>
          <option v-for="p in offered" :key="p.id" :value="p.id">{{ p.name }}</option>
          <option v-if="canChangeTerms" :value="OWN">Build one for this buyer</option>
        </select>
        <small v-if="auth.can('payment_plans.manage')"><RouterLink to="/payment-plans">Manage the company's plans</RouterLink></small>
      </label>
      <PlanStages v-if="form.planId === OWN" v-model="own" />
      <div v-if="parts.length" class="next span-2">
        <strong>What {{ props.lead.customer.fullName }} pays</strong>
        <ul class="rows">
          <li v-for="p in parts" :key="p.sequence">
            <span>{{ p.label }}<br /><span class="muted small">{{ p.dueOn ? day(p.dueOn) : p.milestone }}</span></span>
            <span class="count">{{ exactMoney(p.amount) }}</span>
          </li>
        </ul>
      </div>
      <p v-if="reservation && (reservation.paidAmount || reservation.waitingAmount)" class="muted small span-2">
        The {{ exactMoney(reservation.paidAmount + reservation.waitingAmount) }} already brought in for the reservation counts towards the price{{ reservation.waitingAmount ? ' once finance has checked it' : '' }}.
      </p>
      <label class="span-2">Notes <textarea v-model="form.notes" rows="2" placeholder="Optional" /></label>
      <p v-if="error" class="error span-2">{{ error }}</p>
      <div class="actions span-2">
        <button type="button" class="btn" @click="emit('close')">Cancel</button>
        <button class="btn btn-primary" :disabled="saving">Record the sale</button>
      </div>
    </form>
  </AppModal>
</template>
