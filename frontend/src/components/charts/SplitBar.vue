<script setup lang="ts">
import { computed } from 'vue';

// One whole split into parts, drawn thin: it sits beside text that gives the figures.
const props = defineProps<{
  parts: { key: string; label: string; value: number }[];
  // What the whole is made of, for the hover text: "homes".
  unit: string;
}>();

const total = computed(() => props.parts.reduce((n, p) => n + p.value, 0));
const shown = computed(() => props.parts.filter((p) => p.value > 0));
const tip = (p: { label: string; value: number }) => `${p.label}: ${p.value.toLocaleString()} of ${total.value.toLocaleString()} ${props.unit} (${Math.round((p.value / total.value) * 100)}%)`;
const summary = computed(() => props.parts.map((p) => `${p.value} ${p.label.toLowerCase()}`).join(', '));
</script>

<template>
  <div class="split-bar" role="img" :aria-label="summary">
    <span v-for="p in shown" :key="p.key" class="seg" :class="`seg-${p.key}`" :style="{ flexGrow: p.value }" tabindex="0" :data-tip="tip(p)"></span>
  </div>
</template>
