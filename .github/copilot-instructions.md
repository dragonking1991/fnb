# F&B Multi-Tenant Platform — Core Engineering Standards

You are working on a multi-tenant F&B POS/Ordering monorepo. Before reading large files in `docs/`, check `docs/INDEX.md` first to locate exact sections and save context tokens.

## 1. Monorepo & Codegen Invariants (ADR 0005, CONVENTIONS.md)
- **Dependency Rule**: `apps/*` -> `packages/*` ONLY. `packages/*` must NEVER import from `apps/*`.
- **Single Source of Truth**: Permissions, roles, module catalogs, feature flags, Zod DTOs, and error codes MUST be defined in `packages/contracts` first.
- **Generated Code**: NEVER manually edit `apps/mobile/lib/generated/*`. Whenever `packages/contracts`, `packages/i18n`, or `packages/design-tokens` changes, run `pnpm codegen` and ensure `pnpm codegen:check` passes.
- **Documentation Sync**: Any change to schema, security invariants, module dependencies, or intentional trade-offs MUST update `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/KNOWN_LIMITATIONS.md`, or a new `docs/adr/00XX-*.md`.

## 2. Critical Security & Data Invariants (SECURITY.md, DATABASE.md)
- **PostgreSQL 18 RLS**: Every tenant/branch database query MUST run inside `Database.withTenant(tx)` setting `SET LOCAL app.tenant_id` and `app.branch_ids`. Never bypass RLS in `fnb_app` queries.
- **Money & Order Integrity**: Never trust client-calculated prices, discounts, or totals. API reads prices from catalog; DB triggers compute totals and enforce state transitions/versions.
- **Idempotency**: All mutating order, payment, webhook, and offline-outbox endpoints MUST enforce `Idempotency-Key` or cryptographic deduplication.
- **Zero Secret/PII Logging**: Use redacted `pino` JSON logs. Never log Bearer tokens, session cookies, raw QR secrets, bank webhook payloads with PII, or voice audio/transcripts.
- **Multi-Industry Readiness (ADR 0009)**: Do not hardcode F&B-only assumptions where `MODULES.md` or `EXTENSIONS.md` defines configurable industry workflows/hooks.

## 3. File Size & Modularity Gate (Strict <= 300 Lines)
- **Hard Limit**: Every newly created or modified source file (`.ts`, `.tsx`, `.dart`, `.js`) MUST NOT exceed **300 lines of code** (excluding `apps/mobile/lib/generated/*` and SQL migrations).
- **Mandatory Post-Edit Check**: Immediately after creating or editing any file, verify its line count (`wc -l <file>`).
- **Auto-Refactor Rule**: If any file exceeds 300 lines, DO NOT finish the task. Immediately decompose it into cohesive single-responsibility modules (controller / service / repository / policy / sub-component / hook) until every touched file is strictly `<= 300` lines.

## 4. Documentation Reference Rule (Token Optimization)
- **English Docs Only**: Always read and reference documentation strictly inside `docs/en/` (start with `docs/INDEX.md`).
- **Ignore Vietnamese Docs**: NEVER read, search, or cite files in `docs/vn/` (reserved for human reading only; avoids duplicate context and high token cost).
