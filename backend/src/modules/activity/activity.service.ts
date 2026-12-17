import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, FindOptionsWhere, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { PageQueryDto, toPage } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { ACTIVITY_FIELDS, withScope } from '../access/scope';
import { ActivityLog } from './activity-log.entity';
import { ActivityQueryDto } from './activity-query.dto';

export interface LogEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  changes?: Record<string, { from: unknown; to: unknown }> | null;
}

type Actor = Pick<AuthUser, 'id' | 'companyId' | 'branchId' | 'teamId' | 'ip' | 'userAgent'>;

// Lists the fields that differ between two objects, for the `changes` column.
export function diff<T extends object>(before: T, after: Partial<T>, fields?: (keyof T)[]) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of fields ?? (Object.keys(after) as (keyof T)[])) {
    if (!(key in after)) continue;
    const from = before[key] ?? null;
    const to = after[key] ?? null;
    if (JSON.stringify(from) !== JSON.stringify(to)) changes[key as string] = { from, to };
  }
  return changes;
}

@Injectable()
export class ActivityService {
  constructor(@InjectRepository(ActivityLog) private readonly repo: Repository<ActivityLog>) {}

  async log(actor: Actor, entry: LogEntry, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(ActivityLog) : this.repo;
    await repo.insert({
      companyId: actor.companyId,
      actorUserId: actor.id,
      actorBranchId: actor.branchId,
      actorTeamId: actor.teamId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      summary: entry.summary,
      // jsonb column; TypeORM's insert typing can't express unknown values.
      changes: (entry.changes && Object.keys(entry.changes).length ? entry.changes : null) as never,
      ip: actor.ip,
      userAgent: actor.userAgent,
    });
  }

  // System events with no signed-in actor, such as a failed sign-in.
  async logSystem(companyId: string, entry: LogEntry, meta: { ip?: string | null; userAgent?: string | null } = {}) {
    await this.repo.insert({
      companyId,
      actorUserId: null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      summary: entry.summary,
      changes: (entry.changes ?? null) as never,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    });
  }

  async list(user: AuthUser, query: ActivityQueryDto) {
    const where: FindOptionsWhere<ActivityLog> = {};
    if (query.actorUserId) where.actorUserId = query.actorUserId;
    if (query.entityType) where.entityType = query.entityType;
    if (query.entityId) where.entityId = query.entityId;
    if (query.action) where.action = query.action;
    if (query.from && query.to) where.createdAt = Between(new Date(query.from), new Date(query.to));
    else if (query.from) where.createdAt = MoreThanOrEqual(new Date(query.from));
    else if (query.to) where.createdAt = LessThanOrEqual(new Date(query.to));

    const [data, total] = await this.repo.findAndCount({
      where: withScope(user, 'activity.read', where, ACTIVITY_FIELDS),
      order: { createdAt: 'DESC' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return toPage(await this.withActorNames(data), total, query);
  }

  // Adds the name of the person who did each thing, so screens don't need a second lookup.
  async withActorNames<T extends { actorUserId: string | null }>(rows: T[]): Promise<(T & { actorName: string | null })[]> {
    const ids = [...new Set(rows.map((r) => r.actorUserId).filter((id): id is string => !!id))];
    const people: { id: string; full_name: string }[] = ids.length
      ? await this.repo.manager.query('SELECT id, full_name FROM users WHERE id = ANY($1)', [ids])
      : [];
    const names = new Map(people.map((p) => [p.id, p.full_name]));
    return rows.map((r) => ({ ...r, actorName: r.actorUserId ? names.get(r.actorUserId) ?? null : null }));
  }

  // Activity about one record (e.g. a user's history), regardless of who did it.
  // The caller checks the user may see that record first.
  async forEntity(companyId: string, entityType: string, entityId: string, query: PageQueryDto) {
    const [data, total] = await this.repo.findAndCount({
      where: { companyId, entityType, entityId },
      order: { createdAt: 'DESC' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return toPage(await this.withActorNames(data), total, query);
  }
}
