import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ActivityService, diff } from '../activity/activity.service';
import { AuthUser } from '../access/auth-user';
import { grantsBeyond, normaliseGrants, PermissionGrants, PERMISSIONS, SCOPE_ORDER } from '../access/permissions';
import { User } from '../users/user.entity';
import { CreateRoleDto, UpdateRoleDto } from './dto/role.dto';
import { Role } from './role.entity';
import { SYSTEM_ROLES } from './system-roles';

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 50) || 'role';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role) private readonly repo: Repository<Role>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly activity: ActivityService,
  ) {}

  catalogue() {
    return { scopes: SCOPE_ORDER, permissions: PERMISSIONS };
  }

  // Copies the system role templates into a new company.
  async seedForCompany(companyId: string, manager: EntityManager) {
    const repo = manager.getRepository(Role);
    const roles = await repo.save(
      SYSTEM_ROLES.map((t) =>
        repo.create({
          companyId,
          key: t.key,
          name: t.name,
          description: t.description,
          isSystem: true,
          isLocked: t.locked,
          permissions: t.grants,
        }),
      ),
    );
    return new Map(roles.map((r) => [r.key, r]));
  }

  async list(user: AuthUser) {
    const roles = await this.repo.find({ where: { companyId: user.companyId }, order: { isSystem: 'DESC', name: 'ASC' } });
    const counts: { roleId: string; count: string }[] = await this.users
      .createQueryBuilder('u')
      .select('u.roleId', 'roleId')
      .addSelect('COUNT(*)', 'count')
      .where('u.companyId = :companyId', { companyId: user.companyId })
      .andWhere("u.status <> 'deactivated'")
      .groupBy('u.roleId')
      .getRawMany();
    const byRole = new Map(counts.map((c) => [c.roleId, Number(c.count)]));
    return roles.map((r) => ({ ...r, userCount: byRole.get(r.id) ?? 0, assignable: this.canGrant(user, r.permissions) }));
  }

  async findOne(user: AuthUser, id: string) {
    const role = await this.repo.findOneBy({ id, companyId: user.companyId });
    if (!role) throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found' });
    return role;
  }

  canGrant(user: AuthUser, grants: PermissionGrants) {
    return grantsBeyond(grants, user.grants).length === 0;
  }

  assertCanGrant(user: AuthUser, grants: PermissionGrants) {
    const beyond = grantsBeyond(grants, user.grants);
    if (beyond.length) {
      throw new ForbiddenException({
        code: 'GRANT_EXCEEDS_OWN',
        message: 'You can only give permissions you hold yourself, at the same or a smaller scope',
        details: { permissions: beyond },
      });
    }
  }

  async create(user: AuthUser, dto: CreateRoleDto) {
    let grants = normaliseGrants(dto.permissions ?? {});
    if (dto.copyFromRoleId && !dto.permissions) grants = (await this.findOne(user, dto.copyFromRoleId)).permissions;
    this.assertCanGrant(user, grants);
    const key = await this.uniqueKey(user.companyId, slugify(dto.name));
    const role = await this.repo.save(
      this.repo.create({ companyId: user.companyId, key, name: dto.name, description: dto.description ?? null, permissions: grants }),
    );
    await this.activity.log(user, {
      action: 'role.created',
      entityType: 'role',
      entityId: role.id,
      summary: `Created role ${role.name} with ${Object.keys(grants).length} permissions`,
    });
    return role;
  }

  async update(user: AuthUser, id: string, dto: UpdateRoleDto) {
    const role = await this.findOne(user, id);
    if (role.isLocked) throw new ForbiddenException({ code: 'ROLE_LOCKED', message: `${role.name} can't be changed` });
    if (role.id === user.roleId) {
      throw new ForbiddenException({ code: 'OWN_ROLE', message: "You can't change the role you hold. Ask another admin." });
    }
    // You can't edit a role that already holds more than you, even to reduce it.
    this.assertCanGrant(user, role.permissions);
    const next: Partial<Role> = {};
    if (dto.name !== undefined) next.name = dto.name;
    if (dto.description !== undefined) next.description = dto.description;
    if (dto.permissions !== undefined) {
      next.permissions = normaliseGrants(dto.permissions);
      this.assertCanGrant(user, next.permissions);
    }
    const changes = diff(role, next, ['name', 'description', 'permissions']);
    const saved = await this.repo.save(this.repo.merge(role, next));
    await this.activity.log(user, {
      action: 'role.updated',
      entityType: 'role',
      entityId: role.id,
      summary: `Updated role ${saved.name}`,
      changes,
    });
    return saved;
  }

  async remove(user: AuthUser, id: string) {
    const role = await this.findOne(user, id);
    if (role.isSystem) throw new ForbiddenException({ code: 'ROLE_SYSTEM', message: 'Built-in roles can be edited but not deleted' });
    this.assertCanGrant(user, role.permissions);
    const inUse = await this.users.countBy({ roleId: role.id });
    if (inUse) throw new ConflictException({ code: 'ROLE_IN_USE', message: `${inUse} user(s) still have this role`, details: { users: inUse } });
    await this.repo.remove(role);
    await this.activity.log(user, { action: 'role.deleted', entityType: 'role', entityId: id, summary: `Deleted role ${role.name}` });
  }

  private async uniqueKey(companyId: string, base: string) {
    let key = base;
    for (let i = 2; await this.repo.existsBy({ companyId, key }); i++) key = `${base}_${i}`;
    return key;
  }
}
