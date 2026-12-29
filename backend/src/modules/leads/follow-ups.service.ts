import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { withNames, withoutNulls } from '../../common/db';
import { todayFor } from '../../common/day';
import { toPage } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { ownedBy, OwnershipService } from '../access/ownership';
import { applyScope, assertInScope, scopeWhere } from '../access/scope';
import { User } from '../users/user.entity';
import { ActivityType } from './customer-activity.entity';
import { CompleteFollowUpDto, CreateFollowUpDto, FollowUpQueryDto, NextFollowUpDto, UpdateFollowUpDto } from './dto/tracking.dto';
import { FollowUp, FollowUpStatus, FollowUpType } from './follow-up.entity';
import { HistoryService } from './history.service';
import { LeadAccessService } from './lead-access.service';
import { customerCard } from './subject';

const DEFAULT_TITLES: Record<FollowUpType, string> = {
  [FollowUpType.Call]: 'Call',
  [FollowUpType.Message]: 'Send a message to',
  [FollowUpType.Meeting]: 'Meet',
  [FollowUpType.SendInfo]: 'Send information to',
  [FollowUpType.Paperwork]: 'Sort out paperwork with',
  [FollowUpType.Other]: 'Follow up with',
};

type Owner = Pick<User | AuthUser, 'id' | 'companyId' | 'teamId' | 'branchId'>;

@Injectable()
export class FollowUpsService {
  constructor(
    @InjectRepository(FollowUp) private readonly repo: Repository<FollowUp>,
    private readonly access: LeadAccessService,
    private readonly ownership: OwnershipService,
    private readonly history: HistoryService,
  ) {}

