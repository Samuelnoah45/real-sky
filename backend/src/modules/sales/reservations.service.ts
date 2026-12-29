import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { withNames } from '../../common/db';
import { toPage } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { applyScope, assertInScope, scopeWhere } from '../access/scope';
import { ActivityService, diff } from '../activity/activity.service';
import { ActivityType } from '../leads/customer-activity.entity';
import { HistoryService } from '../leads/history.service';
import { LeadAccessService } from '../leads/lead-access.service';
import { LeadsService } from '../leads/leads.service';
import { LeadStage } from '../leads/pipeline';
import { customerCard, placeCard } from '../leads/subject';
import { CreateReservationDto, EndDealDto, ReservationQueryDto, UpdateReservationDto } from './dto/sales.dto';
import { closeReservation } from './holds';
import { Reservation, ReservationStatus } from './reservation.entity';

const CHECK_EVERY_MS = 5 * 60_000;
// Rows that aren't rejected: money received, or a receipt finance still has to check.
const HAS_MONEY = `EXISTS (SELECT 1 FROM payments p WHERE p.reservation_id = r.id AND p.reverses_payment_id IS NULL AND p.status IN ('pending_confirmation', 'confirmed'))`;

@Injectable()
export class ReservationsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ReservationsService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(Reservation) private readonly repo: Repository<Reservation>,
    private readonly access: LeadAccessService,
    private readonly leads: LeadsService,
    private readonly history: HistoryService,
    private readonly activity: ActivityService,
  ) {}

  // ---------- running out ----------

  onApplicationBootstrap() {
    this.timer = setInterval(() => this.expireDue().catch((e) => this.logger.error(e)), CHECK_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  // Frees homes whose time is up. One with money on it is left alone and shows as "time is
  // up", because giving away a home someone paid for is a decision for a person.
  async expireDue(): Promise<number> {
    const due: { id: string }[] = await this.repo.query(`SELECT r.id FROM reservations r WHERE r.status = 'active' AND r.expires_at < now() AND NOT ${HAS_MONEY} ORDER BY r.expires_at LIMIT 200`);
    let ended = 0;
    for (const { id } of due) {
      try {
        ended += (await this.expireOne(id)) ? 1 : 0;
      } catch (e) {
        this.logger.error(`Reservation ${id} could not be ended`, e instanceof Error ? e.stack : String(e));
      }
    }
    return ended;
  }

  private expireOne(id: string) {
    return this.repo.manager.transaction(async (m) => {
      const { leadId } = await m.getRepository(Reservation).findOneByOrFail({ id });
      const lead = await this.leads.lock(m, leadId);
      // Looked at again under the lock: it may have been extended, paid or signed meanwhile.
      const [still] = await m.query(`SELECT r.id FROM reservations r WHERE r.id = $1 AND r.status = 'active' AND r.expires_at < now() AND NOT ${HAS_MONEY}`, [id]);
      if (!still) return false;
      const system = { id: null, companyId: lead.companyId };
      await closeReservation(m, leadId, ReservationStatus.Expired, 'The time ran out');
      await this.leads.letGo(m, system, lead, { meta: { automatic: true } });
      await this.history.record(m, system, { customerId: lead.customerId, leadId, type: ActivityType.Reservation, body: '', meta: { event: 'expired' } });
      return true;
    });
  }

  // ---------- reading ----------

  async list(user: AuthUser, query: ReservationQueryDto) {
    const qb = this.repo.createQueryBuilder('r').innerJoinAndSelect('r.customer', 'customer').innerJoinAndSelect('r.unit', 'unit').innerJoinAndSelect('unit.site', 'site').leftJoinAndSelect('unit.building', 'building');
    applyScope(qb, 'r', user, 'sales.read');
    for (const key of ['status', 'ownerUserId', 'customerId', 'leadId'] as const) if (query[key]) qb.andWhere(`r.${key} = :${key}`, { [key]: query[key] });
    if (query.siteId) qb.andWhere('unit.siteId = :siteId', { siteId: query.siteId });
    if (query.q) {
      const q = `%${query.q.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('customer.fullName ILIKE :q', { q }).orWhere('customer.phone LIKE :q', { q }).orWhere('unit.code ILIKE :q', { q })));
    }
    // The ones that run out first need someone first.
    qb.orderBy('r.closedAt', 'DESC', 'NULLS FIRST').addOrderBy('r.expiresAt', 'ASC', 'NULLS LAST').addOrderBy('r.id');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    return toPage(await this.views(rows), total, query);
  }

  async view(user: AuthUser, id: string) {
    const [view] = await this.views([await this.find(user, id)]);
    return view;
  }

  async views(rows: Reservation[]) {
    const ids = rows.map((r) => r.id);
    const money: { id: string; paid: number; waiting: number }[] = ids.length
      ? await this.repo.query(
          `SELECT reservation_id AS id, COALESCE(SUM(amount) FILTER (WHERE status IN ('confirmed', 'reversed')), 0)::float8 AS paid, COALESCE(SUM(amount) FILTER (WHERE status = 'pending_confirmation'), 0)::float8 AS waiting
           FROM payments WHERE reservation_id = ANY($1) GROUP BY 1`,
          [ids],
        )
      : [];
    const named = await withNames(this.repo.manager, rows, { ownerUserId: 'ownerName' });
    return named.map(({ customer, unit, lead: _, ...r }) => {
      const sums = money.find((x) => x.id === r.id);
      return {
        ...r,
        customer: customerCard(customer),
        ...placeCard({ site: unit.site, building: unit.building, unit }),
        paidAmount: sums?.paid ?? 0,
        waitingAmount: sums?.waiting ?? 0,
        timeUp: r.status === ReservationStatus.Active && !!r.expiresAt && r.expiresAt < new Date(),
      };
    });
  }

  // ---------- changing ----------

  // The same as moving a lead to Reserved, with room for notes and other terms.
  async create(user: AuthUser, dto: CreateReservationDto) {
    const ownTerms = dto.expiresAt !== undefined || dto.feeAmount !== undefined;
    const lead = await this.access.lead(user, dto.leadId, 'leads.update');
    if (ownTerms) assertInScope(user, 'sales.update', lead as unknown as Record<string, unknown>);
    if (dto.expiresAt) this.assertLater(dto.expiresAt);
    await this.leads.changeStage(user, dto.leadId, { stage: LeadStage.Reserved, unitId: dto.unitId, note: dto.notes });
    const made = await this.repo.findOneByOrFail({ leadId: dto.leadId, status: ReservationStatus.Active });
    if (ownTerms || dto.notes) {
      await this.repo.update({ id: made.id }, { notes: dto.notes ?? null, ...(dto.expiresAt !== undefined ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null } : {}), ...(dto.feeAmount !== undefined ? { feeAmount: dto.feeAmount } : {}) });
    }
    return this.view(user, made.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateReservationDto) {
    const before = await this.find(user, id, 'sales.update');
    if (dto.expiresAt) this.assertLater(dto.expiresAt);
    const next: Partial<Reservation> = {
      ...(dto.expiresAt !== undefined ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null } : {}),
      ...(dto.feeAmount !== undefined ? { feeAmount: dto.feeAmount } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
    };
    const changes = diff(before, next);
    if (Object.keys(changes).length) {
      await this.repo.manager.transaction(async (m) => {
        const { affected } = await m.getRepository(Reservation).update({ id, status: ReservationStatus.Active }, next);
        if (!affected) throw this.ended();
        if (changes.expiresAt) await this.history.record(m, user, { customerId: before.customerId, leadId: before.leadId, type: ActivityType.Reservation, body: '', meta: { event: 'extended', expiresAt: next.expiresAt?.toISOString() ?? null } });
        await this.activity.log(user, { action: 'reservation.updated', entityType: 'reservation', entityId: id, summary: `Changed the reservation of ${before.unit.code} for ${before.customer.fullName}`, changes }, m);
      });
    }
    return this.view(user, id);
  }

  async cancel(user: AuthUser, id: string, dto: EndDealDto) {
    const row = await this.find(user, id);
    // Whoever works the lead can let the home go, as they can by moving the lead back.
    await this.access.lead(user, row.leadId, 'leads.update');
    await this.repo.manager.transaction(async (m) => {
      const lead = await this.leads.lock(m, row.leadId);
      const ended = await closeReservation(m, row.leadId, ReservationStatus.Cancelled, dto.reason.trim());
      if (!ended || ended.id !== id) throw this.ended();
      await this.leads.letGo(m, user, lead, { lostReason: dto.lostReason, note: dto.reason });
      await this.activity.log(user, { action: 'reservation.cancelled', entityType: 'reservation', entityId: id, summary: `Cancelled the reservation of ${row.unit.code} for ${row.customer.fullName}` }, m);
    });
    return this.view(user, id);
  }

  async find(user: AuthUser, id: string, permission = 'sales.read') {
    const row = await this.repo.findOne({
      where: scopeWhere<Reservation>(user, 'sales.read').map((w) => ({ ...w, id })),
      relations: { customer: true, unit: { site: true, building: true } },
    });
    if (!row) throw new NotFoundException({ code: 'RESERVATION_NOT_FOUND', message: 'Reservation not found' });
    if (permission !== 'sales.read') assertInScope(user, permission, row as unknown as Record<string, unknown>);
    return row;
  }

  private assertLater(iso: string) {
    if (new Date(iso) <= new Date()) throw new BadRequestException({ code: 'IN_PAST', message: 'Pick a time that is still to come' });
  }

  private ended() {
    return new ConflictException({ code: 'RESERVATION_ENDED', message: 'This reservation has already ended' });
  }
}
