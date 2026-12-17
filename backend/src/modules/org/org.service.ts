import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, Not, Repository } from 'typeorm';
import { ActivityService, diff } from '../activity/activity.service';
import { AuthUser } from '../access/auth-user';
import { Scope } from '../access/permissions';
import { requireScope, teamIdsOf } from '../access/scope';
import { User, UserStatus } from '../users/user.entity';
import { Branch } from './branch.entity';
import { CreateBranchDto, CreateTeamDto, UpdateBranchDto, UpdateTeamDto } from './dto/org.dto';
import { Team } from './team.entity';

@Injectable()
export class OrgService {
  constructor(
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(Team) private readonly teams: Repository<Team>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly activity: ActivityService,
  ) {}

  // ---- Branches ----

  async listBranches(user: AuthUser) {
    const branches = await this.branches.find({ where: { companyId: user.companyId }, order: { isActive: 'DESC', name: 'ASC' } });
    const counts = await this.countBy('branchId', user.companyId);
    return branches.map((b) => ({ ...b, userCount: counts.get(b.id) ?? 0 }));
  }

  async findBranch(companyId: string, id: string) {
    const branch = await this.branches.findOneBy({ id, companyId });
    if (!branch) throw new NotFoundException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
    return branch;
  }

  async createBranch(user: AuthUser, dto: CreateBranchDto) {
    await this.assertCodeFree(user.companyId, dto.code);
    if (dto.managerUserId) await this.activeUser(user.companyId, dto.managerUserId);
    const branch = await this.branches.save(this.branches.create({ ...dto, companyId: user.companyId }));
    await this.activity.log(user, { action: 'branch.created', entityType: 'branch', entityId: branch.id, summary: `Created branch ${branch.name}` });
    return branch;
  }

  async updateBranch(user: AuthUser, id: string, dto: UpdateBranchDto) {
    const branch = await this.findBranch(user.companyId, id);
    if (dto.code && dto.code !== branch.code) await this.assertCodeFree(user.companyId, dto.code, id);
    if (dto.managerUserId) await this.activeUser(user.companyId, dto.managerUserId);
    if (dto.isActive === false && branch.isActive) {
      const staff = await this.users.countBy({ branchId: id, status: Not(UserStatus.Deactivated) });
      if (staff) throw new ConflictException({ code: 'BRANCH_HAS_STAFF', message: `Move the ${staff} user(s) in this branch first`, details: { users: staff } });
    }
    const changes = diff(branch, dto as Partial<Branch>);
    const saved = await this.branches.save(this.branches.merge(branch, dto as Partial<Branch>));
    await this.activity.log(user, { action: 'branch.updated', entityType: 'branch', entityId: id, summary: `Updated branch ${saved.name}`, changes });
    return saved;
  }

  // ---- Teams ----

  // Teams the user may see with teams.read.
  private teamWhere(user: AuthUser, permission: string): FindOptionsWhere<Team>[] {
    const scope = requireScope(user, permission);
    const base = { companyId: user.companyId };
    if (scope === Scope.Company) return [base];
    if (scope === Scope.Branch && user.branchId) return [{ ...base, branchId: user.branchId }];
    const ids = teamIdsOf(user);
    return ids.length ? [{ ...base, id: In(ids) }] : [{ ...base, leaderUserId: user.id }];
  }

  private assertTeamInScope(user: AuthUser, permission: string, team: Pick<Team, 'id' | 'branchId'>) {
    const scope = requireScope(user, permission);
    const ok =
      scope === Scope.Company ||
      (scope === Scope.Branch && user.branchId === team.branchId) ||
      teamIdsOf(user).includes(team.id);
    if (!ok) throw new ForbiddenException({ code: 'OUT_OF_SCOPE', message: `You can't do ${permission} on this team` });
  }

  async listTeams(user: AuthUser, branchId?: string) {
    const where = this.teamWhere(user, 'teams.read').map((w) => (branchId ? { ...w, branchId } : w));
    const teams = await this.teams.find({ where, order: { isActive: 'DESC', name: 'ASC' } });
    const counts = await this.countBy('teamId', user.companyId);
    const leaders = await this.namesOf(teams.map((t) => t.leaderUserId));
    return teams.map((t) => ({ ...t, memberCount: counts.get(t.id) ?? 0, leaderName: t.leaderUserId ? leaders.get(t.leaderUserId) ?? null : null }));
  }

