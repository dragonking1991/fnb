import { describe, expect, it } from 'vitest';
import { loadConfig, parseTrustProxy } from './config.js';

const valid = {
  DATABASE_URL: 'postgres://fnb_app:x@127.0.0.1:5432/fnb',
  REDIS_URL: 'redis://default:x@127.0.0.1:6379',
  JWT_ACCESS_SECRET: Buffer.alloc(48, 1).toString('base64url'),
  WEB_BFF_LOGIN_SECRET: Buffer.alloc(32, 3).toString('base64url'),
  SECRETS_ENCRYPTION_KEY: Buffer.alloc(32, 2).toString('base64'),
  CORS_ORIGINS: 'http://localhost:3000',
};

describe('configuration', () => {
  it('loads a valid environment', () => {
    expect(loadConfig(valid).CORS_ORIGINS).toEqual(['http://localhost:3000']);
  });

  it('rejects weak secrets and wildcard CORS without echoing values', () => {
    expect(() => loadConfig({ ...valid, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => loadConfig({ ...valid, WEB_BFF_LOGIN_SECRET: 'short' })).toThrow(
      /WEB_BFF_LOGIN_SECRET/,
    );
    expect(() => loadConfig({ ...valid, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
    try {
      loadConfig({ ...valid, JWT_ACCESS_SECRET: 'super-secret-but-short' });
    } catch (err) {
      expect(String(err)).not.toContain('super-secret-but-short');
    }
  });

  it('enforces https origins and TLS Redis in production', () => {
    expect(() => loadConfig({ ...valid, NODE_ENV: 'production' })).toThrow(/https/);
    expect(() =>
      loadConfig({ ...valid, NODE_ENV: 'production', CORS_ORIGINS: 'https://admin.example.vn' }),
    ).toThrow(/rediss/);
  });

  it('never accepts hop counts or "true" for trust proxy', () => {
    expect(parseTrustProxy('loopback')).toEqual(['loopback']);
    expect(parseTrustProxy('10.0.0.0/8, 127.0.0.1')).toEqual(['10.0.0.0/8', '127.0.0.1']);
    expect(() => parseTrustProxy('1')).toThrow();
    expect(() => parseTrustProxy('true')).toThrow();
  });
});
