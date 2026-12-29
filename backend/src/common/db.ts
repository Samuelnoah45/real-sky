import { EntityManager, ObjectLiteral } from 'typeorm';

// True when a write broke a unique index, e.g. two people adding the same thing at once.
export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === '23505';

// Drops null for fields the database requires, so a partial update can't blank them.
export function withoutNulls<T extends object>(dto: T, required: string[]): T {
  const out = { ...dto } as Record<string, unknown>;
  for (const key of required) if (out[key] === null) delete out[key];
  return out as T;
}

// Adds people's names to rows that only carry user ids: { ownerUserId: 'ownerName' }.
export async function withNames<T extends ObjectLiteral, N extends string>(
  m: EntityManager,
  rows: T[],
  fields: Record<string, N>,
): Promise<(T & Record<N, string | null>)[]> {
  const keys = Object.keys(fields);
  const ids = [...new Set(rows.flatMap((r) => keys.map((k) => r[k])).filter((id): id is string => !!id))];
  const people: { id: string; full_name: string }[] = ids.length ? await m.query('SELECT id, full_name FROM users WHERE id = ANY($1)', [ids]) : [];
  const names = new Map(people.map((p) => [p.id, p.full_name]));
  return rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [fields[k], r[k] ? names.get(r[k]) ?? null : null])) })) as (T & Record<N, string | null>)[];
}
