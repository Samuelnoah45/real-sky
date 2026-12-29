import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { isUniqueViolation, withNames, withoutNulls } from '../../common/db';
import { sortDirection, sortField, toPage } from '../../common/pagination';
import { Customer } from '../../customers/customer.entity';
import { CustomersService } from '../../customers/customers.service';
import { ActivityService, diff } from '../activity/activity.service';
import { AuthUser } from '../access/auth-user';
import { ownedBy, OwnershipService } from '../access/ownership';
import { applyScope, inScope } from '../access/scope';
import { Company } from '../companies/company.entity';
import { SitesService } from '../sites/sites.service';
import { Unit, UnitStatus } from '../sites/unit.entity';
import { User } from '../users/user.entity';
import { ActivityType } from './customer-activity.entity';
import { Attention, ChangeStageDto, CreateLeadDto, LeadQueryDto, LogActivityDto, UpdateLeadDto } from './dto/tracking.dto';
import { FollowUpsService } from './follow-ups.service';
import { HistoryService } from './history.service';
import { LeadAccessService } from './lead-access.service';
import { Lead, LeadSource } from './lead.entity';
import { moveOpenWork } from './open-work';
import { CLOSED_STAGES, holdsHome, isClosed, isWon, LeadStage, moveProblem, SELLING_STAGES, STAGE_ORDER } from './pipeline';
import { customerCard, placeCard } from './subject';

// Sources where a salesperson, and not the company, found the customer.
const PERSONAL_SOURCES = [LeadSource.Field, LeadSource.Referral];
const BOARD_COLUMN_SIZE = 50;

@Injectable()
export class LeadsService {
  constructor(
    @InjectRepository(Lead) private readonly repo: Repository<Lead>,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
    private readonly access: LeadAccessService,
    private readonly customers: CustomersService,
    private readonly sites: SitesService,
    private readonly ownership: OwnershipService,
    private readonly history: HistoryService,
    private readonly followUps: FollowUpsService,
    private readonly activity: ActivityService,
  ) {}

  // ---------- reading ----------

  async list(user: AuthUser, query: LeadQueryDto) {
    const qb = await this.filtered(user, query);
    qb.orderBy(`l.${sortField(query.sort) ?? 'lastActivityAt'}`, query.sort ? sortDirection(query.sort) : 'DESC', 'NULLS LAST').addOrderBy('l.id');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    return toPage(await this.views(user, rows), total, query);
  }

  // One column per open stage, busiest first, with how many leads and how much money sit in each.
  async board(user: AuthUser, query: LeadQueryDto) {
    const stages = STAGE_ORDER.filter((s) => !CLOSED_STAGES.includes(s));
    const base = { ...query, stage: undefined, state: 'open' as const };
    const totals: { stage: LeadStage; count: number; value: string }[] = await (await this.filtered(user, base))
      .select('l.stage', 'stage')
      .addSelect('COUNT(*)::int', 'count')
      .addSelect('COALESCE(SUM(COALESCE(unit.price, l.budget)), 0)', 'value')
      .groupBy('l.stage')
      .orderBy()
      .getRawMany();
    return Promise.all(
      stages.map(async (stage) => {
        const total = totals.find((t) => t.stage === stage);
        const page = total ? await this.list(user, { ...base, stage, page: 1, pageSize: BOARD_COLUMN_SIZE }) : null;
        return { stage, count: total?.count ?? 0, value: Number(total?.value ?? 0), leads: page?.data ?? [] };
      }),
    );
  }

