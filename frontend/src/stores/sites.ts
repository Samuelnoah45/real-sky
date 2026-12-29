import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/api/client';
import type { SiteDetail, SiteSummary, Unit } from '@/api/types';
import { useAuthStore } from './auth';

// Sites for pickers, with the details of each one loaded the first time it's picked.
export const useSitesStore = defineStore('sites', () => {
  const sites = ref<SiteSummary[]>([]);
  const details = ref<Record<string, SiteDetail>>({});
  const homes = ref<Record<string, Unit[]>>({});

  async function load() {
    if (useAuthStore().can('sites.read')) sites.value = await api.get<SiteSummary[]>('/sites');
  }

  // Always asks again, because another salesperson may have just reserved a home.
  async function open(id: string) {
    const [detail, units] = await Promise.all([api.get<SiteDetail>(`/sites/${id}`), api.get<Unit[]>(`/sites/${id}/inventory`)]);
    details.value = { ...details.value, [id]: detail };
    homes.value = { ...homes.value, [id]: units };
    return detail;
  }

  return { sites, details, homes, load, open };
});
