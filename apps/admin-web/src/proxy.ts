import { NextResponse, type NextRequest } from 'next/server';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  accessTokenExpiry,
  secondsUntil,
  sessionCookieOptions,
  type TokenPair,
} from '@/lib/session';

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4000';
const HTTPS = (process.env.APP_ORIGIN ?? '').startsWith('https://');
const PUBLIC_PATHS = ['/login'];

function contentSecurityPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-inline'" : ''}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(HTTPS ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

async function refresh(refreshToken: string): Promise<TokenPair | null> {
  try {
    const res = await fetch(`${API_URL}/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok ? ((await res.json()) as TokenPair) : null;
  } catch {
    return null;
  }
}

/**
 * 1. Per-request CSP nonce.
 * 2. Silent access-token refresh (cookies can only be written here or in actions).
 * 3. UX redirect to /login. NOT an authorization boundary: every API call is
 *    re-authorised by the API (cf. CVE-2025-29927 middleware bypass).
 */
export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);

  let tokens: TokenPair | null = null;
  let clearSession = false;
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const expiresAt = accessTokenExpiry(access);
  if (refreshToken && (!expiresAt || expiresAt - Date.now() < 60_000)) {
    tokens = await refresh(refreshToken);
    clearSession = tokens === null;
  }
  if (tokens) {
    request.cookies.set(ACCESS_COOKIE, tokens.accessToken);
    request.cookies.set(REFRESH_COOKIE, tokens.refreshToken);
  } else if (clearSession) {
    request.cookies.delete(ACCESS_COOKIE);
    request.cookies.delete(REFRESH_COOKIE);
  }

  const isPublic = PUBLIC_PATHS.some((p) => request.nextUrl.pathname.startsWith(p));
  const hasSession = Boolean(tokens ?? (!clearSession && (access || refreshToken)));
  let response: NextResponse;
  if (!isPublic && !hasSession) {
    response = NextResponse.redirect(new URL('/login', request.url));
  } else {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('content-security-policy', csp);
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }

  response.headers.set('content-security-policy', csp);
  if (tokens) {
    response.cookies.set(
      ACCESS_COOKIE,
      tokens.accessToken,
      sessionCookieOptions(secondsUntil(tokens.accessTokenExpiresAt)),
    );
    response.cookies.set(
      REFRESH_COOKIE,
      tokens.refreshToken,
      sessionCookieOptions(secondsUntil(tokens.refreshTokenExpiresAt)),
    );
  } else if (clearSession) {
    response.cookies.delete(ACCESS_COOKIE);
    response.cookies.delete(REFRESH_COOKIE);
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
