# Guide for AI agents and new contributors

Read this first, then the documents it points to. Vietnamese docs in `docs/vn` are the
originals; `docs/en` mirrors them with the same file names — **update both together**.

## Where the design lives

| Topic                                   | Document                                                     |
| --------------------------------------- | ------------------------------------------------------------ |
| Original product idea                   | [note.md](note.md)                                           |
| Plan, milestones, acceptance            | [docs/vn/ROADMAP.md](docs/vn/ROADMAP.md)                     |
| Architecture, flows, deployment         | [docs/vn/ARCHITECTURE.md](docs/vn/ARCHITECTURE.md)           |
| Modules, presets, customization         | [docs/vn/MODULES.md](docs/vn/MODULES.md)                     |
| Roles × permissions                     | [docs/vn/ROLES.md](docs/vn/ROLES.md)                         |
| Business map `/insights` (graph report) | [docs/vn/INSIGHTS_GRAPH.md](docs/vn/INSIGHTS_GRAPH.md)       |
| User guide with screenshots             | [docs/vn/USER_GUIDE.md](docs/vn/USER_GUIDE.md)               |
| Security, database, UX, i18n            | `docs/vn/{SECURITY,DATABASE,UX,I18N}.md`                     |
| Known limitations (keep current)        | [docs/vn/KNOWN_LIMITATIONS.md](docs/vn/KNOWN_LIMITATIONS.md) |
| Infrastructure to run the app           | [docs/vn/INFRASTRUCTURE.md](docs/vn/INFRASTRUCTURE.md)       |
| Decisions                               | [docs/vn/adr/](docs/vn/adr)                                  |

## Rules that keep the system safe

- Every access rule is enforced in the API and PostgreSQL RLS; UI hiding is never access
  control. New data must never widen what a role can already see.
- Money, clinical and messaging invariants live in the database (see DATABASE.md); keep them.
- New permissions need: `packages/contracts/src/permissions.ts`, default roles, a migration that
  grants existing tenants, vi/en labels, and `docs/*/ROLES.md`.
- When you add or change a module, metric, status or node kind, update
  `docs/{vn,en}/INSIGHTS_GRAPH.md` (tables + change log) so the business map stays accurate.
- When you find or resolve a limitation, update `docs/{vn,en}/KNOWN_LIMITATIONS.md` (never
  renumber IDs). Be honest about what is code-ready vs. accepted in real infrastructure.
- UI: vi/en text through i18n keys, light/dark tokens, Lucide icons, status = icon + text.

## Commands

```bash
pnpm format:check
pnpm turbo run build --output-logs=errors-only
pnpm turbo run lint typecheck test codegen:check --output-logs=errors-only
pnpm test:int                 # needs `pnpm infra:up`; uses a throwaway database
cd apps/mobile && flutter analyze && flutter test
cd apps/mobile && dart format --output=none --set-exit-if-changed lib/app lib/core lib/features lib/main.dart test
```

Never run `dart format .` in `apps/mobile` (generated files are checked byte-for-byte). Run the
build before the turbo checks to avoid a Next.js generated-types race.

Demo data for local testing: `SEED_PASSWORD='…' pnpm db:seed:demo` (five businesses, one per
industry; development only).
