<script setup lang="ts">
import { onMounted } from 'vue';
import { useCustomersStore, useEquipmentSalesStore, usePropertiesStore } from '@/stores';
import { useAuthStore } from '@/stores/auth';

const properties = usePropertiesStore();
const customers = useCustomersStore();
const sales = useEquipmentSalesStore();
const auth = useAuthStore();

// Counts cover only the records each person is allowed to see.
onMounted(() => {
  if (auth.can('properties.read')) properties.fetchAll();
  if (auth.can('customers.read')) customers.fetchAll();
  if (auth.can('equipment_sales.read')) sales.fetchAll();
});
</script>

<template>
  <div>
    <div class="page-header">
      <h2>Dashboard</h2>
    </div>
    <div class="stats">
      <div class="card">
        <div class="muted">Properties</div>
        <div class="stat-value">{{ properties.items.length }}</div>
      </div>
      <div class="card">
        <div class="muted">Customers</div>
        <div class="stat-value">{{ customers.items.length }}</div>
      </div>
      <div class="card">
        <div class="muted">Equipment sales</div>
        <div class="stat-value">{{ sales.items.length }}</div>
      </div>
    </div>
  </div>
</template>
