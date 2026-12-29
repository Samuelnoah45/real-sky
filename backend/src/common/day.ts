import { EntityManager } from 'typeorm';

// Start and end of today in a user's own time zone, so "today" means their day and not UTC's.
export async function todayFor(m: EntityManager, userId: string): Promise<{ start: Date; end: Date }> {
  const [row] = await m.query('SELECT time_zone FROM users WHERE id = $1', [userId]);
  const zone = await m.query('SELECT 1 FROM pg_timezone_names WHERE name = $1', [row?.time_zone]);
  const tz = zone.length ? row.time_zone : 'Africa/Addis_Ababa';
  const [day] = await m.query(
    `SELECT date_trunc('day', now() AT TIME ZONE $1) AT TIME ZONE $1 AS start, (date_trunc('day', now() AT TIME ZONE $1) + interval '1 day') AT TIME ZONE $1 AS "end"`,
    [tz],
  );
  return day;
}

// Ethiopia has one time zone and no daylight saving, so due dates use this fixed offset.
const ADDIS_OFFSET_MS = 3 * 3_600_000;
const DAY_MS = 86_400_000;

// A date in Addis Ababa as YYYY-MM-DD.
export const addisDate = (at: Date = new Date()) => new Date(at.getTime() + ADDIS_OFFSET_MS).toISOString().slice(0, 10);

// The last second of the day `days` from now in Addis Ababa.
export function endOfDayIn(days: number, from: Date = new Date()): Date {
  return new Date(Date.parse(`${addisDate(new Date(from.getTime() + days * DAY_MS))}T23:59:59Z`) - ADDIS_OFFSET_MS);
}

export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

// The same day some months later. January 31 plus one month is the last day of February.
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}
