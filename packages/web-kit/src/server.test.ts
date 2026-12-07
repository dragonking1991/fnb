import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiProblem,
  callApi,
  clientIpFromForwardedFor,
  contentSecurityPolicy,
  createNonce,
  forwardedForHeader,
  securityHeaders,
  trustedProxyHops,
} from './server.js';

describe('callApi', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('only accepts relative API paths', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const path of [
      'http://evil.test/v1/x',
      '//evil.test/v1',
      '/v1/../admin',
      '/internal',
      '/v1/a b',
    ]) {
      await expect(callApi('http://api', path)).rejects.toThrow('Invalid API path');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends auth and client address, and maps problem responses', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json({ code: 'rate_limited', status: 429 }, { status: 429 })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const error = await callApi('http://api', '/v1/orders?x=1', {
      token: 'abc',
      headers: { 'x-fnb-web-login': 'bff-secret', authorization: 'overridden' },
      forwardedFor: { 'x-forwarded-for': '203.0.113.7' },
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiProblem);
    expect(error).toMatchObject({ status: 429, code: 'rate_limited' });
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).toMatchObject({
      authorization: 'Bearer abc',
      'x-fnb-web-login': 'bff-secret',
      'x-forwarded-for': '203.0.113.7',
    });
    expect(init.redirect).toBe('error');
  });
});

describe('clientIpFromForwardedFor', () => {
  it('ignores addresses a client prepends to X-Forwarded-For', () => {
    expect(clientIpFromForwardedFor('203.0.113.7', 1)).toBe('203.0.113.7');
    expect(clientIpFromForwardedFor('6.6.6.6, 203.0.113.7', 1)).toBe('203.0.113.7');
    expect(clientIpFromForwardedFor('6.6.6.6, 203.0.113.7, 10.0.0.2', 2)).toBe('203.0.113.7');
  });

  it('takes the furthest entry when fewer proxies were traversed', () => {
    expect(clientIpFromForwardedFor('203.0.113.7', 3)).toBe('203.0.113.7');
  });

  it('accepts ports and IPv6, rejects anything that is not an address', () => {
    expect(clientIpFromForwardedFor('198.51.100.4:51234')).toBe('198.51.100.4');
    expect(clientIpFromForwardedFor('[2001:db8::1]:443')).toBe('2001:db8::1');
    expect(clientIpFromForwardedFor('2001:db8::2')).toBe('2001:db8::2');
    expect(clientIpFromForwardedFor('1.2.3.4, <script>')).toBeNull();
    expect(clientIpFromForwardedFor('evil\r\nx-admin: 1')).toBeNull();
    expect(clientIpFromForwardedFor(' , ')).toBeNull();
    expect(clientIpFromForwardedFor(null)).toBeNull();
  });

  it('forwards exactly one address or nothing', () => {
    expect(forwardedForHeader('6.6.6.6, 203.0.113.7', 1)).toEqual({
      'x-forwarded-for': '203.0.113.7',
    });
    expect(forwardedForHeader('not-an-ip', 1)).toEqual({});
  });
});

describe('trustedProxyHops', () => {
  it('defaults to one and rejects nonsense', () => {
    expect(trustedProxyHops(undefined)).toBe(1);
    expect(trustedProxyHops('2')).toBe(2);
    expect(() => trustedProxyHops('0')).toThrow();
    expect(() => trustedProxyHops('true')).toThrow();
  });
});

describe('securityHeaders', () => {
  const permissions = (microphone?: boolean) =>
    securityHeaders({ production: false, microphone }).find(
      (header) => header.key === 'Permissions-Policy',
    )?.value;

  it('denies the microphone unless the app opts in, and then only to itself', () => {
    expect(permissions()).toContain('microphone=()');
    expect(permissions(true)).toContain('microphone=(self)');
    expect(permissions(true)).toContain('camera=()');
  });
});

describe('contentSecurityPolicy', () => {
  const nonce = createNonce();

  it('is strict in production', () => {
    const csp = contentSecurityPolicy({ nonce, dev: false, https: true });
    expect(csp).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
    expect(csp).not.toContain('unsafe');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('relaxes only what React Refresh needs in development', () => {
    const csp = contentSecurityPolicy({ nonce, dev: true, https: false });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('rejects values that could inject directives', () => {
    expect(() =>
      contentSecurityPolicy({ nonce: "x'; script-src *", dev: false, https: true }),
    ).toThrow();
    expect(() =>
      contentSecurityPolicy({
        nonce,
        dev: false,
        https: true,
        connectSrc: ['https://api.example.com; script-src *'],
      }),
    ).toThrow();
    expect(
      contentSecurityPolicy({
        nonce,
        dev: false,
        https: true,
        connectSrc: ['wss://rt.example.com'],
      }),
    ).toContain("connect-src 'self' wss://rt.example.com");
  });

  it('creates unique nonces', () => {
    expect(createNonce()).not.toBe(createNonce());
  });
});
