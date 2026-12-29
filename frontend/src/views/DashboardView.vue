<script setup lang="ts">
import { Contact, Filter, HandCoins, House, Receipt } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { FollowUp, LeadSummary, Page, PaymentSummary, PropertyStatus, SalesSummary, Visit } from '@/api/types';
import FollowUpList from '@/components/tracking/FollowUpList.vue';
import VisitList from '@/components/tracking/VisitList.vue';
import { shortMoney } from '@/lib/format';
import { ATTENTION } from '@/lib/labels';
import { useCustomersStore, usePropertiesStore } from '@/stores';
import { useAuthStore } from '@/stores/auth';

const properties = usePropertiesStore();
const customers = useCustomersStore();
const auth = useAuthStore();
const leads = ref<LeadSummary | null>(null);
const followUps = ref<FollowUp[]>([]);
const visits = ref<Visit[]>([]);
const sales = ref<SalesSummary | null>(null);
const payments = ref<PaymentSummary | null>(null);
const error = ref('');
// Finance has receipts to check; everyone else has the ones sent back to them.
const checks = auth.can('payments.confirm');

const can = {
  properties: auth.can('properties.read'),
  customers: auth.can('customers.read'),
  leads: auth.can('leads.read'),
  followUps: auth.can('follow_ups.read'),
  visits: auth.can('visits.read'),
};

// Counts cover only the records each person is allowed to see. Follow-ups and visits are
// the signed-in person's own day.
async function load() {
  const mine = `ownerUserId=${auth.me?.id}&pageSize=10`;
  const jobs: Promise<unknown>[] = [];
  if (can.leads) jobs.push(api.get<LeadSummary>('/leads/summary').then((r) => (leads.value = r)));
  if (can.followUps) {
    jobs.push(
      Promise.all(['overdue', 'today'].map((view) => api.get<Page<FollowUp>>(`/follow-ups?view=${view}&${mine}`))).then((pages) => {
        // Something due earlier today is in both lists.
        const all = pages.flatMap((p) => p.data);
        followUps.value = all.filter((f, i) => all.findIndex((x) => x.id === f.id) === i);
      }),
    );
  }
  if (can.visits) jobs.push(api.get<Page<Visit>>(`/visits?view=today&${mine}`).then((r) => (visits.value = r.data)));
  if (auth.can('sales.read')) jobs.push(api.get<SalesSummary>('/sales/summary').then((r) => (sales.value = r)));
  if (auth.can('payments.read')) jobs.push(api.get<PaymentSummary>('/payments/summary').then((r) => (payments.value = r)));
  if (can.properties) jobs.push(properties.fetchAll());
  if (can.customers) jobs.push(customers.fetchAll());
  try {
    await Promise.all(jobs);
  } catch (e) {
    error.value = errorText(e);
  }
}
onMounted(load);

const firstName = computed(() => auth.me?.fullName.split(/\s+/)[0] ?? '');
const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

const STATUSES: PropertyStatus[] = ['available', 'reserved', 'sold'];
const byStatus = computed(() =>
  STATUSES.map((status) => ({ status, count: properties.items.filter((p) => p.status === status).length })),
);
const available = computed(() => byStatus.value[0]!.count);
const buyers = computed(() => customers.items.filter((c) => c.type === 'buyer').length);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Welcome back, {{ firstName }}</h2>
        <p class="muted">{{ today }} · {{ auth.me?.company.name }}</p>
      </div>
    </div>
    <p v-if="error" class="error">{{ error }}</p>

    <div class="stats">
      <RouterLink v-if="leads" to="/leads" class="card stat">
        <div class="stat-top">Open leads <Filter class="icon" /></div>
        <div class="stat-value">{{ leads.open.toLocaleString() }}</div>
        <div class="stat-note">{{ leads.stages.reserved.toLocaleString() }} reserved</div>
      </RouterLink>
      <RouterLink v-if="can.customers" to="/customers" class="card stat">
        <div class="stat-top">Customers <Contact class="icon" /></div>
        <div class="stat-value">{{ customers.items.length.toLocaleString() }}</div>
        <div class="stat-note">{{ buyers.toLocaleString() }} {{ buyers === 1 ? 'buyer' : 'buyers' }}</div>
      </RouterLink>
      <RouterLink v-if="payments" :to="`/payments?view=${checks ? 'pending_confirmation' : 'rejected'}`" class="card stat">
        <div class="stat-top">{{ checks ? 'Receipts to check' : 'Receipts sent back' }} <Receipt class="icon" /></div>
        <div class="stat-value">{{ (checks ? payments.waiting : payments.sentBack).count.toLocaleString() }}</div>
        <div class="stat-note">{{ shortMoney((checks ? payments.waiting : payments.sentBack).amount) }}</div>
      </RouterLink>
      <RouterLink v-if="sales" to="/payments?view=overdue" class="card stat">
        <div class="stat-top">Overdue payments <HandCoins class="icon" /></div>
        <div class="stat-value">{{ shortMoney(sales.overdue) }}</div>
        <div class="stat-note">{{ shortMoney(sales.dueSoon) }} due in 30 days</div>
      </RouterLink>
      <RouterLink v-if="can.properties" to="/properties" class="card stat">
        <div class="stat-top">Properties <House class="icon" /></div>
        <div class="stat-value">{{ properties.items.length.toLocaleString() }}</div>
        <div class="stat-note">{{ available.toLocaleString() }} available</div>
      </RouterLink>
    </div>

    <div class="panels">
      <div v-if="can.followUps" class="card">
        <div class="panel-head">
          <h3>Your follow-ups today</h3>
          <RouterLink to="/follow-ups">View all</RouterLink>
        </div>
        <p v-if="!followUps.length" class="muted">Nothing due.</p>
        <FollowUpList :items="followUps" show-customer @changed="load" />
      </div>

      <div v-if="can.visits" class="card">
        <div class="panel-head">
          <h3>Your visits today</h3>
          <RouterLink to="/visits">View all</RouterLink>
        </div>
        <p v-if="!visits.length" class="muted">No visits today.</p>
        <VisitList :items="visits" show-customer @changed="load" />
      </div>

      <div v-if="leads" class="card">
        <div class="panel-head">
          <h3>Leads that need attention</h3>
          <RouterLink to="/leads">View all</RouterLink>
        </div>
        <ul class="rows">
          <li v-for="(label, a) in ATTENTION" :key="a">
            <RouterLink :to="`/leads?attention=${a}`">{{ label }}</RouterLink>
            <span class="count">{{ leads.attention[a].toLocaleString() }}</span>
          </li>
        </ul>
      </div>

      <div v-if="can.properties" class="card">
        <div class="panel-head">
          <h3>Properties by status</h3>
          <RouterLink to="/properties">View all</RouterLink>
        </div>
        <ul class="rows">
          <li v-for="s in byStatus" :key="s.status">
            <span class="badge" :class="`badge-${s.status}`">{{ s.status }}</span>
            <span class="count">{{ s.count.toLocaleString() }}</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
