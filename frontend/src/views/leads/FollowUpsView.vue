<script setup lang="ts">
import { ListTodo } from 'lucide-vue-next';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { api, errorText, query } from '@/api/client';
import type { FollowUp, Page } from '@/api/types';
import PageNav from '@/components/PageNav.vue';
import FollowUpList from '@/components/tracking/FollowUpList.vue';
import { useAuthStore } from '@/stores/auth';
import { useOrgStore } from '@/stores/org';

const auth = useAuthStore();
const org = useOrgStore();
type Summary = { open: number; overdue: number; today: number; nextWeek: number };
const summary = ref<Summary | null>(null);
const result = ref<Page<FollowUp> | null>(null);
const error = ref('');
const seesOthers = computed(() => auth.can('follow_ups.read', 'team'));
// Managers start with their own list too; the picker shows the rest.
const filters = reactive({ view: 'today', ownerUserId: auth.me?.id ?? '', q: '', page: 1 });
const VIEWS = computed(() => [
  { value: 'overdue', label: 'Overdue', count: summary.value?.overdue },
  { value: 'today', label: 'Today', count: summary.value?.today },
  { value: 'upcoming', label: 'Later', count: undefined },
  { value: 'done', label: 'Done', count: undefined },
]);

async function load() {
  error.value = '';
  try {
    [result.value, summary.value] = await Promise.all([
      api.get<Page<FollowUp>>(`/follow-ups${query({ ...filters, pageSize: 50 })}`),
      api.get<Summary>(`/follow-ups/summary${query({ ownerUserId: filters.ownerUserId })}`),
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
watch(() => [filters.view, filters.ownerUserId], () => ((filters.page = 1), load()));
onMounted(async () => {
  if (seesOthers.value) org.load();
  await load();
  if (summary.value?.overdue) filters.view = 'overdue';
});
</script>

<template>
  <div>
    <div class="page-header"><h2>Follow-ups</h2></div>
    <div class="chips">
      <button v-for="v in VIEWS" :key="v.value" class="chip" :class="{ active: filters.view === v.value }" @click="filters.view = v.value">
        {{ v.label }} <span class="muted">{{ v.count }}</span>
      </button>
    </div>
    <div class="toolbar">
      <input v-model="filters.q" type="search" placeholder="Search customer, phone or title" />
      <select v-if="seesOthers" v-model="filters.ownerUserId" aria-label="Salesperson">
        <option value="">Everyone</option>
        <option v-for="p in org.people" :key="p.id" :value="p.id">{{ p.id === auth.me?.id ? 'Mine' : p.fullName }}</option>
      </select>
    </div>
    <div class="card">
      <p v-if="error" class="error">{{ error }}</p>
      <div v-else-if="result && !result.data.length" class="empty">
        <ListTodo class="icon" />
        <strong>Nothing here</strong>
        <span>Plan follow-ups from a lead or a customer.</span>
      </div>
      <FollowUpList v-if="result" :items="result.data" show-customer @changed="load" />
      <PageNav v-if="result" v-bind="result.meta" @go="(p) => ((filters.page = p), load())" />
    </div>
  </div>
</template>
