import type { NextConfig } from 'next';
import { securityHeaders } from '@fnb/web-kit/server';

/** Static security headers; the per-request nonce CSP is set in src/proxy.ts. */
const headers = securityHeaders({ production: process.env.NODE_ENV === 'production' });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverActions: { bodySizeLimit: '64kb' },
  },
  headers: () => Promise.resolve([{ source: '/:path*', headers }]),
};

export default nextConfig;
