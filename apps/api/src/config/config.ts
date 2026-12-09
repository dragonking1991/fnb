import { z } from 'zod';

const csv = z
  .string()
  .default('')
  .transform((s) =>
    s
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean),
  );

const secretBytes = (min: number, encoding: 'base64' | 'base64url') =>
  z
    .string()
    .refine((v) => Buffer.from(v, encoding).length >= min, `must decode to >= ${min} random bytes`);

export const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_ACCESS_SECRET: secretBytes(32, 'base64url'),
  WEB_BFF_LOGIN_SECRET: secretBytes(32, 'base64url'),
  JWT_ISSUER: z.string().min(1).default('fnb-api'),
  JWT_AUDIENCE: z.string().min(1).default('fnb-clients'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  SECRETS_ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be exactly 32 bytes (base64)'),
  CORS_ORIGINS: csv.pipe(z.array(z.url({ protocol: /^https?$/ })).max(20)),
  TRUST_PROXY: z.string().default('loopback'),
  WEBHOOK_IP_ALLOWLIST: csv.pipe(z.array(z.union([z.ipv4(), z.ipv6()])).max(50)),
  /** Public base URL of this API (MoMo calls `${PUBLIC_API_URL}/v1/webhooks/momo/...`). */
  PUBLIC_API_URL: z
    .url({ protocol: /^https?$/ })
    .transform((u) => u.replace(/\/+$/, ''))
    .optional(),
  /** Page MoMo sends the payer back to after a web checkout (defaults to PUBLIC_API_URL). */
  MOMO_REDIRECT_URL: z.url({ protocol: /^https?$/ }).optional(),
  /** Sandbox credentials mark orders paid with test money: off by default in production. */
  MOMO_ALLOW_SANDBOX: z.enum(['true', 'false']).optional(),
  SEPAY_SIGNATURE_TOLERANCE_SECONDS: z.coerce.number().int().min(30).max(900).default(300),
  LOGIN_MAX_FAILURES: z.coerce.number().int().min(3).max(20).default(5),
  LOGIN_LOCKOUT_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  /** Customer message delivery. `log` only writes masked entries to the API log (development). */
  MESSAGING_PROVIDER: z.enum(['disabled', 'log', 'twilio']).default('disabled'),
  TWILIO_ACCOUNT_SID: z
    .string()
    .regex(/^AC[0-9a-fA-F]{32}$/)
    .optional(),
  TWILIO_AUTH_TOKEN: z.string().min(32).max(128).optional(),
  TWILIO_FROM_NUMBER: z
    .string()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional(),
  MESSAGING_POLL_SECONDS: z.coerce.number().int().min(5).max(600).default(30),
});

export type AppConfig = z.infer<typeof configSchema>;

export const APP_CONFIG = Symbol('APP_CONFIG');

/** Parses the environment and fails fast without echoing secret values. */
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid configuration:\n${problems}`);
  }
  const config = result.data;
  if (
    config.MESSAGING_PROVIDER === 'twilio' &&
    (!config.TWILIO_ACCOUNT_SID || !config.TWILIO_AUTH_TOKEN || !config.TWILIO_FROM_NUMBER)
  )
    throw new Error(
      'Invalid configuration: Twilio messaging requires account SID, auth token and sender number',
    );
  if (config.NODE_ENV === 'production') {
    const insecure = config.CORS_ORIGINS.filter((o) => !o.startsWith('https://'));
    if (insecure.length > 0)
      throw new Error('Invalid configuration: CORS_ORIGINS must be https in production');
    if (!config.REDIS_URL.startsWith('rediss://')) {
      throw new Error('Invalid configuration: REDIS_URL must use TLS (rediss://) in production');
    }
    if (config.MESSAGING_PROVIDER === 'log')
      throw new Error('Invalid configuration: MESSAGING_PROVIDER=log is for development only');
    for (const key of ['PUBLIC_API_URL', 'MOMO_REDIRECT_URL'] as const) {
      if (config[key] && !config[key].startsWith('https://'))
        throw new Error(`Invalid configuration: ${key} must be https in production`);
    }
  }
  return config;
}

/** Fastify `trustProxy`: never a hop count (a number trusts no proxy at all). */
export function parseTrustProxy(value: string): boolean | string[] {
  if (value === 'false' || value === '') return false;
  if (value === 'true')
    throw new Error('TRUST_PROXY=true trusts every client; list proxy addresses instead');
  if (/^\d+$/.test(value))
    throw new Error('TRUST_PROXY must list proxy addresses/ranges, not a hop count');
  return value.split(',').map((v) => v.trim());
}
