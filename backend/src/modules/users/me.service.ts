import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityService, diff } from '../activity/activity.service';
import { AuthUser } from '../access/auth-user';
import { hashPassword, verifyPassword } from '../auth/crypto';
import { ChangePasswordDto, UpdateProfileDto } from '../auth/dto/auth.dto';
import { TokensService } from '../auth/tokens.service';
import { Company } from '../companies/company.entity';
import { User } from './user.entity';
import { userView } from './user-view';

@Injectable()
export class MeService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
    private readonly tokens: TokensService,
    private readonly activity: ActivityService,
  ) {}

  async profile(actor: AuthUser) {
    const user = await this.users.findOneOrFail({ where: { id: actor.id }, relations: { role: true, branch: true, team: true, manager: true } });
    const company = await this.companies.findOneByOrFail({ id: actor.companyId });
    return userView(user, {
      permissions: actor.grants,
      ledTeamIds: actor.ledTeamIds,
      company: { id: company.id, name: company.name, slug: company.slug, settings: company.settings },
    });
  }

  async update(actor: AuthUser, dto: UpdateProfileDto) {
    const user = await this.users.findOneByOrFail({ id: actor.id });
    const changes = diff(user, dto as Partial<User>);
    if (Object.keys(changes).length) {
      await this.users.update({ id: actor.id }, dto);
      await this.activity.log(actor, { action: 'user.profile_updated', entityType: 'user', entityId: actor.id, summary: 'Updated their own profile', changes });
    }
    return this.profile(actor);
  }

  async changePassword(actor: AuthUser, dto: ChangePasswordDto) {
    const user = await this.users.findOneOrFail({ where: { id: actor.id }, select: { id: true, passwordHash: true } });
    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, dto.currentPassword))) {
      throw new BadRequestException({ code: 'WRONG_PASSWORD', message: 'Your current password is not right' });
    }
    await this.users.update({ id: actor.id }, { passwordHash: await hashPassword(dto.newPassword), passwordChangedAt: new Date() });
    const signedOut = await this.tokens.revokeAllForUser(actor.id, 'password_changed', actor.sessionId);
    await this.activity.log(actor, { action: 'user.password_changed', entityType: 'user', entityId: actor.id, summary: 'Changed their password' });
    return { signedOutOtherSessions: signedOut };
  }
}
