<script setup lang="ts">
import { onMounted } from 'vue';
import { useCustomersStore } from '@/stores';

const store = useCustomersStore();
onMounted(() => store.fetchAll());
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Customers</h2>
    </div>
    <div class="card">
      <p v-if="store.loading" class="muted">Loading…</p>
      <p v-else-if="store.error" class="error">{{ store.error }}</p>
      <p v-else-if="!store.items.length" class="muted">No customers yet.</p>
      <table v-else>
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Email</th>
            <th>Phone</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in store.items" :key="c.id">
            <td>{{ c.fullName }}</td>
            <td>{{ c.type }}</td>
            <td>{{ c.email ?? '—' }}</td>
            <td>{{ c.phone ?? '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
