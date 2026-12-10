# Documentation Quick Index (AI Context Map)

Read this index first to locate the exact doc needed instead of loading large files in full.

| File | Size | Use When... |
|---|---|---|
| `docs/CONVENTIONS.md` | 3 KB | Checking coding conventions, naming, PR/commit rules |
| `docs/ARCHITECTURE.md` | 15 KB | Checking system topology, BFF flow, ordering/kitchen, VietQR, Print Hub, Web offline sync |
| `docs/DATABASE.md` | 18 KB | Adding/modifying tables, Kysely queries, PostgreSQL 18 RLS policies, DB triggers, migrations |
| `docs/SECURITY.md` | 57 KB | Auditing auth, HttpOnly cookies, HMAC webhooks, HKDF QR tickets, payout 24h cooling-off (`H2`), redaction |
| `docs/ROLES.md` | 16 KB | Defining or checking RBAC permissions, roles, branch scoping, `AccessGuard` policies |
| `docs/MODULES.md` | 20 KB | Checking `tenant_modules`, plan gating, module dependencies, `app-config` navigation |
| `docs/EXTENSIONS.md` | 13 KB | Adding multi-industry extension points or workflow hooks |
| `docs/KNOWN_LIMITATIONS.md` | 62 KB | Checking documented constraints (`KL-*`, e.g., `KL-38`, `KL-39` offline POS limits) before changing behavior |
| `docs/UX.md` | 22 KB | Building UI flows, offline states, 130–200% mobile font scaling, responsive layouts |
| `docs/I18N.md` | 5 KB | Adding `vi`/`en` keys in `packages/i18n` or handling `tenant_texts` overrides (`config.changed`) |
| `docs/INFRASTRUCTURE.md` | 17 KB | Configuring Docker, Redis/Valkey, health checks, observability, load/smoke tests |
| `docs/adr/0001`–`0009` | ~15 KB | Understanding architectural decisions (NestJS, Fastify, Kysely, BFF cookies, Codegen, Socket.io, Flutter, Voice, Multi-industry) |
