<script setup lang="ts">
import { Building2, CircleDollarSign, Contact, Filter, HandCoins, Receipt } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { api, errorText } from '@/api/client';
import type { BoardColumn, FollowUp, LeadReport, LeadSummary, Page, PaymentSummary, PropertyStatus, SalesSummary, UnitStatus, Visit } from '@/api/types';
import BarList from '@/components/charts/BarList.vue';
import SplitBar from '@/components/charts/SplitBar.vue';
import FollowUpList from '@/components/tracking/FollowUpList.vue';
import VisitList from '@/components/tracking/VisitList.vue';
import { shortMoney } from '@/lib/format';
import { ATTENTION, SOURCES, STAGE_ORDER, STAGES, UNIT_STATUSES } from '@/lib/labels';
import { useCustomersStore, usePropertiesStore } from '@/stores';
import { useAuthStore } from '@/stores/auth';
import { useSitesStore } from '@/stores/sites';

const properties = usePropertiesStore();
const customers = useCustomersStore();
const sitesStore = useSitesStore();
const auth = useAuthStore();
const leads = ref<LeadSummary | null>(null);
const board = ref<BoardColumn[]>([]);
const report = ref<LeadReport | null>(null);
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
  sites: auth.can('sites.read'),
  followUps: auth.can('follow_ups.read'),
  visits: auth.can('visits.read'),
};

// Counts cover only the records each person is allowed to see. Follow-ups and visits are
// the signed-in person's own day.
async function load() {
  const mine = `ownerUserId=${auth.me?.id}&pageSize=10`;
  const jobs: Promise<unknown>[] = [];
  if (can.leads) {
    jobs.push(api.get<LeadSummary>('/leads/summary').then((r) => (leads.value = r)));
    jobs.push(api.get<BoardColumn[]>('/leads/board').then((r) => (board.value = r)));
    jobs.push(api.get<LeadReport>('/reports/leads').then((r) => (report.value = r)));
  }
  if (can.sites) jobs.push(sitesStore.load());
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
const buyers = computed(() => customers.items.filter((c) => c.type === 'buyer').length);

// Where every lead stands now, in pipeline order. Lost leads are given as a figure beside it.
const pipeline = computed(() =>
  STAGE_ORDER.filter((s) => s !== 'lost').map((s) => ({ key: s, label: STAGES[s], value: leads.value?.stages[s] ?? 0 })),
);
// What the open leads are worth: the price of the home each one holds, or its budget.
const pipelineValue = computed(() => board.value.reduce((sum, c) => sum + c.value, 0));
const sources = computed(() => (report.value?.bySource ?? []).map((r) => ({ key: r.key ?? 'none', label: r.key ? SOURCES[r.key as keyof typeof SOURCES] : 'Not set', value: r.leads })));

// Homes at each site. The order keeps taken homes on the left and free ones on the right.
const HOME_PARTS: UnitStatus[] = ['reserved', 'sold', 'available', 'blocked'];
const sites = computed(() =>
  sitesStore.sites
    .filter((s) => s.isActive)
    .map((s) => ({
      id: s.id,
      name: s.name,
      total: HOME_PARTS.reduce((n, k) => n + s.units[k], 0),
      parts: HOME_PARTS.map((k) => ({ key: k, label: UNIT_STATUSES[k], value: s.units[k] })),
    }))
    .filter((s) => s.total > 0),
);
const homes = computed(() => ({
  total: sites.value.reduce((n, s) => n + s.total, 0),
  available: sites.value.reduce((n, s) => n + s.parts.find((p) => p.key === 'available')!.value, 0),
}));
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
      <RouterLink v-if="leads" to="/leads" class="card stat">
        <div class="stat-top">Pipeline value <CircleDollarSign class="icon" /></div>
        <div class="stat-value">{{ shortMoney(pipelineValue) }}</div>
        <div class="stat-note">across open leads</div>
      </RouterLink>
      <RouterLink v-if="can.sites" to="/sites" class="card stat">
        <div class="stat-top">Homes available <Building2 class="icon" /></div>
        <div class="stat-value">{{ homes.available.toLocaleString() }}</div>
        <div class="stat-note">of {{ homes.total.toLocaleString() }} at {{ sites.length }} {{ sites.length === 1 ? 'site' : 'sites' }}</div>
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
    </div>

    <div v-if="leads || sites.length" class="panels wide">
      <div v-if="leads" class="card chart-card">
        <div class="panel-head">
          <h3>Leads by stage</h3>
          <RouterLink to="/leads">View all</RouterLink>
        </div>
        <p class="chart-note">
          Where each lead stands now. {{ leads.stages.lost.toLocaleString() }} lost<template v-if="report && report.total.winRate !== null">, {{ report.total.winRate }}% of finished leads won</template>.
        </p>
        <BarList :items="pipeline" unit="leads" />
      </div>

      <div v-if="sites.length" class="card chart-card">
        <div class="panel-head">
          <h3>Homes by site</h3>
          <RouterLink to="/sites">View all</RouterLink>
        </div>
        <ul class="chart-legend">
          <li v-for="k in HOME_PARTS" :key="k"><span class="seg" :class="`seg-${k}`"></span>{{ UNIT_STATUSES[k] }}</li>
        </ul>
        <ul class="site-rows">
          <li v-for="s in sites" :key="s.id">
            <div class="site-row-head">
              <RouterLink :to="`/sites/${s.id}`">{{ s.name }}</RouterLink>
              <span class="muted small">{{ s.total.toLocaleString() }} homes</span>
            </div>
            <SplitBar :parts="s.parts" unit="homes" />
            <div class="site-row-figures">
              {{ s.parts.filter((p) => p.value).map((p) => `${p.value.toLocaleString()} ${p.label.toLowerCase()}`).join(' · ') }}
            </div>
          </li>
        </ul>
      </div>

      <div v-if="sources.length" class="card chart-card">
        <div class="panel-head">
          <h3>Where leads come from</h3>
          <RouterLink to="/reports/leads">Lead report</RouterLink>
        </div>
        <p class="chart-note">All leads so far, by how the customer found you.</p>
        <BarList :items="sources" unit="leads" share />
      </div>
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
