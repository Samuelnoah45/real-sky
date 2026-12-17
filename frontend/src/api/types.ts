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

// ---------- Users and access ----------

export type Scope = 'own' | 'team' | 'branch' | 'company';
export type UserStatus = 'invited' | 'active' | 'suspended' | 'deactivated';
export type Grants = Record<string, Scope>;

export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number };
}

export interface PermissionDefinition {
  key: string;
  group: string;
  label: string;
  description: string;
  scoped: boolean;
}

export interface RoleSummary {
  id: string;
  key: string;
  name: string;
  isLocked: boolean;
}

export interface Role extends RoleSummary {
  description: string | null;
  isSystem: boolean;
  permissions: Grants;
  userCount: number;
  assignable: boolean;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  managerUserId: string | null;
  isActive: boolean;
  userCount?: number;
}

export interface Team {
  id: string;
  branchId: string;
  name: string;
  description: string | null;
  leaderUserId: string | null;
  leaderName?: string | null;
  monthlyTargetAmount: string | null;
  isActive: boolean;
  memberCount?: number;
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  jobTitle: string | null;
  employeeCode: string | null;
  hiredOn: string | null;
  language: string;
  calendar: string;
  timeZone: string;
  commissionRate: string | null;
  monthlyTargetAmount: string | null;
  monthlyTargetUnits: number | null;
  status: UserStatus;
  statusReason: string | null;
  statusChangedAt: string | null;
  lastLoginAt: string | null;
  lockedUntil: string | null;
  createdAt: string;
  roleId: string;
  role?: RoleSummary;
  branchId: string | null;
  branch: { id: string; name: string; code: string } | null;
  teamId: string | null;
  team: { id: string; name: string } | null;
  managerId: string | null;
  manager: { id: string; fullName: string } | null;
}

export interface UserDetail extends User {
  invitation: { sentAt: string; expiresAt: string; expired: boolean } | null;
  owned: { customers: number; properties: number; equipmentSales: number };
  openSessions: number;
  directReports: number;
}

export interface Me extends User {
  permissions: Grants;
  ledTeamIds: string[];
  company: { id: string; name: string; slug: string; settings: Record<string, unknown> };
}

export interface Session {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current?: boolean;
}

export interface ActivityEntry {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  ip: string | null;
  createdAt: string;
}

export interface AuthResult {
  accessToken: string;
  expiresIn: number;
  user: { id: string; fullName: string; email: string };
}
