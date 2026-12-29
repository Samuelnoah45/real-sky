import type { PlanStage } from '@/api/types';
import { day, numberOrNull, santim } from '@/lib/format';

export const newStage = (percent = 0): PlanStage => ({ label: '', percent, trigger: 'on_signing', after: 1, unit: 'months', date: '', milestone: '' });
// Percentages are added up in hundredths, so 33.33 + 33.33 + 33.34 is exactly 100.
export const totalPercent = (stages: PlanStage[]) => stages.reduce((n, s) => n + santim(Number(s.percent) || 0), 0) / 100;

// Sends only what each kind of stage uses.
export const stageBody = (s: PlanStage) => ({
  label: s.label,
  percent: Number(s.percent),
  trigger: s.trigger,
  ...(s.trigger === 'after_signing' ? { after: numberOrNull(s.after ?? ''), unit: s.unit } : {}),
  ...(s.trigger === 'on_date' ? { date: s.date || null } : {}),
  ...(s.trigger === 'milestone' ? { milestone: s.milestone } : {}),
});

export function whenText(s: PlanStage): string {
  if (s.trigger === 'on_signing') return 'on signing';
  if (s.trigger === 'after_signing') return `${s.after} ${s.after === 1 ? s.unit?.slice(0, -1) : s.unit} after signing`;
  if (s.trigger === 'on_date') return `on ${day(s.date)}`;
  return `when: ${s.milestone}`;
}

// Splits what's left of 100% into equal monthly payments. The last one takes the rounding.
export function monthly(left: number, months: number, firstAfter: number): PlanStage[] {
  const each = Math.floor(santim(left) / months);
  return Array.from({ length: months }, (_, i) => ({
    ...newStage((i === months - 1 ? santim(left) - each * (months - 1) : each) / 100),
    label: `Month ${i + 1}`,
    trigger: 'after_signing' as const,
    after: firstAfter + i,
  }));
}
