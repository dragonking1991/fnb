/**
 * Session cookies (BFF pattern): tokens live in HttpOnly cookies set by the
 * Next.js server and are attached to API calls server-side. Browser
 * JavaScript never sees a token, so XSS cannot exfiltrate sessions.
 * `__Host-` prefix in production: Secure, Path=/, no Domain (no subdomain sharing).
 */
// Secure cookies whenever the app is served over HTTPS (always in production).
const origin = process.env.APP_ORIGIN;
const secure = origin ? origin.startsWith('https://') : process.env.NODE_ENV === 'production';
const prefix = secure ? '__Host-' : '';

export const ACCESS_COOKIE = `${prefix}fnb_at`;
export const REFRESH_COOKIE = `${prefix}fnb_rt`;
export const THEME_COOKIE = 'fnb_theme';
export const LOCALE_COOKIE = 'fnb_locale';

export const sessionCookieOptions = (maxAgeSeconds: number) =>
  ({
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
  }) as const;

export const preferenceCookieOptions = {
  httpOnly: false,
  secure,
  sameSite: 'lax',
  path: '/',
  maxAge: 60 * 60 * 24 * 365,
} as const;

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
