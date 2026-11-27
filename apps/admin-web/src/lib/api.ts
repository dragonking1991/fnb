import 'server-only';
import type { ErrorCode, ProblemDetails } from '@fnb/contracts';
import { cookies, headers } from 'next/headers';
import { ACCESS_COOKIE } from './session';

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4000';

export class ApiProblem extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly problem: Partial<ProblemDetails> = {},
  ) {
    super(code);
  }
}

/** Forwards the client address so the API can rate-limit and audit per client. */
async function forwardedFor(): Promise<Record<string, string>> {
  const h = await headers();
  const xff = h.get('x-forwarded-for');
  return xff ? { 'x-forwarded-for': xff } : {};
}

/**
 * Server-side API call with the user's access token. The API is the only
 * authority for authentication and authorisation; this helper just relays.
 */
export async function apiFetch<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  const token = init.token ?? (await cookies()).get(ACCESS_COOKIE)?.value;
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      accept: 'application/json',
      ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(await forwardedFor()),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const problem = data as Partial<ProblemDetails>;
    throw new ApiProblem(res.status, problem.code ?? 'internal_error', problem);
  }
  return data as T;
}
