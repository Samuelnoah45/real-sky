export type PropertyType = 'house' | 'apartment' | 'land' | 'commercial';
export type PropertyStatus = 'available' | 'reserved' | 'sold';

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

export type CustomerType = 'buyer' | 'seller';

export interface Customer {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  type: CustomerType;
  notes: string | null;
  ownerUserId?: string | null;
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
  owned: { customers: number; properties: number; leads: number; followUps: number; visits: number; sales: number };
  sites: { id: string; name: string }[];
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

// ---------- Sites ----------

export type SiteKind = 'building' | 'compound';
export type BuildStatus = 'planning' | 'under_construction' | 'completed';
export type UnitKind = 'apartment' | 'studio' | 'duplex' | 'penthouse' | 'villa' | 'townhouse' | 'row_house' | 'shop' | 'office';
export type UnitStatus = 'available' | 'reserved' | 'sold' | 'blocked';
export type FloorUse = 'homes' | 'shops' | 'parking' | 'shared';
export type UnitCounts = Record<UnitStatus, number>;

export interface Site {
  id: string;
  name: string;
  code: string;
  kind: SiteKind;
  status: BuildStatus;
  city: string | null;
  subCity: string | null;
  address: string | null;
  landAreaM2: number | null;
  expectedCompletionOn: string | null;
  sharedAreas: string[];
  description: string | null;
  isActive: boolean;
  units: UnitCounts;
}
export interface SiteSummary extends Site {
  buildingCount: number;
  memberCount: number;
  mine: boolean;
}
export interface Floor {
  id: string;
  number: number;
  label: string;
  use: FloorUse;
}
export interface Building {
  id: string;
  name: string;
  code: string;
  floorsAbove: number;
  basements: number;
  height: string;
  status: BuildStatus;
  completionPercent: number;
  expectedCompletionOn: string | null;
  floors: Floor[];
  units: UnitCounts;
}
export interface UnitType {
  id: string;
  name: string;
  kind: UnitKind;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeM2: number | null;
  plotAreaM2: number | null;
  storeys: number | null;
  price: number | null;
  units: UnitCounts;
}
export interface SiteMember {
  id: string;
  fullName: string;
  phone: string | null;
  role: string;
  teamId: string | null;
  team: string | null;
  branch: string | null;
}
export interface SiteDetail extends Site {
  buildings: Building[];
  unitTypes: UnitType[];
  members: SiteMember[];
}
export interface Unit {
  id: string;
  code: string;
  buildingId: string | null;
  floorId: string | null;
  unitTypeId: string | null;
  kind: UnitKind;
  bedrooms: number | null;
  sizeM2: number | null;
  price: number | null;
  status: UnitStatus;
}

// ---------- Customer tracking ----------

export type LeadStage = 'new' | 'contacted' | 'site_visit' | 'reserved' | 'contract_signed' | 'paying' | 'handed_over' | 'lost';
export type LeadSource = 'field' | 'referral' | 'phone' | 'walk_in' | 'telegram' | 'facebook' | 'tiktok' | 'website' | 'billboard' | 'expo' | 'other';
export type LeadPriority = 'hot' | 'warm' | 'cold';
export type LostReason = 'price' | 'financing' | 'location' | 'bought_elsewhere' | 'not_ready' | 'unreachable' | 'duplicate' | 'other';
export type Attention = 'overdue' | 'no_next_step' | 'uncontacted' | 'quiet';
export type ContactOutcome = 'reached' | 'no_answer' | 'call_back' | 'wrong_number';
export type FollowUpType = 'call' | 'message' | 'meeting' | 'send_info' | 'paperwork' | 'other';
export type VisitKind = 'site' | 'office' | 'customer' | 'virtual';
export type VisitStatus = 'scheduled' | 'completed' | 'no_show' | 'cancelled';
export type ActivityType = 'note' | 'call' | 'sms' | 'telegram' | 'whatsapp' | 'email' | 'meeting' | 'lead_created' | 'stage_change' | 'assigned' | 'follow_up' | 'visit' | 'reservation' | 'sale' | 'payment';

export interface CustomerCard {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
}
export interface Place {
  site: { id: string; name: string } | null;
  building: { id: string; name: string } | null;
  unit: { id: string; code: string; kind: UnitKind; status: UnitStatus; price: number | null } | null;
}
export interface Lead extends Place {
  id: string;
  customerId: string;
  customer: CustomerCard;
  ownerUserId: string | null;
  ownerName: string | null;
  broughtInById: string | null;
  broughtInByName: string | null;
  siteId: string | null;
  buildingId: string | null;
  unitId: string | null;
  stage: LeadStage;
  source: LeadSource;
  priority: LeadPriority;
  budget: number | null;
  bedrooms: number | null;
  preferredArea: string | null;
  requirements: string | null;
  referredBy: string | null;
  expectedCloseOn: string | null;
  lostReason: LostReason | null;
  stageChangedAt: string;
  firstContactedAt: string | null;
  lastContactedAt: string | null;
  lastActivityAt: string;
  wonAt: string | null;
  closedAt: string | null;
  createdAt: string;
  nextFollowUpAt: string | null;
  nextVisitAt: string | null;
  attention: Attention[];
}
export interface LeadDetail extends Lead {
  canOpen: boolean;
  canOpenCustomer: boolean;
  followUps: FollowUp[];
  visits: Visit[];
}
export interface BoardColumn {
  stage: LeadStage;
  count: number;
  value: number;
  leads: Lead[];
}
export interface LeadSummary {
  open: number;
  stages: Record<LeadStage, number>;
  attention: Record<Attention, number>;
}
export interface FollowUp {
  id: string;
  customerId: string;
  customer: CustomerCard;
  leadId: string | null;
  leadStage: LeadStage | null;
  ownerUserId: string | null;
  ownerName: string | null;
  type: FollowUpType;
  title: string;
  notes: string | null;
  dueAt: string;
  important: boolean;
  status: 'open' | 'done' | 'cancelled';
  result: string | null;
  closedAt: string | null;
  closedByName: string | null;
  overdue: boolean;
}
export interface Visit extends Place {
  id: string;
  customerId: string;
  customer: CustomerCard;
  leadId: string | null;
  leadStage: LeadStage | null;
  siteId: string | null;
  buildingId: string | null;
  unitId: string | null;
  ownerUserId: string | null;
  ownerName: string | null;
  kind: VisitKind;
  status: VisitStatus;
  scheduledAt: string;
  durationMinutes: number;
  meetingPoint: string | null;
  notes: string | null;
  partySize: number | null;
  interest: number | null;
  feedback: string | null;
  rescheduledCount: number;
  unreported: boolean;
}
export interface HistoryItem {
  id: string;
  leadId: string | null;
  type: ActivityType;
  outcome: ContactOutcome | null;
  direction: 'inbound' | 'outbound' | null;
  body: string;
  meta: Record<string, string | number | boolean | null> | null;
  userName: string | null;
  occurredAt: string;
}
export interface CustomerOverview {
  customer: Customer & { ownerName: string | null };
  leads: Lead[];
  followUps: FollowUp[];
  visits: Visit[];
}

export interface ReportTotals {
  leads: number;
  contacted: number;
  visited: number;
  won: number;
  lost: number;
  value: number;
  hoursToContact: number | null;
  winRate: number | null;
}
export type ReportRow = ReportTotals & { key: string | null; name: string | null };
export interface LeadReport {
  total: ReportTotals;
  funnel: { stage: LeadStage; count: number }[];
  bySource: ReportRow[];
  bySite: ReportRow[];
  byPerson: (ReportRow & { broughtIn: number; broughtInWon: number; overdueFollowUps: number })[];
  lostReasons: { reason: LostReason; n: number }[];
}

// ---------- Sales and payments ----------

export type StageTrigger = 'on_signing' | 'after_signing' | 'on_date' | 'milestone';
export interface PlanStage {
  label: string;
  percent: number;
  trigger: StageTrigger;
  after?: number | null;
  unit?: 'days' | 'months' | null;
  date?: string | null;
  milestone?: string | null;
}
export interface PaymentPlan {
  id: string;
  siteId: string | null;
  siteName: string | null;
  name: string;
  description: string | null;
  stages: PlanStage[];
  isActive: boolean;
  saleCount: number;
}
export interface ScheduledPart {
  sequence: number;
  label: string;
  amount: number;
  dueOn: string | null;
  milestone: string | null;
}
export type InstallmentStatus = 'paid' | 'overdue' | 'partially_paid' | 'due' | 'upcoming' | 'waiting';
export interface Installment extends ScheduledPart {
  id: string;
  paidAmount: number;
  leftAmount: number;
  status: InstallmentStatus;
}
export interface DueInstallment extends Installment, Place {
  saleId: string;
  leadId: string;
  customer: CustomerCard;
  ownerName: string | null;
}
export type ReservationStatus = 'active' | 'converted' | 'expired' | 'cancelled';
export interface Reservation extends Place {
  id: string;
  leadId: string;
  customerId: string;
  customer: CustomerCard;
  ownerName: string | null;
  status: ReservationStatus;
  price: number | null;
  feeAmount: number;
  expiresAt: string | null;
  timeUp: boolean;
  notes: string | null;
  closedAt: string | null;
  closedReason: string | null;
  paidAmount: number;
  waitingAmount: number;
  createdAt: string;
}
export type SaleStatus = 'contract_signed' | 'paying' | 'completed' | 'cancelled';
export interface Sale extends Place {
  id: string;
  leadId: string;
  customerId: string;
  customer: CustomerCard;
  ownerName: string | null;
  soldByName: string | null;
  contractNumber: string | null;
  signedOn: string;
  listPrice: number;
  finalPrice: number;
  discountAmount: number;
  paidAmount: number;
  waitingAmount: number;
  leftAmount: number;
  overdueAmount: number;
  nextDueOn: string | null;
  nextDueAmount: number | null;
  planName: string;
  status: SaleStatus;
  handedOverOn: string | null;
  notes: string | null;
  cancelledAt: string | null;
  cancelledReason: string | null;
}
export interface SaleDetail extends Sale {
  installments: Installment[];
  can: { update: boolean; changeTerms: boolean; cancel: boolean; record: boolean };
}
export interface SalesSummary {
  sales: number;
  sold: number;
  paid: number;
  waiting: number;
  left: number;
  overdue: number;
  overdueSales: number;
  dueSoon: number;
}
export type PaymentStatus = 'pending_confirmation' | 'confirmed' | 'rejected' | 'reversed';
export type PaymentMethod = 'bank_transfer' | 'cash' | 'mobile_money' | 'cheque';
export interface Receipt {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}
export interface Payment extends Place {
  id: string;
  leadId: string;
  customerId: string;
  customer: CustomerCard;
  saleId: string | null;
  reservationId: string | null;
  sale: { id: string; finalPrice: number; paidAmount: number; status: SaleStatus } | null;
  amount: number;
  method: PaymentMethod;
  bank: string;
  reference: string | null;
  paidOn: string;
  status: PaymentStatus;
  note: string | null;
  rejectedReason: string | null;
  reversesPaymentId: string | null;
  ownerName: string | null;
  uploadedByName: string | null;
  checkedByName: string | null;
  checkedAt: string | null;
  createdAt: string;
  receipts: Receipt[];
  sameReference: boolean;
  canCorrect: boolean;
}
export interface PaymentSummary {
  waiting: { count: number; amount: number };
  sentBack: { count: number; amount: number };
  received: number;
}
export interface WaitingMilestone {
  siteId: string;
  siteName: string;
  buildingId: string | null;
  buildingName: string | null;
  milestone: string;
  installments: number;
  amount: number;
}
