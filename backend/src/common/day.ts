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
