---
mode: "agent"
agent: "fnb-architect"
description: "Skill: Scaffold & implement a full-stack feature slice (Contract -> DB RLS -> API -> Web/Mobile, <=300 lines/file)."
---
Implement the requested feature following strict bottom-up order:
1. Check `docs/INDEX.md`, `docs/MODULES.md`, `docs/ROLES.md`, and `docs/KNOWN_LIMITATIONS.md` for existing module flags, permissions, or `KL-*` constraints.
2. Define/update Zod DTOs, permissions, module dependencies, and error codes in `packages/contracts`, plus `vi`/`en` keys in `packages/i18n`.
3. Run `pnpm codegen` if `contracts`, `i18n`, or `design-tokens` changed.
4. Add SQL migration in `apps/api/db/migrations` (with RLS policies & triggers if financial/stateful) and update `docs/DATABASE.md` if schema changed.
5. Implement NestJS service inside `Database.withTenant(tx)` with `AccessGuard` and `Idempotency-Key`.
6. Implement BFF Server Actions (`admin-web`), QR polling (`order-web`), or Flutter UI (`apps/mobile`) using generated contracts.
7. Run `wc -l` on every created/modified file; refactor any file > 300 lines before finishing.
