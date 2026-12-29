import { addMonths } from '../../common/day';
import { buildSchedule, installmentStatus, PlanStage, spread, stagesProblem, StageTrigger } from './schedule';

const stage = (percent: number, over: Partial<PlanStage> = {}): PlanStage => ({ label: 'Part', percent, trigger: StageTrigger.OnSigning, ...over });

describe('payment schedules', () => {
  it('needs stages that add up to exactly 100%', () => {
    expect(stagesProblem([stage(30), stage(70)])).toBeNull();
    expect(stagesProblem([stage(33.33), stage(33.33), stage(33.34)])).toBeNull();
    expect(stagesProblem([stage(30), stage(60)])).toMatchObject({ code: 'PLAN_NOT_100', message: expect.stringContaining('90%') });
    expect(stagesProblem([stage(50), stage(50.01)])?.code).toBe('PLAN_NOT_100');
  });

  it('needs what each kind of stage depends on', () => {
    expect(stagesProblem([stage(100, { trigger: StageTrigger.AfterSigning, after: 3 })])?.code).toBe('STAGE_INCOMPLETE');
    expect(stagesProblem([stage(100, { trigger: StageTrigger.OnDate })])?.code).toBe('STAGE_INCOMPLETE');
    expect(stagesProblem([stage(100, { trigger: StageTrigger.Milestone, milestone: ' ' })])?.code).toBe('STAGE_INCOMPLETE');
  });

  it('gives every part a due date, except the ones waiting for a building stage', () => {
    const parts = buildSchedule(
      [
        stage(20),
        stage(20, { trigger: StageTrigger.AfterSigning, after: 1, unit: 'months' }),
        stage(20, { trigger: StageTrigger.AfterSigning, after: 45, unit: 'days' }),
        stage(20, { trigger: StageTrigger.OnDate, date: '2027-09-11' }),
        stage(20, { trigger: StageTrigger.Milestone, milestone: 'Roof finished' }),
      ],
      9_500_000,
      '2027-01-31',
    );
    expect(parts.map((p) => p.dueOn)).toEqual(['2027-01-31', '2027-02-28', '2027-03-17', '2027-09-11', null]);
    expect(parts[4].milestone).toBe('Roof finished');
  });

  it.each([9_999_999.99, 100, 12_345_678.91, 999_999_999_999.99])('splits %d without losing a santim', (price) => {
    const thirds = [stage(33.33), stage(33.33), stage(33.34)];
    const cents = buildSchedule(thirds, price, '2027-01-01').reduce((n, p) => n + Math.round(p.amount * 100), 0);
    expect(cents).toBe(Math.round(price * 100));
  });

  it('puts money on what is due first, then on the next one', () => {
    const a = { sequence: 1, amount: 100, dueOn: '2027-01-01' };
    const roof = { sequence: 2, amount: 100, dueOn: null };
    const c = { sequence: 3, amount: 100, dueOn: '2027-02-01' };
    const got = spread([a, roof, c], 150.5);
    expect([got.get(a), got.get(c), got.get(roof)]).toEqual([100, 50.5, 0]);
    expect([...spread([a, roof, c], 0).values()]).toEqual([0, 0, 0]);
    expect(spread([a, roof, c], 300).get(roof)).toBe(100);
  });

  it('says where each installment stands', () => {
    const at = (paidAmount: number, dueOn: string | null) => installmentStatus({ amount: 100, paidAmount, dueOn }, '2027-01-10');
    expect([at(100, '2027-01-01'), at(50, '2027-01-01'), at(0, '2027-01-10'), at(50, '2027-02-01'), at(0, '2027-02-01'), at(0, null)]).toEqual(['paid', 'overdue', 'due', 'partially_paid', 'upcoming', 'waiting']);
  });

  it('counts months the way a calendar does', () => {
    expect([addMonths('2027-01-31', 1), addMonths('2027-11-30', 3), addMonths('2028-01-31', 1), addMonths('2027-05-15', 12)]).toEqual(['2027-02-28', '2028-02-29', '2028-02-29', '2028-05-15']);
  });
});
