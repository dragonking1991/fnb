import type { NextConfig } from 'next';
import { securityHeaders } from '@fnb/web-kit/server';

/**
 * Static security headers; the per-request nonce CSP is set in src/proxy.ts.
 * `no-referrer`: table URLs carry a QR capability token that must not leak.
 */
const headers = [
  ...securityHeaders({
    production: process.env.NODE_ENV === 'production',
    referrerPolicy: 'no-referrer',
  }),
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverActions: { bodySizeLimit: '32kb' },
  },
  headers: () => Promise.resolve([{ source: '/:path*', headers }]),
};

export default nextConfig;