  // Counts for the filter chips and the dashboard.
  async summary(user: AuthUser, query: LeadQueryDto) {
    const base = { ...query, stage: undefined, attention: undefined };
    const rows: { stage: LeadStage; n: number }[] = await (await this.filtered(user, { ...base, state: 'all' }))
      .select('l.stage', 'stage')
      .addSelect('COUNT(*)::int', 'n')
      .groupBy('l.stage')
      .orderBy()
      .getRawMany();
    const stages = Object.fromEntries(STAGE_ORDER.map((s) => [s, rows.find((r) => r.stage === s)?.n ?? 0])) as Record<LeadStage, number>;
    const count = async (attention: Attention) => (await this.filtered(user, { ...base, attention })).getCount();
    const [overdue, noNextStep, uncontacted, quiet] = await Promise.all([count('overdue'), count('no_next_step'), count('uncontacted'), count('quiet')]);
    return {
      open: STAGE_ORDER.filter((s) => !isClosed(s)).reduce((n, s) => n + stages[s], 0),
      stages,
      attention: { overdue, no_next_step: noNextStep, uncontacted, quiet },
    };
  }

  async view(user: AuthUser, id: string) {
    return this.detail(user, await this.access.lead(user, id));
  }

  // ---------- adding and editing ----------

  async create(user: AuthUser, dto: CreateLeadDto) {
    if (!dto.customerId === !dto.customer) throw new BadRequestException({ code: 'CUSTOMER_REQUIRED', message: 'Pick a customer, or fill in a new one' });
    const owner = dto.ownerUserId && dto.ownerUserId !== user.id ? await this.ownership.assignee(user, 'leads.assign', dto.ownerUserId) : user;
    const source = dto.source ?? LeadSource.Field;
    if (dto.broughtInById) await this.colleague(user, dto.broughtInById);
    const asked = { siteId: dto.siteId, buildingId: dto.buildingId, unitId: dto.unitId };
    const place = Object.values(asked).some((v) => v !== undefined)
      ? await this.sites.resolvePlace(user.companyId, asked)
      : { siteId: await this.sites.onlySiteOf(owner.id), buildingId: null, unitId: null };
    const contacted = dto.contacted ?? source === LeadSource.Field;
    const now = new Date();

    const id = await this.repo.manager.transaction(async (m) => {
      const customer = await this.customerFor(m, user, owner, dto);
      await this.assertNotOpen(m, customer, place.siteId, place.unitId);
      const lead = await m.getRepository(Lead).save(
        m.getRepository(Lead).create({
          ...ownedBy(owner),
          ...place,
          customerId: customer.id,
          source,
          priority: dto.priority,
          budget: dto.budget ?? null,
          bedrooms: dto.bedrooms ?? null,
          preferredArea: dto.preferredArea ?? null,
          requirements: dto.requirements ?? null,
          referredBy: dto.referredBy ?? null,
          expectedCloseOn: dto.expectedCloseOn ?? null,
          broughtInById: dto.broughtInById !== undefined ? dto.broughtInById : PERSONAL_SOURCES.includes(source) ? owner.id : null,
          stage: contacted ? LeadStage.Contacted : LeadStage.New,
          stageChangedAt: now,
          lastActivityAt: now,
          firstContactedAt: contacted ? now : null,
          lastContactedAt: contacted ? now : null,
        }),
      );
      await this.history.record(m, user, { customerId: customer.id, leadId: lead.id, type: ActivityType.LeadCreated, body: dto.note?.trim() ?? '', meta: { source, ownerUserId: owner.id, ownerName: owner.fullName } });
      if (dto.nextFollowUp) await this.followUps.plan(m, user, owner, { customerId: customer.id, customerName: customer.fullName, leadId: lead.id }, dto.nextFollowUp);
      await this.activity.log(user, { action: 'lead.created', entityType: 'lead', entityId: lead.id, summary: `Added a lead for ${customer.fullName}` }, m);
      return lead.id;
    });
    return this.saved(user, id);
  }

