# ADR 0004 — Web BFF with HttpOnly cookies

- Status: Accepted · Date: 2026-11-26

## Context

Tokens in `localStorage` can be stolen through XSS; the admin app has sensitive privileges.

## Decision

Next.js acts as a Backend-for-Frontend: sign in through a Server Action; keep access and
refresh tokens in `__Host-` HttpOnly Secure SameSite=Lax cookies; make all API calls on
the server; refresh silently in `proxy.ts`. Use nonce-based CSP + `strict-dynamic`.
Server Actions validate Origin (CSRF protection). The BFF forwards **one** validated
client IP (`TRUSTED_PROXY_HOPS`) to the API.

## Consequences

- (+) Browser JavaScript never touches tokens; refresh is handled in one place.
- (−) Pages must render dynamically (nonce); `proxy.ts` is for UX only — the API still
  authorizes every request.
