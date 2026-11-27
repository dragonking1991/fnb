/**
 * Session cookies (BFF pattern): tokens live in HttpOnly cookies set by the
 * Next.js server and are attached to API calls server-side. Browser
 * JavaScript never sees a token, so XSS cannot exfiltrate sessions.
 * `__Host-` prefix in production: Secure, Path=/, no Domain (no subdomain sharing).
 */
import { isSecureOrigin } from '@fnb/web-kit/server';

const secure = isSecureOrigin(process.env.APP_ORIGIN, process.env.NODE_ENV);
const prefix = secure ? '__Host-' : '';

export const ACCESS_COOKIE = `${prefix}fnb_at`;
export const REFRESH_COOKIE = `${prefix}fnb_rt`;
export const SECURE_COOKIES = secure;

export const sessionCookieOptions = (maxAgeSeconds: number) =>
  ({
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
  }) as const;

export interface TokenPair {
  readonly accessToken: string;
  readonly accessTokenExpiresAt: string;
  readonly refreshToken: string;
  readonly refreshTokenExpiresAt: string;
}

export const secondsUntil = (iso: string) => (Date.parse(iso) - Date.now()) / 1000;

/** Reads `exp` from a JWT payload WITHOUT verifying it — only to schedule refreshes. */
export function accessTokenExpiry(token: string | undefined): number | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(
      atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')),
    ) as { exp?: unknown };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}
