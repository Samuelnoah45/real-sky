import { createRouter, createWebHistory } from 'vue-router';
import CustomersView from '@/views/CustomersView.vue';
import DashboardView from '@/views/DashboardView.vue';
import EquipmentSalesView from '@/views/EquipmentSalesView.vue';
import PropertiesView from '@/views/PropertiesView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardView },
    { path: '/properties', name: 'properties', component: PropertiesView },
    { path: '/customers', name: 'customers', component: CustomersView },
    { path: '/equipment-sales', name: 'equipment-sales', component: EquipmentSalesView },
  ],
});

export default router;
