<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { money } from '@/lib/format';
import { UNIT_STATUSES } from '@/lib/labels';
import { useSitesStore } from '@/stores/sites';

// Picks a site, then a building, then a home. Only homes that are free can be picked,
// apart from the one that's already chosen.
export interface PlaceForm {
  siteId: string;
  buildingId: string;
  unitId: string;
}
const place = defineModel<PlaceForm>({ required: true });
const props = defineProps<{ homeRequired?: boolean }>();
const store = useSitesStore();
const original = place.value.unitId;

onMounted(() => store.sites.length || store.load());
watch(() => place.value.siteId, (id) => id && store.open(id), { immediate: true });

const site = computed(() => store.details[place.value.siteId]);
const blocks = computed(() => (site.value?.kind === 'compound' ? site.value.buildings : []));
const homes = computed(() => (store.homes[place.value.siteId] ?? []).filter((u) => !place.value.buildingId || u.buildingId === place.value.buildingId));

function pickSite(siteId: string) {
  place.value = { siteId, buildingId: '', unitId: '' };
}
function pickBuilding(buildingId: string) {
  place.value = { ...place.value, buildingId, unitId: '' };
}
const value = (e: Event) => (e.target as HTMLSelectElement).value;
const describe = (u: (typeof homes.value)[number]) => [u.code, u.bedrooms ? `${u.bedrooms} bed` : '', u.sizeM2 ? `${u.sizeM2} m²` : '', u.price ? money(u.price) : ''].filter(Boolean).join(' · ');
</script>

<template>
  <label>
    Site
    <select :value="place.siteId" :required="props.homeRequired" @change="pickSite(value($event))">
      <option value="">Not decided</option>
      <option v-for="s in store.sites.filter((s) => s.isActive || s.id === place.siteId)" :key="s.id" :value="s.id">{{ s.name }}</option>
    </select>
  </label>
  <label v-if="blocks.length">
    Block
    <select :value="place.buildingId" @change="pickBuilding(value($event))">
      <option value="">Any</option>
      <option v-for="b in blocks" :key="b.id" :value="b.id">{{ b.name }}</option>
    </select>
  </label>
  <label v-if="place.siteId">
    Home
    <select v-model="place.unitId" :required="props.homeRequired">
      <option value="">Not picked yet</option>
      <option v-for="u in homes" :key="u.id" :value="u.id" :disabled="u.status !== 'available' && u.id !== original">
        {{ describe(u) }}{{ u.status === 'available' ? '' : ` (${UNIT_STATUSES[u.status].toLowerCase()})` }}
      </option>
    </select>
  </label>
</template>
