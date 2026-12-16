<script setup lang="ts">
import { onMounted } from 'vue';
import { usePropertiesStore } from '@/stores';

const store = usePropertiesStore();
onMounted(() => store.fetchAll());
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Properties</h2>
    </div>
    <div class="card">
      <p v-if="store.loading" class="muted">Loading…</p>
      <p v-else-if="store.error" class="error">{{ store.error }}</p>
      <p v-else-if="!store.items.length" class="muted">No properties yet.</p>
      <table v-else>
        <thead>
          <tr>
            <th>Title</th>
            <th>City</th>
            <th>Type</th>
            <th>Status</th>
            <th>Price</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in store.items" :key="p.id">
            <td>{{ p.title }}</td>
            <td>{{ p.city }}</td>
            <td>{{ p.type }}</td>
            <td>{{ p.status }}</td>
            <td>{{ p.price.toLocaleString() }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
