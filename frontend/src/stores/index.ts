import type { Customer, EquipmentSale, Property } from '@/api/types';
import { defineResourceStore } from './resource';

export const usePropertiesStore = defineResourceStore<Property>('properties', '/properties');
export const useCustomersStore = defineResourceStore<Customer>('customers', '/customers');
export const useEquipmentSalesStore = defineResourceStore<EquipmentSale>('equipment-sales', '/equipment-sales');