  async update(user: AuthUser, id: string, dto: UpdateLeadDto) {
    const lead = await this.access.lead(user, id, 'leads.update');
    const { siteId, buildingId, unitId, broughtInById, ...rest } = dto;
    const next: Partial<Lead> = withoutNulls(rest, ['source', 'priority']);
    if (broughtInById !== undefined && broughtInById !== lead.broughtInById) {
      if (!user.grants['leads.assign']) throw new ForbiddenException({ code: 'PERMISSION_DENIED', message: 'Ask a manager to change who brought this customer in' });
      if (broughtInById) await this.colleague(user, broughtInById);
      next.broughtInById = broughtInById;
    }
    if ([siteId, buildingId, unitId].some((v) => v !== undefined)) {
      Object.assign(next, await this.sites.resolvePlace(user.companyId, { siteId, buildingId, unitId }, lead));
    }
    const changes = diff(lead, next);
    if (Object.keys(changes).length) {
      await this.repo.manager.transaction(async (m) => {
        const locked = await this.lock(m, id);
        if (next.unitId !== undefined && next.unitId !== locked.unitId && holdsHome(locked.stage)) {
          if (!next.unitId) throw this.refuse(moveProblem({ from: LeadStage.New, to: locked.stage, unitId: null })!);
          await this.release(m, locked.unitId);
          await this.claim(m, next.unitId, locked.stage);
        }
        await this.guardHome(() => m.getRepository(Lead).update({ id }, { ...next, lastActivityAt: new Date() }));
        await this.activity.log(user, { action: 'lead.updated', entityType: 'lead', entityId: id, summary: `Updated the lead for ${lead.customer.fullName}`, changes }, m);
      });
    }
    return this.saved(user, id);
  }

  // Moves a lead to another stage. From Reserved to Handed over the lead holds its home:
  // the home shows as reserved, then sold, and nobody else can reserve it.
  async changeStage(user: AuthUser, id: string, dto: ChangeStageDto) {
    const lead = await this.access.lead(user, id, 'leads.update');
    const place = dto.unitId && dto.unitId !== lead.unitId ? await this.sites.resolvePlace(user.companyId, { unitId: dto.unitId }, lead) : null;
    await this.repo.manager.transaction(async (m) => {
      const current = await this.lock(m, id);
      const unitId = place ? place.unitId : current.unitId;
      const problem = moveProblem({ from: current.stage, to: dto.stage, unitId, lostReason: dto.lostReason });
      if (problem) throw this.refuse(problem);

      if (holdsHome(current.stage) && (!holdsHome(dto.stage) || unitId !== current.unitId)) await this.release(m, current.unitId);
      if (holdsHome(dto.stage)) {
        if (holdsHome(current.stage) && unitId === current.unitId) await m.getRepository(Unit).update({ id: unitId! }, { status: heldStatus(dto.stage) });
        else await this.claim(m, unitId!, dto.stage);
      }

      const now = new Date();
      await this.guardHome(() =>
        m.getRepository(Lead).update({ id }, {
          ...(place ?? {}),
          stage: dto.stage,
          stageChangedAt: now,
          lastActivityAt: now,
          lostReason: dto.stage === LeadStage.Lost ? dto.lostReason : null,
          wonAt: isWon(dto.stage) ? current.wonAt ?? now : null,
          closedAt: isClosed(dto.stage) ? now : null,
        }),
      );
      await this.history.record(m, user, {
        customerId: current.customerId,
        leadId: id,
        type: ActivityType.StageChange,
        body: dto.note?.trim() ?? '',
        meta: { from: current.stage, to: dto.stage, ...(dto.stage === LeadStage.Lost ? { lostReason: dto.lostReason } : {}) },
      });
      // Nothing is left to do for a lost lead.
      if (dto.stage === LeadStage.Lost) {
        await m.query(`UPDATE follow_ups SET status = 'cancelled', result = 'Lead lost', closed_at = now(), closed_by_id = $2, updated_at = now() WHERE lead_id = $1 AND status = 'open'`, [id, user.id]);
        await m.query(`UPDATE visits SET status = 'cancelled', feedback = 'Lead lost', closed_at = now(), updated_at = now() WHERE lead_id = $1 AND status = 'scheduled'`, [id]);
      }
      await this.activity.log(user, {
        action: 'lead.stage_changed',
        entityType: 'lead',
        entityId: id,
        summary: `Moved ${lead.customer.fullName}'s lead from ${current.stage} to ${dto.stage}`,
        changes: { stage: { from: current.stage, to: dto.stage } },
      }, m);
    });
    return this.saved(user, id);
  }

