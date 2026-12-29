import { grantsWithin } from '../access/permissions';
import { SYSTEM_ROLES } from '../roles/system-roles';
import { isClosed, isWon, LeadStage, LostReason, moveProblem, holdsHome } from './pipeline';

describe('lead pipeline', () => {
  const move = (from: LeadStage, to: LeadStage, more = {}) => moveProblem({ from, to, unitId: null, ...more })?.code ?? null;

  it('needs a reason to lose a lead', () => {
    expect(move(LeadStage.New, LeadStage.Lost)).toBe('LOST_REASON_REQUIRED');
    expect(move(LeadStage.New, LeadStage.Lost, { lostReason: LostReason.Price })).toBeNull();
  });

  it('needs a home from Reserved on', () => {
    expect(move(LeadStage.SiteVisit, LeadStage.Reserved)).toBe('HOME_REQUIRED');
    expect(move(LeadStage.SiteVisit, LeadStage.Reserved, { unitId: 'p' })).toBeNull();
    expect(holdsHome(LeadStage.SiteVisit)).toBe(false);
    expect(holdsHome(LeadStage.Lost)).toBe(false);
  });

  it('allows moving back and reopening, but not a move to the same stage', () => {
    expect(move(LeadStage.Reserved, LeadStage.Contacted)).toBeNull();
    expect(move(LeadStage.Lost, LeadStage.Contacted)).toBeNull();
    expect(move(LeadStage.New, LeadStage.New)).toBe('SAME_STAGE');
  });

  it('counts a signed contract as won, and only handed over and lost as closed', () => {
    expect([LeadStage.Reserved, LeadStage.ContractSigned, LeadStage.Paying, LeadStage.HandedOver, LeadStage.Lost].map(isWon)).toEqual([false, true, true, true, false]);
    expect([LeadStage.Paying, LeadStage.HandedOver, LeadStage.Lost].map(isClosed)).toEqual([false, true, true]);
  });

  it('keeps salespeople and front desk inside what a sales manager may grant', () => {
    const grants = (key: string) => SYSTEM_ROLES.find((r) => r.key === key)!.grants;
    expect(grantsWithin(grants('sales_agent'), grants('sales_manager'))).toBe(true);
    expect(grantsWithin(grants('front_desk'), grants('sales_manager'))).toBe(true);
    expect(grantsWithin(grants('sales_manager'), grants('branch_manager'))).toBe(true);
  });
});
