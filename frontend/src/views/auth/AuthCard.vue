<script setup lang="ts">
import BrandMark from '@/components/BrandMark.vue';

defineProps<{ title: string; subtitle?: string }>();
</script>

<template>
  <div class="auth-page">
    <div class="brand-link">
      <BrandMark />
      <h1 class="brand">Real Estate Sky</h1>
    </div>
    <div class="card auth-card">
      <h2>{{ title }}</h2>
      <p v-if="subtitle" class="muted">{{ subtitle }}</p>
      <slot />
    </div>
  </div>
</template>
