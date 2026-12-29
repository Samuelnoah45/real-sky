<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ price: number; paid: number; waiting?: number }>();
const share = (n: number) => `${Math.max(0, Math.min(100, (n / props.price) * 100))}%`;
const percent = computed(() => Math.floor((props.paid / props.price) * 100));
</script>

<template>
  <div class="paid-bar" role="img" :aria-label="`${percent}% paid`">
    <span :style="{ width: share(props.paid) }" />
    <span v-if="props.waiting" class="waiting" :style="{ width: share(props.waiting) }" />
  </div>
</template>
