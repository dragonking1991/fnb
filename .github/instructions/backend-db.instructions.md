---
applyTo: "apps/api/**"
---
# NestJS 12 + Fastify + PostgreSQL 18 Backend Standards

## Access, Roles & Modules (ROLES.md, MODULES.md)
- **Mandatory Policy**: Every controller route MUST declare an explicit `AccessGuard` policy checking: (1) module enabled in `tenant_modules`, (2) permission granted, and (3) branch scope allowed.
- **Fresh Principal**: Reload user roles, branch assignments, and active modules from DB per request so revocations take effect immediately.
- **Errors**: Validate all inputs with Zod schemas from `packages/contracts`. Format all HTTP errors strictly per **RFC 9457 Problem Details**.

## Database & Migrations (DATABASE.md, ADR 0003)
- **Query Builder**: Use Kysely with strict TypeScript types; avoid raw string SQL concatenation.
- **Migrations**: Place sequential SQL migrations in `apps/api/db/migrations` (run via `pnpm db:migrate` as `fnb_owner`). Keep critical business state machines (e.g., kitchen progress, order closure on full payment, 90-day print job retention) enforced by DB triggers/constraints.
- **Roles Separation**: Application runtime uses `fnb_app` (subject to RLS); never grant `fnb_owner` privileges to runtime pools.

## Realtime, Payments & Print Hub (SECURITY.md, ADR 0006, ADR 0008)
- **Socket.io**: Websocket-only transport with Valkey/Redis adapter. Scope rooms strictly by `tenantId` + `branchId` + role (`staff`, `kitchen`, `print-hub`).
- **Guest QR Polling**: Public QR routes (`/v1/public/qr/:token/*`) MUST NOT open WebSockets. Issue HKDF-derived HMAC order tickets (`SECRETS_ENCRYPTION_KEY`) for `/live` polling.
- **VietQR / Bank Webhooks**: Verify HMAC signature + timestamp window before idempotent transaction insert. Route mismatched amounts, expired intents, or version conflicts to `/payments/review`. Payout account changes require 2-step verification + 24h cooling-off (`SECURITY.md` H2).
- **Print Jobs**: Insert print jobs inside the **same DB transaction** as the order/payment commit, then emit `print.job` post-commit. Enforce 2-minute claim lease and max 3 claims.
- **Voice Ordering (ADR 0008)**: Accept text drafts (`<= 500` chars) only—never audio. Do not persist or log raw voice utterances.
- **File Split Pattern**: Keep files `<= 300` lines by separating `<feature>.controller.ts`, `<feature>.service.ts`, `<feature>.repository.ts`, and `<feature>.policy.ts`.
