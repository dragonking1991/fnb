import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { parseOptions } from '@node-rs/argon2';
import type { AppConfig } from '../../config/config.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

const secret = Buffer.alloc(48, 3).toString('base64url');
const config = {
  JWT_ACCESS_SECRET: secret,
  JWT_ISSUER: 'fnb-api',
  JWT_AUDIENCE: 'fnb-clients',
  ACCESS_TOKEN_TTL_SECONDS: 900,
} as AppConfig;
const ids = {
  userId: '01a21af0-adbe-7634-8c6a-d83d40eecf1f',
  tenantId: '01a21af0-ad17-72df-9909-924963fe8594',
  sessionId: '01a21af0-ad17-72df-9909-924963fe8595',
};

describe('TokenService', () => {
  const tokens = new TokenService(config);
  const key = new Uint8Array(Buffer.from(secret, 'base64url'));

  it('round-trips access tokens', async () => {
    const { token } = await tokens.signAccess(ids);
    await expect(tokens.verifyAccess(token)).resolves.toMatchObject(ids);
  });

  it('rejects alg=none, wrong audience, wrong type and expired tokens', async () => {
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: ids.userId, tid: ids.tenantId, sid: ids.sessionId, typ: 'access' }),
    ).toString('base64url')}.`;
    await expect(tokens.verifyAccess(none)).rejects.toMatchObject({ code: 'unauthenticated' });

    const sign = (
      claims: Record<string, unknown>,
      aud = 'fnb-clients',
      exp: number | string = '5m',
    ) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(ids.userId)
        .setIssuer('fnb-api')
        .setAudience(aud)
        .setIssuedAt()
        .setJti('j')
        .setExpirationTime(exp)
        .sign(key);
    const base = { tid: ids.tenantId, sid: ids.sessionId, typ: 'access' };
    await expect(tokens.verifyAccess(await sign(base, 'other'))).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    await expect(
      tokens.verifyAccess(await sign({ ...base, typ: 'refresh' })),
    ).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(
      tokens.verifyAccess(await sign(base, 'fnb-clients', Math.floor(Date.now() / 1000) - 60)),
    ).rejects.toMatchObject({
      code: 'token_expired',
    });
  });

  it('issues opaque refresh tokens and stores only their hash', () => {
    const { token, secretHash } = tokens.issueRefresh(ids.tenantId, ids.sessionId);
    const parsed = tokens.parseRefresh(token);
    expect(parsed).toMatchObject({ tenantId: ids.tenantId, sessionId: ids.sessionId });
    expect(parsed.secretHash.equals(secretHash)).toBe(true);
    expect(token).not.toContain(secretHash.toString('hex'));
    expect(() => tokens.parseRefresh(`${token}x`)).toThrow();
  });
});

describe('PasswordService', () => {
  it('hashes with Argon2id at the OWASP baseline and verifies', async () => {
    const service = new PasswordService();
    await service.onModuleInit();
    const hashed = await service.hash('correct horse battery staple');
    expect(parseOptions(hashed)).toMatchObject({
      algorithm: 2,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });
    await expect(service.verify(hashed, 'correct horse battery staple')).resolves.toBe(true);
    await expect(service.verify(hashed, 'wrong')).resolves.toBe(false);
    await expect(service.verify(null, 'anything')).resolves.toBe(false);
  });
});
