// The words shown for the API's fixed values.
import type {
  ActivityType, Attention, BuildStatus, ContactOutcome, FloorUse, FollowUpType, InstallmentStatus, LeadPriority, LeadSource, LeadStage, LostReason, PaymentMethod, PaymentStatus, ReservationStatus, SaleStatus, SiteKind, StageTrigger, UnitKind, UnitStatus, VisitKind, VisitStatus,
} from '@/api/types';

export const STAGES: Record<LeadStage, string> = {
  new: 'New', contacted: 'Contacted', site_visit: 'Site visit', reserved: 'Reserved',
  contract_signed: 'Contract signed', paying: 'Paying', handed_over: 'Handed over', lost: 'Lost',
};
export const STAGE_ORDER = Object.keys(STAGES) as LeadStage[];
// Stages where the lead holds a home, so one has to be picked.
export const HOME_STAGES: LeadStage[] = ['reserved', 'contract_signed', 'paying', 'handed_over'];

// Stages a signed sale moves the lead through. They aren't set by hand.
export const SALE_STAGES: LeadStage[] = ['contract_signed', 'paying', 'handed_over'];

export const SOURCES: Record<LeadSource, string> = {
  field: 'Found by salesperson', referral: 'Referral', phone: 'Phoned us', walk_in: 'Walked in', telegram: 'Telegram', facebook: 'Facebook',
  tiktok: 'TikTok', website: 'Website', billboard: 'Billboard', expo: 'Expo', other: 'Other',
};
export const PRIORITIES: Record<LeadPriority, string> = { hot: 'Hot', warm: 'Warm', cold: 'Cold' };
export const LOST_REASONS: Record<LostReason, string> = {
  price: 'Too expensive', financing: 'Could not get the money', location: 'Wrong location', bought_elsewhere: 'Bought somewhere else',
  not_ready: 'Not ready to buy', unreachable: 'Could not be reached', duplicate: 'Added twice', other: 'Other',
};
export const ATTENTION: Record<Attention, string> = { overdue: 'Overdue', no_next_step: 'No next step', uncontacted: 'Not contacted yet', quiet: 'Gone quiet' };

export const FOLLOW_UP_TYPES: Record<FollowUpType, string> = { call: 'Call', message: 'Message', meeting: 'Meeting', send_info: 'Send information', paperwork: 'Paperwork', other: 'Other' };
export const OUTCOMES: Record<ContactOutcome, string> = { reached: 'Reached them', no_answer: 'No answer', call_back: 'Asked to call back', wrong_number: 'Wrong number' };
export const VISIT_KINDS: Record<VisitKind, string> = { site: 'At the site', office: 'At our office', customer: 'At the customer', virtual: 'Video call' };
export const VISIT_STATUSES: Record<VisitStatus, string> = { scheduled: 'Booked', completed: 'Done', no_show: 'Did not come', cancelled: 'Cancelled' };
export const INTEREST = ['', 'Not interested', 'Unsure', 'Interested', 'Very interested', 'Ready to buy'];
export const CONTACT_TYPES: Partial<Record<ActivityType, string>> = { call: 'Call', sms: 'SMS', telegram: 'Telegram', whatsapp: 'WhatsApp', email: 'Email', meeting: 'Meeting', note: 'Note' };

export const SITE_KINDS: Record<SiteKind, string> = { building: 'Apartment building', compound: 'Compound' };
export const BUILD_STATUSES: Record<BuildStatus, string> = { planning: 'Planning', under_construction: 'Under construction', completed: 'Completed' };
export const UNIT_KINDS: Record<UnitKind, string> = {
  apartment: 'Apartment', studio: 'Studio', duplex: 'Duplex', penthouse: 'Penthouse', villa: 'Villa', townhouse: 'Townhouse', row_house: 'Row house', shop: 'Shop', office: 'Office',
};
export const HOUSE_KINDS: UnitKind[] = ['villa', 'townhouse', 'row_house'];
export const UNIT_STATUSES: Record<UnitStatus, string> = { available: 'Available', reserved: 'Reserved', sold: 'Sold', blocked: 'Not for sale' };
export const FLOOR_USES: Record<FloorUse, string> = { homes: 'Homes', shops: 'Shops', parking: 'Parking', shared: 'Shared area' };

export const SALE_STATUSES: Record<SaleStatus, string> = { contract_signed: 'Contract signed', paying: 'Paying', completed: 'Fully paid', cancelled: 'Cancelled' };
export const RESERVATION_STATUSES: Record<ReservationStatus, string> = { active: 'Reserved', converted: 'Sold', expired: 'Ran out', cancelled: 'Cancelled' };
export const INSTALLMENT_STATUSES: Record<InstallmentStatus, string> = { paid: 'Paid', overdue: 'Overdue', partially_paid: 'Partly paid', due: 'Due today', upcoming: 'Coming up', waiting: 'Waiting for the building' };
export const PAYMENT_STATUSES: Record<PaymentStatus, string> = { pending_confirmation: 'Finance is checking', confirmed: 'Confirmed', rejected: 'Sent back', reversed: 'Undone' };
export const PAYMENT_METHODS: Record<PaymentMethod, string> = { bank_transfer: 'Bank transfer', cash: 'Cash', mobile_money: 'Mobile money', cheque: 'Cheque' };
export const TRIGGERS: Record<StageTrigger, string> = { on_signing: 'On signing', after_signing: 'Some time after signing', on_date: 'On a fixed date', milestone: 'When the building reaches a stage' };
// Suggestions only; any other name can be typed.
export const BANKS = [
  'Commercial Bank of Ethiopia', 'Awash Bank', 'Bank of Abyssinia', 'Dashen Bank', 'Cooperative Bank of Oromia', 'Hibret Bank', 'Wegagen Bank', 'Nib International Bank', 'Zemen Bank', 'Oromia Bank', 'Berhan Bank', 'Bunna Bank', 'Abay Bank', 'Telebirr', 'M-Pesa',
];
export const MILESTONES = ['Foundation finished', 'Structure finished', 'Roof finished', 'Walls and plaster finished', 'Finishing work finished', 'Ready for hand-over'];
