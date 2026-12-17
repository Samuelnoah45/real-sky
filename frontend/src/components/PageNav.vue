<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ page: number; pageSize: number; total: number }>();
const emit = defineEmits<{ go: [page: number] }>();
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)));
</script>

<template>
  <div v-if="pages > 1" class="pager">
    <button class="btn" :disabled="page <= 1" @click="emit('go', page - 1)">Previous</button>
    <span class="muted">Page {{ page }} of {{ pages }} · {{ total }} in all</span>
    <button class="btn" :disabled="page >= pages" @click="emit('go', page + 1)">Next</button>
  </div>
</template>