  async list(user: AuthUser, query: FollowUpQueryDto) {
    const qb = this.scoped(user);
    await this.applyView(qb, user, query.view ?? 'open');
    for (const key of ['status', 'type', 'ownerUserId', 'customerId', 'leadId'] as const) {
      if (query[key]) qb.andWhere(`f.${key} = :${key}`, { [key]: query[key] });
    }
    if (query.q) {
      const q = `%${query.q.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('f.title ILIKE :q', { q }).orWhere('customer.fullName ILIKE :q', { q }).orWhere('customer.phone LIKE :q', { q })));
    }
    if (query.view === 'done') qb.orderBy('f.closedAt', 'DESC');
    else qb.orderBy('f.dueAt', 'ASC');
    const [rows, total] = await qb.addOrderBy('f.id').skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    return toPage(await this.views(rows), total, query);
  }

  async summary(user: AuthUser, ownerUserId?: string) {
    const { start, end } = await todayFor(this.repo.manager, user.id);
    const qb = this.repo.createQueryBuilder('f').where("f.status = 'open'");
    applyScope(qb, 'f', user, 'follow_ups.read');
    if (ownerUserId) qb.andWhere('f.ownerUserId = :ownerUserId', { ownerUserId });
    return qb
      .select('COUNT(*)::int', 'open')
      .addSelect('COUNT(*) FILTER (WHERE f.dueAt < now())::int', 'overdue')
      .addSelect('COUNT(*) FILTER (WHERE f.dueAt >= :start AND f.dueAt < :end)::int', 'today')
      .addSelect(`COUNT(*) FILTER (WHERE f.dueAt >= :end AND f.dueAt < :end::timestamptz + interval '7 days')::int`, 'nextWeek')
      .setParameters({ start, end })
      .getRawOne<{ open: number; overdue: number; today: number; nextWeek: number }>();
  }

  async findOne(user: AuthUser, id: string, permission = 'follow_ups.read') {
    const row = await this.repo.findOne({ where: scopeWhere<FollowUp>(user, 'follow_ups.read').map((w) => ({ ...w, id })), relations: { customer: true, lead: true } });
    if (!row) throw new NotFoundException({ code: 'FOLLOW_UP_NOT_FOUND', message: 'Follow-up not found' });
    if (permission !== 'follow_ups.read') assertInScope(user, permission, row as unknown as Record<string, unknown>);
    return row;
  }

  async view(user: AuthUser, id: string) {
    return (await this.views([await this.findOne(user, id)]))[0];
  }

  async create(user: AuthUser, dto: CreateFollowUpDto) {
    const { lead, customer } = await this.access.subject(user, dto);
    const owner = dto.ownerUserId && dto.ownerUserId !== user.id ? await this.ownership.assignee(user, 'follow_ups.manage', dto.ownerUserId) : user;
    const id = await this.repo.manager.transaction((m) => this.plan(m, user, owner, { customerId: customer.id, customerName: customer.fullName, leadId: lead?.id ?? null }, dto));
    return this.created(user, id);
  }

  // Adds a follow-up inside a bigger step, such as closing a visit.
  async plan(
    m: EntityManager,
    user: AuthUser,
    owner: Owner,
    who: { customerId: string; customerName: string; leadId: string | null },
    dto: NextFollowUpDto & { important?: boolean },
  ) {
    const type = dto.type ?? FollowUpType.Call;
    const row = await m.getRepository(FollowUp).save(
      m.getRepository(FollowUp).create({
        ...ownedBy(owner),
        customerId: who.customerId,
        leadId: who.leadId,
        type,
        title: dto.title?.trim() || `${DEFAULT_TITLES[type]} ${who.customerName}`,
        notes: dto.notes ?? null,
        dueAt: new Date(dto.dueAt),
        important: dto.important ?? false,
        createdById: user.id,
      }),
    );
    await this.history.record(m, user, { ...who, type: ActivityType.FollowUp, body: row.title, meta: { event: 'planned', followUpId: row.id, dueAt: row.dueAt } });
    return row.id;
  }

  async update(user: AuthUser, id: string, dto: UpdateFollowUpDto) {
    const row = await this.openOne(user, id);
    const { ownerUserId, dueAt, ...rest } = dto;
    const next: Partial<FollowUp> = withoutNulls(rest, ['title', 'type', 'important']);
    if (next.title !== undefined && !next.title.trim()) delete next.title;
    if (dueAt) next.dueAt = new Date(dueAt);
    if (ownerUserId && ownerUserId !== row.ownerUserId) Object.assign(next, ownedBy(await this.ownership.assignee(user, 'follow_ups.manage', ownerUserId)));
    if (Object.keys(next).length) await this.repo.update({ id }, next);
    return this.created(user, id);
  }

  async complete(user: AuthUser, id: string, dto: CompleteFollowUpDto) {
    const row = await this.openOne(user, id);
    await this.repo.manager.transaction(async (m) => {
      await this.close(m, user, id, FollowUpStatus.Done, dto.result);
      const who = { customerId: row.customerId, customerName: row.customer.fullName, leadId: row.leadId };
      await this.history.record(m, user, {
        ...who,
        type: ActivityType.FollowUp,
        body: dto.result?.trim() || row.title,
        outcome: dto.outcome,
        meta: { event: 'done', followUpId: id, title: row.title },
      });
      if (dto.nextFollowUp) await this.plan(m, user, await this.ownerOf(m, row, user), who, dto.nextFollowUp);
    });
    return this.created(user, id);
  }

  async cancel(user: AuthUser, id: string, reason?: string) {
    const row = await this.openOne(user, id);
    await this.repo.manager.transaction(async (m) => {
      await this.close(m, user, id, FollowUpStatus.Cancelled, reason);
      await this.history.record(m, user, {
        customerId: row.customerId,
        leadId: row.leadId,
        type: ActivityType.FollowUp,
        body: reason?.trim() || row.title,
        meta: { event: 'cancelled', followUpId: id, title: row.title },
      });
    });
    return this.created(user, id);
  }

  async views(rows: FollowUp[]) {
    const named = await withNames(this.repo.manager, rows, { ownerUserId: 'ownerName', closedById: 'closedByName' });
    return named.map(({ lead, customer, ...f }) => ({ ...f, customer: customerCard(customer), leadStage: lead?.stage ?? null, overdue: f.status === FollowUpStatus.Open && f.dueAt < new Date() }));
  }

  // Two people finishing the same follow-up: the second one gets a 409.
  private async close(m: EntityManager, user: AuthUser, id: string, status: FollowUpStatus, result?: string) {
    const { affected } = await m.getRepository(FollowUp).update({ id, status: FollowUpStatus.Open }, { status, result: result?.trim() || null, closedAt: new Date(), closedById: user.id });
    if (!affected) throw this.alreadyClosed();
  }

  private async openOne(user: AuthUser, id: string) {
    const row = await this.findOne(user, id, 'follow_ups.manage');
    if (row.status !== FollowUpStatus.Open) throw this.alreadyClosed();
    return row;
  }

  private alreadyClosed() {
    return new ConflictException({ code: 'FOLLOW_UP_CLOSED', message: 'This follow-up is already closed' });
  }

  // The next step stays with whoever had this one.
  private async ownerOf(m: EntityManager, row: FollowUp, fallback: Owner): Promise<Owner> {
    return (row.ownerUserId && (await m.getRepository(User).findOneBy({ id: row.ownerUserId }))) || fallback;
  }

  // The result of a write, read without the scope: handing one on can take it out of your view.
  private async created(user: AuthUser, id: string) {
    const row = await this.repo.findOneOrFail({ where: { id, companyId: user.companyId }, relations: { customer: true, lead: true } });
    return (await this.views([row]))[0];
  }

  private scoped(user: AuthUser) {
    const qb = this.repo.createQueryBuilder('f').leftJoinAndSelect('f.customer', 'customer').leftJoinAndSelect('f.lead', 'lead');
    return applyScope(qb, 'f', user, 'follow_ups.read');
  }

  private async applyView(qb: SelectQueryBuilder<FollowUp>, user: AuthUser, view: NonNullable<FollowUpQueryDto['view']>) {
    if (view === 'all') return;
    if (view === 'done') return void qb.andWhere("f.status = 'done'");
    qb.andWhere("f.status = 'open'");
    if (view === 'open') return;
    if (view === 'overdue') return void qb.andWhere('f.dueAt < now()');
    const { start, end } = await todayFor(this.repo.manager, user.id);
    if (view === 'today') qb.andWhere('f.dueAt >= :start AND f.dueAt < :end', { start, end });
    if (view === 'upcoming') qb.andWhere('f.dueAt >= :end', { end });
  }
}
