import { EntityManager } from 'typeorm';
import { User } from '../users/user.entity';

export interface MovedWork {
  leads: number;
  followUps: number;
  visits: number;
  reservations: number;
  sales: number;
  payments: number;
}

// Hands unfinished work from one salesperson to another: open leads, open follow-ups, booked
// visits, active reservations and running sales, with their payments. Closed leads, finished
// follow-ups, past visits and settled sales stay with whoever did them, so reports keep
// giving credit to the right person.
// Limit it to one customer or one lead, or leave both out to move everything.
export async function moveOpenWork(
  m: EntityManager,
  companyId: string,
  fromUserId: string | null,
  to: Pick<User, 'id' | 'teamId' | 'branchId'>,
  only: { customerId?: string; leadId?: string } = {},
): Promise<MovedWork> {
  const openSale = `s.status <> 'cancelled' AND NOT (s.status = 'completed' AND s.handed_over_on IS NOT NULL)`;
  const move = async (table: string, open: string, leadColumn: string) => {
    const [, count] = await m.query(
      `UPDATE ${table} SET owner_user_id = $1, team_id = $2, branch_id = $3, updated_at = now()
       WHERE company_id = $4 AND owner_user_id IS NOT DISTINCT FROM $5::uuid AND ${open}
         AND ($6::uuid IS NULL OR customer_id = $6) AND ($7::uuid IS NULL OR ${leadColumn} = $7)`,
      [to.id, to.teamId, to.branchId, companyId, fromUserId, only.customerId ?? null, only.leadId ?? null],
    );
    return count as number;
  };
  return {
    leads: await move('leads', 'closed_at IS NULL', 'id'),
    followUps: await move('follow_ups', `status = 'open'`, 'lead_id'),
    visits: await move('visits', `status = 'scheduled'`, 'lead_id'),
    // Payments first: which ones move depends on the sale or reservation they belong to.
    payments: await move(
      'payments',
      `(EXISTS (SELECT 1 FROM sales s WHERE s.id = payments.sale_id AND ${openSale}) OR EXISTS (SELECT 1 FROM reservations r WHERE r.id = payments.reservation_id AND r.status = 'active'))`,
      'lead_id',
    ),
    reservations: await move('reservations', `status = 'active'`, 'lead_id'),
    sales: await move('sales', openSale.replaceAll('s.', 'sales.'), 'lead_id'),
  };
}
