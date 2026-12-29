<script setup lang="ts">
import { Filter, Plus } from 'lucide-vue-next';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { api, errorText, query } from '@/api/client';
import type { Attention, BoardColumn, Lead, LeadDetail, LeadStage, LeadSummary, Page } from '@/api/types';
import PageNav from '@/components/PageNav.vue';
import LeadBadges from '@/components/tracking/LeadBadges.vue';
import LeadForm from '@/components/tracking/LeadForm.vue';
import StageModal from '@/components/tracking/StageModal.vue';
import { dateTime, money, placeText, shortMoney } from '@/lib/format';
import { ATTENTION, SOURCES, STAGE_ORDER, STAGES } from '@/lib/labels';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';
import { useSitesStore } from '@/stores/sites';

const auth = useAuthStore();
const org = useOrgStore();
const sites = useSitesStore();
const route = useRoute();
const router = useRouter();

const view = ref<'board' | 'list'>(route.query.view === 'list' || route.query.attention ? 'list' : 'board');
const filters = reactive({ q: '', stage: '', attention: ((route.query.attention as string) ?? '') as Attention | '', source: '', siteId: '', ownerUserId: '', sort: '-lastActivityAt', page: 1 });
const board = ref<BoardColumn[] | null>(null);
const list = ref<Page<Lead> | null>(null);
const summary = ref<LeadSummary | null>(null);
const error = ref('');
const notice = ref('');
const adding = ref(false);
const moving = ref<{ lead: Lead; stage: LeadStage } | null>(null);
const seesOthers = computed(() => auth.can('leads.read', 'team'));

const shared = computed(() => ({ q: filters.q, source: filters.source, siteId: filters.siteId, ownerUserId: filters.ownerUserId }));

let latest = 0;
async function load() {
  const run = ++latest;
  error.value = '';
  try {
    const rows = view.value === 'board'
      ? api.get<BoardColumn[]>(`/leads/board${query({ ...shared.value, attention: filters.attention })}`)
      : api.get<Page<Lead>>(`/leads${query({ ...filters, state: filters.stage ? undefined : 'open' })}`);
    const [data, counts] = await Promise.all([rows, api.get<LeadSummary>(`/leads/summary${query(shared.value)}`)]);
    // Typing fast sends several requests; only the last one counts.
    if (run !== latest) return;
    if (Array.isArray(data)) board.value = data;
    else list.value = data;
    summary.value = counts;
  } catch (e) {
    if (run === latest) error.value = errorText(e);
  }
}

let typing: ReturnType<typeof setTimeout>;
watch(() => filters.q, () => {
  clearTimeout(typing);
  typing = setTimeout(() => ((filters.page = 1), load()), 300);
});
watch(() => [filters.stage, filters.attention, filters.source, filters.siteId, filters.ownerUserId, filters.sort, view.value], () => ((filters.page = 1), load()));
onMounted(() => Promise.all([load(), sites.load(), org.load()]).catch((e) => (error.value = errorText(e))));

// The front desk hands most new leads to a salesperson and can't open them afterwards.
function added(lead: LeadDetail) {
  if (lead.canOpen) return router.push(`/leads/${lead.id}`);
  adding.value = false;
  notice.value = `Added a lead for ${lead.customer.fullName}. ${lead.ownerName} has it now.`;
  return load();
}

