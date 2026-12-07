/**
 * Server-only helpers shared by the Next.js apps: security headers, the
 * per-request nonce CSP, cookie flags, the API client and the client address
 * that is forwarded to the API. Never import this module from client components.
 */
import { isIP } from 'node:net';
import type { ErrorCode, ProblemDetails } from '@fnb/contracts';

export class ApiProblem extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly problem: Partial<ProblemDetails> = {},
  ) {
    super(code);
    this.name = 'ApiProblem';
  }
}

export interface ApiRequest {
  readonly method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly body?: unknown;
  /** Bearer access token (staff apps); omitted for public endpoints. */
  readonly token?: string;
  /** Additional server-side headers; authentication and proxy headers take precedence. */
  readonly headers?: Readonly<Record<string, string>>;
  /** Output of `forwardedForHeader` for the current request. */
  readonly forwardedFor?: Readonly<Record<string, string>>;
  readonly timeoutMs?: number;
}

// Relative API paths only: no scheme/host, no dot segments (SSRF/path confusion).
const API_PATH = /^\/v1\/[\w\-./?=&%~]*$/;

/** Server-side call to the API; errors become `ApiProblem` (RFC 9457 body). */
export async function callApi<T>(
  baseUrl: string,
  path: string,
  request: ApiRequest = {},
): Promise<T> {
  if (!API_PATH.test(path) || path.includes('..') || path.includes('//')) {
    throw new Error(`Invalid API path: ${path}`);
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: request.method ?? 'GET',
    headers: {
      ...request.headers,
      accept: 'application/json',
      ...(request.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(request.token ? { authorization: `Bearer ${request.token}` } : {}),
      ...request.forwardedFor,
    },
    body: request.body !== undefined ? JSON.stringify(request.body) : undefined,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(request.timeoutMs ?? 10_000),
  });
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const problem = (
      typeof data === 'object' && data !== null ? data : {}
    ) as Partial<ProblemDetails>;
    throw new ApiProblem(res.status, problem.code ?? 'internal_error', problem);
  }
  return data as T;
}

export interface HeaderEntry {
  readonly key: string;
  readonly value: string;
}

export interface SecurityHeaderOptions {
  /** Adds HSTS; only send it from HTTPS deployments. */
  readonly production: boolean;
  /** Pages whose URL carries a capability (QR table token) use `no-referrer`. */
  readonly referrerPolicy?: 'strict-origin-when-cross-origin' | 'no-referrer';
  /** Lets the app's own pages (never frames or other origins) ask for the microphone. */
  readonly microphone?: boolean;
}

/** Static headers for every response; the CSP is per request (see `contentSecurityPolicy`). */
export function securityHeaders(options: SecurityHeaderOptions): HeaderEntry[] {
  return [
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: options.referrerPolicy ?? 'strict-origin-when-cross-origin' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
    {
      key: 'Permissions-Policy',
      value: `camera=(), microphone=(${options.microphone ? 'self' : ''}), geolocation=(), payment=(), usb=()`,
    },
    ...(options.production
      ? [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ]
      : []),
  ];
}

export interface CspOptions {
  readonly nonce: string;
  /** Development relaxes script/style rules for React Refresh and the error overlay. */
  readonly dev: boolean;
  /** Adds `upgrade-insecure-requests`; only when the app is served over HTTPS. */
  readonly https: boolean;
  /** Extra origins for fetch/WebSocket (e.g. the realtime endpoint). */
  readonly connectSrc?: readonly string[];
}

const NONCE = /^[A-Za-z0-9+/]{16,64}={0,2}$/;
const ORIGIN = /^(?:https?|wss?):\/\/[a-z0-9.-]+(?::\d{1,5})?$/i;

export function createNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
}

/** Strict nonce-based CSP: no inline or third-party script can run in production. */
export function contentSecurityPolicy(options: CspOptions): string {
  const { nonce, dev } = options;
  const connectSrc = options.connectSrc ?? [];
  if (!NONCE.test(nonce)) throw new Error('Invalid CSP nonce');
  for (const origin of connectSrc) {
    if (!ORIGIN.test(origin)) throw new Error(`Invalid CSP origin: ${origin}`);
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // A nonce disables 'unsafe-inline', so development uses one or the other.
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    ["connect-src 'self'", ...connectSrc].join(' '),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(options.https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

/** Secure cookies whenever the app is served over HTTPS (always in production). */
export function isSecureOrigin(
  appOrigin: string | undefined,
  nodeEnv: string | undefined,
): boolean {
  return appOrigin ? appOrigin.startsWith('https://') : nodeEnv === 'production';
}

/** Theme/locale cookies: only read on the server, so they are HttpOnly as well. */
export function preferenceCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  } as const;
}

/**
 * Number of reverse proxies in front of the Next.js server that append to (or
 * overwrite) X-Forwarded-For. `1` also covers local development.
 */
export function trustedProxyHops(value: string | undefined): number {
  if (value === undefined || value === '') return 1;
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 1 || hops > 10) {
    throw new Error('TRUSTED_PROXY_HOPS must be an integer between 1 and 10');
  }
  return hops;
}

/**
 * The client address to forward to the API (rate limits, audit logs).
 *
 * Next.js only fills X-Forwarded-For when a request has none, so whatever a
 * client sends arrives untouched. Only the entries appended by our own
 * proxies are trustworthy: the client is the entry `trustedHops` places from
 * the right, and anything a client prepended is ignored.
 */
export function clientIpFromForwardedFor(
  header: string | null | undefined,
  trustedHops = 1,
): string | null {
  if (!header) return null;
  const chain = header
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  if (chain.length === 0) return null;
  const hops = Math.max(1, Math.trunc(trustedHops));
  return normaliseIp(chain[Math.max(0, chain.length - hops)]!);
}

/** Header to send to the API: exactly one validated address, or nothing. */
export function forwardedForHeader(
  header: string | null | undefined,
  trustedHops: number,
): Record<string, string> {
  const ip = clientIpFromForwardedFor(header, trustedHops);
  return ip ? { 'x-forwarded-for': ip } : {};
}

function normaliseIp(value: string): string | null {
  // Some proxies append the port: "203.0.113.7:51234" or "[2001:db8::1]:443".
  const bracketed = /^\[([0-9a-f:.]+)\](?::\d{1,5})?$/i.exec(value)?.[1];
  const v4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/.exec(value)?.[1];
  const ip = bracketed ?? v4WithPort ?? value;
  return isIP(ip) === 0 ? null : ip;
}
