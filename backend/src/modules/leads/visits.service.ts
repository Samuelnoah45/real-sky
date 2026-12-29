import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { withNames, withoutNulls } from '../../common/db';
import { todayFor } from '../../common/day';
import { toPage } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { ownedBy, OwnershipService } from '../access/ownership';
import { applyScope, assertInScope, scopeWhere } from '../access/scope';
import { SitesService } from '../sites/sites.service';
import { User } from '../users/user.entity';
import { ActivityType } from './customer-activity.entity';
import { CloseVisitDto, CompleteVisitDto, CreateVisitDto, NextFollowUpDto, UpdateVisitDto, VisitQueryDto } from './dto/tracking.dto';
import { FollowUpsService } from './follow-ups.service';
import { HistoryService } from './history.service';
import { LeadAccessService } from './lead-access.service';
import { LeadStage } from './pipeline';
import { customerCard, placeCard } from './subject';
import { Visit, VisitKind, VisitStatus } from './visit.entity';

const RELATIONS = { customer: true, lead: true, site: true, building: true, unit: true } as const;
// People book a visit for "now" and press Save a little later.
const GRACE_MS = 10 * 60_000;

@Injectable()
export class VisitsService {
  constructor(
    @InjectRepository(Visit) private readonly repo: Repository<Visit>,
    private readonly access: LeadAccessService,
    private readonly ownership: OwnershipService,
    private readonly sites: SitesService,
    private readonly history: HistoryService,
    private readonly followUps: FollowUpsService,
  ) {}