// ---------- dragging between columns ----------
const dragged = ref<Lead | null>(null);
const over = ref<LeadStage | null>(null);
function drop(stage: LeadStage) {
  over.value = null;
  if (dragged.value && dragged.value.stage !== stage) moving.value = { lead: dragged.value, stage };
  dragged.value = null;
}
function pick(lead: Lead, e: Event) {
  const select = e.target as HTMLSelectElement;
  moving.value = { lead, stage: select.value as LeadStage };
  select.value = '';
}
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Leads</h2>
      <div class="row wrap">
        <button class="chip" :class="{ active: view === 'board' }" @click="view = 'board'">Pipeline</button>
        <button class="chip" :class="{ active: view === 'list' }" @click="view = 'list'">List</button>
        <button v-if="auth.can('leads.create')" class="btn btn-primary" @click="((notice = ''), (adding = true))"><Plus class="icon" /> New lead</button>
      </div>
    </div>

    <div class="chips">
      <button class="chip" :class="{ active: !filters.attention }" @click="filters.attention = ''">All open <span class="muted">{{ summary?.open }}</span></button>
      <button v-for="(label, a) in ATTENTION" :key="a" class="chip" :class="{ active: filters.attention === a }" @click="filters.attention = a">
        {{ label }} <span class="muted">{{ summary?.attention[a] }}</span>
      </button>
    </div>

    <div class="toolbar">
      <input v-model="filters.q" type="search" placeholder="Search name, phone, home or what they want" />
      <select v-model="filters.siteId" aria-label="Site">
        <option value="">All sites</option>
        <option v-for="s in sites.sites" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
      <select v-if="seesOthers" v-model="filters.ownerUserId" aria-label="Salesperson">
        <option value="">Everyone</option>
        <option v-for="p in org.people" :key="p.id" :value="p.id">{{ p.fullName }}</option>
      </select>
      <select v-model="filters.source" aria-label="Source">
        <option value="">Any source</option>
        <option v-for="(label, source) in SOURCES" :key="source" :value="source">{{ label }}</option>
      </select>
      <template v-if="view === 'list'">
        <select v-model="filters.stage" aria-label="Stage">
          <option value="">Open stages</option>
          <option v-for="s in STAGE_ORDER" :key="s" :value="s">{{ STAGES[s] }} ({{ summary?.stages[s] ?? 0 }})</option>
        </select>
        <select v-model="filters.sort" aria-label="Order">
          <option value="-lastActivityAt">Latest activity</option>
          <option value="lastActivityAt">Quiet the longest</option>
          <option value="-createdAt">Newest</option>
          <option value="-budget">Biggest budget</option>
        </select>
      </template>
    </div>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="notice" class="success">{{ notice }}</p>

    <!-- Pipeline -->
    <div v-if="view === 'board'" class="board">
      <section
        v-for="column in board"
        :key="column.stage"
        class="column"
        :class="{ over: over === column.stage }"
        :aria-label="STAGES[column.stage]"
        @dragover.prevent="over = column.stage"
        @dragleave="over = null"
        @drop.prevent="drop(column.stage)"
      >
        <header>
          <strong>{{ STAGES[column.stage] }}</strong> <span class="muted">{{ column.count }}</span>
          <div class="muted small">{{ column.value ? shortMoney(column.value) : '\u00a0' }}</div>
        </header>
        <article v-for="l in column.leads" :key="l.id" class="lead-card" :draggable="auth.can('leads.update')" @dragstart="dragged = l" @dragend="((dragged = null), (over = null))">
          <RouterLink :to="`/leads/${l.id}`"><strong>{{ l.customer.fullName }}</strong></RouterLink>
          <div class="small">{{ placeText(l) || 'No site yet' }}</div>
          <div v-if="l.unit?.price || l.budget" class="small muted">{{ shortMoney(l.unit?.price ?? l.budget!) }}</div>
          <div><LeadBadges :lead="l" /></div>
          <div v-if="l.nextFollowUpAt || l.nextVisitAt" class="small muted">Next: {{ dateTime(l.nextVisitAt ?? l.nextFollowUpAt) }}</div>
          <div class="row">
            <span class="small muted">{{ seesOthers ? l.ownerName : l.customer.phone }}</span>
            <select v-if="auth.can('leads.update')" aria-label="Move to" @change="pick(l, $event)">
              <option value="">Move…</option>
              <option v-for="s in STAGE_ORDER.filter((s) => s !== l.stage)" :key="s" :value="s">{{ STAGES[s] }}</option>
            </select>
          </div>
        </article>
        <p v-if="column.count > column.leads.length" class="small muted">{{ column.count - column.leads.length }} more in the list</p>
        <p v-if="!column.count" class="small muted">None</p>
      </section>
    </div>

    <!-- List -->
    <div v-else class="card flush">
      <div v-if="list && !list.data.length" class="empty">
        <Filter class="icon" />
        <strong>No leads here</strong>
        <span>Leads you add or are given show up in this list.</span>
      </div>
      <table v-else-if="list">
        <thead><tr><th>Customer</th><th>Stage</th><th>Wants</th><th>Next step</th><th>Salesperson</th><th>Last activity</th></tr></thead>
        <tbody>
          <tr v-for="l in list.data" :key="l.id">
            <td><RouterLink :to="`/leads/${l.id}`">{{ l.customer.fullName }}</RouterLink><div class="muted small">{{ l.customer.phone }}</div></td>
            <td><span class="badge" :class="`badge-${l.stage}`">{{ STAGES[l.stage] }}</span> <LeadBadges :lead="l" /></td>
            <td>{{ placeText(l) || '—' }}<div class="muted small">{{ l.unit?.price || l.budget ? money(l.unit?.price ?? l.budget) : '' }}</div></td>
            <td class="nowrap">{{ dateTime(l.nextVisitAt ?? l.nextFollowUpAt) }}</td>
            <td>{{ l.ownerName }}</td>
            <td class="nowrap">{{ dateTime(l.lastActivityAt) }}</td>
          </tr>
        </tbody>
      </table>
      <PageNav v-if="list" v-bind="list.meta" @go="(p) => ((filters.page = p), load())" />
    </div>

    <LeadForm v-if="adding" @close="adding = false" @saved="added" />
    <StageModal v-if="moving" v-bind="moving" @close="moving = null" @saved="((moving = null), load())" />
  </div>
</template>
