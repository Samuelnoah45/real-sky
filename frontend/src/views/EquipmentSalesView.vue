<script setup lang="ts">
import { onMounted } from 'vue';
import { useEquipmentSalesStore } from '@/stores';

const store = useEquipmentSalesStore();
onMounted(() => store.fetchAll());
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Equipment sales</h2>
    </div>
    <div class="card">
      <p v-if="store.loading" class="muted">Loading…</p>
      <p v-else-if="store.error" class="error">{{ store.error }}</p>
      <p v-else-if="!store.items.length" class="muted">No equipment sales yet.</p>
      <table v-else>
        <thead>
          <tr>
            <th>Date</th>
            <th>Item</th>
            <th>Customer</th>
            <th>Qty</th>
            <th>Total</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in store.items" :key="s.id">
            <td>{{ s.saleDate }}</td>
            <td>{{ s.itemName }}</td>
            <td>{{ s.customer?.fullName ?? '—' }}</td>
            <td>{{ s.quantity }}</td>
            <td>{{ (s.quantity * s.unitPrice).toLocaleString() }}</td>
            <td>{{ s.status }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
