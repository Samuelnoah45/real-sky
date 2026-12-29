import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { addisDate, addDays } from '../../common/day';
import { withNames } from '../../common/db';
import { toPage } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { applyScope, assertInScope, inScope, scopeWhere } from '../access/scope';
import { ActivityService, diff } from '../activity/activity.service';
import { Company } from '../companies/company.entity';
import { ActivityType } from '../leads/customer-activity.entity';
import { HistoryService } from '../leads/history.service';
import { LeadAccessService } from '../leads/lead-access.service';
import { LeadsService } from '../leads/leads.service';
import { isWon, LeadStage } from '../leads/pipeline';
import { customerCard, placeCard } from '../leads/subject';
import { SitesService } from '../sites/sites.service';
import { Unit } from '../sites/unit.entity';
import { lockSale, refreshBalance } from './balance';
import { ChangeScheduleDto, CreateSaleDto, EndDealDto, HandOverDto, InstallmentQueryDto, MilestoneReachedDto, SaleQueryDto, UpdateSaleDto } from './dto/sales.dto';
import { activeReservation, assertNothingWaiting, closeReservation, liveSale } from './holds';
import { Installment } from './installment.entity';
import { checkedStages, PaymentPlansService } from './payment-plans.service';
import { Payment } from './payment.entity';
import { ReservationStatus } from './reservation.entity';
import { Sale, SaleStatus } from './sale.entity';
import { buildSchedule, installmentStatus, toSantim } from './schedule';

const SOON_DAYS = 30;
const UNPAID = 'i.paid_amount < i.amount';

