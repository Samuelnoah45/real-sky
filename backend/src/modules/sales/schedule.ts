// Payment schedules: turning a plan's stages into installments, and spreading the money
// received over them. Pure functions, with amounts counted in santim so nothing is lost
// to rounding.
import { addDays, addMonths } from '../../common/day';

export enum StageTrigger {
  // Due on the day the contract is signed.
  OnSigning = 'on_signing',
  // Due some days or months after signing.
  AfterSigning = 'after_signing',
  // Due on a fixed date, the same for every buyer.
  OnDate = 'on_date',
  // Due when the building work reaches a point, such as "Roof finished".
  Milestone = 'milestone',
}

export interface PlanStage {
  label: string;
  percent: number;
  trigger: StageTrigger;
  after?: number | null;
  unit?: 'days' | 'months' | null;
  date?: string | null;
  milestone?: string | null;
}

export interface ScheduledPart {
  sequence: number;
  label: string;
  amount: number;
  // Empty while a building stage hasn't been reached.
  dueOn: string | null;
  milestone: string | null;
}

export type InstallmentStatus = 'paid' | 'overdue' | 'partially_paid' | 'due' | 'upcoming' | 'waiting';

export const toSantim = (amount: number) => Math.round(amount * 100);
export const fromSantim = (santim: number) => santim / 100;
const basisPoints = (percent: number) => Math.round(percent * 100);

// Returns why a set of stages can't be used, or null when it can.
export function stagesProblem(stages: PlanStage[]): { code: string; message: string } | null {
  const total = stages.reduce((n, s) => n + basisPoints(s.percent), 0);
  if (total !== 10_000) return { code: 'PLAN_NOT_100', message: `The stages add up to ${total / 100}%. They have to add up to 100%.` };
  for (const s of stages) {
    if (s.trigger === StageTrigger.AfterSigning && (!s.after || !s.unit)) return { code: 'STAGE_INCOMPLETE', message: `Say how long after signing "${s.label}" is due` };
    if (s.trigger === StageTrigger.OnDate && !s.date) return { code: 'STAGE_INCOMPLETE', message: `Pick the date "${s.label}" is due` };
    if (s.trigger === StageTrigger.Milestone && !s.milestone?.trim()) return { code: 'STAGE_INCOMPLETE', message: `Say which building stage makes "${s.label}" due` };
  }
  return null;
}

// Keeps only what each kind of stage uses.
export function cleanStage(s: PlanStage): PlanStage {
  const base = { label: s.label.trim(), percent: s.percent, trigger: s.trigger };
  if (s.trigger === StageTrigger.AfterSigning) return { ...base, after: s.after, unit: s.unit };
  if (s.trigger === StageTrigger.OnDate) return { ...base, date: s.date };
  if (s.trigger === StageTrigger.Milestone) return { ...base, milestone: s.milestone!.trim() };
  return base;
}

function dueOn(s: PlanStage, signedOn: string): string | null {
  switch (s.trigger) {
    case StageTrigger.OnSigning:
      return signedOn;
    case StageTrigger.AfterSigning:
      return s.unit === 'months' ? addMonths(signedOn, s.after!) : addDays(signedOn, s.after!);
    case StageTrigger.OnDate:
      return s.date!;
    default:
      return null;
  }
}

// Splits a price over the stages. Each amount is rounded down to whole santim and the last
// stage takes what is left, so the parts always add up to the price.
export function buildSchedule(stages: PlanStage[], price: number, signedOn: string): ScheduledPart[] {
  const total = BigInt(toSantim(price));
  let used = 0n;
  return stages.map((s, i) => {
    const part = i === stages.length - 1 ? total - used : (total * BigInt(basisPoints(s.percent))) / 10_000n;
    used += part;
    return { sequence: i + 1, label: s.label, amount: fromSantim(Number(part)), dueOn: dueOn(s, signedOn), milestone: s.trigger === StageTrigger.Milestone ? s.milestone! : null };
  });
}

interface Payable {
  sequence: number;
  amount: number;
  dueOn: string | null;
}

// Money goes to the installment that is due first, and what's left over to the next one.
// Installments waiting for a building stage come last.
export function spread<T extends Payable>(installments: T[], paid: number): Map<T, number> {
  let left = toSantim(paid);
  const out = new Map<T, number>();
  const order = [...installments].sort((a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') || a.sequence - b.sequence);
  for (const i of order) {
    const part = Math.max(0, Math.min(left, toSantim(i.amount)));
    out.set(i, fromSantim(part));
    left -= part;
  }
  return out;
}

export function installmentStatus(i: { amount: number; paidAmount: number; dueOn: string | null }, today: string): InstallmentStatus {
  if (i.paidAmount >= i.amount) return 'paid';
  if (i.dueOn && i.dueOn < today) return 'overdue';
  if (i.paidAmount > 0) return 'partially_paid';
  if (!i.dueOn) return 'waiting';
  return i.dueOn === today ? 'due' : 'upcoming';
}