  async list(user: AuthUser, query: VisitQueryDto) {
    const qb = this.repo.createQueryBuilder('v');
    for (const relation of Object.keys(RELATIONS)) qb.leftJoinAndSelect(`v.${relation}`, relation);
    applyScope(qb, 'v', user, 'visits.read');
    const view = query.view ?? 'all';
    await this.applyView(qb, user, view);
    for (const key of ['status', 'ownerUserId', 'siteId', 'customerId', 'leadId'] as const) {
      if (query[key]) qb.andWhere(`v.${key} = :${key}`, { [key]: query[key] });
    }
    if (query.from) qb.andWhere('v.scheduledAt >= :from', { from: new Date(query.from) });
    if (query.to) qb.andWhere('v.scheduledAt < :to', { to: new Date(query.to) });
    if (query.q) {
      const q = `%${query.q.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('customer.fullName ILIKE :q', { q }).orWhere('customer.phone LIKE :q', { q }).orWhere('unit.code ILIKE :q', { q })));
    }
    qb.orderBy('v.scheduledAt', view === 'today' || view === 'upcoming' ? 'ASC' : 'DESC').addOrderBy('v.id');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    return toPage(await this.views(rows), total, query);
  }

  async summary(user: AuthUser, ownerUserId?: string) {
    const { start, end } = await todayFor(this.repo.manager, user.id);
    const qb = this.repo.createQueryBuilder('v').where("v.status = 'scheduled'");
    applyScope(qb, 'v', user, 'visits.read');
    if (ownerUserId) qb.andWhere('v.ownerUserId = :ownerUserId', { ownerUserId });
    return qb
      .select('COUNT(*) FILTER (WHERE v.scheduledAt >= :start AND v.scheduledAt < :end)::int', 'today')
      .addSelect('COUNT(*) FILTER (WHERE v.scheduledAt >= now())::int', 'upcoming')
      .addSelect(`COUNT(*) FILTER (WHERE v.scheduledAt + make_interval(mins => v.durationMinutes) < now())::int`, 'unreported')
      .setParameters({ start, end })
      .getRawOne<{ today: number; upcoming: number; unreported: number }>();
  }

  async findOne(user: AuthUser, id: string, permission = 'visits.read') {
    const row = await this.repo.findOne({ where: scopeWhere<Visit>(user, 'visits.read').map((w) => ({ ...w, id })), relations: RELATIONS });
    if (!row) throw new NotFoundException({ code: 'VISIT_NOT_FOUND', message: 'Visit not found' });
    if (permission !== 'visits.read') assertInScope(user, permission, row as unknown as Record<string, unknown>);
    return row;
  }

  async view(user: AuthUser, id: string) {
    return (await this.views([await this.findOne(user, id)]))[0];
  }

  async create(user: AuthUser, dto: CreateVisitDto) {
    const { lead, customer } = await this.access.subject(user, dto);
    const owner = dto.ownerUserId && dto.ownerUserId !== user.id ? await this.ownership.assignee(user, 'visits.manage', dto.ownerUserId) : user;
    const scheduledAt = new Date(dto.scheduledAt);
    const past = scheduledAt.getTime() < Date.now() - GRACE_MS;
    if (past && !dto.happened) throw new BadRequestException({ code: 'VISIT_IN_PAST', message: 'That time has passed. Record it as a visit that already happened, or pick a later time.' });
    if (dto.happened && scheduledAt.getTime() > Date.now()) throw new BadRequestException({ code: 'VISIT_IN_FUTURE', message: "A visit can't have happened yet if its time is still to come" });

    // Without a place of its own, a visit shows what the lead is about.
    const asked = { siteId: dto.siteId, buildingId: dto.buildingId, unitId: dto.unitId };
    const place = Object.values(asked).some((v) => v !== undefined)
      ? await this.sites.resolvePlace(user.companyId, asked)
      : { siteId: lead?.siteId ?? null, buildingId: lead?.buildingId ?? null, unitId: lead?.unitId ?? null };
    const durationMinutes = dto.durationMinutes ?? 60;

    const id = await this.repo.manager.transaction(async (m) => {
      if (!dto.happened && !dto.allowClash) await this.assertFree(m, owner.id, scheduledAt, durationMinutes);
      const visit = await m.getRepository(Visit).save(
        m.getRepository(Visit).create({
          ...ownedBy(owner),
          ...place,
          customerId: customer.id,
          leadId: lead?.id ?? null,
          scheduledAt,
          durationMinutes,
          kind: dto.kind,
          meetingPoint: dto.meetingPoint ?? null,
          notes: dto.notes ?? null,
          createdById: user.id,
        }),
      );
      const who = { customerId: customer.id, leadId: lead?.id ?? null };
      if (dto.happened) {
        await this.finish(m, user, visit, customer.fullName, dto);
      } else {
        await this.history.record(m, user, { ...who, type: ActivityType.Visit, body: dto.notes?.trim() ?? '', meta: { event: 'booked', visitId: visit.id, scheduledAt, kind: visit.kind } });
        if (lead && visit.kind === VisitKind.Site) await this.history.advance(m, user, lead.id, LeadStage.SiteVisit);
      }
      return visit.id;
    });
    return this.saved(user, id);
  }

  async update(user: AuthUser, id: string, dto: UpdateVisitDto) {
    const visit = await this.openOne(user, id);
    const { scheduledAt, ownerUserId, allowClash, siteId, buildingId, unitId, ...rest } = dto;
    const next: Partial<Visit> = withoutNulls(rest, ['kind', 'durationMinutes']);
    if ([siteId, buildingId, unitId].some((v) => v !== undefined)) Object.assign(next, await this.sites.resolvePlace(user.companyId, { siteId, buildingId, unitId }, visit));
    if (ownerUserId && ownerUserId !== visit.ownerUserId) Object.assign(next, ownedBy(await this.ownership.assignee(user, 'visits.manage', ownerUserId)));
    const at = scheduledAt ? new Date(scheduledAt) : visit.scheduledAt;
    const moved = at.getTime() !== visit.scheduledAt.getTime();
    if (moved) {
      if (at.getTime() < Date.now() - GRACE_MS) throw new BadRequestException({ code: 'VISIT_IN_PAST', message: 'Pick a time that is still to come' });
      Object.assign(next, { scheduledAt: at, rescheduledCount: visit.rescheduledCount + 1 });
    }

    await this.repo.manager.transaction(async (m) => {
      if (!allowClash && (moved || next.ownerUserId || next.durationMinutes)) {
        await this.assertFree(m, (next.ownerUserId ?? visit.ownerUserId)!, at, next.durationMinutes ?? visit.durationMinutes, id);
      }
      if (Object.keys(next).length) await m.getRepository(Visit).update({ id }, next);
      if (moved) {
        await this.history.record(m, user, {
          customerId: visit.customerId,
          leadId: visit.leadId,
          type: ActivityType.Visit,
          body: '',
          meta: { event: 'moved', visitId: id, from: visit.scheduledAt, scheduledAt: at },
        });
      }
    });
    return this.saved(user, id);
  }

  async complete(user: AuthUser, id: string, dto: CompleteVisitDto) {
    const visit = await this.openOne(user, id);
    if (visit.scheduledAt.getTime() > Date.now() + 24 * 3_600_000) throw new ConflictException({ code: 'VISIT_IN_FUTURE', message: 'This visit is more than a day away. Move it if they came early.' });
    await this.repo.manager.transaction((m) => this.finish(m, user, visit, visit.customer.fullName, dto));
    return this.saved(user, id);
  }

  async noShow(user: AuthUser, id: string, dto: CloseVisitDto) {
    const visit = await this.openOne(user, id);
    if (visit.scheduledAt.getTime() > Date.now()) throw new ConflictException({ code: 'VISIT_IN_FUTURE', message: 'This visit is still to come. Cancel it instead.' });
    return this.closeEarly(user, visit, VisitStatus.NoShow, 'no_show', dto);
  }

  async cancel(user: AuthUser, id: string, dto: CloseVisitDto) {
    return this.closeEarly(user, await this.openOne(user, id), VisitStatus.Cancelled, 'cancelled', dto);
  }

  async views(rows: Visit[]) {
    const named = await withNames(this.repo.manager, rows, { ownerUserId: 'ownerName' });
    return named.map(({ customer, lead, site, building, unit, ...v }) => ({
      ...v,
      ...placeCard({ site, building, unit }),
      customer: customerCard(customer),
      leadStage: lead?.stage ?? null,
      unreported: v.status === VisitStatus.Scheduled && v.scheduledAt.getTime() + v.durationMinutes * 60_000 < Date.now(),
    }));
  }

  private async closeEarly(user: AuthUser, visit: Visit, status: VisitStatus, event: string, dto: CloseVisitDto) {
    await this.repo.manager.transaction(async (m) => {
      await this.close(m, visit.id, { status, feedback: dto.reason?.trim() || null });
      await this.history.record(m, user, { customerId: visit.customerId, leadId: visit.leadId, type: ActivityType.Visit, body: dto.reason?.trim() ?? '', meta: { event, visitId: visit.id, scheduledAt: visit.scheduledAt } });
      await this.planNext(m, user, visit, visit.customer.fullName, dto.nextFollowUp);
    });
    return this.saved(user, visit.id);
  }

  private async finish(m: EntityManager, user: AuthUser, visit: Visit, customerName: string, dto: CompleteVisitDto) {
    await this.close(m, visit.id, { status: VisitStatus.Completed, interest: dto.interest ?? null, feedback: dto.feedback?.trim() || null, partySize: dto.partySize ?? null });
    if (visit.leadId && visit.kind === VisitKind.Site) await this.history.advance(m, user, visit.leadId, LeadStage.SiteVisit);
    await this.history.record(m, user, {
      customerId: visit.customerId,
      leadId: visit.leadId,
      type: ActivityType.Visit,
      body: dto.feedback?.trim() ?? '',
      meta: { event: 'completed', visitId: visit.id, interest: dto.interest ?? null, scheduledAt: visit.scheduledAt },
      // A visit reported days later still counts as contact on the day it took place.
      occurredAt: visit.scheduledAt.getTime() < Date.now() ? visit.scheduledAt : undefined,
    });
    await this.planNext(m, user, visit, customerName, dto.nextFollowUp);
  }

  private async close(m: EntityManager, id: string, set: Partial<Visit>) {
    const { affected } = await m.getRepository(Visit).update({ id, status: VisitStatus.Scheduled }, { ...set, closedAt: new Date() });
    if (!affected) throw this.alreadyClosed();
  }

  private async planNext(m: EntityManager, user: AuthUser, visit: Visit, customerName: string, next?: NextFollowUpDto) {
    if (!next) return;
    const owner = (visit.ownerUserId && (await m.getRepository(User).findOneBy({ id: visit.ownerUserId }))) || user;
    await this.followUps.plan(m, user, owner, { customerId: visit.customerId, customerName, leadId: visit.leadId }, next);
  }

  // Stops a salesperson from being in two places at once. The lock makes two bookings at
  // the same moment wait for each other.
  private async assertFree(m: EntityManager, ownerId: string, at: Date, minutes: number, exceptId?: string) {
    await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`visits:${ownerId}`]);
    const [clash] = await m.query(
      `SELECT v.scheduled_at, u.full_name FROM visits v JOIN users u ON u.id = v.owner_user_id
       WHERE v.owner_user_id = $1 AND v.status = 'scheduled' AND ($4::uuid IS NULL OR v.id <> $4)
         AND v.scheduled_at < $2::timestamptz + make_interval(mins => $3::int)
         AND v.scheduled_at + make_interval(mins => v.duration_minutes) > $2::timestamptz
       ORDER BY v.scheduled_at LIMIT 1`,
      [ownerId, at, minutes, exceptId ?? null],
    );
    if (clash) throw new ConflictException({ code: 'VISIT_CLASH', message: `${clash.full_name} already has a visit at that time`, details: { scheduledAt: clash.scheduled_at } });
  }

  private async openOne(user: AuthUser, id: string) {
    const visit = await this.findOne(user, id, 'visits.manage');
    if (visit.status !== VisitStatus.Scheduled) throw this.alreadyClosed();
    return visit;
  }

  private alreadyClosed() {
    return new ConflictException({ code: 'VISIT_CLOSED', message: 'This visit is already closed' });
  }

  private async saved(user: AuthUser, id: string) {
    return (await this.views([await this.repo.findOneOrFail({ where: { id, companyId: user.companyId }, relations: RELATIONS })]))[0];
  }

  private async applyView(qb: SelectQueryBuilder<Visit>, user: AuthUser, view: NonNullable<VisitQueryDto['view']>) {
    if (view === 'upcoming') qb.andWhere("v.status = 'scheduled' AND v.scheduledAt >= now()");
    if (view === 'unreported') qb.andWhere("v.status = 'scheduled' AND v.scheduledAt + make_interval(mins => v.durationMinutes) < now()");
    if (view === 'past') qb.andWhere("v.status <> 'scheduled'");
    if (view === 'today') {
      const { start, end } = await todayFor(this.repo.manager, user.id);
      qb.andWhere('v.scheduledAt >= :start AND v.scheduledAt < :end', { start, end });
    }
  }
}