// Signed contracts and what buyers still owe on them.
@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(Sale) private readonly repo: Repository<Sale>,
    @InjectRepository(Installment) private readonly installments: Repository<Installment>,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
    private readonly plans: PaymentPlansService,
    private readonly access: LeadAccessService,
    private readonly leads: LeadsService,
    private readonly sites: SitesService,
    private readonly history: HistoryService,
    private readonly activity: ActivityService,
  ) {}

  // ---------- reading ----------

  async list(user: AuthUser, query: SaleQueryDto) {
    const qb = this.filtered(user, query);
    qb.orderBy('s.signedOn', 'DESC').addOrderBy('s.createdAt', 'DESC').addOrderBy('s.id');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    return toPage(await this.views(rows), total, query);
  }

  // Money across every sale in the person's reach, for the tiles on top of the page.
  async summary(user: AuthUser, query: SaleQueryDto) {
    const [sql, params] = this.filtered(user, { ...query, view: 'all' }).select('s.id', 'id').getQueryAndParameters();
    const today = `$${params.length + 1}::date`;
    const [row] = await this.repo.query(
      `WITH mine AS (SELECT * FROM sales WHERE id IN (${sql}) AND status <> 'cancelled'),
            owed AS (SELECT i.amount - i.paid_amount AS due, i.due_on, i.sale_id FROM installments i JOIN mine ON mine.id = i.sale_id WHERE ${UNPAID})
       SELECT (SELECT COUNT(*) FROM mine)::int AS sales,
              (SELECT COALESCE(SUM(final_price), 0) FROM mine)::float8 AS sold,
              (SELECT COALESCE(SUM(paid_amount), 0) FROM mine)::float8 AS paid,
              (SELECT COALESCE(SUM(p.amount), 0) FROM payments p JOIN mine ON mine.id = p.sale_id WHERE p.status = 'pending_confirmation')::float8 AS waiting,
              (SELECT COALESCE(SUM(due), 0) FROM owed)::float8 AS "left",
              (SELECT COALESCE(SUM(due), 0) FROM owed WHERE due_on < ${today})::float8 AS overdue,
              (SELECT COUNT(DISTINCT sale_id) FROM owed WHERE due_on < ${today})::int AS "overdueSales",
              (SELECT COALESCE(SUM(due), 0) FROM owed WHERE due_on BETWEEN ${today} AND ${today} + ${SOON_DAYS})::float8 AS "dueSoon"`,
      [...params, addisDate()],
    );
    return row;
  }

  async view(user: AuthUser, id: string) {
    return this.detail(user, await this.find(user, id));
  }

  // Installments that still have to be paid, across sales: who to call today.
  async due(user: AuthUser, query: InstallmentQueryDto) {
    const today = addisDate();
    const qb = this.installments
      .createQueryBuilder('i')
      .innerJoinAndSelect('i.sale', 's')
      .innerJoinAndSelect('s.customer', 'customer')
      .innerJoinAndSelect('s.site', 'site')
      .innerJoinAndSelect('s.unit', 'unit')
      .where('i.paidAmount < i.amount')
      .andWhere('s.status <> :cancelled', { cancelled: SaleStatus.Cancelled });
    applyScope(qb, 's', user, 'sales.read');
    if (query.view === 'overdue') qb.andWhere('i.dueOn < :today', { today });
    if (query.view === 'soon') qb.andWhere('i.dueOn BETWEEN :today AND :until', { today, until: addDays(today, SOON_DAYS) });
    if (query.view === 'waiting') qb.andWhere('i.dueOn IS NULL');
    if (query.siteId) qb.andWhere('s.siteId = :siteId', { siteId: query.siteId });
    if (query.ownerUserId) qb.andWhere('s.ownerUserId = :ownerUserId', { ownerUserId: query.ownerUserId });
    if (query.q) this.search(qb, query.q);
    qb.orderBy('i.dueOn', 'ASC', 'NULLS LAST').addOrderBy('i.saleId').addOrderBy('i.sequence');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    const named = await withNames(this.repo.manager, rows.map((r) => ({ ...r, ownerUserId: r.sale.ownerUserId })), { ownerUserId: 'ownerName' });
    return toPage(
      named.map(({ sale, ...i }) => ({ ...this.installmentView(i, today), saleId: sale.id, leadId: sale.leadId, customer: customerCard(sale.customer), ...placeCard({ site: sale.site, unit: sale.unit }), ownerName: i.ownerName })),
      total,
      query,
    );
  }

  // ---------- building stages ----------

  // Building stages buyers are waiting on before they have to pay, grouped by building.
  async waitingMilestones(user: AuthUser) {
    return this.repo.query(
      `SELECT s.site_id AS "siteId", site.name AS "siteName", u.building_id AS "buildingId", b.name AS "buildingName", MIN(i.milestone) AS milestone,
              COUNT(*)::int AS installments, SUM(i.amount - i.paid_amount)::float8 AS amount
       FROM installments i JOIN sales s ON s.id = i.sale_id JOIN sites site ON site.id = s.site_id JOIN units u ON u.id = s.unit_id LEFT JOIN buildings b ON b.id = u.building_id
       WHERE i.company_id = $1 AND s.status <> 'cancelled' AND i.due_on IS NULL AND ${UNPAID}
       GROUP BY s.site_id, site.name, u.building_id, b.name, LOWER(i.milestone) ORDER BY site.name, b.name NULLS LAST, milestone`,
      [user.companyId],
    );
  }

  // The building reached a stage: everyone there who was waiting for it gets a due date.
  async milestoneReached(user: AuthUser, dto: MilestoneReachedDto) {
    const site = await this.sites.site(user.companyId, dto.siteId);
    const updated = await this.repo.manager.transaction(async (m) => {
      const sales: { id: string }[] = await m.query(
        `SELECT s.id FROM sales s JOIN units u ON u.id = s.unit_id
         WHERE s.company_id = $1 AND s.site_id = $2 AND u.building_id IS NOT DISTINCT FROM $3::uuid AND s.status <> 'cancelled'
           AND EXISTS (SELECT 1 FROM installments i WHERE i.sale_id = s.id AND i.due_on IS NULL AND LOWER(i.milestone) = LOWER($4))
         ORDER BY s.id FOR UPDATE OF s`,
        [user.companyId, dto.siteId, dto.buildingId ?? null, dto.milestone.trim()],
      );
      for (const { id } of sales) {
        await m.query('UPDATE installments SET due_on = $3 WHERE sale_id = $1 AND due_on IS NULL AND LOWER(milestone) = LOWER($2)', [id, dto.milestone.trim(), dto.dueOn]);
        // A new date can change which installment earlier money counts towards.
        await refreshBalance(m, await lockSale(m, id));
      }
      if (sales.length) await this.activity.log(user, { action: 'milestone.reached', entityType: 'site', entityId: site.id, summary: `${dto.milestone.trim()} reached at ${site.name}: ${sales.length} buyer(s) pay by ${dto.dueOn}` }, m);
      return sales.length;
    });
    if (!updated) throw new NotFoundException({ code: 'NOTHING_WAITING', message: 'No buyer there is waiting for that building stage' });
    return { sales: updated };
  }

  // ---------- selling ----------

  // Records a signed contract. The reservation, if there is one, becomes part of the sale and
  // the money paid on it counts towards the price.
  async create(user: AuthUser, dto: CreateSaleDto) {
    if (!dto.paymentPlanId === !dto.stages) throw new BadRequestException({ code: 'PLAN_REQUIRED', message: 'Pick a payment plan, or build one for this buyer' });
    const lead = await this.access.lead(user, dto.leadId, 'leads.update');
    const signedOn = dto.signedOn ?? addisDate();
    if (signedOn > addisDate()) throw new BadRequestException({ code: 'IN_FUTURE', message: 'The contract date is still to come. Record the sale once it is signed.' });
    const unitId = dto.unitId ?? lead.unitId;
    if (!unitId) throw new UnprocessableEntityException({ code: 'HOME_REQUIRED', message: 'Pick the home first' });
    const place = await this.sites.resolvePlace(user.companyId, { unitId }, lead);
    const plan = dto.paymentPlanId ? await this.plans.offered(user.companyId, dto.paymentPlanId, place.siteId!) : null;
    const stages = plan ? plan.stages : checkedStages(dto.stages!);
    const { settings } = await this.companies.findOneByOrFail({ id: user.companyId });

    const id = await this.repo.manager.transaction(async (m) => {
      const current = await this.leads.lock(m, lead.id);
      if (await liveSale(m, lead.id)) throw new ConflictException({ code: 'LEAD_HAS_SALE', message: 'This lead already has a sale' });
      if (current.stage === LeadStage.Lost) throw new ConflictException({ code: 'LEAD_LOST', message: 'This lead is marked as lost. Reopen it first.' });
      const moves = !isWon(current.stage) || unitId !== current.unitId;
      const reservation = await activeReservation(m, lead.id);
      const unit = await m.getRepository(Unit).findOneByOrFail({ id: unitId });

      // A reserved home keeps the price it had when it was reserved.
      const listPrice = (reservation?.unitId === unitId ? reservation.price : null) ?? unit.price;
      const finalPrice = dto.finalPrice ?? listPrice;
      if (!finalPrice) throw new UnprocessableEntityException({ code: 'PRICE_REQUIRED', message: `${unit.code} has no price yet. Set one on the site page first.` });
      const ownTerms = !plan || listPrice === null || toSantim(finalPrice) !== toSantim(listPrice);
      if (ownTerms && !inScope(user, 'sales.change_terms', current as unknown as Record<string, unknown>)) {
        throw new ForbiddenException({ code: 'TERMS_NEED_MANAGER', message: 'Ask a manager to record this sale. Another price, or a schedule outside the company plans, is theirs to give.' });
      }
      const schedule = buildSchedule(stages, finalPrice, signedOn);
      if (schedule.some((p) => p.amount <= 0)) throw new UnprocessableEntityException({ code: 'INSTALLMENT_TOO_SMALL', message: 'One of the installments comes to nothing at this price' });

      if (moves) await this.leads.move(m, user, current, LeadStage.ContractSigned, { place });
      if (reservation) await closeReservation(m, lead.id, ReservationStatus.Converted, null);
      const sale = await m.getRepository(Sale).save(
        m.getRepository(Sale).create({
          companyId: user.companyId,
          ownerUserId: current.ownerUserId,
          teamId: current.teamId,
          branchId: current.branchId,
          leadId: lead.id,
          customerId: lead.customerId,
          siteId: place.siteId!,
          unitId,
          reservationId: reservation?.id ?? null,
          soldById: current.ownerUserId,
          contractNumber: dto.contractNumber?.trim() || null,
          signedOn,
          listPrice: listPrice ?? finalPrice,
          finalPrice,
          currency: settings.currency ?? 'ETB',
          paymentPlanId: plan?.id ?? null,
          planName: plan?.name ?? 'Made for this buyer',
          notes: dto.notes?.trim() || null,
          createdById: user.id,
        }),
      );
      await m.getRepository(Installment).insert(schedule.map((p) => ({ ...p, saleId: sale.id, companyId: user.companyId })));
      if (reservation) await m.getRepository(Payment).update({ reservationId: reservation.id }, { saleId: sale.id });
      const balanced = await refreshBalance(m, sale);
      await this.history.record(m, user, { customerId: lead.customerId, leadId: lead.id, type: ActivityType.Sale, body: '', meta: { event: 'signed', unit: unit.code, amount: finalPrice, plan: sale.planName } });
      if (balanced.paidAmount > 0) await this.markPaying(m, user, lead.id);
      await this.activity.log(user, { action: 'sale.created', entityType: 'sale', entityId: sale.id, summary: `Sold ${unit.code} to ${lead.customer.fullName}` }, m);
      return sale.id;
    });
    return this.saved(user, id);
  }

  // Money came in: the lead moves from Contract signed to Paying.
  async markPaying(m: EntityManager, user: AuthUser, leadId: string) {
    const lead = await this.leads.lock(m, leadId);
    if (lead.stage === LeadStage.ContractSigned) await this.leads.move(m, user, lead, LeadStage.Paying, { meta: { automatic: true } });
  }

  async update(user: AuthUser, id: string, dto: UpdateSaleDto) {
    const sale = await this.find(user, id, 'sales.update');
    const next = { ...(dto.contractNumber !== undefined ? { contractNumber: dto.contractNumber?.trim() || null } : {}), ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}) };
    const changes = diff(sale, next);
    if (Object.keys(changes).length) {
      await this.repo.update({ id }, next);
      await this.activity.log(user, { action: 'sale.updated', entityType: 'sale', entityId: id, summary: `Updated the sale of ${sale.unit.code}`, changes });
    }
    return this.saved(user, id);
  }

  // Gives one buyer another schedule for the same price. Money already paid is spread again.
  async changeSchedule(user: AuthUser, id: string, dto: ChangeScheduleDto) {
    const found = await this.find(user, id, 'sales.change_terms');
    for (const row of dto.installments) {
      if (!row.dueOn && !row.milestone?.trim()) throw new UnprocessableEntityException({ code: 'STAGE_INCOMPLETE', message: `Give "${row.label}" a date, or the building stage it waits for` });
    }
    await this.repo.manager.transaction(async (m) => {
      const sale = await lockSale(m, id);
      this.assertLive(sale);
      const total = dto.installments.reduce((n, r) => n + toSantim(r.amount), 0);
      if (total !== toSantim(sale.finalPrice)) {
        throw new UnprocessableEntityException({ code: 'SCHEDULE_NOT_PRICE', message: `The installments add up to ${(total / 100).toLocaleString('en-US')}, and the price is ${sale.finalPrice.toLocaleString('en-US')}` });
      }
      const before = await m.getRepository(Installment).find({ where: { saleId: id }, order: { sequence: 'ASC' } });
      await m.getRepository(Installment).delete({ saleId: id });
      const rows = dto.installments.map((r, i) => ({ companyId: sale.companyId, saleId: id, sequence: i + 1, label: r.label.trim(), amount: r.amount, dueOn: r.dueOn ?? null, milestone: r.milestone?.trim() || null }));
      await m.getRepository(Installment).insert(rows);
      await refreshBalance(m, sale);
      const brief = (list: { label: string; amount: number; dueOn: string | null; milestone: string | null }[]) => list.map((r) => `${r.label}: ${r.amount} (${r.dueOn ?? r.milestone})`);
      await this.history.record(m, user, { customerId: sale.customerId, leadId: sale.leadId, type: ActivityType.Sale, body: dto.reason.trim(), meta: { event: 'schedule_changed' } });
      await this.activity.log(user, { action: 'sale.schedule_changed', entityType: 'sale', entityId: id, summary: `Changed the payment schedule of ${found.unit.code}: ${dto.reason.trim()}`, changes: { installments: { from: brief(before), to: brief(rows) } } }, m);
    });
    return this.saved(user, id);
  }

  async handOver(user: AuthUser, id: string, dto: HandOverDto) {
    const found = await this.find(user, id, 'sales.update');
    if (dto.handedOverOn && dto.handedOverOn > addisDate()) throw new BadRequestException({ code: 'IN_FUTURE', message: 'That day is still to come' });
    await this.repo.manager.transaction(async (m) => {
      const lead = await this.leads.lock(m, found.leadId);
      const sale = await lockSale(m, id);
      this.assertLive(sale);
      if (!dto.handedOverOn && !sale.handedOverOn) return;
      const to = dto.handedOverOn ? LeadStage.HandedOver : sale.paidAmount > 0 ? LeadStage.Paying : LeadStage.ContractSigned;
      if (lead.stage !== to) await this.leads.move(m, user, lead, to, { meta: { automatic: true } });
      await m.getRepository(Sale).update({ id }, { handedOverOn: dto.handedOverOn });
      await this.activity.log(user, { action: dto.handedOverOn ? 'sale.handed_over' : 'sale.hand_over_undone', entityType: 'sale', entityId: id, summary: dto.handedOverOn ? `Handed ${found.unit.code} over to ${found.customer.fullName}` : `Took back the hand-over of ${found.unit.code}` }, m);
    });
    return this.saved(user, id);
  }

  // The home is free again. Payments stay on record, so what was received can be given back
  // and accounted for outside Real Estate Sky.
  async cancel(user: AuthUser, id: string, dto: EndDealDto) {
    const found = await this.find(user, id, 'sales.cancel');
    await this.repo.manager.transaction(async (m) => {
      const lead = await this.leads.lock(m, found.leadId);
      const sale = await lockSale(m, id);
      this.assertLive(sale);
      if (sale.handedOverOn) throw new ConflictException({ code: 'ALREADY_HANDED_OVER', message: 'This home was handed over. Take the hand-over back first if that was a mistake.' });
      await assertNothingWaiting(m, { saleId: id });
      await m.getRepository(Sale).update({ id }, { status: SaleStatus.Cancelled, cancelledAt: new Date(), cancelledReason: dto.reason.trim() });
      await this.leads.letGo(m, user, lead, { lostReason: dto.lostReason, note: dto.reason });
      await this.history.record(m, user, { customerId: sale.customerId, leadId: sale.leadId, type: ActivityType.Sale, body: dto.reason.trim(), meta: { event: 'cancelled', unit: found.unit.code } });
      await this.activity.log(user, { action: 'sale.cancelled', entityType: 'sale', entityId: id, summary: `Cancelled the sale of ${found.unit.code} to ${found.customer.fullName}: ${dto.reason.trim()}` }, m);
    });
    return this.saved(user, id);
  }

  // ---------- shaping ----------

  async find(user: AuthUser, id: string, permission = 'sales.read') {
    const sale = await this.repo.findOne({ where: scopeWhere<Sale>(user, 'sales.read').map((w) => ({ ...w, id })), relations: { customer: true, site: true, unit: { building: true } } });
    if (!sale) throw new NotFoundException({ code: 'SALE_NOT_FOUND', message: 'Sale not found' });
    if (permission !== 'sales.read') assertInScope(user, permission, sale as unknown as Record<string, unknown>);
    return sale;
  }

  private async saved(user: AuthUser, id: string) {
    return this.detail(user, await this.repo.findOneOrFail({ where: { id, companyId: user.companyId }, relations: { customer: true, site: true, unit: { building: true } } }));
  }

  private async detail(user: AuthUser, sale: Sale) {
    const [view] = await this.views([sale]);
    const today = addisDate();
    const rows = await this.installments.find({ where: { saleId: sale.id }, order: { sequence: 'ASC' } });
    const may = (permission: string) => inScope(user, permission, sale as unknown as Record<string, unknown>);
    return {
      ...view,
      installments: rows.map((i) => this.installmentView(i, today)),
      can: { update: may('sales.update'), changeTerms: may('sales.change_terms'), cancel: may('sales.cancel'), record: may('payments.record') },
    };
  }

  private async views(rows: Sale[]) {
    const ids = rows.map((r) => r.id);
    const owed: { id: string; overdue: number; next_on: string | null; next_amount: number | null; waiting: number }[] = ids.length
      ? await this.repo.query(
          `SELECT s.id, o.overdue, n.due_on::text AS next_on, n.due AS next_amount, w.waiting
           FROM sales s
           LEFT JOIN LATERAL (SELECT COALESCE(SUM(i.amount - i.paid_amount), 0)::float8 AS overdue FROM installments i WHERE i.sale_id = s.id AND i.due_on < $2 AND ${UNPAID}) o ON true
           LEFT JOIN LATERAL (SELECT i.due_on, (i.amount - i.paid_amount)::float8 AS due FROM installments i WHERE i.sale_id = s.id AND i.due_on IS NOT NULL AND ${UNPAID} ORDER BY i.due_on, i.sequence LIMIT 1) n ON true
           LEFT JOIN LATERAL (SELECT COALESCE(SUM(p.amount), 0)::float8 AS waiting FROM payments p WHERE p.sale_id = s.id AND p.status = 'pending_confirmation') w ON true
           WHERE s.id = ANY($1)`,
          [ids, addisDate()],
        )
      : [];
    const named = await withNames(this.repo.manager, rows, { ownerUserId: 'ownerName', soldById: 'soldByName' });
    return named.map(({ customer, site, unit, ...s }) => {
      const o = owed.find((x) => x.id === s.id);
      const live = s.status !== SaleStatus.Cancelled;
      return {
        ...s,
        customer: customerCard(customer),
        ...placeCard({ site, building: unit.building, unit }),
        discountAmount: (toSantim(s.listPrice) - toSantim(s.finalPrice)) / 100,
        leftAmount: live ? (toSantim(s.finalPrice) - toSantim(s.paidAmount)) / 100 : 0,
        waitingAmount: o?.waiting ?? 0,
        overdueAmount: live ? o?.overdue ?? 0 : 0,
        nextDueOn: live ? o?.next_on ?? null : null,
        nextDueAmount: live ? o?.next_amount ?? null : null,
      };
    });
  }

  private installmentView(i: Omit<Installment, 'sale'>, today: string) {
    const { id, sequence, label, dueOn, milestone, amount, paidAmount } = i;
    return { id, sequence, label, dueOn, milestone, amount, paidAmount, leftAmount: (toSantim(amount) - toSantim(paidAmount)) / 100, status: installmentStatus(i, today) };
  }

  private filtered(user: AuthUser, query: Omit<SaleQueryDto, 'page' | 'pageSize'>): SelectQueryBuilder<Sale> {
    const qb = this.repo.createQueryBuilder('s').innerJoinAndSelect('s.customer', 'customer').innerJoinAndSelect('s.site', 'site').innerJoinAndSelect('s.unit', 'unit').leftJoinAndSelect('unit.building', 'building');
    applyScope(qb, 's', user, 'sales.read');
    for (const key of ['status', 'siteId', 'ownerUserId', 'customerId', 'leadId'] as const) if (query[key]) qb.andWhere(`s.${key} = :${key}`, { [key]: query[key] });
    if (query.view === 'running') qb.andWhere('s.status IN (:...running)', { running: [SaleStatus.ContractSigned, SaleStatus.Paying] });
    if (query.view === 'completed' || query.view === 'cancelled') qb.andWhere('s.status = :only', { only: query.view });
    if (query.view === 'overdue') {
      qb.andWhere(`s.status <> 'cancelled' AND EXISTS (SELECT 1 FROM installments i WHERE i.sale_id = s.id AND i.due_on < :today AND ${UNPAID})`, { today: addisDate() });
    }
    if (query.q) this.search(qb, query.q, true);
    return qb;
  }

  private search(qb: SelectQueryBuilder<Sale> | SelectQueryBuilder<Installment>, text: string, contract = false) {
    const q = `%${text.trim()}%`;
    qb.andWhere(
      new Brackets((b) => {
        b.where('customer.fullName ILIKE :q', { q }).orWhere('customer.phone LIKE :q', { q }).orWhere('unit.code ILIKE :q', { q });
        if (contract) b.orWhere('s.contractNumber ILIKE :q', { q });
      }),
    );
  }

  private assertLive(sale: Sale) {
    if (sale.status === SaleStatus.Cancelled) throw new ConflictException({ code: 'SALE_CANCELLED', message: 'This sale was cancelled' });
  }
}
