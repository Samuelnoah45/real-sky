<script setup lang="ts">
import { Building2 } from 'lucide-vue-next';
import { onMounted } from 'vue';
import { usePropertiesStore } from '@/stores';

const store = usePropertiesStore();
onMounted(() => store.fetchAll());
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Properties</h2>
        <p class="muted">Every listing your company manages.</p>
      </div>
    </div>
    <div class="card flush">
      <p v-if="store.loading" class="muted">Loading…</p>
      <p v-else-if="store.error" class="error">{{ store.error }}</p>
      <div v-else-if="!store.items.length" class="empty">
        <Building2 class="icon" />
        <strong>No properties yet</strong>
        <span>Listings appear here once they are added.</span>
      </div>
      <table v-else>
        <thead>
          <tr>
            <th>Title</th>
            <th>City</th>
            <th>Type</th>
            <th>Status</th>
            <th class="num">Price (ETB)</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in store.items" :key="p.id">
            <td>
              <div class="cell-title">{{ p.title }}</div>
              <div class="muted small">{{ p.address }}</div>
            </td>
            <td>{{ p.city }}</td>
            <td><span class="tag">{{ p.type }}</span></td>
            <td><span class="badge" :class="`badge-${p.status}`">{{ p.status }}</span></td>
            <td class="num">{{ Number(p.price).toLocaleString() }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
