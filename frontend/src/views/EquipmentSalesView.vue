<script setup lang="ts">
import { Package } from 'lucide-vue-next';
import { onMounted } from 'vue';
import { useEquipmentSalesStore } from '@/stores';

const store = useEquipmentSalesStore();
onMounted(() => store.fetchAll());
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h2>Equipment sales</h2>
        <p class="muted">Equipment sold to your customers.</p>
      </div>
    </div>
    <div class="card flush">
      <p v-if="store.loading" class="muted">Loading…</p>
      <p v-else-if="store.error" class="error">{{ store.error }}</p>
      <div v-else-if="!store.items.length" class="empty">
        <Package class="icon" />
        <strong>No equipment sales yet</strong>
        <span>Sales appear here once they are recorded.</span>
      </div>
      <table v-else>
        <thead>
          <tr>
            <th>Date</th>
            <th>Item</th>
            <th>Customer</th>
            <th class="num">Qty</th>
            <th class="num">Total (ETB)</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in store.items" :key="s.id">
            <td class="nowrap">{{ s.saleDate }}</td>
            <td class="cell-title">{{ s.itemName }}</td>
            <td>{{ s.customer?.fullName ?? '—' }}</td>
            <td class="num">{{ s.quantity }}</td>
            <td class="num">{{ (s.quantity * Number(s.unitPrice)).toLocaleString() }}</td>
            <td><span class="badge" :class="`badge-${s.status}`">{{ s.status }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
