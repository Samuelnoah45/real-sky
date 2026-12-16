export type PropertyType = 'house' | 'apartment' | 'land' | 'commercial';
export type PropertyStatus = 'available' | 'reserved' | 'sold' | 'rented';

export interface Property {
  id: string;
  title: string;
  address: string;
  city: string;
  type: PropertyType;
  status: PropertyStatus;
  price: number;
  bedrooms: number | null;
  bathrooms: number | null;
  area: number | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CustomerType = 'buyer' | 'seller' | 'tenant' | 'landlord';

export interface Customer {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  type: CustomerType;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SaleStatus = 'pending' | 'paid' | 'delivered' | 'cancelled';

export interface EquipmentSale {
  id: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  saleDate: string;
  status: SaleStatus;
  customerId: string;
  customer: Customer;
  propertyId: string | null;
  property: Property | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}
