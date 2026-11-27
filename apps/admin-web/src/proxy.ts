import { NextResponse, type NextRequest } from 'next/server';
import {
  contentSecurityPolicy,
  createNonce,
  forwardedForHeader,
  trustedProxyHops,
} from '@fnb/web-kit/server';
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
const DEV = process.env.NODE_ENV === 'development';
const PROXY_HOPS = trustedProxyHops(process.env.TRUSTED_PROXY_HOPS);
const PUBLIC_PATHS = ['/login'];

type RefreshResult =
  | { readonly kind: 'ok'; readonly tokens: TokenPair }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'transient' };

async function refresh(refreshToken: string, request: NextRequest): Promise<RefreshResult> {
  try {
    const res = await fetch(`${API_URL}/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...forwardedForHeader(request.headers.get('x-forwarded-for'), PROXY_HOPS),
      },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    });
    if (res.ok) return { kind: 'ok', tokens: (await res.json()) as TokenPair };
    if (res.status === 401) {
      // `token_expired` = a parallel request already rotated this token (grace window):
      // its response carries the new cookies, so this one must not delete them.
      const problem = (await res.json().catch(() => ({}))) as { code?: string };
      return problem.code === 'token_expired' ? { kind: 'transient' } : { kind: 'invalid' };
    }
    // Only a definitive rejection ends the session; rate limits/outages must not log users out.
    return res.status === 400 ? { kind: 'invalid' } : { kind: 'transient' };
  } catch {
    return { kind: 'transient' };
  }
}

/**
 * 1. Per-request CSP nonce.
 * 2. Silent access-token refresh (cookies can only be written here or in actions).
 * 3. UX redirect to /login. NOT an authorization boundary: every API call is
 *    re-authorised by the API (cf. CVE-2025-29927 middleware bypass).
 */
export async function proxy(request: NextRequest) {
  const nonce = createNonce();
  const csp = contentSecurityPolicy({ nonce, dev: DEV, https: HTTPS });

  let tokens: TokenPair | null = null;
  let clearSession = false;
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const expiresAt = accessTokenExpiry(access);
  if (refreshToken && (!expiresAt || expiresAt - Date.now() < 60_000)) {
    const result = await refresh(refreshToken, request);
    if (result.kind === 'ok') tokens = result.tokens;
    clearSession = result.kind === 'invalid';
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
