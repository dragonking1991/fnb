# Documentation (English)

English versions of the project documentation. The Vietnamese originals remain in
[`../vn/`](../vn/).

## Core documentation

| Document                                  | Scope                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| [Roadmap](ROADMAP.md)                     | Phases, sprints, acceptance criteria, Definition of Done                  |
| [Architecture](ARCHITECTURE.md)           | Monorepo structure, key flows, deployment                                 |
| [Roles](ROLES.md)                         | Roles, app surfaces, permission matrix                                    |
| [Modules](MODULES.md)                     | Module toggles, settings, adding modules, tenant text                     |
| [Business map](INSIGHTS_GRAPH.md)         | `/insights` graph: data, security, UX, demo seed, platform console design |
| [User guide](USER_GUIDE.md)               | Web and app how-to with screenshots, troubleshooting                      |
| [Security](SECURITY.md)                   | Threat model, mitigations, production checklist, review results           |
| [Database](DATABASE.md)                   | Roles, RLS, money invariants, adding tables                               |
| [UX/UI](UX.md)                            | Design system, themes, accessibility, presentation rules                  |
| [Internationalization](I18N.md)           | Locales, translation keys, tenant text overrides                          |
| [Code conventions](CONVENTIONS.md)        | TypeScript, Dart, SQL, Git conventions                                    |
| [Extensions](EXTENSIONS.md)               | Prioritized product and platform extensions                               |
| [Known limitations](KNOWN_LIMITATIONS.md) | Known limitations and residual risks to check and update                  |
| [Infrastructure](INFRASTRUCTURE.md)       | Infrastructure, accounts and devices needed to run the app                |

## Architecture decision records

- [ADR 0001 — NestJS backend](adr/0001-backend-nestjs.md)
- [ADR 0002 — Fastify adapter](adr/0002-fastify-adapter.md)
- [ADR 0003 — Kysely and SQL migrations](adr/0003-kysely-sql-migrations.md)
- [ADR 0004 — Web BFF with HttpOnly cookies](adr/0004-web-bff-cookies.md)
- [ADR 0005 — Shared contracts, Dart code generation, and i18n](adr/0005-contracts-codegen-i18n.md)
- [ADR 0006 — Server-push realtime with Socket.io](adr/0006-realtime-socketio.md)
- [ADR 0007 — Flutter stack](adr/0007-flutter-stack.md)
- [ADR 0008 — Voice ordering & kitchen read-aloud](adr/0008-voice-ordering.md)
- [ADR 0009 — Multi-industry platform: shared core + industry packs](adr/0009-multi-industry.md)

## Original product idea

The original Vietnamese product note is [`../../note.md`](../../note.md).