  // Gives the lead to another salesperson, with its open follow-ups and booked visits. The
  // customer goes along, unless the old owner still has another open lead with them.
  async assign(user: AuthUser, id: string, userId: string, note?: string) {
    const lead = await this.access.lead(user, id, 'leads.assign');
    const target = await this.ownership.assignee(user, 'leads.assign', userId);
    if (lead.ownerUserId === target.id) return this.saved(user, id);
    const from = lead.ownerUserId;
    await this.repo.manager.transaction(async (m) => {
      await this.lock(m, id);
      await moveOpenWork(m, user.companyId, from, target, { leadId: id });
      await m.getRepository(Lead).update({ id }, { ...ownedBy(target), lastActivityAt: new Date() });
      const others = await m.query(`SELECT 1 FROM leads WHERE customer_id = $1 AND owner_user_id IS NOT DISTINCT FROM $2::uuid AND closed_at IS NULL LIMIT 1`, [lead.customerId, from]);
      if (lead.customer.ownerUserId === from && !others.length) await m.getRepository(Customer).update({ id: lead.customerId }, ownedBy(target));
      const [fromUser] = from ? await m.query('SELECT full_name FROM users WHERE id = $1', [from]) : [];
      await this.history.record(m, user, { customerId: lead.customerId, leadId: id, type: ActivityType.Assigned, body: note?.trim() ?? '', meta: { fromUserId: from, from: fromUser?.full_name ?? null, toUserId: target.id, to: target.fullName } });
      await this.activity.log(user, {
        action: 'lead.assigned',
        entityType: 'lead',
        entityId: id,
        summary: `Assigned the lead for ${lead.customer.fullName} to ${target.fullName}`,
        changes: { ownerUserId: { from, to: target.id } },
      }, m);
    });
    return this.saved(user, id);
  }

  async log(user: AuthUser, id: string, dto: LogActivityDto) {
    const lead = await this.access.lead(user, id, 'leads.update');
    const occurredAt = dto.occurredAt ? new Date(dto.occurredAt) : new Date();
    if (occurredAt.getTime() > Date.now() + 60_000) throw new BadRequestException({ code: 'IN_FUTURE', message: "This hasn't happened yet. Plan a follow-up instead." });
    await this.repo.manager.transaction(async (m) => {
      await this.history.record(m, user, { customerId: lead.customerId, leadId: id, type: dto.type, body: dto.body.trim(), direction: dto.direction, outcome: dto.outcome, occurredAt });
      if (dto.nextFollowUp) {
        const owner = (lead.ownerUserId && (await m.getRepository(User).findOneBy({ id: lead.ownerUserId }))) || user;
        await this.followUps.plan(m, user, owner, { customerId: lead.customerId, customerName: lead.customer.fullName, leadId: id }, dto.nextFollowUp);
      }
    });
    return this.saved(user, id);
  }

  // For leads added by mistake. The customer and their history stay.
  async remove(user: AuthUser, id: string) {
    const lead = await this.access.lead(user, id, 'leads.delete');
    if (holdsHome(lead.stage)) throw new ConflictException({ code: 'LEAD_HOLDS_HOME', message: 'This lead holds a home. Move it back or mark it as lost instead.' });
    await this.repo.delete({ id });
    await this.activity.log(user, { action: 'lead.deleted', entityType: 'lead', entityId: id, summary: `Deleted the lead for ${lead.customer.fullName}` });
  }

  // ---------- shaping ----------

