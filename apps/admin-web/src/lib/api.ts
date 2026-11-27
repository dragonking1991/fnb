import 'server-only';
import {
  ApiProblem,
  callApi,
  forwardedForHeader,
  trustedProxyHops,
  type ApiRequest,
} from '@fnb/web-kit/server';
import { cookies, headers } from 'next/headers';
import { ACCESS_COOKIE } from './session';

export { ApiProblem };

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4000';
const PROXY_HOPS = trustedProxyHops(process.env.TRUSTED_PROXY_HOPS);

/**
 * Server-side API call with the user's access token and real client address.
 * The API is the only authority for authentication and authorisation; this
 * helper just relays.
 */
export async function apiFetch<T>(
  path: string,
  init: Omit<ApiRequest, 'forwardedFor'> = {},
): Promise<T> {
  const token = init.token ?? (await cookies()).get(ACCESS_COOKIE)?.value;
  const forwardedFor = forwardedForHeader((await headers()).get('x-forwarded-for'), PROXY_HOPS);
  return callApi<T>(API_URL, path, { ...init, token, forwardedFor });
}
