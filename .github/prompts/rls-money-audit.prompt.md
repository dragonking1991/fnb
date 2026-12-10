---
mode: "agent"
agent: "fnb-architect"
description: "Skill: Audit code changes against SECURITY.md, DATABASE.md, and KNOWN_LIMITATIONS.md."
---
Audit the current git diff or selected files against `docs/SECURITY.md`, `docs/DATABASE.md`, and `docs/KNOWN_LIMITATIONS.md`. Check specifically for:
- Missing `Database.withTenant` or RLS bypass risks.
- Client-trusted prices/totals or missing `Idempotency-Key` on mutations.
- Missing `AccessGuard` module/permission/branch checks.
- Token leakage to browser JS in `admin-web` or `order-web`.
- Hand-edited files in `apps/mobile/lib/generated` or drift from `packages/contracts`.
- Sensitive data (tokens, secrets, PII, voice text) written to logs.
- Source files exceeding 300 lines.
Report findings by severity (Critical / High / Medium) with exact file & line fixes.
