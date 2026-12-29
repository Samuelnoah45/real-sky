import { ConflictException, ForbiddenException, GoneException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import { Branch } from '../org/branch.entity';
import { Company, CompanyStatus, DEFAULT_COMPANY_SETTINGS } from '../companies/company.entity';
import { RolesService } from '../roles/roles.service';
import { Invitation } from '../users/invitation.entity';
import { User, UserStatus } from '../users/user.entity';
import { hashPassword, hashToken, newToken, verifyPassword } from './crypto';
import { AcceptInvitationDto, LoginDto, RegisterCompanyDto, ResetPasswordDto } from './dto/auth.dto';
import { PasswordReset } from './password-reset.entity';
import { UserSession } from './session.entity';
import { ClientInfo, TokensService } from './tokens.service';

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'company';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHash?: Promise<string>;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
    @InjectRepository(Invitation) private readonly invitations: Repository<Invitation>,
    @InjectRepository(PasswordReset) private readonly resets: Repository<PasswordReset>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly tokens: TokensService,
    private readonly roles: RolesService,
    private readonly activity: ActivityService,
    private readonly config: ConfigService,
  ) {}

  // Creates a company with its built-in roles, a head office branch and its first Owner.
  async register(dto: RegisterCompanyDto, client: ClientInfo) {
    if (this.config.get('ALLOW_SIGNUP', 'true') !== 'true') {
      throw new ForbiddenException({ code: 'SIGNUP_CLOSED', message: 'New company sign-up is closed' });
    }
    const email = dto.email.trim().toLowerCase();
    if (await this.users.existsBy({ email })) throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'Someone already uses this email in Real Estate Sky' });

    const user = await this.dataSource.transaction(async (m) => {
      const companies = m.getRepository(Company);
      let slug = slugify(dto.companyName);
      for (let i = 2; await companies.existsBy({ slug }); i++) slug = `${slugify(dto.companyName)}-${i}`;
      const company = await companies.save(companies.create({ name: dto.companyName, slug, phone: dto.phone ?? null, settings: DEFAULT_COMPANY_SETTINGS }));
      const roles = await this.roles.seedForCompany(company.id, m);
      const branch = await m.getRepository(Branch).save(m.getRepository(Branch).create({ companyId: company.id, name: 'Head office', code: 'HQ' }));
      const users = m.getRepository(User);
      const owner = await users.save(
        users.create({
          companyId: company.id,
          roleId: roles.get('owner')!.id,
          branchId: branch.id,
          fullName: dto.fullName,
          email,
          phone: dto.phone ?? null,
          passwordHash: await hashPassword(dto.password),
          passwordChangedAt: new Date(),
          status: UserStatus.Active,
          statusChangedAt: new Date(),
        }),
      );
      await m.getRepository(Branch).update({ id: branch.id }, { managerUserId: owner.id });
      await this.activity.log(
        { id: owner.id, companyId: company.id, branchId: branch.id, teamId: null, ...client },
        { action: 'company.registered', entityType: 'company', entityId: company.id, summary: `${owner.fullName} created ${company.name}` },
        m,
      );
      return owner;
    });
    return this.startSession(user, client);
  }

  async login(dto: LoginDto, client: ClientInfo) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users.findOne({
      where: { email },
      select: { id: true, companyId: true, fullName: true, email: true, status: true, passwordHash: true, failedLoginCount: true, lockedUntil: true },
    });
    const invalid = new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Email or password is not right' });

    if (!user || !user.passwordHash) {
      // Spend the same time as a real check so emails can't be probed by timing.
      await verifyPassword(await this.getDummyHash(), dto.password);
      throw invalid;
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException({ code: 'ACCOUNT_LOCKED', message: 'Too many wrong passwords. Try again later or ask an admin to unlock you.', details: { lockedUntil: user.lockedUntil } });
    }

    const company = await this.companies.findOneByOrFail({ id: user.companyId });
    if (!(await verifyPassword(user.passwordHash, dto.password))) {
      const failed = user.failedLoginCount + 1;
      const lock = failed >= company.settings.maxFailedLogins;
      await this.users.update({ id: user.id }, {
        failedLoginCount: lock ? 0 : failed,
        lockedUntil: lock ? new Date(Date.now() + company.settings.lockoutMinutes * 60_000) : user.lockedUntil,
      });
      await this.activity.logSystem(user.companyId, {
        action: lock ? 'auth.locked' : 'auth.login_failed',
        entityType: 'user',
        entityId: user.id,
        summary: lock ? `Locked ${user.fullName} after ${failed} wrong passwords` : `Wrong password for ${user.fullName}`,
      }, client);
      throw invalid;
    }
    if (company.status !== CompanyStatus.Active) throw new ForbiddenException({ code: 'COMPANY_INACTIVE', message: 'This company account is suspended' });
    if (user.status === UserStatus.Suspended) throw new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', message: 'Your account is suspended. Talk to your manager.' });
    if (user.status !== UserStatus.Active) throw invalid;

    await this.users.update({ id: user.id }, { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() });
    return this.startSession(user, client, 'auth.login', 'Signed in');
  }

  async refresh(refreshToken: string | undefined, client: ClientInfo) {
    const expired = new UnauthorizedException({ code: 'SESSION_ENDED', message: 'Please sign in again' });
    if (!refreshToken) throw expired;
    const result = await this.tokens.rotate(refreshToken, client);
    if (!result.ok) {
      if (result.reason === 'reused' && result.session) {
        await this.activity.logSystem(result.session.companyId, {
          action: 'auth.refresh_reused',
          entityType: 'user',
          entityId: result.session.userId,
          summary: 'A used sign-in token came back, so that session was closed',
        }, client);
      }
      throw expired;
    }
    const user = await this.users.findOneBy({ id: result.session.userId });
    if (!user || user.status !== UserStatus.Active) {
      await this.tokens.revoke(result.session.id, 'account_inactive');
      throw expired;
    }
    return { ...(await this.tokenResponse(result.session, user)), refreshToken: result.refreshToken };
  }

  async logout(refreshToken: string | undefined) {
    if (!refreshToken) return;
    const session = await this.tokens.findByRefreshToken(refreshToken);
    if (session) await this.tokens.revoke(session.id, 'signed_out');
  }

  // Always answers the same way, so it can't be used to find out who has an account.
  async forgotPassword(email: string) {
    const user = await this.users.findOneBy({ email: email.trim().toLowerCase(), status: UserStatus.Active });
    if (!user) return { sent: true };
    const token = newToken();
    await this.resets.update({ userId: user.id, usedAt: IsNull() }, { usedAt: new Date() });
    await this.resets.save(this.resets.create({ userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3_600_000) }));
    const url = `${this.config.get('APP_URL', 'http://localhost:5173')}/reset-password?token=${token}`;
    // There is no email or SMS sender yet (see docs/user-management.md). Development prints the link.
    if (this.config.get('NODE_ENV') !== 'production') this.logger.log(`Password reset link for ${user.email}: ${url}`);
    return this.config.get('EXPOSE_DEV_LINKS') === 'true' ? { sent: true, devResetUrl: url } : { sent: true };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const reset = await this.resets.findOneBy({ tokenHash: hashToken(dto.token) });
    if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
      throw new GoneException({ code: 'LINK_EXPIRED', message: 'This reset link has expired or was already used' });
    }
    const user = await this.users.findOneByOrFail({ id: reset.userId });
    if (user.status !== UserStatus.Active) throw new GoneException({ code: 'LINK_EXPIRED', message: 'This account is not active' });
    await this.dataSource.transaction(async (m) => {
      await m.getRepository(PasswordReset).update({ id: reset.id }, { usedAt: new Date() });
      await m.getRepository(User).update({ id: user.id }, { passwordHash: await hashPassword(dto.password), passwordChangedAt: new Date(), failedLoginCount: 0, lockedUntil: null });
      await m.getRepository(UserSession).update({ userId: user.id, revokedAt: IsNull() }, { revokedAt: new Date(), revokedReason: 'password_reset' });
    });
    await this.activity.logSystem(user.companyId, { action: 'user.password_reset', entityType: 'user', entityId: user.id, summary: `${user.fullName} set a new password with a reset link` });
    return { reset: true };
  }

  async invitationPreview(token: string) {
    const { invitation, user } = await this.validInvitation(token);
    const company = await this.companies.findOneByOrFail({ id: invitation.companyId });
    const withRole = await this.users.findOneOrFail({ where: { id: user.id }, relations: { role: true, branch: true, team: true } });
    return {
      email: user.email,
      fullName: user.fullName,
      company: company.name,
      role: withRole.role.name,
      branch: withRole.branch?.name ?? null,
      team: withRole.team?.name ?? null,
      expiresAt: invitation.expiresAt,
    };
  }

  async acceptInvitation(dto: AcceptInvitationDto, client: ClientInfo) {
    const { invitation, user } = await this.validInvitation(dto.token);
    await this.dataSource.transaction(async (m) => {
      await m.getRepository(Invitation).update({ id: invitation.id }, { acceptedAt: new Date() });
      await m.getRepository(User).update({ id: user.id }, {
        passwordHash: await hashPassword(dto.password),
        passwordChangedAt: new Date(),
        status: UserStatus.Active,
        statusChangedAt: new Date(),
        lastLoginAt: new Date(),
        ...(dto.fullName ? { fullName: dto.fullName } : {}),
        ...(dto.phone ? { phone: dto.phone } : {}),
      });
    });
    const fresh = await this.users.findOneByOrFail({ id: user.id });
    await this.activity.log(
      { id: fresh.id, companyId: fresh.companyId, branchId: fresh.branchId, teamId: fresh.teamId, ...client },
      { action: 'user.joined', entityType: 'user', entityId: fresh.id, summary: `${fresh.fullName} accepted the invitation` },
    );
    return this.startSession(fresh, client);
  }

  private async validInvitation(token: string) {
    const invitation = await this.invitations.findOneBy({ tokenHash: hashToken(token) });
    if (!invitation) throw new NotFoundException({ code: 'INVITATION_NOT_FOUND', message: 'This invitation link is not valid' });
    if (invitation.acceptedAt || invitation.revokedAt || invitation.expiresAt < new Date()) {
      throw new GoneException({ code: 'INVITATION_EXPIRED', message: 'This invitation has expired. Ask for a new one.' });
    }
    const user = await this.users.findOneBy({ id: invitation.userId });
    if (!user || user.status !== UserStatus.Invited) throw new GoneException({ code: 'INVITATION_EXPIRED', message: 'This invitation is no longer valid' });
    return { invitation, user };
  }

  private async startSession(user: Pick<User, 'id' | 'companyId' | 'fullName' | 'email'>, client: ClientInfo, action?: string, summary?: string) {
    const { session, refreshToken } = await this.tokens.openSession(user.id, user.companyId, client);
    if (action) {
      const full = await this.users.findOneByOrFail({ id: user.id });
      await this.activity.log({ id: user.id, companyId: user.companyId, branchId: full.branchId, teamId: full.teamId, ...client }, { action, entityType: 'user', entityId: user.id, summary: summary ?? action });
    }
    return { ...(await this.tokenResponse(session, user)), refreshToken };
  }

  private async tokenResponse(session: UserSession, user: Pick<User, 'id' | 'fullName' | 'email'>) {
    return {
      accessToken: await this.tokens.accessToken(session),
      expiresIn: this.tokens.accessMinutes * 60,
      user: { id: user.id, fullName: user.fullName, email: user.email },
    };
  }

  private getDummyHash() {
    this.dummyHash ??= hashPassword(newToken());
    return this.dummyHash;
  }
}
