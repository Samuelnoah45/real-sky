<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import { api, errorText, query } from '@/api/client';
import type { ActivityEntry, Page } from '@/api/types';
import PageNav from '@/components/PageNav.vue';
import { useOrgStore } from '@/stores/org';

const org = useOrgStore();
const filters = reactive({ actorUserId: '', entityType: '', from: '', to: '', page: 1 });
const result = ref<Page<ActivityEntry> | null>(null);
const error = ref('');
const expanded = ref<string | null>(null);

const TYPES = [
  { value: '', label: 'Everything' },
  { value: 'user', label: 'Users' },
  { value: 'role', label: 'Roles' },
  { value: 'team', label: 'Teams' },
  { value: 'branch', label: 'Branches' },
  { value: 'customer', label: 'Customers' },
  { value: 'lead', label: 'Leads' },
  { value: 'site', label: 'Sites' },
  { value: 'building', label: 'Buildings' },
  { value: 'unit', label: 'Homes' },
  { value: 'property', label: 'Properties' },
  { value: 'company', label: 'Company' },
];

async function load() {
  error.value = '';
  try {
    result.value = await api.get<Page<ActivityEntry>>(`/activity${query({ ...filters, pageSize: 50 })}`);
  } catch (e) {
    error.value = errorText(e);
  }
}

watch(() => [filters.actorUserId, filters.entityType, filters.from, filters.to], () => ((filters.page = 1), load()));
onMounted(() => Promise.all([org.load(), load()]));

const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));
</script>

<template>
  <div>
    <div class="page-header"><h2>Activity log</h2></div>
    <div class="toolbar">
      <select v-model="filters.actorUserId">
        <option value="">Anyone</option>
        <option v-for="p in org.people" :key="p.id" :value="p.id">{{ p.fullName }}</option>
      </select>
      <select v-model="filters.entityType">
        <option v-for="t in TYPES" :key="t.value" :value="t.value">{{ t.label }}</option>
      </select>
      <label class="inline">From <input v-model="filters.from" type="date" /></label>
      <label class="inline">To <input v-model="filters.to" type="date" /></label>
    </div>
    <div class="card flush">
      <p v-if="error" class="error">{{ error }}</p>
      <p v-else-if="!result?.data.length" class="muted">Nothing recorded for these filters.</p>
      <table v-else>
        <thead><tr><th>When</th><th>Who</th><th>What</th><th>From</th></tr></thead>
        <tbody>
          <template v-for="a in result.data" :key="a.id">
            <tr>
              <td class="nowrap">{{ new Date(a.createdAt).toLocaleString() }}</td>
              <td>{{ a.actorName ?? 'System' }}</td>
              <td>
                {{ a.summary }}
                <button v-if="a.changes" class="btn-link" @click="expanded = expanded === a.id ? null : a.id">
                  {{ expanded === a.id ? 'Hide changes' : 'Changes' }}
                </button>
              </td>
              <td class="muted small">{{ a.ip ?? '' }}</td>
            </tr>
            <tr v-if="expanded === a.id && a.changes">
              <td colspan="4">
                <table class="changes">
                  <tr v-for="(c, field) in a.changes" :key="field">
                    <td>{{ field }}</td>
                    <td class="muted">{{ show(c.from) }}</td>
                    <td>→ {{ show(c.to) }}</td>
                  </tr>
                </table>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <PageNav v-if="result" v-bind="result.meta" @go="(p) => ((filters.page = p), load())" />
    </div>
  </div>
</template>
