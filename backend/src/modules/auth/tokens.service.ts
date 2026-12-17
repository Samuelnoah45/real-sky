import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AccessTokenPayload } from '../access/auth.guard';
import { hashToken, newToken } from './crypto';
import { UserSession } from './session.entity';

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

export type RefreshResult =
  | { ok: true; session: UserSession; refreshToken: string }
  | { ok: false; reason: 'unknown' | 'reused' | 'expired' | 'revoked'; session?: UserSession };

@Injectable()
export class TokensService {
  readonly refreshDays: number;
  readonly accessMinutes: number;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
    @InjectRepository(UserSession) private readonly sessions: Repository<UserSession>,
  ) {
    this.refreshDays = Number(config.get('REFRESH_TOKEN_DAYS', 30));
    this.accessMinutes = Number(config.get('ACCESS_TOKEN_MINUTES', 15));
  }

  accessToken(session: UserSession) {
    const payload: AccessTokenPayload = { sub: session.userId, cid: session.companyId, sid: session.id };
    return this.jwt.signAsync(payload, { expiresIn: `${this.accessMinutes}m` });
  }

  async openSession(userId: string, companyId: string, client: ClientInfo) {
    const refreshToken = newToken();
    const now = new Date();
    const session = await this.sessions.save(
      this.sessions.create({
        userId,
        companyId,
        tokenHash: hashToken(refreshToken),
        userAgent: client.userAgent?.slice(0, 255) ?? null,
        ip: client.ip,
        lastUsedAt: now,
        expiresAt: new Date(now.getTime() + this.refreshDays * 86_400_000),
      }),
    );
    return { session, refreshToken };
  }

  // Swaps a refresh token for a new one. Presenting an already-rotated token means it
  // was copied, so the session is closed for everyone holding it.
  async rotate(refreshToken: string, client: ClientInfo): Promise<RefreshResult> {
    const hash = hashToken(refreshToken);
    const session = await this.sessions.findOneBy({ tokenHash: hash });
    if (!session) {
      const reused = await this.sessions.findOneBy({ previousTokenHash: hash, revokedAt: IsNull() });
      if (reused) {
        await this.revoke(reused.id, 'refresh_token_reused');
        return { ok: false, reason: 'reused', session: reused };
      }
      return { ok: false, reason: 'unknown' };
    }
    if (session.revokedAt) return { ok: false, reason: 'revoked', session };
    if (session.expiresAt < new Date()) return { ok: false, reason: 'expired', session };

    const next = newToken();
    session.previousTokenHash = hash;
    session.tokenHash = hashToken(next);
    session.lastUsedAt = new Date();
    session.ip = client.ip;
    session.userAgent = client.userAgent?.slice(0, 255) ?? session.userAgent;
    await this.sessions.save(session);
    return { ok: true, session, refreshToken: next };
  }

  async findByRefreshToken(refreshToken: string) {
    return this.sessions.findOneBy({ tokenHash: hashToken(refreshToken) });
  }

  async revoke(sessionId: string, reason: string) {
    await this.sessions.update({ id: sessionId, revokedAt: IsNull() }, { revokedAt: new Date(), revokedReason: reason });
  }

  async revokeAllForUser(userId: string, reason: string, exceptSessionId?: string) {
    const qb = this.sessions
      .createQueryBuilder()
      .update()
      .set({ revokedAt: () => 'now()', revokedReason: reason })
      .where('user_id = :userId AND revoked_at IS NULL', { userId });
    if (exceptSessionId) qb.andWhere('id <> :exceptSessionId', { exceptSessionId });
    const result = await qb.execute();
    return result.affected ?? 0;
  }

  listOpen(userId: string) {
    return this.sessions
      .createQueryBuilder('s')
      .where('s.userId = :userId AND s.revokedAt IS NULL AND s.expiresAt > now()', { userId })
      .orderBy('s.lastUsedAt', 'DESC')
      .getMany();
  }
}