  // Adds names and what is planned next to each lead.
  async views(user: AuthUser, rows: Lead[]) {
    const ids = rows.map((r) => r.id);
    const plans: { lead_id: string; next_follow_up: Date | null; next_visit: Date | null }[] = ids.length
      ? await this.repo.query(
          `SELECT l.id AS lead_id,
                  (SELECT MIN(due_at) FROM follow_ups f WHERE f.lead_id = l.id AND f.status = 'open') AS next_follow_up,
                  (SELECT MIN(scheduled_at) FROM visits v WHERE v.lead_id = l.id AND v.status = 'scheduled' AND v.scheduled_at > now() - interval '1 hour') AS next_visit
           FROM leads l WHERE l.id = ANY($1)`,
          [ids],
        )
      : [];
    const quietBefore = Date.now() - (await this.quietDays(user.companyId)) * 86_400_000;
    const named = await withNames(this.repo.manager, rows, { ownerUserId: 'ownerName', broughtInById: 'broughtInByName' });
    return named.map(({ customer, site, building, unit, ...l }) => {
      const plan = plans.find((p) => p.lead_id === l.id);
      const selling = SELLING_STAGES.includes(l.stage);
      const attention: Attention[] = [];
      if (plan?.next_follow_up && plan.next_follow_up < new Date()) attention.push('overdue');
      if (selling && !plan?.next_follow_up && !plan?.next_visit) attention.push('no_next_step');
      if (selling && !l.firstContactedAt) attention.push('uncontacted');
      if (selling && l.lastActivityAt.getTime() < quietBefore) attention.push('quiet');
      return { ...l, customer: customerCard(customer), ...placeCard({ site, building, unit }), nextFollowUpAt: plan?.next_follow_up ?? null, nextVisitAt: plan?.next_visit ?? null, attention };
    });
  }

  private async detail(user: AuthUser, lead: Lead) {
    const [view] = await this.views(user, [lead]);
    // Someone can add a lead for a colleague that they may not open afterwards.
    const canOpen = inScope(user, 'leads.read', lead as unknown as Record<string, unknown>);
    // The customer page is only open to people whose customers.read covers the record.
    return { ...view, canOpen, canOpenCustomer: !!user.grants['customers.read'] && this.customers.canSee(user, lead.customer) };
  }

  // Read without the scope, because giving a lead away takes it out of your view.
  private async saved(user: AuthUser, id: string) {
    return this.detail(user, await this.repo.findOneOrFail({ where: { id, companyId: user.companyId }, relations: { customer: true, site: true, building: true, unit: true } }));
  }

  private async filtered(user: AuthUser, query: Omit<LeadQueryDto, 'page' | 'pageSize'>): Promise<SelectQueryBuilder<Lead>> {
    const qb = this.repo.createQueryBuilder('l');
    for (const relation of ['customer', 'site', 'building', 'unit']) qb.leftJoinAndSelect(`l.${relation}`, relation);
    applyScope(qb, 'l', user, 'leads.read');

    const stages = query.stage?.split(',').filter((s): s is LeadStage => STAGE_ORDER.includes(s as LeadStage));
    if (stages?.length) qb.andWhere('l.stage IN (:...stages)', { stages });
    else if (query.state === 'closed') qb.andWhere('l.closedAt IS NOT NULL');
    else if (query.state !== 'all') qb.andWhere('l.closedAt IS NULL');

    for (const key of ['source', 'priority', 'ownerUserId', 'broughtInById', 'teamId', 'branchId', 'siteId', 'customerId'] as const) {
      if (query[key]) qb.andWhere(`l.${key} = :${key}`, { [key]: query[key] });
    }
    if (query.q) {
      const q = `%${query.q.trim()}%`;
      qb.andWhere(
        new Brackets((b) =>
          b.where('customer.fullName ILIKE :q', { q }).orWhere('customer.phone LIKE :q', { q }).orWhere('unit.code ILIKE :q', { q }).orWhere('l.requirements ILIKE :q', { q }),
        ),
      );
    }
    if (query.attention) {
      if (query.attention === 'overdue') {
        qb.andWhere(`EXISTS (SELECT 1 FROM follow_ups f WHERE f.lead_id = l.id AND f.status = 'open' AND f.due_at < now())`);
      } else {
        qb.andWhere('l.stage IN (:...selling)', { selling: SELLING_STAGES });
      }
      if (query.attention === 'no_next_step') {
        qb.andWhere(`NOT EXISTS (SELECT 1 FROM follow_ups f WHERE f.lead_id = l.id AND f.status = 'open')`);
        qb.andWhere(`NOT EXISTS (SELECT 1 FROM visits v WHERE v.lead_id = l.id AND v.status = 'scheduled' AND v.scheduled_at > now() - interval '1 hour')`);
      }
      if (query.attention === 'uncontacted') qb.andWhere('l.firstContactedAt IS NULL');
      if (query.attention === 'quiet') qb.andWhere(`l.lastActivityAt < now() - make_interval(days => :quietDays)`, { quietDays: await this.quietDays(user.companyId) });
    }
    return qb;
  }