  async findTeam(user: AuthUser, id: string, permission = 'teams.read') {
    const team = await this.teams.findOneBy({ id, companyId: user.companyId });
    if (!team) throw new NotFoundException({ code: 'TEAM_NOT_FOUND', message: 'Team not found' });
    this.assertTeamInScope(user, permission, team);
    return team;
  }

  async teamMembers(user: AuthUser, id: string) {
    const team = await this.findTeam(user, id);
    const members = await this.users.find({
      where: { companyId: user.companyId, teamId: team.id, status: Not(UserStatus.Deactivated) },
      relations: { role: true },
      order: { fullName: 'ASC' },
    });
    return members.map((m) => ({ id: m.id, fullName: m.fullName, email: m.email, status: m.status, jobTitle: m.jobTitle, role: { id: m.role.id, name: m.role.name } }));
  }

  async createTeam(user: AuthUser, dto: CreateTeamDto) {
    const scope = requireScope(user, 'teams.manage');
    await this.findBranch(user.companyId, dto.branchId);
    if (scope === Scope.Own || scope === Scope.Team) throw new ForbiddenException({ code: 'OUT_OF_SCOPE', message: 'Your role can edit its teams but not create new ones' });
    if (scope === Scope.Branch && dto.branchId !== user.branchId) throw new ForbiddenException({ code: 'OUT_OF_SCOPE', message: 'You can only create teams in your own branch' });
    await this.assertTeamNameFree(user.companyId, dto.name);
    if (dto.leaderUserId) await this.activeUser(user.companyId, dto.leaderUserId);
    const team = await this.teams.save(this.teams.create({ ...dto, companyId: user.companyId }));
    await this.activity.log(user, { action: 'team.created', entityType: 'team', entityId: team.id, summary: `Created team ${team.name}` });
    return team;
  }

  async updateTeam(user: AuthUser, id: string, dto: UpdateTeamDto) {
    const team = await this.findTeam(user, id, 'teams.manage');
    if (dto.branchId && dto.branchId !== team.branchId) {
      await this.findBranch(user.companyId, dto.branchId);
      this.assertTeamInScope(user, 'teams.manage', { id: team.id, branchId: dto.branchId });
    }
    if (dto.name && dto.name !== team.name) await this.assertTeamNameFree(user.companyId, dto.name);
    if (dto.leaderUserId) await this.activeUser(user.companyId, dto.leaderUserId);
    const changes = diff(team, dto as Partial<Team>);
    const saved = await this.teams.save(this.teams.merge(team, dto as Partial<Team>));
    await this.activity.log(user, { action: 'team.updated', entityType: 'team', entityId: id, summary: `Updated team ${saved.name}`, changes });
    return saved;
  }

  // ---- helpers ----

  private async countBy(field: 'branchId' | 'teamId', companyId: string) {
    const column = field === 'branchId' ? 'u.branchId' : 'u.teamId';
    const rows: { id: string; count: string }[] = await this.users
      .createQueryBuilder('u')
      .select(column, 'id')
      .addSelect('COUNT(*)', 'count')
      .where('u.companyId = :companyId', { companyId })
      .andWhere("u.status <> 'deactivated'")
      .groupBy(column)
      .getRawMany();
    return new Map(rows.map((r) => [r.id, Number(r.count)]));
  }

  private async namesOf(ids: (string | null)[]) {
    const list = ids.filter((id): id is string => !!id);
    if (!list.length) return new Map<string, string>();
    const users = await this.users.find({ select: { id: true, fullName: true }, where: { id: In(list) } });
    return new Map(users.map((u) => [u.id, u.fullName]));
  }

  // Leaders and managers can be people who haven't accepted their invitation yet,
  // so a company can set up its branches and teams before everyone has joined.
  private async activeUser(companyId: string, id: string) {
    const user = await this.users.findOneBy({ id, companyId });
    if (!user || (user.status !== UserStatus.Active && user.status !== UserStatus.Invited)) {
      throw new BadRequestException({ code: 'USER_NOT_ACTIVE', message: 'Pick an active or invited user from this company' });
    }
    return user;
  }

  private async assertCodeFree(companyId: string, code: string, exceptId?: string) {
    const existing = await this.branches.findOneBy({ companyId, code });
    if (existing && existing.id !== exceptId) throw new ConflictException({ code: 'BRANCH_CODE_TAKEN', message: `Branch code ${code} is already used` });
  }

  private async assertTeamNameFree(companyId: string, name: string) {
    if (await this.teams.existsBy({ companyId, name })) throw new ConflictException({ code: 'TEAM_NAME_TAKEN', message: `A team called ${name} already exists` });
  }
}
