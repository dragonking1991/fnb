# Code conventions

These conventions apply to every language in the repository. Automation handles most
formatting and checks (Prettier, ESLint, `dart format`, `flutter analyze`); CI fails on
violations.

## General

- **Trust boundaries**: validate all external data (HTTP, webhooks, storage, files) with a
  schema (Zod / strict Dart parser) before use. Never trust prices, totals, permissions,
  or tenant IDs from a client.
- Never put secrets in code or logs; validate environment configuration at startup.
- Use English identifiers in code; user-visible strings must go through i18n.
- Comments explain **why**, not what the code already says.
- Formatting: Prettier (TS/JSON/MD/YAML, width 100, single quotes), `dart format` (width 100).
- Limit files to **300 lines**, including blank lines and comments. Split long files by
  responsibility; do not compress code onto one line to bypass the check.

## TypeScript (API, web, packages)

- `strict`, `noUncheckedIndexedAccess`, ESM with `.js` import suffixes; do not use `any`.
- DTOs use `z.strictObject` from `packages/contracts` (one source for API, web, and Dart).
- API errors throw `ApiError`; the filter returns **RFC 9457 Problem Details** with a
  stable `code`.
- Lint forbids `eval`, `sql.raw`, `dangerouslySetInnerHTML`, `innerHTML`, and `console`
  (except in CLI tools).
- Shared ESLint enables `max-lines` at `error`, with `max: 300` and no skipping of blank
  lines/comments, for the API, web, packages, codegen and tests covered by ESLint.
- Filenames: `kebab-case.ts`; classes: `PascalCase`; constants: `UPPER_SNAKE`; tests live
  beside code (`*.spec.ts`, `*.test.ts`), integration tests in
  `apps/api/test/*.int.test.ts`.

### NestJS

- One module per feature (`apps/api/src/modules/<feature>`): thin controllers, business
  logic in services, queries inside `db.withTenant(...)`.
- Every route must declare `@RequirePermissions` / `@Authenticated` / `@Public` (and
  `@RequireModule` where applicable). Every new public route must be added to the test
  allowlist.
- Writes involving money/orders require an `Idempotency-Key`.

### Next.js

- Server Components by default; use `'use client'` only for interactive parts.
- Call APIs **only on the server** (`apiFetch` / `publicApi`); tokens stay in HttpOnly cookies.
- Validate Server Action inputs again; never use `NEXT_PUBLIC_*` for secrets.
- Use design-token classes only (`bg-surface`, `text-fg-muted`), no hard-coded colors or
  inline `style={}` (CSP).

## Dart / Flutter

- **Feature-first** structure (`lib/features/<feature>`), shared code in `lib/core`.
- Riverpod providers live beside their consumers; widgets must not contain business logic
  or make HTTP calls directly.
- Parse JSON defensively (throw `FormatException` for invalid types); `strict-casts`,
  `strict-inference`, and `strict-raw-types` are enabled.
- Tenant-provided strings are rendered only with `Text` (no HTML/Markdown widgets).
- Never edit `lib/generated/**` by hand — run `pnpm codegen`.
- `pnpm mobile:check-lines` checks all tracked and untracked Dart files (excluding Git-ignored
  files) in `apps/mobile`, except `lib/generated/**`; CI runs this command.
  The `dart_code_metrics` configuration records the 300-line threshold, but no DCM plugin is
  installed, so `flutter analyze` does not enforce it. The script enforces the limit, counting
  blank lines/comments like ESLint.
- Existing files over 300 lines will fail lint/length checks; split them before CI can pass.
  There is no baseline or temporary exception for existing files.

## SQL

- Use a new migration for every change; `snake_case`; every tenant table has `tenant_id`
  and RLS; money uses VND `bigint`; timestamps use `timestamptz`; enforce business
  invariants with `CHECK` constraints/triggers.
- `SECURITY DEFINER` functions are allowed only through `app.publish_lookup` and must set
  `search_path = ''`.

## Git & review

- Conventional Commits: `feat(api): …`, `fix(order-web): …`, `docs: …`,
  `chore(deps): …`.
- Keep PRs small and focused; the Definition of Done checklist is in [ROADMAP.md](ROADMAP.md).
- Record architectural decisions as ADRs in `docs/adr/`.