  private async quietDays(companyId: string) {
    const company = await this.companies.findOneByOrFail({ id: companyId });
    return company.settings.staleLeadDays ?? 7;
  }

  // ---------- rules ----------

  // Uses the picked customer, reuses one with the same phone number, or adds a new one.
  private async customerFor(m: EntityManager, user: AuthUser, owner: User | AuthUser, dto: CreateLeadDto) {
    if (dto.customerId) return this.customers.findOne(user, dto.customerId);
    const existing = await this.customers.findByPhone(user.companyId, dto.customer!.phone, m);
    if (!existing) return this.customers.add(m, user, owner, dto.customer!);
    if (!this.customers.canSee(user, existing)) throw this.customers.takenByOther();
    return existing;
  }

  // Keeps two people from chasing the same customer for the same place. Two different homes
  // at one site are two leads; a lead with no home yet covers the whole site.
  private async assertNotOpen(m: EntityManager, customer: Customer, siteId: string | null, unitId: string | null) {
    const open = await m.getRepository(Lead).createQueryBuilder('l')
      .where('l.customerId = :id AND l.closedAt IS NULL', { id: customer.id })
      .andWhere('l.siteId IS NOT DISTINCT FROM :siteId::uuid AND (l.unitId IS NULL OR :unitId::uuid IS NULL OR l.unitId = :unitId::uuid)', { siteId, unitId })
      .getOne();
    if (open) throw new ConflictException({ code: 'LEAD_ALREADY_OPEN', message: `${customer.fullName} already has an open lead for this`, details: { leadId: open.id } });
  }

  private async colleague(user: AuthUser, id: string) {
    const [person] = await this.repo.query('SELECT 1 FROM users WHERE id = $1 AND company_id = $2', [id, user.companyId]);
    if (!person) throw new BadRequestException({ code: 'USER_NOT_FOUND', message: 'Pick someone who works at this company' });
  }

  private lock(m: EntityManager, id: string) {
    return m.getRepository(Lead).findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
  }

  private async claim(m: EntityManager, unitId: string, stage: LeadStage) {
    const unit = await m.getRepository(Unit).findOneOrFail({ where: { id: unitId }, lock: { mode: 'pessimistic_write' } });
    if (unit.status !== UnitStatus.Available) throw this.homeTaken(unit.code, unit.status);
    await m.getRepository(Unit).update({ id: unitId }, { status: heldStatus(stage) });
  }

  private async release(m: EntityManager, unitId: string | null) {
    if (unitId) await m.getRepository(Unit).update({ id: unitId }, { status: UnitStatus.Available });
  }

  // The unique index on leads is the last word if two people reserve at the same moment.
  private async guardHome<T>(work: () => Promise<T>) {
    try {
      return await work();
    } catch (e) {
      if (isUniqueViolation(e)) throw this.homeTaken('That home', 'taken');
      throw e;
    }
  }

  private homeTaken(what: string, status: string) {
    return new ConflictException({ code: 'HOME_NOT_AVAILABLE', message: `${what} is ${status}. Pick a home that is available.` });
  }

  private refuse(problem: { code: string; message: string }) {
    return problem.code === 'SAME_STAGE' ? new ConflictException(problem) : new UnprocessableEntityException(problem);
  }
}

const heldStatus = (stage: LeadStage) => (isWon(stage) ? UnitStatus.Sold : UnitStatus.Reserved);
