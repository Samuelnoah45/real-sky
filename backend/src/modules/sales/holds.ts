// What ties a lead to its reservation and sale. Plain functions, because the lead pipeline
// and the sales module both need them inside their own transactions.
import { ConflictException } from '@nestjs/common';
import { EntityManager, In, Not } from 'typeorm';
import { endOfDayIn } from '../../common/day';
import { CompanySettings } from '../companies/company.entity';
import { Lead } from '../leads/lead.entity';
import { Unit } from '../sites/unit.entity';
import { Payment, PaymentStatus } from './payment.entity';
import { Reservation, ReservationStatus } from './reservation.entity';
import { Sale, SaleStatus } from './sale.entity';

export interface ReservationTerms {
  expiresAt?: Date | null;
  feeAmount?: number;
  notes?: string | null;
}

export const liveSale = (m: EntityManager, leadId: string) => m.getRepository(Sale).findOneBy({ leadId, status: Not(SaleStatus.Cancelled) });

export const activeReservation = (m: EntityManager, leadId: string) =>
  m.getRepository(Reservation).findOne({ where: { leadId, status: ReservationStatus.Active }, lock: { mode: 'pessimistic_write' } });

// Records that a home is held for a lead, on the company's own terms unless others are given.
export async function openReservation(m: EntityManager, by: string, lead: Pick<Lead, 'id' | 'companyId' | 'customerId' | 'ownerUserId' | 'teamId' | 'branchId'>, unitId: string, settings: CompanySettings, terms: ReservationTerms = {}) {
  const unit = await m.getRepository(Unit).findOneByOrFail({ id: unitId });
  const days = settings.reservationDays ?? 0;
  return m.getRepository(Reservation).save(
    m.getRepository(Reservation).create({
      companyId: lead.companyId,
      ownerUserId: lead.ownerUserId,
      teamId: lead.teamId,
      branchId: lead.branchId,
      leadId: lead.id,
      customerId: lead.customerId,
      unitId,
      price: unit.price,
      feeAmount: terms.feeAmount ?? settings.reservationFee ?? 0,
      expiresAt: terms.expiresAt !== undefined ? terms.expiresAt : days ? endOfDayIn(days) : null,
      notes: terms.notes ?? null,
      createdById: by,
    }),
  );
}

// Ends a lead's reservation, if it has one. A receipt finance hasn't looked at yet has to be
// checked first, so no money is lost from sight.
export async function closeReservation(m: EntityManager, leadId: string, status: ReservationStatus.Cancelled | ReservationStatus.Expired | ReservationStatus.Converted, reason: string | null) {
  const reservation = await activeReservation(m, leadId);
  if (!reservation) return null;
  if (status !== ReservationStatus.Converted) await assertNothingWaiting(m, { reservationId: reservation.id });
  await m.getRepository(Reservation).update({ id: reservation.id }, { status, closedAt: new Date(), closedReason: reason });
  return reservation;
}

export async function assertNothingWaiting(m: EntityManager, where: { reservationId?: string; saleId?: string }) {
  const waiting = await m.getRepository(Payment).countBy({ ...where, status: PaymentStatus.Pending });
  if (waiting) throw new ConflictException({ code: 'RECEIPTS_WAITING', message: 'A receipt for this home is waiting for finance. It has to be confirmed or rejected first.', details: { waiting } });
}

// Money really received: confirmed rows, with the ones undone later cancelling out.
export async function moneyReceived(m: EntityManager, where: { reservationId?: string; saleId?: string }) {
  return (await m.getRepository(Payment).sum('amount', { ...where, status: In([PaymentStatus.Confirmed, PaymentStatus.Reversed]) })) ?? 0;
}
