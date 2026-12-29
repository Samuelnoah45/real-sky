<script setup lang="ts">
import type { Lead } from '@/api/types';
import { ATTENTION, PRIORITIES } from '@/lib/labels';

const props = defineProps<{ lead: Pick<Lead, 'priority' | 'attention'> }>();
</script>

<template>
  <span v-if="props.lead.priority !== 'warm'" class="badge" :class="`badge-${props.lead.priority}`">{{ PRIORITIES[props.lead.priority] }}</span>
  <span v-for="a in props.lead.attention" :key="a" class="badge" :class="`badge-${a}`">{{ ATTENTION[a] }}</span>
</template>
