<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { api, errorText, query } from '@/api/client';
import type { LeadReport, LeadSource } from '@/api/types';
import { shortMoney } from '@/lib/format';
import { LOST_REASONS, SOURCES, STAGES } from '@/lib/labels';
import { useOrgStore } from '@/stores/org';
import { useSitesStore } from '@/stores/sites';

const org = useOrgStore();
const sites = useSitesStore();
const PERIODS = [
  { value: 30, label: 'Last 30 days' },
  { value: 90, label: 'Last 90 days' },
  { value: 365, label: 'Last year' },
  { value: 0, label: 'All time' },
];
const filters = reactive({ days: 90, siteId: '', branchId: '', teamId: '' });
const report = ref<LeadReport | null>(null);
const error = ref('');

async function load() {
  error.value = '';
  const { days, ...rest } = filters;
  try {
    report.value = await api.get<LeadReport>(`/reports/leads${query({ ...rest, from: days ? new Date(Date.now() - days * 86_400_000).toISOString() : '' })}`);
  } catch (e) {
    error.value = errorText(e);
  }
}
watch(filters, load);
onMounted(() => Promise.all([load(), org.load(), sites.load()]).catch((e) => (error.value = errorText(e))));

const most = computed(() => Math.max(1, report.value?.funnel[0]?.count ?? 0));
const rate = (n: number | null) => (n === null ? '—' : `${n}%`);
const hours = (n: number | null) => (n === null ? '—' : n < 48 ? `${n} h` : `${Math.round(n / 24)} days`);
</script>

<template>
  <div>
    <div class="page-header"><h2>Lead report</h2></div>
    <div class="toolbar">
      <select v-model="filters.days" aria-label="Leads added in">
        <option v-for="p in PERIODS" :key="p.value" :value="p.value">{{ p.label }}</option>
      </select>
      <select v-model="filters.siteId" aria-label="Site">
        <option value="">All sites</option>
        <option v-for="s in sites.sites" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
      <select v-if="org.branches.length > 1" v-model="filters.branchId" aria-label="Branch">
        <option value="">All branches</option>
        <option v-for="b in org.branches" :key="b.id" :value="b.id">{{ b.name }}</option>
      </select>
      <select v-if="org.teams.length > 1" v-model="filters.teamId" aria-label="Team">
        <option value="">All teams</option>
        <option v-for="t in org.teams" :key="t.id" :value="t.id">{{ t.name }}</option>
      </select>
    </div>
    <p v-if="error" class="error">{{ error }}</p>
    <div v-if="report" class="stack">
      <div class="stats">
        <div class="card"><div class="muted">Leads added</div><div class="stat-value">{{ report.total.leads }}</div></div>
        <div class="card"><div class="muted">Contracts signed</div><div class="stat-value">{{ report.total.won }}</div><div class="stat-note">{{ shortMoney(report.total.value) }}</div></div>
        <div class="card"><div class="muted">Won, of those decided</div><div class="stat-value">{{ rate(report.total.winRate) }}</div></div>
        <div class="card"><div class="muted">Time to first contact</div><div class="stat-value">{{ hours(report.total.hoursToContact) }}</div><div class="stat-note">Half are faster</div></div>
      </div>

      <div class="card">
        <h3>How far leads get</h3>
        <div v-for="f in report.funnel" :key="f.stage" class="bar-row">
          <span>{{ STAGES[f.stage] }}</span>
          <span class="bar"><span :style="{ width: `${(f.count / most) * 100}%` }" /></span>
          <strong>{{ f.count }}</strong>
        </div>
      </div>

      <div class="card">
        <h3>Salespeople</h3>
        <table>
          <thead><tr><th>Name</th><th class="num">Brought in</th><th class="num">Working on</th><th class="num">Visited</th><th class="num">Won</th><th class="num">Lost</th><th class="num">Win rate</th><th class="num">Overdue follow-ups</th></tr></thead>
          <tbody>
            <tr v-for="p in report.byPerson" :key="p.key ?? ''">
              <td>{{ p.name }}</td><td class="num">{{ p.broughtIn }}<span v-if="p.broughtInWon" class="muted small"> ({{ p.broughtInWon }} won)</span></td><td class="num">{{ p.leads }}</td><td class="num">{{ p.visited }}</td><td class="num">{{ p.won }}</td><td class="num">{{ p.lost }}</td><td class="num">{{ rate(p.winRate) }}</td>
              <td class="num">{{ p.overdueFollowUps }}</td>
            </tr>
          </tbody>
        </table>
        <p class="muted small">"Brought in" counts customers a salesperson found. It stays with them when the lead is handed to someone else.</p>
      </div>

      <div class="columns even">
        <div class="card">
          <h3>Sites</h3>
          <table>
            <thead><tr><th>Site</th><th class="num">Leads</th><th class="num">Visited</th><th class="num">Won</th><th class="num">Win rate</th></tr></thead>
            <tbody><tr v-for="s in report.bySite" :key="s.key ?? 'none'"><td>{{ s.name ?? 'No site yet' }}</td><td class="num">{{ s.leads }}</td><td class="num">{{ s.visited }}</td><td class="num">{{ s.won }}</td><td class="num">{{ rate(s.winRate) }}</td></tr></tbody>
          </table>
        </div>
        <div class="card">
          <h3>Where they came from</h3>
          <table>
            <thead><tr><th>Source</th><th class="num">Leads</th><th class="num">Visited</th><th class="num">Won</th><th class="num">Win rate</th></tr></thead>
            <tbody><tr v-for="s in report.bySource" :key="s.key ?? ''"><td>{{ SOURCES[s.key as LeadSource] }}</td><td class="num">{{ s.leads }}</td><td class="num">{{ s.visited }}</td><td class="num">{{ s.won }}</td><td class="num">{{ rate(s.winRate) }}</td></tr></tbody>
          </table>
        </div>
      </div>

      <div v-if="report.lostReasons.length" class="card">
        <h3>Why leads were lost</h3>
        <div v-for="r in report.lostReasons" :key="r.reason" class="bar-row">
          <span>{{ LOST_REASONS[r.reason] }}</span>
          <span class="bar"><span :style="{ width: `${(r.n / report.lostReasons[0].n) * 100}%` }" /></span>
          <strong>{{ r.n }}</strong>
        </div>
      </div>
    </div>
  </div>
</template>
