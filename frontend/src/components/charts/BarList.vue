<script setup lang="ts">
import { computed } from 'vue';

// Horizontal bars on one baseline, one colour: for comparing a handful of named amounts.
// Every value is printed at its bar's end, so nothing depends on hovering.
const props = defineProps<{
  items: { key: string; label: string; value: number }[];
  // What is being counted, for the hover text: "leads".
  unit: string;
  // Adds each bar's share of the total to the hover text.
  share?: boolean;
}>();

const max = computed(() => Math.max(1, ...props.items.map((i) => i.value)));
const total = computed(() => props.items.reduce((n, i) => n + i.value, 0));
const tip = (i: { label: string; value: number }) =>
  `${i.label}: ${i.value.toLocaleString()} ${props.unit}` + (props.share && total.value ? ` (${Math.round((i.value / total.value) * 100)}%)` : '');
</script>

<template>
  <ul class="bar-list">
    <li v-for="i in items" :key="i.key" tabindex="0" :data-tip="tip(i)">
      <span class="bar-label">{{ i.label }}</span>
      <span class="bar-track"><span class="hbar" :style="{ width: `${(i.value / max) * 100}%` }"></span></span>
      <span class="bar-value">{{ i.value.toLocaleString() }}</span>
    </li>
  </ul>
</template>
