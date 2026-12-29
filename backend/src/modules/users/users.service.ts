import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, IsNull, Not, Repository } from 'typeorm';
import { PageQueryDto, sortDirection, sortField, toPage } from '../../common/pagination';
import { ActivityLog } from '../activity/activity-log.entity';
import { ActivityService, diff } from '../activity/activity.service';
import { AuthUser } from '../access/auth-user';
import { grantsBeyond, Scope } from '../access/permissions';
import { applyScope, assertInScope, requireScope, teamIdsOf, USER_FIELDS } from '../access/scope';
import { hashToken, newToken } from '../auth/crypto';
import { PasswordReset } from '../auth/password-reset.entity';
import { TokensService } from '../auth/tokens.service';
import { Company } from '../companies/company.entity';
import { moveOpenWork } from '../leads/open-work';
import { Branch } from '../org/branch.entity';
import { Team } from '../org/team.entity';
import { Role } from '../roles/role.entity';
import { RolesService } from '../roles/roles.service';
import {
  ChangeRoleDto,
  DeactivateUserDto,
  InviteUserDto,
  StatusChangeDto,
  TransferRecordsDto,
  UpdateUserDto,
  UserDetailsDto,
  UserQueryDto,
} from './dto/user.dto';
import { Invitation } from './invitation.entity';
import { User, UserStatus } from './user.entity';
import { userView } from './user-view';

const RELATIONS = { role: true, branch: true, team: true, manager: true } as const;
const PLACEMENT_FIELDS = ['branchId', 'teamId', 'managerId'] as const;
const DETAIL_FIELDS: (keyof User)[] = [
  'fullName', 'phone', 'jobTitle', 'employeeCode', 'hiredOn', 'branchId', 'teamId', 'managerId',
  'commissionRate', 'monthlyTargetAmount', 'monthlyTargetUnits', 'language',
];
// Tables whose records belong to a user (owner_user_id), with their team and branch.
const LABELS: Record<string, string> = { customers: 'customers', properties: 'properties', leads: 'open leads', followUps: 'follow-ups', visits: 'booked visits', reservations: 'reservations', sales: 'running sales', payments: 'payments' };
const OWNED_TABLES = { customers: 'customers', properties: 'properties' } as const;

