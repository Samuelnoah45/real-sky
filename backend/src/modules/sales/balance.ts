import { UnprocessableEntityException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { moneyReceived } from './holds';
import { Installment } from './installment.entity';
import { Sale, SaleStatus } from './sale.entity';
import { spread, toSantim } from './schedule';

export const lockSale = (m: EntityManager, id: string) => m.getRepository(Sale).findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });

// Brings a sale's paid amount, its installments and its status in line with the payments
// confirmed for it. Call it with the sale locked, after every change to its money or schedule.
export async function refreshBalance(m: EntityManager, sale: Sale): Promise<Sale> {
  const paid = await moneyReceived(m, { saleId: sale.id });
  if (toSantim(paid) > toSantim(sale.finalPrice)) {
    throw new UnprocessableEntityException({ code: 'MORE_THAN_LEFT', message: 'That is more than what is left to pay for this home' });
  }
  const rows = await m.getRepository(Installment).findBy({ saleId: sale.id });
  for (const [row, amount] of spread(rows, paid)) {
    if (row.paidAmount !== amount) await m.getRepository(Installment).update({ id: row.id }, { paidAmount: amount });
  }
  const status = sale.status === SaleStatus.Cancelled ? sale.status : toSantim(paid) >= toSantim(sale.finalPrice) ? SaleStatus.Completed : paid > 0 ? SaleStatus.Paying : SaleStatus.ContractSigned;
  await m.getRepository(Sale).update({ id: sale.id }, { paidAmount: paid, status });
  return { ...sale, paidAmount: paid, status };
}
