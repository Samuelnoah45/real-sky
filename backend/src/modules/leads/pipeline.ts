// The lead pipeline: its stages and the rules for moving between them.

// Order matters: PostgreSQL sorts the enum in this order, and reports rely on it.
export enum LeadStage {
  New = 'new',
  Contacted = 'contacted',
  SiteVisit = 'site_visit',
  Reserved = 'reserved',
  ContractSigned = 'contract_signed',
  Paying = 'paying',
  HandedOver = 'handed_over',
  Lost = 'lost',
}

export const STAGE_ORDER = Object.values(LeadStage);

// Finished leads. Everything else is open.
export const CLOSED_STAGES = [LeadStage.HandedOver, LeadStage.Lost];

// Stages where a salesperson still has to win the customer. Reminders about quiet leads
// cover these only: a buyer paying installments for two years isn't a neglected lead.
export const SELLING_STAGES = [LeadStage.New, LeadStage.Contacted, LeadStage.SiteVisit, LeadStage.Reserved];

export enum LostReason {
  Price = 'price',
  Financing = 'financing',
  Location = 'location',
  BoughtElsewhere = 'bought_elsewhere',
  NotReady = 'not_ready',
  Unreachable = 'unreachable',
  Duplicate = 'duplicate',
  Other = 'other',
}

export const stageRank = (stage: LeadStage) => STAGE_ORDER.indexOf(stage);
export const isClosed = (stage: LeadStage) => CLOSED_STAGES.includes(stage);
// A signed contract is what counts as a sale.
export const isWon = (stage: LeadStage) => stage !== LeadStage.Lost && stageRank(stage) >= stageRank(LeadStage.ContractSigned);
// From "Reserved" on, the lead holds one home, and no other lead can.
export const holdsHome = (stage: LeadStage) => stage !== LeadStage.Lost && stageRank(stage) >= stageRank(LeadStage.Reserved);

export interface StageMove {
  from: LeadStage;
  to: LeadStage;
  unitId: string | null;
  lostReason?: LostReason | null;
}

// Returns why a move isn't allowed, or null when it is. Moving backwards is allowed, since
// deals do slip and people correct mistakes; every move is kept in the lead's history.
export function moveProblem(move: StageMove): { code: string; message: string } | null {
  if (move.from === move.to) return { code: 'SAME_STAGE', message: 'The lead is already in this stage' };
  if (move.to === LeadStage.Lost && !move.lostReason) return { code: 'LOST_REASON_REQUIRED', message: 'Say why the lead was lost' };
  if (holdsHome(move.to) && !move.unitId) {
    return { code: 'HOME_REQUIRED', message: 'Pick the home first, then move the lead to this stage' };
  }
  return null;
}
