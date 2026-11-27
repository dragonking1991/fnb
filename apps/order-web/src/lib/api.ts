import 'server-only';
import {
  ApiProblem,
  callApi,
  forwardedForHeader,
  trustedProxyHops,
  type ApiRequest,
} from '@fnb/web-kit/server';
import { headers } from 'next/headers';

export { ApiProblem };

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4000';
const PROXY_HOPS = trustedProxyHops(process.env.TRUSTED_PROXY_HOPS);

/** Anonymous call to the public API, carrying the guest's real address for rate limits. */
export async function publicApi<T>(
  path: string,
  init: Pick<ApiRequest, 'method' | 'body'> = {},
): Promise<T> {
  const forwardedFor = forwardedForHeader((await headers()).get('x-forwarded-for'), PROXY_HOPS);
  return callApi<T>(API_URL, path, { ...init, forwardedFor });
}
