<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { api, ApiError, errorText } from '@/api/client';
import type { Customer, Lead, LeadDetail } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import { dropBlank, nullIfBlank, numberOrNull } from '@/lib/format';
import { PRIORITIES, SOURCES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import NextFollowUp from './NextFollowUp.vue';
import { newNext, nextBody } from './next';
import PersonSelect from './PersonSelect.vue';
import PlacePicker from './PlacePicker.vue';

// Adds a lead (for a new customer or the one given), or edits one.
const props = defineProps<{ lead?: Lead; customer?: Pick<Customer, 'id' | 'fullName'> }>();
const emit = defineEmits<{ close: []; saved: [lead: LeadDetail] }>();
const auth = useAuthStore();
const error = ref('');
const existingLead = ref('');
const saving = ref(false);

const customer = reactive({ fullName: '', phone: '', email: '' });
const place = ref({ siteId: props.lead?.siteId ?? '', buildingId: props.lead?.buildingId ?? '', unitId: props.lead?.unitId ?? '' });
const form = reactive({
  source: props.lead?.source ?? 'field',
  priority: props.lead?.priority ?? 'warm',
  budget: props.lead?.budget ?? '',
  bedrooms: props.lead?.bedrooms ?? '',
  preferredArea: props.lead?.preferredArea ?? '',
  requirements: props.lead?.requirements ?? '',
  referredBy: props.lead?.referredBy ?? '',
  expectedCloseOn: props.lead?.expectedCloseOn ?? '',
});
const ownerUserId = ref('');
const broughtInById = ref(props.lead?.broughtInById ?? '');
const next = ref(newNext(true));
const canAssign = computed(() => auth.can('leads.assign'));
const title = computed(() => (props.lead ? `Edit ${props.lead.customer.fullName}'s lead` : props.customer ? `New lead for ${props.customer.fullName}` : 'New lead'));

async function save() {
  saving.value = true;
  error.value = '';
  existingLead.value = '';
  const fields = { ...form, budget: numberOrNull(form.budget), bedrooms: numberOrNull(form.bedrooms) };
  try {
    let saved: LeadDetail;
    if (props.lead) {
      const changedBy = canAssign.value && broughtInById.value !== (props.lead.broughtInById ?? '') ? { broughtInById: broughtInById.value || null } : {};
      saved = await api.patch<LeadDetail>(`/leads/${props.lead.id}`, { ...nullIfBlank(fields), ...nullIfBlank(place.value), ...changedBy });
    } else {
      saved = await api.post<LeadDetail>('/leads', {
        ...dropBlank(fields),
        ...dropBlank(place.value),
        ...(props.customer ? { customerId: props.customer.id } : { customer: dropBlank(customer) }),
        ...dropBlank({ ownerUserId: ownerUserId.value }),
        nextFollowUp: nextBody(next.value),
      });
    }
    emit('saved', saved);
  } catch (e) {
    error.value = errorText(e);
    if (e instanceof ApiError && e.code === 'LEAD_ALREADY_OPEN') existingLead.value = (e.details as { leadId: string }).leadId;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal :title="title" @close="emit('close')">
    <form class="form grid-2" @submit.prevent="save">
      <template v-if="!props.lead && !props.customer">
        <label>Customer's name <input v-model="customer.fullName" required maxlength="120" /></label>
        <label>Phone <input v-model="customer.phone" type="tel" placeholder="0911 234 567" required /></label>
        <label class="span-2">Email <input v-model="customer.email" type="email" placeholder="Optional" /></label>
      </template>
      <PlacePicker v-model="place" />
      <label>
        How they came to us
        <select v-model="form.source">
          <option v-for="(label, source) in SOURCES" :key="source" :value="source">{{ label }}</option>
        </select>
      </label>
      <label v-if="form.source === 'referral'">Referred by <input v-model="form.referredBy" /></label>
      <label>
        Interest
        <select v-model="form.priority">
          <option v-for="(label, priority) in PRIORITIES" :key="priority" :value="priority">{{ label }}</option>
        </select>
      </label>
      <label>Budget (ETB) <input v-model="form.budget" type="number" min="0" step="any" /></label>
      <label>Bedrooms <input v-model="form.bedrooms" type="number" min="0" max="20" /></label>
      <label>Area they like <input v-model="form.preferredArea" /></label>
      <label v-if="props.lead">Expected to sign on <input v-model="form.expectedCloseOn" type="date" /></label>
      <label class="span-2">What they are looking for <textarea v-model="form.requirements" rows="2" /></label>
      <label v-if="!props.lead && canAssign" class="span-2">
        Salesperson
        <PersonSelect v-model="ownerUserId" :site-id="place.siteId" empty="Me" />
      </label>
      <label v-if="props.lead && canAssign" class="span-2">
        Brought in by
        <PersonSelect v-model="broughtInById" empty="No one, they came to the company" />
      </label>
      <NextFollowUp v-if="!props.lead" v-model="next" />
      <p v-if="error" class="error span-2">
        {{ error }}
        <RouterLink v-if="existingLead" :to="`/leads/${existingLead}`" @click="emit('close')">Open that lead</RouterLink>
      </p>
      <div class="actions span-2">
        <button type="button" class="btn" @click="emit('close')">Cancel</button>
        <button class="btn btn-primary" :disabled="saving">{{ props.lead ? 'Save' : 'Add lead' }}</button>
      </div>
    </form>
  </AppModal>
</template>
