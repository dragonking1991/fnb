# ADR 0005 — Shared contracts, Dart code generation, custom i18n

- Status: Accepted · Date: 2026-11-26

## Context

Permissions, module catalog, messages, and colors must match across the API, two web apps,
and Flutter app. Tenants can override text (requiring strict validation), and web/app
share message catalogs.

## Decision

- `packages/contracts`, `packages/i18n`, and `packages/design-tokens` are the sources of
  truth; `tools/codegen` generates Dart, and CI `codegen:check` prevents drift.
- Use custom i18n (nested JSON + `{placeholder}` + `one/other`) instead of next-intl/ARB:
  one format for web and Dart, consistent override validation everywhere, and no ICU
  runtime dependency.

## Consequences

Advanced ICU formats (gender, select) are not supported yet; add them when needed.
