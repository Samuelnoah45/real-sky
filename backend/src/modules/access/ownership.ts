import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Column, Index, Repository } from 'typeorm';
import { User, UserStatus } from '../users/user.entity';
import { AuthUser } from './auth-user';
import { Scope } from './permissions';
import { requireScope, teamIdsOf } from './scope';

// Columns every company-owned sales record carries: tenant, owner (the assigned user),
// and the owner's team and branch at assignment time, which scoped reads filter on.
export abstract class OwnedRecord {
  @Index()
  @Column({ type: 'uuid' })
  companyId: string;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  ownerUserId: string | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  teamId: string | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  branchId: string | null;
}

export const ownedBy = (user: Pick<User | AuthUser, 'id' | 'companyId' | 'teamId' | 'branchId'>) => ({
  companyId: user.companyId,
  ownerUserId: user.id,
  teamId: user.teamId,
  branchId: user.branchId,
});

@Injectable()
export class OwnershipService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  // Loads the user a record will be given to and checks they are inside the actor's scope
  // for the assign permission (a team manager can only assign to their own team).
  async assignee(actor: AuthUser, permission: string, userId: string) {
    const target = await this.users.findOneBy({ id: userId, companyId: actor.companyId });
    if (!target || target.status !== UserStatus.Active) {
      throw new BadRequestException({ code: 'USER_NOT_ACTIVE', message: 'Pick an active user from this company' });
    }
    const scope = requireScope(actor, permission);
    const ok =
      target.id === actor.id ||
      scope === Scope.Company ||
      (scope === Scope.Branch && actor.branchId !== null && target.branchId === actor.branchId) ||
      ((scope === Scope.Team || scope === Scope.Branch) && target.teamId !== null && teamIdsOf(actor).includes(target.teamId));
    if (!ok) throw new ForbiddenException({ code: 'OUT_OF_SCOPE', message: `You can't assign records to ${target.fullName}` });
    return target;
  }
}
