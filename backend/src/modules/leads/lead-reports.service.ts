import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthUser } from '../access/auth-user';
import { applyScope } from '../access/scope';
import { ReportQueryDto } from './dto/tracking.dto';
import { Lead } from './lead.entity';
import { LeadStage, STAGE_ORDER } from './pipeline';

interface Totals {
  leads: number;
  contacted: number;
  visited: number;
  won: number;
  lost: number;
  value: number;
  hoursToContact: number | null;
}
type Row = Totals & { key: string | null; name: string | null };

// Share of finished leads that were won. Open leads don't count yet.
const withRate = <T extends { won: number; lost: number }>(row: T) => ({ ...row, winRate: row.won + row.lost ? Math.round((row.won / (row.won + row.lost)) * 100) : null });

// How the leads added in a period are doing, inside the caller's leads.read scope.
@Injectable()
export class LeadReportsService {
  constructor(@InjectRepository(Lead) private readonly repo: Repository<Lead>) {}

  async report(user: AuthUser, query: ReportQueryDto) {
    const qb = this.repo.createQueryBuilder('l').select('l.id', 'id');
    applyScope(qb, 'l', user, 'leads.read');
    if (query.from) qb.andWhere('l.createdAt >= :from', { from: new Date(query.from) });
    if (query.to) qb.andWhere('l.createdAt < :to', { to: new Date(query.to) });
    for (const key of ['siteId', 'branchId', 'teamId'] as const) if (query[key]) qb.andWhere(`l.${key} = :${key}`, { [key]: query[key] });
    const [sql, params] = qb.getQueryAndParameters();

    // One row per lead with everything the groups below need. "furthest" is the last stage it
    // got to before it was lost, so a lead lost after a site visit still counts as visited.
    const base = `WITH r AS (
      SELECT l.id, l.source, l.site_id, l.owner_user_id, l.brought_in_by_id, l.stage, l.lost_reason, l.first_contacted_at, l.created_at, l.won_at,
             CASE WHEN l.won_at IS NOT NULL THEN COALESCE(sale.final_price, u.price, l.budget, 0) ELSE 0 END AS value,
             GREATEST(CASE WHEN l.stage <> 'lost' THEN l.stage END, h.furthest, CASE WHEN l.first_contacted_at IS NOT NULL THEN 'contacted'::lead_stage END, 'new'::lead_stage) AS furthest,
             EXISTS (SELECT 1 FROM visits v WHERE v.lead_id = l.id AND v.status = 'completed') AS visited
      FROM leads l
      LEFT JOIN units u ON u.id = l.unit_id
      LEFT JOIN sales sale ON sale.lead_id = l.id AND sale.status <> 'cancelled'
      LEFT JOIN LATERAL (
        SELECT MAX(s.stage) AS furthest FROM customer_activities a
        CROSS JOIN LATERAL (VALUES ((a.meta->>'from')::lead_stage), ((a.meta->>'to')::lead_stage)) AS s(stage)
        WHERE a.lead_id = l.id AND a.type = 'stage_change' AND s.stage <> 'lost'
      ) h ON true
      WHERE l.id IN (${sql})
    )`;
    const totals = `COUNT(*)::int AS leads, COUNT(r.first_contacted_at)::int AS contacted, COUNT(*) FILTER (WHERE r.visited)::int AS visited,
      COUNT(r.won_at)::int AS won, COUNT(*) FILTER (WHERE r.stage = 'lost')::int AS lost, COALESCE(SUM(r.value), 0)::float8 AS value,
      ROUND((EXTRACT(EPOCH FROM percentile_cont(0.5) WITHIN GROUP (ORDER BY GREATEST(r.first_contacted_at - r.created_at, interval '0'))) / 3600)::numeric, 1)::float8 AS "hoursToContact"`;
    const run = <T>(rest: string): Promise<T[]> => this.repo.query(`${base} ${rest}`, params);

    const [[total], furthest, bySource, bySite, byPerson, broughtIn, lostReasons, overdue] = await Promise.all([
      run<Totals>(`SELECT ${totals} FROM r`),
      run<{ stage: LeadStage; n: number }>(`SELECT furthest AS stage, COUNT(*)::int AS n FROM r GROUP BY 1`),
      run<Row>(`SELECT source AS key, source AS name, ${totals} FROM r GROUP BY 1 ORDER BY leads DESC, key`),
      run<Row>(`SELECT r.site_id AS key, s.name AS name, ${totals} FROM r LEFT JOIN sites s ON s.id = r.site_id GROUP BY 1, 2 ORDER BY leads DESC, name`),
      run<Row>(`SELECT r.owner_user_id AS key, p.full_name AS name, ${totals} FROM r LEFT JOIN users p ON p.id = r.owner_user_id GROUP BY 1, 2`),
      run<{ key: string; name: string; n: number; won: number }>(`SELECT r.brought_in_by_id AS key, p.full_name AS name, COUNT(*)::int AS n, COUNT(r.won_at)::int AS won FROM r JOIN users p ON p.id = r.brought_in_by_id GROUP BY 1, 2`),
      run<{ reason: string; n: number }>(`SELECT lost_reason AS reason, COUNT(*)::int AS n FROM r WHERE stage = 'lost' GROUP BY 1 ORDER BY n DESC, reason`),
      run<{ key: string; n: number }>(`SELECT f.owner_user_id AS key, COUNT(*)::int AS n FROM follow_ups f JOIN r ON r.id = f.lead_id WHERE f.status = 'open' AND f.due_at < now() GROUP BY 1`),
    ]);

    // Someone can bring customers in without working any lead now, and the other way round.
    const none = { leads: 0, contacted: 0, visited: 0, won: 0, lost: 0, value: 0, hoursToContact: null };
    const people = new Map<string, Row>(byPerson.filter((p) => p.key).map((p) => [p.key!, p]));
    for (const b of broughtIn) if (!people.has(b.key)) people.set(b.key, { ...none, key: b.key, name: b.name });

    // Funnel: a lead that reached a stage has passed all the ones before it.
    const open: LeadStage[] = STAGE_ORDER.filter((s) => s !== LeadStage.Lost);
    const funnel = open.map((stage, i) => ({ stage, count: furthest.filter((f) => open.indexOf(f.stage) >= i).reduce((n, f) => n + f.n, 0) }));

    return {
      total: withRate(total),
      funnel,
      bySource: bySource.map(withRate),
      bySite: bySite.map(withRate),
      byPerson: [...people.values()]
        .map((p) => {
          const brought = broughtIn.find((b) => b.key === p.key);
          return { ...withRate(p), broughtIn: brought?.n ?? 0, broughtInWon: brought?.won ?? 0, overdueFollowUps: overdue.find((o) => o.key === p.key)?.n ?? 0 };
        })
        .sort((a, b) => b.won - a.won || b.broughtIn - a.broughtIn || b.leads - a.leads || (a.name ?? '').localeCompare(b.name ?? '')),
      lostReasons,
    };
  }
}
