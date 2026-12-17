<script setup lang="ts">
import type { UserStatus } from '@/api/types';

defineProps<{ status: UserStatus; locked?: boolean }>();
</script>

<template>
  <span class="badge" :class="`badge-${status}`">{{ status }}</span>
  <span v-if="locked" class="badge badge-suspended">locked</span>
</template>
