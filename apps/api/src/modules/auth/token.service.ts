import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { REFRESH_TOKEN_PATTERN } from '@fnb/contracts';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { ApiError } from '../../common/http/api-error.js';
import { randomToken, sha256 } from '../../common/security/crypto.js';

const accessClaimsSchema = z.object({
  sub: z.uuid(),
  tid: z.uuid(),
  sid: z.uuid(),
  typ: z.literal('access'),
  exp: z.number(),
});

export interface AccessClaims {
  readonly userId: string;
  readonly tenantId: string;
  readonly sessionId: string;
  readonly expiresAt: number;
}

export interface ParsedRefreshToken {
  readonly tenantId: string;
  readonly sessionId: string;
  readonly secretHash: Buffer;
}

@Injectable()
export class TokenService {
  private readonly key: Uint8Array;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.key = new Uint8Array(Buffer.from(config.JWT_ACCESS_SECRET, 'base64url'));
  }

  get accessTtlSeconds(): number {
    return this.config.ACCESS_TOKEN_TTL_SECONDS;
  }

  async signAccess(claims: {
    userId: string;
    tenantId: string;
    sessionId: string;
  }): Promise<{ token: string; expiresAt: Date }> {
    const expiresAt = new Date(Date.now() + this.config.ACCESS_TOKEN_TTL_SECONDS * 1000);
    const token = await new SignJWT({ tid: claims.tenantId, sid: claims.sessionId, typ: 'access' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(claims.userId)
      .setIssuer(this.config.JWT_ISSUER)
      .setAudience(this.config.JWT_AUDIENCE)
      .setIssuedAt()
      .setJti(randomUUID())
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(this.key);
    return { token, expiresAt };
  }

  /** Pinned algorithm, issuer, audience and claim shapes; rejects alg=none/RS↔HS confusion. */
  async verifyAccess(token: string): Promise<AccessClaims> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        issuer: this.config.JWT_ISSUER,
        audience: this.config.JWT_AUDIENCE,
        clockTolerance: 5,
        requiredClaims: ['sub', 'exp', 'iat', 'jti'],
      });
      const claims = accessClaimsSchema.parse(payload);
      return {
        userId: claims.sub,
        tenantId: claims.tid,
        sessionId: claims.sid,
        expiresAt: claims.exp * 1000,
      };
    } catch (err) {
      const expired = err instanceof Error && 'code' in err && err.code === 'ERR_JWT_EXPIRED';
      throw ApiError.unauthenticated(expired ? 'token_expired' : 'unauthenticated');
    }
  }

  /** Opaque refresh token: rt1.<tenantId>.<sessionId>.<256-bit secret>; only its hash is stored. */
  issueRefresh(tenantId: string, sessionId: string): { token: string; secretHash: Buffer } {
    const secret = randomToken(32);
    return { token: `rt1.${tenantId}.${sessionId}.${secret}`, secretHash: sha256(secret) };
  }

  parseRefresh(token: string): ParsedRefreshToken {
    if (!REFRESH_TOKEN_PATTERN.test(token)) throw ApiError.unauthenticated();
    const [, tenantId, sessionId, secret] = token.split('.') as [string, string, string, string];
    return { tenantId, sessionId, secretHash: sha256(secret) };
  }
}
