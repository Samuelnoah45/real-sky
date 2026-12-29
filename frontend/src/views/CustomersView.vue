<script setup lang="ts">
import { Contact } from 'lucide-vue-next';
import { onMounted } from 'vue';
import { useCustomersStore } from '@/stores';

const store = useCustomersStore();
onMounted(() => store.fetchAll());
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Customers</h2>
        <p class="muted">Buyers, sellers, tenants and landlords.</p>
      </div>
    </div>
    <div class="card flush">
      <p v-if="store.loading" class="muted">Loading…</p>
      <p v-else-if="store.error" class="error">{{ store.error }}</p>
      <div v-else-if="!store.items.length" class="empty">
        <Contact class="icon" />
        <strong>No customers yet</strong>
        <span>People you work with appear here once they are added.</span>
      </div>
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
            <td class="cell-title">{{ c.fullName }}</td>
            <td><span class="tag">{{ c.type }}</span></td>
            <td>{{ c.email ?? '—' }}</td>
            <td>{{ c.phone ?? '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