@Injectable()
export class UsersService {
  private readonly appUrl: string;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Invitation) private readonly invitations: Repository<Invitation>,
    @InjectRepository(PasswordReset) private readonly resets: Repository<PasswordReset>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(Team) private readonly teams: Repository<Team>,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
    @InjectRepository(ActivityLog) private readonly logs: Repository<ActivityLog>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly rolesService: RolesService,
    private readonly tokens: TokensService,
    private readonly activity: ActivityService,
    config: ConfigService,
  ) {
    this.appUrl = config.get('APP_URL', 'http://localhost:5173');
  }

  // ---------- reading ----------

  async list(actor: AuthUser, query: UserQueryDto) {
    const qb = this.users
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.role', 'role')
      .leftJoinAndSelect('u.branch', 'branch')
      .leftJoinAndSelect('u.team', 'team')
      .leftJoinAndSelect('u.manager', 'manager');
    applyScope(qb, 'u', actor, 'users.read', USER_FIELDS);

    if (query.q) {
      const q = `%${query.q.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((b) =>
          b
            .where('LOWER(u.fullName) LIKE :q', { q })
            .orWhere('u.email LIKE :q', { q })
            .orWhere('u.phone LIKE :q', { q })
            .orWhere('LOWER(u.employeeCode) LIKE :q', { q })
            .orWhere('LOWER(u.jobTitle) LIKE :q', { q }),
        ),
      );
    }
    const statuses = query.status?.split(',').filter((s) => Object.values(UserStatus).includes(s as UserStatus));
    if (statuses?.length) qb.andWhere('u.status IN (:...statuses)', { statuses });
    else qb.andWhere('u.status <> :deactivated', { deactivated: UserStatus.Deactivated });
    if (query.roleId) qb.andWhere('u.roleId = :roleId', { roleId: query.roleId });
    if (query.branchId) qb.andWhere('u.branchId = :branchId', { branchId: query.branchId });
    if (query.teamId) qb.andWhere('u.teamId = :teamId', { teamId: query.teamId });
    if (query.managerId) qb.andWhere('u.managerId = :managerId', { managerId: query.managerId });

    const field = sortField(query.sort) ?? 'fullName';
    qb.orderBy(`u.${field}`, sortDirection(query.sort), 'NULLS LAST').addOrderBy('u.id');
    qb.skip((query.page - 1) * query.pageSize).take(query.pageSize);

    const [rows, total] = await qb.getManyAndCount();
    return toPage(rows.map((u) => userView(u)), total, query);
  }

  // Counts per status within the user's scope, for the filter chips.
  async summary(actor: AuthUser) {
    const qb = this.users.createQueryBuilder('u').select('u.status', 'status').addSelect('COUNT(*)', 'count');
    applyScope(qb, 'u', actor, 'users.read', USER_FIELDS);
    const rows: { status: UserStatus; count: string }[] = await qb.groupBy('u.status').getRawMany();
    const out = Object.fromEntries(Object.values(UserStatus).map((s) => [s, 0])) as Record<UserStatus, number>;
    for (const r of rows) out[r.status] = Number(r.count);
    return out;
  }

  async findOne(actor: AuthUser, id: string, permission = 'users.read') {
    const user = await this.users.findOne({ where: { id, companyId: actor.companyId }, relations: RELATIONS });
    if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    if (actor.id !== id) {
      // Not visible at all looks the same as not existing.
      if (!this.visible(actor, user)) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
      assertInScope(actor, permission, user as unknown as Record<string, unknown>, USER_FIELDS);
    }
    return user;
  }

  async detail(actor: AuthUser, id: string) {
    const user = await this.findOne(actor, id);
    const invitation = user.status === UserStatus.Invited
      ? await this.invitations.findOne({ where: { userId: id, acceptedAt: IsNull(), revokedAt: IsNull() }, order: { createdAt: 'DESC' } })
      : null;
    const owned = await this.ownedCounts(id);
    const sites = await this.dataSource.query('SELECT s.id, s.name FROM site_members m JOIN sites s ON s.id = m.site_id WHERE m.user_id = $1 ORDER BY s.name', [id]);
    const openSessions = (await this.tokens.listOpen(id)).length;
    return userView(user, {
      invitation: invitation ? { sentAt: invitation.createdAt, expiresAt: invitation.expiresAt, expired: invitation.expiresAt < new Date() } : null,
      owned,
      sites,
      openSessions,
      directReports: await this.users.countBy({ managerId: id, status: Not(UserStatus.Deactivated) }),
    });
  }

  async userActivity(actor: AuthUser, id: string, query: PageQueryDto) {
    await this.findOne(actor, id);
    requireScope(actor, 'activity.read');
    const [data, total] = await this.logs
      .createQueryBuilder('a')
      .where('a.companyId = :companyId', { companyId: actor.companyId })
      .andWhere(new Brackets((b) => b.where('a.actorUserId = :id', { id }).orWhere("(a.entityType = 'user' AND a.entityId = :id)", { id })))
      .orderBy('a.createdAt', 'DESC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    return toPage(await this.activity.withActorNames(data), total, query);
  }

  // ---------- inviting ----------

  async invite(actor: AuthUser, dto: InviteUserDto) {
    const email = dto.email.trim().toLowerCase();
    if (await this.users.existsBy({ email })) {
      throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'Someone already uses this email in Real Estate Sky' });
    }
    const role = await this.assignableRole(actor, dto.roleId);
    const placement = await this.resolvePlacement(actor, 'users.invite', {
      branchId: dto.branchId ?? actor.branchId,
      teamId: dto.teamId ?? (requireScope(actor, 'users.invite') === Scope.Team ? actor.teamId : null),
      managerId: dto.managerId ?? null,
    });

    const { user, link, expiresAt } = await this.dataSource.transaction(async (m) => {
      const user = await m.getRepository(User).save(
        m.getRepository(User).create({
          ...this.pick(dto),
          ...placement,
          email,
          companyId: actor.companyId,
          roleId: role.id,
          status: UserStatus.Invited,
          statusChangedAt: new Date(),
        }),
      );
      const issued = await this.issueInvitation(m, actor, user);
      await this.activity.log(actor, {
        action: 'user.invited',
        entityType: 'user',
        entityId: user.id,
        summary: `Invited ${user.fullName} (${email}) as ${role.name}`,
      }, m);
      return { user, ...issued };
    });
    return { user: await this.detail(actor, user.id), inviteUrl: link, expiresAt };
  }

  async resendInvitation(actor: AuthUser, id: string) {
    const user = await this.findOne(actor, id, 'users.invite');
    if (user.status !== UserStatus.Invited) throw new ConflictException({ code: 'NOT_INVITED', message: 'This user has already joined' });
    const issued = await this.dataSource.transaction(async (m) => {
      const result = await this.issueInvitation(m, actor, user);
      await this.activity.log(actor, { action: 'user.invitation_resent', entityType: 'user', entityId: id, summary: `Sent a new invitation to ${user.email}` }, m);
      return result;
    });
    return { inviteUrl: issued.link, expiresAt: issued.expiresAt };
  }

  // Cancels an invitation that hasn't been accepted; the invited user row is removed.
  async revokeInvitation(actor: AuthUser, id: string) {
    const user = await this.findOne(actor, id, 'users.invite');
    if (user.status !== UserStatus.Invited || user.lastLoginAt) {
      throw new ConflictException({ code: 'NOT_INVITED', message: 'Only pending invitations can be cancelled. Deactivate the user instead.' });
    }
    await this.dataSource.transaction(async (m) => {
      await m.getRepository(Invitation).delete({ userId: id });
      await m.getRepository(User).update({ managerId: id }, { managerId: null });
      await m.getRepository(User).delete({ id });
      await this.activity.log(actor, { action: 'user.invitation_cancelled', entityType: 'user', entityId: id, summary: `Cancelled the invitation for ${user.email}` }, m);
    });
  }

  private async issueInvitation(m: EntityManager, actor: AuthUser, user: User) {
    const repo = m.getRepository(Invitation);
    await repo.update({ userId: user.id, acceptedAt: IsNull(), revokedAt: IsNull() }, { revokedAt: new Date() });
    const company = await m.getRepository(Company).findOneByOrFail({ id: actor.companyId });
    const token = newToken();
    const expiresAt = new Date(Date.now() + company.settings.inviteExpiryDays * 86_400_000);
    await repo.save(repo.create({ companyId: actor.companyId, userId: user.id, invitedById: actor.id, tokenHash: hashToken(token), expiresAt }));
    return { link: `${this.appUrl}/accept-invite?token=${token}`, expiresAt };
  }

  // ---------- editing ----------

  async update(actor: AuthUser, id: string, dto: UpdateUserDto) {
    this.assertNotSelf(actor, id, 'Use your profile page to edit your own details');
    const user = await this.findOne(actor, id, 'users.update');
    this.assertNotOutranked(actor, user.role);

    const next: Partial<User> = this.pick(dto);
    if (PLACEMENT_FIELDS.some((f) => f in dto)) {
      Object.assign(
        next,
        await this.resolvePlacement(actor, 'users.update', {
          branchId: 'branchId' in dto ? dto.branchId ?? null : user.branchId,
          teamId: 'teamId' in dto ? dto.teamId ?? null : user.teamId,
          managerId: 'managerId' in dto ? dto.managerId ?? null : user.managerId,
        }, user.id),
      );
    }
    const changes = diff(user, next, DETAIL_FIELDS);
    if (!Object.keys(changes).length) return this.detail(actor, id);
    await this.users.update({ id }, next);
    await this.activity.log(actor, {
      action: 'user.updated',
      entityType: 'user',
      entityId: id,
      summary: `Updated ${user.fullName}: ${Object.keys(changes).join(', ')}`,
      changes,
    });
    return this.detail(actor, id);
  }

  async changeRole(actor: AuthUser, id: string, dto: ChangeRoleDto) {
    this.assertNotSelf(actor, id, "You can't change your own role");
    const user = await this.findOne(actor, id, 'users.assign_role');
    this.assertNotOutranked(actor, user.role);
    const role = await this.assignableRole(actor, dto.roleId);
    if (role.id === user.roleId) return this.detail(actor, id);
    if (user.role.isLocked) await this.assertNotLastOwner(user);
    await this.users.update({ id }, { roleId: role.id });
    await this.activity.log(actor, {
      action: 'user.role_changed',
      entityType: 'user',
      entityId: id,
      summary: `Changed ${user.fullName}'s role from ${user.role.name} to ${role.name}`,
      changes: { role: { from: user.role.name, to: role.name } },
    });
    return this.detail(actor, id);
  }

  // ---------- status ----------

  async suspend(actor: AuthUser, id: string, dto: StatusChangeDto) {
    const user = await this.statusTarget(actor, id);
    if (user.status !== UserStatus.Active) throw new ConflictException({ code: 'INVALID_STATUS', message: 'Only active users can be suspended' });
    await this.setStatus(actor, user, UserStatus.Suspended, dto.reason, 'user.suspended', `Suspended ${user.fullName}`);
    return this.detail(actor, id);
  }

  async reactivate(actor: AuthUser, id: string) {
    const user = await this.statusTarget(actor, id);
    if (user.status !== UserStatus.Suspended && user.status !== UserStatus.Deactivated) {
      throw new ConflictException({ code: 'INVALID_STATUS', message: 'Only suspended or deactivated users can be reactivated' });
    }
    const withHash = await this.users.findOne({ where: { id }, select: { id: true, passwordHash: true } });
    // Someone who never set a password goes back to "invited" and needs a new invitation.
    const status = withHash?.passwordHash ? UserStatus.Active : UserStatus.Invited;
    await this.users.update({ id }, { failedLoginCount: 0, lockedUntil: null });
    await this.setStatus(actor, user, status, null, 'user.reactivated', `Reactivated ${user.fullName}`);
    return this.detail(actor, id);
  }

  async deactivate(actor: AuthUser, id: string, dto: DeactivateUserDto) {
    const user = await this.statusTarget(actor, id);
    if (user.status === UserStatus.Deactivated) throw new ConflictException({ code: 'INVALID_STATUS', message: 'This user is already deactivated' });
    let transferred: Record<string, number> | null = null;
    if (dto.transferToUserId) transferred = await this.transfer(actor, id, { toUserId: dto.transferToUserId });
    await this.invitations.update({ userId: id, acceptedAt: IsNull(), revokedAt: IsNull() }, { revokedAt: new Date() });
    await this.setStatus(actor, user, UserStatus.Deactivated, dto.reason, 'user.deactivated', `Deactivated ${user.fullName}`);
    return { user: await this.detail(actor, id), transferred };
  }

  // Clears a lockout after too many wrong passwords.
  async unlock(actor: AuthUser, id: string) {
    const user = await this.statusTarget(actor, id, false);
    await this.users.update({ id }, { failedLoginCount: 0, lockedUntil: null });
    await this.activity.log(actor, { action: 'user.unlocked', entityType: 'user', entityId: id, summary: `Unlocked sign-in for ${user.fullName}` });
    return this.detail(actor, id);
  }

  private async statusTarget(actor: AuthUser, id: string, checkOwner = true) {
    this.assertNotSelf(actor, id, "You can't change your own account status");
    const user = await this.findOne(actor, id, 'users.suspend');
    this.assertNotOutranked(actor, user.role);
    if (checkOwner && user.role.isLocked) await this.assertNotLastOwner(user);
    return user;
  }

  private async setStatus(actor: AuthUser, user: User, status: UserStatus, reason: string | null | undefined, action: string, summary: string) {
    await this.users.update({ id: user.id }, { status, statusReason: reason ?? null, statusChangedAt: new Date() });
    if (status !== UserStatus.Active) await this.tokens.revokeAllForUser(user.id, action);
    await this.activity.log(actor, {
      action,
      entityType: 'user',
      entityId: user.id,
      summary: reason ? `${summary}: ${reason}` : summary,
      changes: { status: { from: user.status, to: status } },
    });
  }

  // ---------- passwords and sessions ----------

  async createPasswordReset(actor: AuthUser, id: string) {
    this.assertNotSelf(actor, id, 'Use "Change password" on your profile');
    const user = await this.findOne(actor, id, 'users.reset_password');
    this.assertNotOutranked(actor, user.role);
    if (user.status !== UserStatus.Active) throw new ConflictException({ code: 'INVALID_STATUS', message: 'Only active users can reset a password' });
    const token = newToken();
    const expiresAt = new Date(Date.now() + 24 * 3_600_000);
    await this.resets.update({ userId: id, usedAt: IsNull() }, { usedAt: new Date() });
    await this.resets.save(this.resets.create({ userId: id, tokenHash: hashToken(token), createdById: actor.id, expiresAt }));
    await this.activity.log(actor, { action: 'user.password_reset_created', entityType: 'user', entityId: id, summary: `Created a password reset link for ${user.fullName}` });
    return { resetUrl: `${this.appUrl}/reset-password?token=${token}`, expiresAt };
  }

  async sessions(actor: AuthUser, id: string) {
    if (actor.id !== id) await this.findOne(actor, id, 'users.manage_sessions');
    const sessions = await this.tokens.listOpen(id);
    return sessions.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      ip: s.ip,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      expiresAt: s.expiresAt,
      current: s.id === actor.sessionId,
    }));
  }

  async revokeSessions(actor: AuthUser, id: string, sessionId?: string) {
    if (actor.id !== id) {
      const user = await this.findOne(actor, id, 'users.manage_sessions');
      this.assertNotOutranked(actor, user.role);
    }
    let count: number;
    if (sessionId) {
      const open = await this.tokens.listOpen(id);
      if (!open.some((s) => s.id === sessionId)) throw new NotFoundException({ code: 'SESSION_NOT_FOUND', message: 'Session not found' });
      await this.tokens.revoke(sessionId, actor.id === id ? 'signed_out_by_user' : 'signed_out_by_admin');
      count = 1;
    } else {
      count = await this.tokens.revokeAllForUser(id, actor.id === id ? 'signed_out_by_user' : 'signed_out_by_admin', actor.id === id ? actor.sessionId : undefined);
    }
    await this.activity.log(actor, { action: 'user.sessions_revoked', entityType: 'user', entityId: id, summary: `Signed out ${count} session(s)` });
    return { revoked: count };
  }

  // ---------- ownership transfer ----------

  async transfer(actor: AuthUser, fromId: string, dto: TransferRecordsDto) {
    if (fromId === dto.toUserId) throw new BadRequestException({ code: 'SAME_USER', message: 'Pick a different user to receive the records' });
    const from = await this.findOne(actor, fromId, 'users.transfer');
    const to = await this.findOne(actor, dto.toUserId, 'users.transfer');
    if (to.status !== UserStatus.Active) throw new BadRequestException({ code: 'USER_NOT_ACTIVE', message: `${to.fullName} is not active` });
    const all = dto.customers === undefined && dto.leads === undefined && dto.properties === undefined;
    const tables = (Object.keys(OWNED_TABLES) as (keyof typeof OWNED_TABLES)[]).filter((k) => all || dto[k]);

    return this.dataSource.transaction(async (m) => {
      const moved: Record<string, number> = {};
      for (const key of tables) {
        const result = await m.query(
          `UPDATE ${OWNED_TABLES[key]} SET owner_user_id = $1, team_id = $2, branch_id = $3 WHERE company_id = $4 AND owner_user_id = $5`,
          [to.id, to.teamId, to.branchId, actor.companyId, from.id],
        );
        moved[key] = Array.isArray(result) ? (result[1] ?? 0) : 0;
      }
      // Open leads go together with their follow-ups, visits, reservations and running sales.
      if (all || dto.leads) Object.assign(moved, await moveOpenWork(m, actor.companyId, from.id, to));
      await this.activity.log(actor, {
        action: 'user.records_transferred',
        entityType: 'user',
        entityId: from.id,
        summary: `Moved ${from.fullName}'s records to ${to.fullName}: ${Object.entries(moved).map(([what, n]) => `${n} ${LABELS[what]}`).join(', ')}`,
        changes: { owner: { from: from.id, to: to.id } },
      }, m);
      return moved;
    });
  }

  async ownedCounts(userId: string) {
    const out: Record<string, number> = {};
    for (const [key, table] of Object.entries(OWNED_TABLES)) {
      const [row] = await this.dataSource.query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE owner_user_id = $1`, [userId]);
      out[key] = row?.n ?? 0;
    }
    const [open] = await this.dataSource.query(
      `SELECT (SELECT COUNT(*) FROM leads WHERE owner_user_id = $1 AND closed_at IS NULL)::int AS leads,
              (SELECT COUNT(*) FROM follow_ups WHERE owner_user_id = $1 AND status = 'open')::int AS "followUps",
              (SELECT COUNT(*) FROM visits WHERE owner_user_id = $1 AND status = 'scheduled')::int AS visits,
              (SELECT COUNT(*) FROM sales WHERE owner_user_id = $1 AND status IN ('contract_signed', 'paying'))::int AS sales`,
      [userId],
    );
    return { ...out, ...open } as Record<string, number>;
  }

  // ---------- rules ----------

  private visible(actor: AuthUser, user: User) {
    try {
      assertInScope(actor, 'users.read', user as unknown as Record<string, unknown>, USER_FIELDS);
      return true;
    } catch {
      return false;
    }
  }

  private assertNotSelf(actor: AuthUser, id: string, message: string) {
    if (actor.id === id) throw new ForbiddenException({ code: 'SELF_CHANGE', message });
  }

  // You can't manage someone whose role holds more than yours, and only an Owner manages Owners.
  private assertNotOutranked(actor: AuthUser, role: Role) {
    if (role.isLocked && !actor.roleLocked) {
      throw new ForbiddenException({ code: 'TARGET_OUTRANKS', message: 'Only an Owner can manage another Owner' });
    }
    if (grantsBeyond(role.permissions, actor.grants).length) {
      throw new ForbiddenException({ code: 'TARGET_OUTRANKS', message: 'This user has permissions you do not have' });
    }
  }

  private async assignableRole(actor: AuthUser, roleId: string) {
    const role = await this.roles.findOneBy({ id: roleId, companyId: actor.companyId });
    if (!role) throw new BadRequestException({ code: 'ROLE_NOT_FOUND', message: 'Role not found' });
    if (role.isLocked && !actor.roleLocked) throw new ForbiddenException({ code: 'GRANT_EXCEEDS_OWN', message: 'Only an Owner can make someone an Owner' });
    this.rolesService.assertCanGrant(actor, role.permissions);
    return role;
  }

  private async assertNotLastOwner(user: User) {
    const owners = await this.users.count({ where: { companyId: user.companyId, roleId: user.roleId, status: UserStatus.Active } });
    if (owners <= 1 && user.status === UserStatus.Active) {
      throw new ConflictException({ code: 'LAST_OWNER', message: 'The company needs at least one active Owner' });
    }
  }

  // Checks branch, team and manager exist, fit together and are inside the actor's scope.
  private async resolvePlacement(
    actor: AuthUser,
    permission: string,
    p: { branchId: string | null; teamId: string | null; managerId: string | null },
    userId?: string,
  ) {
    let { branchId } = p;
    const { teamId, managerId } = p;
    if (teamId) {
      const team = await this.teams.findOneBy({ id: teamId, companyId: actor.companyId });
      if (!team) throw new BadRequestException({ code: 'TEAM_NOT_FOUND', message: 'Team not found' });
      if (!team.isActive) throw new BadRequestException({ code: 'TEAM_INACTIVE', message: `${team.name} is closed` });
      branchId = team.branchId;
    }
    if (branchId) {
      const branch = await this.branches.findOneBy({ id: branchId, companyId: actor.companyId });
      if (!branch) throw new BadRequestException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
      if (!branch.isActive) throw new BadRequestException({ code: 'BRANCH_INACTIVE', message: `${branch.name} is closed` });
    }
    if (managerId) {
      if (managerId === userId) throw new BadRequestException({ code: 'MANAGER_SELF', message: "Someone can't report to themselves" });
      const manager = await this.users.findOneBy({ id: managerId, companyId: actor.companyId });
      if (!manager || manager.status !== UserStatus.Active) throw new BadRequestException({ code: 'MANAGER_INVALID', message: 'Pick an active manager from this company' });
      if (userId) await this.assertNoReportingLoop(userId, managerId);
    }

    const scope = requireScope(actor, permission);
    const fits =
      scope === Scope.Company ||
      (scope === Scope.Branch && !!actor.branchId && branchId === actor.branchId) ||
      ((scope === Scope.Team || (scope === Scope.Branch && !actor.branchId)) && !!teamId && teamIdsOf(actor).includes(teamId));
    if (!fits) {
      throw new ForbiddenException({
        code: 'OUT_OF_SCOPE',
        message: scope === Scope.Branch ? 'You can only place users in your own branch' : scope === Scope.Team ? 'You can only place users in your own team' : 'Your role cannot place users',
      });
    }
    return { branchId, teamId, managerId };
  }

  private async assertNoReportingLoop(userId: string, managerId: string) {
    let current: string | null = managerId;
    for (let depth = 0; current && depth < 50; depth++) {
      if (current === userId) throw new BadRequestException({ code: 'MANAGER_LOOP', message: 'That would make a reporting loop' });
      const next: User | null = await this.users.findOne({ select: { id: true, managerId: true }, where: { id: current } });
      current = next?.managerId ?? null;
    }
  }

  private pick(dto: UserDetailsDto): Partial<User> {
    const out: Partial<User> = {};
    for (const f of DETAIL_FIELDS) {
      if (f in dto && !PLACEMENT_FIELDS.includes(f as (typeof PLACEMENT_FIELDS)[number])) {
        (out as Record<string, unknown>)[f] = (dto as Record<string, unknown>)[f] ?? null;
      }
    }
    if (out.fullName === null) delete out.fullName;
    if (out.language === null) delete out.language;
    return out;
  }
}
