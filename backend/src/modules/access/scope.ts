import { ForbiddenException } from '@nestjs/common';
import { Brackets, FindOptionsWhere, In, ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { AuthUser } from './auth-user';
import { Scope } from './permissions';

// Which columns of a table hold the owner, team and branch of a record.
export interface ScopeFields {
  owner: string;
  team: string;
  branch: string;
}

export const RECORD_FIELDS: ScopeFields = { owner: 'ownerUserId', team: 'teamId', branch: 'branchId' };
export const USER_FIELDS: ScopeFields = { owner: 'id', team: 'teamId', branch: 'branchId' };
export const ACTIVITY_FIELDS: ScopeFields = { owner: 'actorUserId', team: 'actorTeamId', branch: 'actorBranchId' };

export function teamIdsOf(user: AuthUser): string[] {
  return [...new Set([user.teamId, ...user.ledTeamIds].filter((id): id is string => !!id))];
}

// The scope a user holds for a permission, or null when they don't hold it.
export function scopeFor(user: AuthUser, permission: string): Scope | null {
  return user.grants[permission] ?? null;
}

export function requireScope(user: AuthUser, permission: string): Scope {
  const scope = scopeFor(user, permission);
  if (!scope) throw new ForbiddenException({ code: 'PERMISSION_DENIED', message: `Missing permission ${permission}` });
  return scope;
}

// Builds TypeORM where conditions (OR-ed) limiting a query to what the user may see.
// A record you own is always inside your scope. Team or branch scope without a team or
// branch falls back to own records.
export function scopeWhere<T>(user: AuthUser, permission: string, fields: ScopeFields = RECORD_FIELDS): FindOptionsWhere<T>[] {
  const scope = requireScope(user, permission);
  const base = { companyId: user.companyId } as Record<string, unknown>;
  const own = { ...base, [fields.owner]: user.id };
  if (scope === Scope.Company) return [base as FindOptionsWhere<T>];
  if (scope === Scope.Branch && user.branchId) {
    return [{ ...base, [fields.branch]: user.branchId } as FindOptionsWhere<T>, own as FindOptionsWhere<T>];
  }
  if (scope === Scope.Branch || scope === Scope.Team) {
    const teams = teamIdsOf(user);
    if (teams.length) return [{ ...base, [fields.team]: In(teams) } as FindOptionsWhere<T>, own as FindOptionsWhere<T>];
  }
  return [own as FindOptionsWhere<T>];
}

// Adds the user's scope to every condition in `where` (used for filtered lists).
export function withScope<T>(user: AuthUser, permission: string, where: FindOptionsWhere<T>, fields: ScopeFields = RECORD_FIELDS): FindOptionsWhere<T>[] {
  return scopeWhere<T>(user, permission, fields).map((scope) => ({ ...where, ...scope }));
}

// Checks one loaded record against the user's scope for a permission.
export function inScope(user: AuthUser, permission: string, record: Record<string, unknown>, fields: ScopeFields = RECORD_FIELDS): boolean {
  const scope = scopeFor(user, permission);
  if (!scope || record.companyId !== user.companyId) return false;
  if (record[fields.owner] === user.id) return true;
  switch (scope) {
    case Scope.Company:
      return true;
    case Scope.Branch:
      if (user.branchId) return record[fields.branch] === user.branchId;
      return teamIdsOf(user).includes(record[fields.team] as string);
    case Scope.Team:
      return teamIdsOf(user).includes(record[fields.team] as string);
    default:
      return false;
  }
}

export function assertInScope(user: AuthUser, permission: string, record: Record<string, unknown>, fields: ScopeFields = RECORD_FIELDS) {
  if (!inScope(user, permission, record, fields)) {
    throw new ForbiddenException({ code: 'OUT_OF_SCOPE', message: `You can't do ${permission} on this record` });
  }
}

// Same as scopeWhere, for QueryBuilder queries. `alias` is the query alias of the table.
export function applyScope<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  alias: string,
  user: AuthUser,
  permission: string,
  fields: ScopeFields = RECORD_FIELDS,
) {
  const scope = requireScope(user, permission);
  qb.andWhere(`${alias}.companyId = :scopeCompanyId`, { scopeCompanyId: user.companyId });
  if (scope === Scope.Company) return qb;
  const teams = teamIdsOf(user);
  return qb.andWhere(
    new Brackets((b) => {
      b.where(`${alias}.${fields.owner} = :scopeUserId`, { scopeUserId: user.id });
      if (scope === Scope.Branch && user.branchId) {
        b.orWhere(`${alias}.${fields.branch} = :scopeBranchId`, { scopeBranchId: user.branchId });
      } else if ((scope === Scope.Branch || scope === Scope.Team) && teams.length) {
        b.orWhere(`${alias}.${fields.team} IN (:...scopeTeamIds)`, { scopeTeamIds: teams });
      }
    }),
  );
}
