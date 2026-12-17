import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { UserSession } from '../auth/session.entity';
import { Company, CompanyStatus } from '../companies/company.entity';
import { Team } from '../org/team.entity';
import { User, UserStatus } from '../users/user.entity';
import { AuthUser } from './auth-user';
import { IS_PUBLIC, REQUIRED_PERMISSIONS } from './decorators';

export interface AccessTokenPayload {
  sub: string;
  cid: string;
  sid: string;
}

// Global guard: checks the bearer token, that the session is still open and the account
// active, loads the user's role, then checks @RequirePermission.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserSession) private readonly sessions: Repository<UserSession>,
    @InjectRepository(Team) private readonly teams: Repository<Team>,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token) throw new UnauthorizedException({ code: 'NOT_SIGNED_IN', message: 'Sign in first' });

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException({ code: 'TOKEN_INVALID', message: 'Your session has expired' });
    }

    const session = await this.sessions.findOneBy({
      id: payload.sid,
      userId: payload.sub,
      revokedAt: IsNull(),
      expiresAt: MoreThan(new Date()),
    });
    if (!session) throw new UnauthorizedException({ code: 'SESSION_ENDED', message: 'You were signed out' });

    const user = await this.users.findOne({ where: { id: payload.sub }, relations: { role: true } });
    if (!user || user.status !== UserStatus.Active) {
      throw new UnauthorizedException({ code: 'ACCOUNT_INACTIVE', message: 'This account is not active' });
    }
    const company = await this.companies.findOneBy({ id: user.companyId });
    if (!company || company.status !== CompanyStatus.Active) {
      throw new UnauthorizedException({ code: 'COMPANY_INACTIVE', message: 'This company account is suspended' });
    }

    const led = await this.teams.find({ select: { id: true }, where: { leaderUserId: user.id, isActive: true } });
    req.user = {
      id: user.id,
      companyId: user.companyId,
      sessionId: session.id,
      fullName: user.fullName,
      email: user.email,
      roleId: user.roleId,
      roleKey: user.role.key,
      roleLocked: user.role.isLocked,
      grants: user.role.permissions ?? {},
      branchId: user.branchId,
      teamId: user.teamId,
      ledTeamIds: led.map((t) => t.id),
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    };

    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, targets) ?? [];
    const missing = required.filter((p) => !req.user!.grants[p]);
    if (missing.length) {
      throw new ForbiddenException({ code: 'PERMISSION_DENIED', message: `Missing permission ${missing.join(', ')}` });
    }
    return true;
  }
}
