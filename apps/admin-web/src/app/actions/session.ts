'use server';

import { webLoginRequestSchema, type AuthTokens } from '@fnb/contracts';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { ACCESS_COOKIE, REFRESH_COOKIE, secondsUntil, sessionCookieOptions } from '@/lib/session';

export interface LoginState {
  readonly error?: 'invalid' | 'rate_limited' | 'unavailable';
  readonly tenantCode?: string;
  readonly username?: string;
}

const field = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

export async function loginAction(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = webLoginRequestSchema.safeParse({
    tenantCode: field(form, 'tenantCode'),
    username: field(form, 'username'),
    password: field(form, 'password'),
  });
  // Echo back non-secret fields only (never the password).
  const echo = {
    tenantCode: field(form, 'tenantCode').slice(0, 40),
    username: field(form, 'username').slice(0, 40),
  };
  if (!parsed.success) return { error: 'invalid', ...echo };
  const webLoginSecret = process.env.WEB_BFF_LOGIN_SECRET;
  if (!webLoginSecret) return { error: 'unavailable', ...echo };

  let tokens: AuthTokens;
  try {
    tokens = await apiFetch<AuthTokens>('/v1/auth/web-login', {
      method: 'POST',
      body: parsed.data,
      token: '',
      headers: { 'x-fnb-web-login': webLoginSecret },
    });
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 429) return { error: 'rate_limited', ...echo };
    if (err instanceof ApiProblem && err.status < 500) return { error: 'invalid', ...echo };
    return { error: 'unavailable', ...echo };
  }
  const store = await cookies();
  store.set(
    ACCESS_COOKIE,
    tokens.accessToken,
    sessionCookieOptions(secondsUntil(tokens.accessTokenExpiresAt)),
  );
  store.set(
    REFRESH_COOKIE,
    tokens.refreshToken,
    sessionCookieOptions(secondsUntil(tokens.refreshTokenExpiresAt)),
  );
  redirect('/dashboard');
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  try {
    await apiFetch('/v1/auth/logout', { method: 'POST', body: {} });
  } catch {
    // Already expired or revoked: clearing cookies is enough.
  }
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  redirect('/login');
}
