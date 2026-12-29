import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { withNames } from '../../common/db';
import { PageQueryDto, toPage } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { ActivityType, CONTACT_TYPES, ContactDirection, ContactOutcome, CustomerActivity } from './customer-activity.entity';
import { Lead } from './lead.entity';
import { isClosed, LeadStage, stageRank } from './pipeline';

export interface HistoryEntry {
  customerId: string;
  leadId?: string | null;
  type: ActivityType;
  body: string;
  direction?: ContactDirection | null;
  outcome?: ContactOutcome | null;
  meta?: Record<string, unknown> | null;
  occurredAt?: Date;
}

// Who did it. The id is empty for what Real Estate Sky does by itself, such as ending a reservation.
export type HistoryActor = { id: string | null; companyId: string };

const FAILED = [ContactOutcome.NoAnswer, ContactOutcome.WrongNumber];

// Writes the customer history and keeps the lead's dates in step with it.
@Injectable()
export class HistoryService {
  constructor(@InjectRepository(CustomerActivity) private readonly repo: Repository<CustomerActivity>) {}

  async record(m: EntityManager, user: HistoryActor, entry: HistoryEntry) {
    const occurredAt = entry.occurredAt ?? new Date();
    const row = await m.getRepository(CustomerActivity).save(
      m.getRepository(CustomerActivity).create({
        companyId: user.companyId,
        userId: user.id,
        customerId: entry.customerId,
        leadId: entry.leadId ?? null,
        type: entry.type,
        body: entry.body,
        direction: entry.direction ?? null,
        outcome: entry.outcome ?? null,
        meta: entry.meta ?? null,
        occurredAt,
      }),
    );
    if (!entry.leadId) return row;

    await m.query(`UPDATE leads SET last_activity_at = GREATEST(last_activity_at, $2) WHERE id = $1`, [entry.leadId, occurredAt]);
    if (this.reachedCustomer(entry)) {
      await m.query(
        `UPDATE leads SET first_contacted_at = LEAST(COALESCE(first_contacted_at, $2), $2), last_contacted_at = GREATEST(COALESCE(last_contacted_at, $2), $2) WHERE id = $1`,
        [entry.leadId, occurredAt],
      );
      await this.advance(m, user, entry.leadId, LeadStage.Contacted);
    }
    return row;
  }

  // Moves an open lead forward to a stage it has clearly reached. Never moves it back.
  async advance(m: EntityManager, user: HistoryActor, leadId: string, to: LeadStage) {
    const lead = await m.getRepository(Lead).findOne({ where: { id: leadId }, lock: { mode: 'pessimistic_write' } });
    if (!lead || isClosed(lead.stage) || stageRank(lead.stage) >= stageRank(to)) return;
    await m.getRepository(Lead).update({ id: leadId }, { stage: to, stageChangedAt: new Date() });
    await this.record(m, user, {
      customerId: lead.customerId,
      leadId,
      type: ActivityType.StageChange,
      body: '',
      meta: { from: lead.stage, to, automatic: true },
    });
  }

  async page(where: { companyId: string; customerId?: string; leadId?: string }, query: PageQueryDto) {
    const [rows, total] = await this.repo.findAndCount({
      where,
      order: { occurredAt: 'DESC', createdAt: 'DESC' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return toPage(await withNames(this.repo.manager, rows, { userId: 'userName' }), total, query);
  }

  // A call that nobody answered isn't contact. A message sent, a meeting held or a visit made is.
  private reachedCustomer(e: HistoryEntry) {
    if (e.outcome && FAILED.includes(e.outcome)) return false;
    if (CONTACT_TYPES.includes(e.type)) return true;
    if (e.type === ActivityType.FollowUp) return !!e.outcome;
    return e.type === ActivityType.Visit && e.meta?.event === 'completed';
  }
}
