import type { Customer, Property } from '@/api/types';
import { defineResourceStore } from './resource';

export const usePropertiesStore = defineResourceStore<Property>('properties', '/properties');
export const useCustomersStore = defineResourceStore<Customer>('customers', '/customers');
