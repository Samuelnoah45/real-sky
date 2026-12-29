<script setup lang="ts">
import { Building2, Contact, Package } from 'lucide-vue-next';
import { computed, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import type { PropertyStatus } from '@/api/types';
import { useCustomersStore, useEquipmentSalesStore, usePropertiesStore } from '@/stores';
import { useAuthStore } from '@/stores/auth';

const properties = usePropertiesStore();
const customers = useCustomersStore();
const sales = useEquipmentSalesStore();
const auth = useAuthStore();

const can = {
  properties: auth.can('properties.read'),
  customers: auth.can('customers.read'),
  sales: auth.can('equipment_sales.read'),
};

// Counts cover only the records each person is allowed to see.
onMounted(() => {
  if (can.properties) properties.fetchAll();
  if (can.customers) customers.fetchAll();
  if (can.sales) sales.fetchAll();
});

const firstName = computed(() => auth.me?.fullName.split(/\s+/)[0] ?? '');
const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

const STATUSES: PropertyStatus[] = ['available', 'reserved', 'sold', 'rented'];
const byStatus = computed(() =>
  STATUSES.map((status) => ({ status, count: properties.items.filter((p) => p.status === status).length })),
);
const available = computed(() => byStatus.value[0]!.count);
const buyers = computed(() => customers.items.filter((c) => c.type === 'buyer').length);
const salesTotal = computed(() =>
  sales.items.filter((s) => s.status !== 'cancelled').reduce((sum, s) => sum + s.quantity * Number(s.unitPrice), 0),
);
const recentSales = computed(() =>
  [...sales.items].sort((a, b) => b.saleDate.localeCompare(a.saleDate)).slice(0, 5),
);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Welcome back, {{ firstName }}</h2>
        <p class="muted">{{ today }} · {{ auth.me?.company.name }}</p>
      </div>
    </div>

    <div class="stats">
      <RouterLink v-if="can.properties" to="/properties" class="card stat">
        <div class="stat-top">Properties <Building2 class="icon" /></div>
        <div class="stat-value">{{ properties.items.length.toLocaleString() }}</div>
        <div class="stat-note">{{ available.toLocaleString() }} available</div>
      </RouterLink>
      <RouterLink v-if="can.customers" to="/customers" class="card stat">
        <div class="stat-top">Customers <Contact class="icon" /></div>
        <div class="stat-value">{{ customers.items.length.toLocaleString() }}</div>
        <div class="stat-note">{{ buyers.toLocaleString() }} {{ buyers === 1 ? 'buyer' : 'buyers' }}</div>
      </RouterLink>
      <RouterLink v-if="can.sales" to="/equipment-sales" class="card stat">
        <div class="stat-top">Equipment sales <Package class="icon" /></div>
        <div class="stat-value">{{ sales.items.length.toLocaleString() }}</div>
        <div class="stat-note">{{ salesTotal.toLocaleString() }} ETB in all</div>
      </RouterLink>
    </div>

    <div class="panels">
      <div v-if="can.properties" class="card">
        <div class="panel-head">
          <h3>Properties by status</h3>
          <RouterLink to="/properties">View all</RouterLink>
        </div>
        <ul class="rows">
          <li v-for="s in byStatus" :key="s.status">
            <span class="badge" :class="`badge-${s.status}`">{{ s.status }}</span>
            <span class="count">{{ s.count.toLocaleString() }}</span>
          </li>
        </ul>
      </div>

      <div v-if="can.sales" class="card">
        <div class="panel-head">
          <h3>Recent equipment sales</h3>
          <RouterLink to="/equipment-sales">View all</RouterLink>
        </div>
        <p v-if="!recentSales.length" class="muted">No equipment sales yet.</p>
        <ul v-else class="rows">
          <li v-for="s in recentSales" :key="s.id">
            <span>
              <span class="cell-title">{{ s.itemName }}</span>
              <span class="muted small"> · {{ s.customer?.fullName ?? 'No customer' }}</span>
            </span>
            <span class="badge" :class="`badge-${s.status}`">{{ s.status }}</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
