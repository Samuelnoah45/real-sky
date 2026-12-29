<script setup lang="ts">
import { CalendarCheck } from 'lucide-vue-next';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { api, errorText, query } from '@/api/client';
import type { Page, Visit } from '@/api/types';
import PageNav from '@/components/PageNav.vue';
import VisitList from '@/components/tracking/VisitList.vue';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';
import { useSitesStore } from '@/stores/sites';

const auth = useAuthStore();
const org = useOrgStore();
const sites = useSitesStore();
type Summary = { today: number; upcoming: number; unreported: number };
const summary = ref<Summary | null>(null);
const result = ref<Page<Visit> | null>(null);
const error = ref('');
const seesOthers = computed(() => auth.can('visits.read', 'team'));
const filters = reactive({ view: 'upcoming', ownerUserId: '', siteId: '', q: '', page: 1 });
const VIEWS = computed(() => [
  { value: 'today', label: 'Today', count: summary.value?.today },
  { value: 'upcoming', label: 'Coming up', count: summary.value?.upcoming },
  { value: 'unreported', label: 'Needs a result', count: summary.value?.unreported },
  { value: 'past', label: 'History', count: undefined },
]);

async function load() {
  error.value = '';
  try {
    [result.value, summary.value] = await Promise.all([
      api.get<Page<Visit>>(`/visits${query({ ...filters, pageSize: 50 })}`),
      api.get<Summary>(`/visits/summary${query({ ownerUserId: filters.ownerUserId })}`),
    ]);
  } catch (e) {
    error.value = errorText(e);
  }
}
let typing: ReturnType<typeof setTimeout>;
watch(() => filters.q, () => {
  clearTimeout(typing);
  typing = setTimeout(() => ((filters.page = 1), load()), 300);
});
watch(() => [filters.view, filters.ownerUserId, filters.siteId], () => ((filters.page = 1), load()));
onMounted(() => Promise.all([load(), sites.load(), seesOthers.value ? org.load() : null]).catch((e) => (error.value = errorText(e))));
</script>

<template>
  <div>
    <div class="page-header"><h2>Visits</h2></div>
    <div class="chips">
      <button v-for="v in VIEWS" :key="v.value" class="chip" :class="{ active: filters.view === v.value }" @click="filters.view = v.value">
        {{ v.label }} <span class="muted">{{ v.count }}</span>
      </button>
    </div>
    <div class="toolbar">
      <input v-model="filters.q" type="search" placeholder="Search customer, phone or home" />
      <select v-model="filters.siteId" aria-label="Site">
        <option value="">All sites</option>
        <option v-for="s in sites.sites" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
      <select v-if="seesOthers" v-model="filters.ownerUserId" aria-label="Salesperson">
        <option value="">Everyone</option>
        <option v-for="p in org.people" :key="p.id" :value="p.id">{{ p.fullName }}</option>
      </select>
    </div>
    <div class="card">
      <p v-if="error" class="error">{{ error }}</p>
      <div v-else-if="result && !result.data.length" class="empty">
        <CalendarCheck class="icon" />
        <strong>No visits here</strong>
        <span>Book a visit from a lead or a customer.</span>
      </div>
      <VisitList v-if="result" :items="result.data" show-customer @changed="load" />
      <PageNav v-if="result" v-bind="result.meta" @go="(p) => ((filters.page = p), load())" />
    </div>
  </div>
</template>
