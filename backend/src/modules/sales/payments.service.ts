import { BadRequestException, ConflictException, Injectable, NotFoundException, PayloadTooLargeException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { Brackets, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { addisDate } from '../../common/day';
import { isUniqueViolation, withNames } from '../../common/db';
import { toPage } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { applyScope, assertInScope, inScope, scopeWhere } from '../access/scope';
import { ActivityService, diff } from '../activity/activity.service';
import { Company } from '../companies/company.entity';
import { FileStorage } from '../files/file-storage';
import { fileType, FileType } from '../files/file-type';
import { ActivityType } from '../leads/customer-activity.entity';
import { HistoryService } from '../leads/history.service';
import { LeadsService } from '../leads/leads.service';
import { customerCard, placeCard } from '../leads/subject';
import { lockSale, refreshBalance } from './balance';
import { PaymentQueryDto, RecordPaymentDto, ResubmitPaymentDto } from './dto/sales.dto';
import { PaymentReceipt } from './payment-receipt.entity';
import { Payment, PaymentMethod, PaymentStatus } from './payment.entity';
import { Reservation, ReservationStatus } from './reservation.entity';
import { Sale, SaleStatus } from './sale.entity';
import { SalesService } from './sales.service';
import { toSantim } from './schedule';

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

// The part of an uploaded file the service needs (what multer hands over).
export interface UploadedReceipt {
  originalname: string;
  buffer: Buffer;
  size: number;
}
interface CheckedReceipt {
  type: FileType;
  sha256: string;
  fileName: string;
  content: Buffer;
}

// Transfers have a number that says which one it was; cash may not.
const NEEDS_REFERENCE = [PaymentMethod.BankTransfer, PaymentMethod.MobileMoney, PaymentMethod.Cheque];
const COUNTING = [PaymentStatus.Pending, PaymentStatus.Confirmed];

// Payments tracked from the receipts buyers bring in. A payment counts once finance has
// confirmed its receipt, and nothing here is ever deleted.
@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment) private readonly repo: Repository<Payment>,
    @InjectRepository(PaymentReceipt) private readonly receipts: Repository<PaymentReceipt>,
    private readonly files: FileStorage,
    private readonly sales: SalesService,
    private readonly leads: LeadsService,
    private readonly history: HistoryService,
    private readonly activity: ActivityService,
  ) {}

  // ---------- reading ----------

  async list(user: AuthUser, query: PaymentQueryDto) {
    const qb = this.filtered(user, query);
    // Receipts wait in line; everything else shows the newest first.
    qb.orderBy('p.createdAt', query.status === PaymentStatus.Pending ? 'ASC' : 'DESC').addOrderBy('p.id');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    return toPage(await this.views(user, rows), total, query);
  }

  async summary(user: AuthUser) {
    const rows: { status: PaymentStatus; n: number; amount: number }[] = await this.filtered(user, {})
      .select('p.status', 'status')
      .addSelect('COUNT(DISTINCT p.id)::int', 'n')
      .addSelect('SUM(p.amount)::float8', 'amount')
      .groupBy('p.status')
      .orderBy()
      .getRawMany();
    const of = (status: PaymentStatus) => rows.find((r) => r.status === status) ?? { n: 0, amount: 0 };
    return {
      waiting: { count: of(PaymentStatus.Pending).n, amount: of(PaymentStatus.Pending).amount },
      sentBack: { count: of(PaymentStatus.Rejected).n, amount: of(PaymentStatus.Rejected).amount },
      received: of(PaymentStatus.Confirmed).amount + of(PaymentStatus.Reversed).amount,
    };
  }

  async view(user: AuthUser, id: string) {
    const [view] = await this.views(user, [await this.find(user, id)]);
    return view;
  }

  // The receipt itself. The same people who may see the payment may open it, and no one else.
  async receipt(user: AuthUser, paymentId: string, receiptId: string) {
    await this.find(user, paymentId);
    const receipt = await this.receipts.findOneBy({ id: receiptId, paymentId, companyId: user.companyId });
    if (!receipt) throw new NotFoundException({ code: 'RECEIPT_NOT_FOUND', message: 'Receipt not found' });
    try {
      return { receipt, content: await this.files.read(receipt.storageKey) };
    } catch {
      throw new NotFoundException({ code: 'RECEIPT_FILE_MISSING', message: 'The file of this receipt is missing from storage' });
    }
  }

  // ---------- recording ----------

  async record(user: AuthUser, dto: RecordPaymentDto, file?: UploadedReceipt) {
    if (!dto.saleId === !dto.reservationId) throw new BadRequestException({ code: 'TARGET_REQUIRED', message: 'Say which sale or reservation this payment is for' });
    const receipt = this.checkFile(file);
    if (!receipt) throw new BadRequestException({ code: 'RECEIPT_REQUIRED', message: 'Add a photo or PDF of the receipt' });
    const fields = this.checkFields(dto);
    const target = await this.target(user, dto);

    const id = await this.write(receipt, user, async (m, key) => {
      await this.leads.lock(m, target.leadId);
      const { sale, reservation } = await this.lockTarget(m, target);
      await this.assertUnused(m, user.companyId, fields, receipt.sha256);
      if (sale) await this.assertFits(m, sale, fields.amount);
      const owner = sale ?? reservation!;
      const payment = await m.getRepository(Payment).save(
        m.getRepository(Payment).create({
          ...fields,
          companyId: user.companyId,
          ownerUserId: owner.ownerUserId,
          teamId: owner.teamId,
          branchId: owner.branchId,
          leadId: owner.leadId,
          customerId: owner.customerId,
          saleId: sale?.id ?? null,
          reservationId: reservation?.id ?? null,
          currency: sale?.currency ?? (await this.currency(m, user.companyId)),
          note: dto.note?.trim() || null,
          uploadedById: user.id,
        }),
      );
      await this.addReceipt(m, user, payment.id, receipt, key!);
      await this.history.record(m, user, { customerId: payment.customerId, leadId: payment.leadId, type: ActivityType.Payment, body: '', meta: { event: 'uploaded', amount: payment.amount } });
      await this.activity.log(user, { action: 'payment.recorded', entityType: 'payment', entityId: payment.id, summary: `Uploaded a receipt for ${payment.amount.toLocaleString('en-US')} ${payment.currency}` }, m);
      return payment.id;
    });
    return this.view(user, id);
  }

  // Corrects a payment finance sent back and puts it in line again, with a new receipt if needed.
  async resubmit(user: AuthUser, id: string, dto: ResubmitPaymentDto, file?: UploadedReceipt) {
    const found = await this.find(user, id, 'payments.record');
    const receipt = this.checkFile(file);
    await this.write(receipt, user, async (m, key) => {
      await this.leads.lock(m, found.leadId);
      const { sale } = await this.lockTarget(m, found);
      const payment = await this.lockPayment(m, id);
      if (payment.status !== PaymentStatus.Rejected) throw new ConflictException({ code: 'NOT_SENT_BACK', message: 'Only a payment that was sent back can be corrected' });
      const fields = this.checkFields({ ...payment, reference: payment.reference ?? undefined, ...given(dto) } as RecordPaymentDto);
      const hashes = receipt ? [receipt.sha256] : (await m.getRepository(PaymentReceipt).findBy({ paymentId: id })).map((r) => r.sha256);
      for (const sha of hashes) await this.assertUnused(m, user.companyId, fields, sha, id);
      if (sale) await this.assertFits(m, sale, fields.amount);
      const next = { ...fields, note: dto.note !== undefined ? dto.note.trim() || null : payment.note, status: PaymentStatus.Pending, rejectedReason: null };
      const changes = diff(payment, next as Partial<Payment>);
      await m.getRepository(Payment).update({ id }, next);
      if (receipt) await this.addReceipt(m, user, id, receipt, key!);
      await this.history.record(m, user, { customerId: payment.customerId, leadId: payment.leadId, type: ActivityType.Payment, body: '', meta: { event: 'sent_again', amount: fields.amount } });
      await this.activity.log(user, { action: 'payment.resubmitted', entityType: 'payment', entityId: id, summary: `Corrected a payment of ${fields.amount.toLocaleString('en-US')} ${payment.currency} and sent it to finance again`, changes }, m);
    });
    return this.view(user, id);
  }

  // ---------- checking ----------

  // From here the money counts: the installments and the buyer's balance change with it.
  confirm(user: AuthUser, id: string) {
    return this.check(user, id, PaymentStatus.Pending, async (m, payment, sale) => {
      await m.getRepository(Payment).update({ id }, { status: PaymentStatus.Confirmed, checkedById: user.id, checkedAt: new Date() });
      if (sale) {
        await refreshBalance(m, sale);
        if (sale.status !== SaleStatus.Cancelled) await this.sales.markPaying(m, user, sale.leadId);
      }
      await this.note(m, user, payment, 'confirmed', '');
    });
  }

  // Sends it back to the salesperson, who sees the reason and can correct it.
  reject(user: AuthUser, id: string, reason: string) {
    return this.check(user, id, PaymentStatus.Pending, async (m, payment) => {
      await m.getRepository(Payment).update({ id }, { status: PaymentStatus.Rejected, rejectedReason: reason.trim(), checkedById: user.id, checkedAt: new Date() });
      await this.note(m, user, payment, 'sent_back', reason.trim());
    });
  }

  // Undoes a payment confirmed by mistake with a second row, so the record of both stays.
  reverse(user: AuthUser, id: string, reason: string) {
    return this.check(user, id, PaymentStatus.Confirmed, async (m, payment, sale) => {
      if (payment.reversesPaymentId) throw new ConflictException({ code: 'IS_REVERSAL', message: 'This entry already undoes another payment' });
      const { ownerUserId, teamId, branchId, companyId, leadId, customerId, saleId, reservationId, currency, method, bank } = payment;
      await m.getRepository(Payment).update({ id }, { status: PaymentStatus.Reversed });
      await m.getRepository(Payment).insert({
        ownerUserId, teamId, branchId, companyId, leadId, customerId, saleId, reservationId, currency, method, bank,
        amount: -payment.amount,
        paidOn: addisDate(),
        status: PaymentStatus.Confirmed,
        reversesPaymentId: id,
        note: reason.trim(),
        uploadedById: user.id,
        checkedById: user.id,
        checkedAt: new Date(),
      });
      if (sale) await refreshBalance(m, sale);
      await this.note(m, user, payment, 'reversed', reason.trim());
    });
  }

  private async check(user: AuthUser, id: string, from: PaymentStatus, work: (m: EntityManager, payment: Payment, sale: Sale | null) => Promise<void>) {
    const found = await this.find(user, id);
    await this.repo.manager.transaction(async (m) => {
      await this.leads.lock(m, found.leadId);
      const payment = await this.lockPayment(m, id);
      if (payment.status !== from) {
        throw new ConflictException({ code: 'ALREADY_CHECKED', message: from === PaymentStatus.Pending ? 'Someone has already checked this receipt' : 'Only a confirmed payment can be undone' });
      }
      await work(m, payment, payment.saleId ? await lockSale(m, payment.saleId) : null);
    });
    return this.view(user, id);
  }

  private async note(m: EntityManager, user: AuthUser, payment: Payment, event: string, reason: string) {
    const said = { confirmed: 'Confirmed', sent_back: 'Sent back', reversed: 'Undid' }[event];
    await this.history.record(m, user, { customerId: payment.customerId, leadId: payment.leadId, type: ActivityType.Payment, body: reason, meta: { event, amount: payment.amount } });
    await this.activity.log(user, { action: `payment.${event}`, entityType: 'payment', entityId: payment.id, summary: `${said} a payment of ${payment.amount.toLocaleString('en-US')} ${payment.currency}${reason ? `: ${reason}` : ''}` }, m);
  }

  // ---------- rules ----------

  private checkFields(dto: RecordPaymentDto) {
    if (dto.paidOn > addisDate()) throw new BadRequestException({ code: 'IN_FUTURE', message: 'The payment date is still to come' });
    // Typed with spaces or in small letters, it is still the same number.
    const reference = dto.reference?.replace(/\s+/g, '').toUpperCase() || null;
    const bank = dto.bank?.trim().replace(/\s+/g, ' ') ?? '';
    if (NEEDS_REFERENCE.includes(dto.method) && (!reference || !bank)) {
      throw new UnprocessableEntityException({ code: 'REFERENCE_REQUIRED', message: 'Fill in the bank or service and the reference number on the receipt' });
    }
    return { amount: dto.amount, method: dto.method, paidOn: dto.paidOn, bank, reference };
  }

  private checkFile(file?: UploadedReceipt): CheckedReceipt | null {
    if (!file) return null;
    if (file.size > MAX_RECEIPT_BYTES) throw new PayloadTooLargeException({ code: 'FILE_TOO_LARGE', message: 'The file is larger than 10 MB' });
    const type = fileType(file.buffer);
    if (!type) throw new BadRequestException({ code: 'FILE_TYPE', message: 'The receipt has to be a photo (JPG, PNG or WebP) or a PDF' });
    // Browsers send the name as UTF-8 and multer reads it as latin1, which breaks Amharic names.
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\\/\u0000-\u001f"]/g, '_').slice(-120);
    return { type, content: file.buffer, sha256: createHash('sha256').update(file.buffer).digest('hex'), fileName: name || `receipt.${type.ext}` };
  }

  // A receipt counts once. A rejected or undone payment lets go of its receipt, so it can be
  // recorded again where it belongs.
  private async assertUnused(m: EntityManager, companyId: string, fields: { bank: string; reference: string | null }, sha256: string, except?: string) {
    const locks = [`receipt:${companyId}:${sha256}`, ...(fields.reference ? [`reference:${companyId}:${fields.reference}`] : [])].sort();
    for (const lock of locks) await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [lock]);
    const [used] = await m.query(
      `SELECT p.id FROM payments p
       WHERE p.company_id = $1 AND p.status = ANY($2::payment_status[]) AND p.reverses_payment_id IS NULL AND ($3::uuid IS NULL OR p.id <> $3)
         AND ((p.reference = $4 AND LOWER(p.bank) = LOWER($5)) OR EXISTS (SELECT 1 FROM payment_receipts r WHERE r.payment_id = p.id AND r.sha256 = $6)) LIMIT 1`,
      [companyId, COUNTING, except ?? null, fields.reference, fields.bank, sha256],
    );
    if (used) throw this.alreadyUsed();
  }

  private alreadyUsed() {
    return new ConflictException({ code: 'RECEIPT_ALREADY_USED', message: 'This receipt, or its reference number, is already recorded for another payment' });
  }

  private async assertFits(m: EntityManager, sale: Sale, amount: number) {
    const waiting = (await m.getRepository(Payment).sum('amount', { saleId: sale.id, status: PaymentStatus.Pending })) ?? 0;
    const left = toSantim(sale.finalPrice) - toSantim(sale.paidAmount) - toSantim(waiting);
    if (toSantim(amount) > left) {
      throw new UnprocessableEntityException({ code: 'MORE_THAN_LEFT', message: `Only ${(Math.max(0, left) / 100).toLocaleString('en-US')} ${sale.currency} is left to pay${waiting ? ', counting the receipts finance is still checking' : ''}` });
    }
  }

  // The sale or reservation a new payment is for, inside the person's payments.record reach.
  private async target(user: AuthUser, dto: { saleId?: string | null; reservationId?: string | null }) {
    const m = this.repo.manager;
    const row = dto.saleId
      ? await m.getRepository(Sale).findOne({ where: scopeWhere<Sale>(user, 'payments.record').map((w) => ({ ...w, id: dto.saleId! })) })
      : await m.getRepository(Reservation).findOne({ where: scopeWhere<Reservation>(user, 'payments.record').map((w) => ({ ...w, id: dto.reservationId! })) });
    if (!row) throw new NotFoundException({ code: 'TARGET_NOT_FOUND', message: 'Sale or reservation not found' });
    return { leadId: row.leadId, saleId: dto.saleId ?? null, reservationId: dto.reservationId ?? null };
  }

  private async lockTarget(m: EntityManager, t: { saleId: string | null; reservationId: string | null }) {
    if (t.saleId) {
      const sale = await lockSale(m, t.saleId);
      if (sale.status === SaleStatus.Cancelled) throw new ConflictException({ code: 'SALE_CANCELLED', message: 'This sale was cancelled' });
      return { sale, reservation: null };
    }
    const reservation = await m.getRepository(Reservation).findOneOrFail({ where: { id: t.reservationId! }, lock: { mode: 'pessimistic_write' } });
    if (reservation.status !== ReservationStatus.Active) throw new ConflictException({ code: 'RESERVATION_ENDED', message: 'This reservation has already ended' });
    return { sale: null, reservation };
  }

  private async currency(m: EntityManager, companyId: string) {
    const { settings } = await m.getRepository(Company).findOneByOrFail({ id: companyId });
    return settings.currency ?? 'ETB';
  }

  private lockPayment(m: EntityManager, id: string) {
    return m.getRepository(Payment).findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
  }

  // Saves the file and the rows together: when the rows can't be saved, the file goes again.
  private async write<T>(receipt: CheckedReceipt | null, user: AuthUser, work: (m: EntityManager, key: string | null) => Promise<T>): Promise<T> {
    const key = receipt ? `companies/${user.companyId}/receipts/${randomUUID()}.${receipt.type.ext}` : null;
    try {
      return await this.repo.manager.transaction(async (m) => {
        const result = await work(m, key);
        if (receipt) await this.files.save(key!, receipt.content);
        return result;
      });
    } catch (e) {
      if (key) await this.files.remove(key);
      if (isUniqueViolation(e)) throw this.alreadyUsed();
      throw e;
    }
  }

  private addReceipt(m: EntityManager, user: AuthUser, paymentId: string, r: CheckedReceipt, storageKey: string) {
    return m.getRepository(PaymentReceipt).insert({ companyId: user.companyId, paymentId, storageKey, fileName: r.fileName, mimeType: r.type.mime, sizeBytes: r.content.length, sha256: r.sha256, uploadedById: user.id });
  }

  // ---------- shaping ----------

  private async find(user: AuthUser, id: string, permission = 'payments.read') {
    const payment = await this.withRelations(this.repo.createQueryBuilder('p'), user).andWhere('p.id = :id', { id }).getOne();
    if (!payment) throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: 'Payment not found' });
    if (permission !== 'payments.read') assertInScope(user, permission, payment as unknown as Record<string, unknown>);
    return payment;
  }

  private withRelations(qb: SelectQueryBuilder<Payment>, user: AuthUser) {
    qb.innerJoinAndSelect('p.customer', 'customer')
      .leftJoinAndSelect('p.sale', 'sale')
      .leftJoinAndSelect('sale.unit', 'soldUnit')
      .leftJoinAndSelect('soldUnit.site', 'soldSite')
      .leftJoinAndSelect('p.reservation', 'reservation')
      .leftJoinAndSelect('reservation.unit', 'heldUnit')
      .leftJoinAndSelect('heldUnit.site', 'heldSite');
    return applyScope(qb, 'p', user, 'payments.read');
  }

  private filtered(user: AuthUser, query: Partial<PaymentQueryDto>) {
    const qb = this.withRelations(this.repo.createQueryBuilder('p'), user);
    // A reversed payment and the row that undoes it are read together with the confirmed ones.
    if (query.status === PaymentStatus.Confirmed) qb.andWhere('p.status IN (:...counted)', { counted: [PaymentStatus.Confirmed, PaymentStatus.Reversed] });
    else if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    for (const key of ['method', 'saleId', 'reservationId', 'customerId'] as const) if (query[key]) qb.andWhere(`p.${key} = :${key}`, { [key]: query[key] });
    if (query.siteId) qb.andWhere('COALESCE(soldUnit.siteId, heldUnit.siteId) = :siteId', { siteId: query.siteId });
    if (query.from) qb.andWhere('p.paidOn >= :from', { from: query.from.slice(0, 10) });
    if (query.to) qb.andWhere('p.paidOn <= :to', { to: query.to.slice(0, 10) });
    if (query.q) {
      const q = `%${query.q.trim()}%`;
      qb.andWhere(new Brackets((b) => b.where('customer.fullName ILIKE :q', { q }).orWhere('p.reference ILIKE :q', { q }).orWhere('p.bank ILIKE :q', { q }).orWhere('soldUnit.code ILIKE :q', { q }).orWhere('heldUnit.code ILIKE :q', { q })));
    }
    return qb;
  }

  private async views(user: AuthUser, rows: Payment[]) {
    const ids = rows.map((r) => r.id);
    const files = ids.length ? await this.receipts.createQueryBuilder('r').where('r.paymentId IN (:...ids)', { ids }).orderBy('r.uploadedAt', 'DESC').getMany() : [];
    // The same number at another bank isn't refused, but finance should look twice.
    const twins: { id: string }[] = ids.length
      ? await this.repo.query(
          `SELECT DISTINCT p.id FROM payments p JOIN payments o ON o.company_id = p.company_id AND o.reference = p.reference AND o.id <> p.id AND o.status IN ('pending_confirmation', 'confirmed') AND o.reverses_payment_id IS NULL
           WHERE p.id = ANY($1) AND p.status = 'pending_confirmation'`,
          [ids],
        )
      : [];
    const named = await withNames(this.repo.manager, rows, { ownerUserId: 'ownerName', uploadedById: 'uploadedByName', checkedById: 'checkedByName' });
    return named.map(({ customer, sale, reservation, ...p }) => {
      const unit = sale?.unit ?? reservation?.unit ?? null;
      return {
        ...p,
        customer: customerCard(customer),
        ...placeCard({ site: unit?.site, unit }),
        sale: sale && { id: sale.id, finalPrice: sale.finalPrice, paidAmount: sale.paidAmount, status: sale.status },
        receipts: files.filter((f) => f.paymentId === p.id).map(({ id, fileName, mimeType, sizeBytes, uploadedAt }) => ({ id, fileName, mimeType, sizeBytes, uploadedAt })),
        sameReference: twins.some((t) => t.id === p.id),
        canCorrect: p.status === PaymentStatus.Rejected && inScope(user, 'payments.record', p as unknown as Record<string, unknown>),
      };
    });
  }
}

const given = <T extends object>(dto: T) => Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
