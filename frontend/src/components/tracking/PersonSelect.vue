<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useOrgStore } from '@/stores/org';
import { useSitesStore } from '@/stores/sites';

// Picks a colleague. With a site, the people who sell there come first.
const id = defineModel<string>({ required: true });
const props = defineProps<{ siteId?: string; empty?: string; required?: boolean }>();
const org = useOrgStore();
const sites = useSitesStore();
onMounted(() => org.people.length || org.load());

const active = computed(() => org.people.filter((p) => p.status === 'active'));
const atSite = computed(() => new Set(sites.details[props.siteId ?? '']?.members.map((m) => m.id) ?? []));
const here = computed(() => active.value.filter((p) => atSite.value.has(p.id)));
const others = computed(() => active.value.filter((p) => !atSite.value.has(p.id)));
</script>

<template>
  <select v-model="id" :required="props.required">
    <option value="">{{ props.empty ?? 'Pick someone' }}</option>
    <optgroup v-if="here.length" label="Sells at this site">
      <option v-for="p in here" :key="p.id" :value="p.id">{{ p.fullName }}</option>
    </optgroup>
    <optgroup v-if="others.length" :label="here.length ? 'Everyone else' : 'People'">
      <option v-for="p in others" :key="p.id" :value="p.id">{{ p.fullName }}</option>
    </optgroup>
  </select>
</template>
