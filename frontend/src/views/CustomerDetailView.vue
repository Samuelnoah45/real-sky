<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { CustomerOverview, Page, Sale } from '@/api/types';
import AppModal from '@/components/AppModal.vue';
import PaidBar from '@/components/sales/PaidBar.vue';
import FollowUpForm from '@/components/tracking/FollowUpForm.vue';
import FollowUpList from '@/components/tracking/FollowUpList.vue';
import HistoryList from '@/components/tracking/HistoryList.vue';
import LeadBadges from '@/components/tracking/LeadBadges.vue';
import LeadForm from '@/components/tracking/LeadForm.vue';
import PersonSelect from '@/components/tracking/PersonSelect.vue';
import VisitForm from '@/components/tracking/VisitForm.vue';
import VisitList from '@/components/tracking/VisitList.vue';
import { day, exactMoney, nullIfBlank, placeText } from '@/lib/format';
import { SALE_STATUSES, STAGES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';

const props = defineProps<{ id: string }>();
const auth = useAuthStore();
const router = useRouter();
const data = ref<CustomerOverview | null>(null);
const sales = ref<Sale[]>([]);
const customer = computed(() => data.value?.customer);
const error = ref('');
const version = ref(0);
const dialog = ref<'edit' | 'assign' | 'lead' | 'follow-up' | 'visit' | null>(null);

async function load() {
  error.value = '';
  try {
    const [overview, bought] = await Promise.all([api.get<CustomerOverview>(`/customers/${props.id}/overview`), auth.can('sales.read') ? api.get<Page<Sale>>(`/sales${query({ customerId: props.id })}`) : null]);
    data.value = overview;
    sales.value = bought?.data ?? [];
    version.value++;
  } catch (e) {
    error.value = errorText(e);
  }
}
watch(() => props.id, load, { immediate: true });
function changed() {
  dialog.value = null;
  return load();
}

const form = reactive({ fullName: '', phone: '', email: '', type: 'buyer', notes: '' });
function edit() {
  const c = customer.value!;
  Object.assign(form, { fullName: c.fullName, phone: c.phone ?? '', email: c.email ?? '', type: c.type, notes: c.notes ?? '' });
  dialog.value = 'edit';
}
const newOwner = ref('');
async function run(action: () => Promise<unknown>, after: () => unknown = changed) {
  error.value = '';
  try {
    await action();
  } catch (e) {
    error.value = errorText(e);
    return;
  }
  await after();
}
const save = () => run(() => api.patch(`/customers/${props.id}`, nullIfBlank(form)));
// Giving a customer away can take them out of your own view.
const assign = () => run(() => api.post(`/customers/${props.id}/assign`, { userId: newOwner.value }), async () => {
  await changed();
  if (error.value) router.push('/customers');
});
</script>

<template>
  <div>
    <p><RouterLink to="/customers">← All customers</RouterLink></p>
    <p v-if="error && !dialog" class="error">{{ error }}</p>
    <template v-if="data && customer">
      <div class="page-header">
        <div>
          <h2>{{ customer.fullName }}</h2>
          <p class="muted">
            <a v-if="customer.phone" :href="`tel:${customer.phone}`">{{ customer.phone }}</a>
            <template v-if="customer.email"> · {{ customer.email }}</template>
            · {{ customer.type }} · with {{ customer.ownerName ?? 'no one' }} · since {{ day(customer.createdAt) }}
          </p>
        </div>
        <div class="row wrap">
          <button v-if="auth.can('customers.update')" class="btn" @click="edit">Edit</button>
          <button v-if="auth.can('customers.assign')" class="btn" @click="dialog = 'assign'">Give to someone else</button>
          <button v-if="auth.can('leads.create')" class="btn btn-primary" @click="dialog = 'lead'">New lead</button>
        </div>
      </div>

      <p v-if="customer.notes">{{ customer.notes }}</p>

      <div class="columns">
        <div class="stack">
          <div v-if="sales.length" class="card">
            <h3>Homes bought</h3>
            <ul class="items">
              <li v-for="s in sales" :key="s.id" :class="{ closed: s.status === 'cancelled' }">
                <div>
                  <RouterLink :to="`/sales/${s.id}`"><strong>{{ placeText(s) }}</strong></RouterLink>
                  <span class="badge" :class="`badge-${s.status}`">{{ SALE_STATUSES[s.status] }}</span>
                  <span v-if="s.overdueAmount" class="badge badge-overdue">Overdue</span>
                  <p class="muted small">
                    {{ exactMoney(s.paidAmount) }} of {{ exactMoney(s.finalPrice) }} paid
                    <template v-if="s.waitingAmount"> · {{ exactMoney(s.waitingAmount) }} with finance</template>
                    <template v-if="s.nextDueOn"> · next {{ exactMoney(s.nextDueAmount) }} by {{ day(s.nextDueOn) }}</template>
                  </p>
                  <PaidBar :price="s.finalPrice" :paid="s.paidAmount" :waiting="s.waitingAmount" />
                </div>
              </li>
            </ul>
          </div>
          <div class="card">
            <h3>Leads</h3>
            <p v-if="!data.leads.length" class="muted">No leads yet.</p>
            <ul class="items">
              <li v-for="l in data.leads" :key="l.id" :class="{ closed: l.closedAt }">
                <div>
                  <RouterLink :to="`/leads/${l.id}`"><strong>{{ placeText(l) || 'No site yet' }}</strong></RouterLink>
                  <span class="badge" :class="`badge-${l.stage}`">{{ STAGES[l.stage] }}</span>
                  <LeadBadges :lead="l" />
                  <div class="muted small">{{ l.ownerName }} · added {{ day(l.createdAt) }}</div>
                </div>
              </li>
            </ul>
          </div>
          <div class="card">
            <h3>History</h3>
            <HistoryList :path="`/customers/${id}/timeline`" :version="version" />
          </div>
        </div>
        <div class="stack">
          <div class="card">
            <div class="page-header">
              <h3>Follow-ups</h3>
              <button v-if="auth.can('follow_ups.manage')" class="btn" @click="dialog = 'follow-up'">Plan one</button>
            </div>
            <p v-if="!data.followUps.length" class="muted">Nothing planned.</p>
            <FollowUpList :items="data.followUps" @changed="changed" />
          </div>
          <div class="card">
            <div class="page-header">
              <h3>Visits</h3>
              <button v-if="auth.can('visits.manage')" class="btn" @click="dialog = 'visit'">Book one</button>
            </div>
            <p v-if="!data.visits.length" class="muted">No visits yet.</p>
            <VisitList :items="data.visits" @changed="changed" />
          </div>
        </div>
      </div>

      <LeadForm v-if="dialog === 'lead'" :customer="customer" @close="dialog = null" @saved="(l) => (l.canOpen ? router.push(`/leads/${l.id}`) : changed())" />
      <FollowUpForm v-if="dialog === 'follow-up'" :customer-id="id" @close="dialog = null" @saved="changed" />
      <VisitForm v-if="dialog === 'visit'" :customer-id="id" @close="dialog = null" @saved="changed" />
      <AppModal v-if="dialog === 'edit'" title="Edit customer" @close="dialog = null">
        <form class="form grid-2" @submit.prevent="save">
          <label>Name <input v-model="form.fullName" required /></label>
          <label>Phone <input v-model="form.phone" type="tel" /></label>
          <label>Email <input v-model="form.email" type="email" /></label>
          <label>Type <select v-model="form.type"><option value="buyer">Buyer</option><option value="seller">Seller</option></select></label>
          <label class="span-2">Notes <textarea v-model="form.notes" rows="3" /></label>
          <p v-if="error" class="error span-2">{{ error }}</p>
          <div class="actions span-2"><button class="btn btn-primary">Save</button></div>
        </form>
      </AppModal>
      <AppModal v-if="dialog === 'assign'" :title="`Give ${customer.fullName} to someone else`" @close="dialog = null">
        <form class="form" @submit.prevent="assign">
          <label>New salesperson <PersonSelect v-model="newOwner" required /></label>
          <p class="muted small">Open leads, follow-ups and booked visits go along.</p>
          <p v-if="error" class="error">{{ error }}</p>
          <div class="actions"><button class="btn btn-primary">Give</button></div>
        </form>
      </AppModal>
    </template>
  </div>
</template>
