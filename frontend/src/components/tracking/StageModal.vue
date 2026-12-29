<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { Lead, LeadStage, Page, Sale } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dropBlank } from '@/lib/format';
import SaleForm from '@/components/sales/SaleForm.vue';
import { HOME_STAGES, LOST_REASONS, SALE_STAGES, STAGES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import PlacePicker from './PlacePicker.vue';

// Moves a lead to a stage, asking only for what that stage needs. A signed contract is
// recorded as a sale, and the sale moves the lead from then on.
const props = defineProps<{ lead: Lead; stage: LeadStage }>();
const emit = defineEmits<{ close: []; saved: [lead: Lead] }>();
const place = ref({ siteId: props.lead.siteId ?? '', buildingId: props.lead.buildingId ?? '', unitId: props.lead.unitId ?? '' });
const form = reactive({ lostReason: '', note: '' });
const error = ref('');
const router = useRouter();
const auth = useAuthStore();
// The signed sale of a lead that is past Reserved. Until it's known, nothing is asked.
const sale = ref<Sale | null>(null);
const ready = ref(!SALE_STAGES.includes(props.lead.stage) || !auth.can('sales.read'));
const signing = computed(() => SALE_STAGES.includes(props.stage));
onMounted(async () => {
  if (ready.value) return;
  try {
    const { data } = await api.get<Page<Sale>>(`/sales${query({ leadId: props.lead.id })}`);
    sale.value = data.find((s) => s.status !== 'cancelled') ?? null;
  } catch (e) {
    error.value = errorText(e);
  }
  ready.value = true;
});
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
  <SaleForm v-if="ready && !sale && signing && auth.can('sales.create')" :lead="props.lead" @close="emit('close')" @saved="(s) => router.push(`/sales/${s.id}`)" />
  <AppModal v-else :title="`${props.lead.customer.fullName}: ${STAGES[props.lead.stage]} → ${STAGES[props.stage]}`" @close="emit('close')">
    <p v-if="!ready" class="muted">One moment…</p>
    <template v-else-if="sale || signing">
      <p v-if="sale">{{ props.lead.customer.fullName }} has signed for {{ sale.unit?.code }}. Payments move this lead by themselves; hand the home over or cancel on the sale's page.</p>
      <p v-else>Ask someone who can record sales to add the signed contract. The lead then moves by itself.</p>
      <div class="actions">
        <button type="button" class="btn" @click="emit('close')">Close</button>
        <RouterLink v-if="sale" :to="`/sales/${sale.id}`" class="btn btn-primary">Open the sale</RouterLink>
      </div>
    </template>
    <form v-else class="form" @submit.prevent="save">
      <PlacePicker v-if="needsHome" v-model="place" home-required />
      <p v-if="props.stage === 'reserved'" class="muted small">The home shows as reserved for everyone, for as long as your company holds homes.</p>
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
