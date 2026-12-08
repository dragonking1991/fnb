# Architecture

## 1. Overview

```mermaid
flowchart LR
  subgraph Restaurant["Restaurant (LAN)"]
    POS["POS app (tablet)<br/>print station"]
    W["Waiter app"]
    KDS["Kitchen app (KDS)"]
    PR1["Cashier printer<br/>192.168.x.x:9100"]
    PR2["Kitchen/bar printer"]
    POS -- ESC/POS TCP --> PR1 & PR2
  end
  Guest["Guest (phone)"] -- HTTPS --> OW["order-web<br/>(Next.js, QR)"]
  Owner["Owner/Manager"] -- HTTPS --> AW["admin-web<br/>(Next.js BFF)"]
  OW -- "HTTPS (one validated client IP)" --> API
  AW -- "HTTPS + Bearer (HttpOnly cookie)" --> API
  POS & W & KDS -- "HTTPS + WSS" --> API["NestJS API<br/>(Fastify)"]
  Bank["SePay / Casso"] -- "HMAC webhook" --> API
  API --> PG[("PostgreSQL 18<br/>RLS")]
  API --> RD[("Valkey/Redis<br/>rate limiting, pub/sub")]
```

- **One API** serves every client. The web apps use a **BFF**: tokens stay in Next.js
  server-side HttpOnly cookies and are never exposed to the browser.
- **Shared-schema multi-tenancy** uses Row-Level Security; every query runs in a
  transaction with tenant/branch context.
- **Realtime** uses Socket.io (websocket-only) with a Redis adapter to scale across
  multiple instances.
- **Direct LAN printing** from the POS tablet (Print Hub), as proposed in `note.md` —
  no intermediary computer is required.

## 2. Monorepo

```text
apps/
  api/          NestJS 12 + Fastify, Kysely, SQL migrations (db/migrations), migrate/seed CLI
  admin-web/    Next.js 16 — administration (BFF, CSP nonce, server actions)
  order-web/    Next.js 16 — guest QR ordering (anonymous, lightweight, mobile-first)
  mobile/       Flutter — POS / waiter / kitchen / owner (one app, selectable mode)
packages/
  contracts/    Permissions, roles, module catalog, Zod DTOs, error codes (source of truth)
  i18n/         vi/en messages, override validation, formatting
  design-tokens/ Light/dark colors, spacing, typography → CSS (Tailwind v4) + Dart
  web-kit/      Shared by both Next.js apps: i18n, CSP, security headers, client IP, API client
  eslint-config/ Lint configuration (type-checked TS, React, a11y)
tools/
  codegen/      Generate Dart from contracts/i18n/tokens (`pnpm codegen`, CI `codegen:check`)
  scripts/      setup-env (generates random development secrets)
infra/docker/   Postgres + Valkey for development (bound to 127.0.0.1)
docs/           Documentation and ADRs
```

Dependency rule: `apps/*` → `packages/*`; `packages/*` must not depend on `apps/*`;
Flutter consumes only **generated** code from `packages/*` (never hand-edit
`lib/generated`).

## 3. Main flows

### 3.1 Authenticated request

```text
Client → [Throttle (Redis, by token/IP/(table,IP))] → [AccessGuard: route must declare
policy; module enabled; permission granted; branch allowed] → Controller (Zod validation)
→ Service → Database.withTenant(tx: SET LOCAL app.tenant_id/branch_ids)
→ Postgres (RLS + triggers) → Problem Details (RFC 9457) on error
```

The principal (user, roles, branches, modules) is reloaded from the database on every
request, so permission changes, account locks, and module deactivation take effect
immediately.

### 3.2 Ordering & kitchen

1. POS/waiter sends `POST /v1/branches/:id/orders` with an `Idempotency-Key`; a guest QR
   order goes through order-web → `POST /v1/public/qr/:token/orders` (status
   `pending_confirmation`, or `open` when the shop turns on `autoConfirm`).
2. The API calculates prices from the catalog; database triggers calculate totals and
   order versions.
3. The API publishes `order.created` / `qr.order_requested` to the branch staff room; a
   confirmed order also sends `kitchen.ticket` to the kitchen room and, when the `printing`
   module is on, files a kitchen-ticket job and sends `print.job` to the print hubs. QR guests
   have **no** socket: the table page calls `POST /v1/public/qr/:token/live` every 15 s while an
   order is in progress (30 s otherwise, paused while hidden) with the **order tickets** (HMAC of
   shop + table + order, key derived with HKDF from `SECRETS_ENCRYPTION_KEY`) returned when it
   ordered; the API answers with a `menuStamp` (the page reloads the menu when it changes: sold
   out, prices, texts) and the progress of **only that browser's orders** from the last 12 hours.
4. KDS loads `GET /v1/branches/:id/kitchen/tickets` (up to 100 tickets from the last 24
   hours) and adds tickets as `kitchen.ticket` arrives (reading them aloud if enabled). The
   kitchen moves items with `PATCH /v1/branches/:id/kitchen/items` → the API publishes
   `kitchen.item_updated` to the kitchen and staff. Allowed moves are checked by the API
   **and** a DB trigger (`0008_kitchen_progress`).
5. A POS print hub claims the job and prints it per kitchen/bar station over LAN (see §3.5).

Voice ordering only adds a step **before** step 1 — the draft writes nothing to the DB:

```
Mic → speech recognised on the phone/browser (vi-VN / en-US) → text ≤ 500 characters
→ POST /v1/branches/:id/voice-drafts (staff, order.create permission)
  or POST /v1/public/qr/:token/voice-drafts (guest)
→ parser matches against the current menu → draft (dishes, quantities, notes, doubts)
→ the user reviews and edits → sends the order as in step 1
```

The API receives **text** only — never audio — and neither stores nor logs what was said.
Why this design and how noise is handled: [ADR 0008](adr/0008-voice-ordering.md).

### 3.3 VietQR payment

```mermaid
sequenceDiagram
  participant POS
  participant API
  participant Bank as SePay/Casso
  POS->>API: POST /orders/:id/payment-intents
  API-->>POS: FNB… reference, amount, VietQR string (EMVCo + CRC)
  Note over POS: Guest scans and transfers
  Bank->>API: Webhook (HMAC, timestamp)
  API->>API: Verify signature → store transaction (idempotently) → match intent
  alt eligible match
    API->>API: Record payment → trigger closes order when fully paid
    API-->>POS: realtime payment.succeeded
  else mismatch (amount, expiry, version…)
    API-->>POS: payment.review_required (manager review)
  end
```

Mismatched transfers wait in the review queue (`/payments/review` in admin web): the reviewer
picks an order to book exactly what the bank reported, or dismisses it; decisions are final.
QR codes always use the live payout account; changing it takes two steps and a 24-hour
cooling-off (see [SECURITY.md](SECURITY.md), H2).

### 3.4 Tenant customization

- **Modules**: `tenant_modules` + catalog (`packages/contracts`) determine enabled
  modules, dependencies, and plan; app-config returns navigation by surface. See
  [MODULES.md](MODULES.md).
- **Text**: `tenant_texts` stores validated per-locale overrides; changes publish
  `config.changed` so every device can reload. See [I18N.md](I18N.md).

### 3.5 Print hub

```
The API files print jobs in the same transaction: kitchen tickets on send, a receipt when
  rounds are paid, provisional bills and reprints when staff ask
→ after commit, print.job {jobId, kind, copy} goes to the branch's print-hub room
→ hub: POST /v1/branches/:b/print-jobs/:id/claim → gets the document (other hubs get 409)
→ routing: kitchen tickets split by the category's station (kitchen → kitchen, cashier;
  bar → bar, kitchen, cashier); bills and receipts → cashier printer
→ draw raster (or ASCII text) → TCP 9100 on the local network
```

- The hub is turned on per POS device (**Printers** in the app) and needs `payment.collect`.
  When on, after connecting and every 45 seconds it asks
  `GET /v1/branches/:b/print-jobs/pending` (unclaimed jobs from the last 120 minutes, at most
  50), so a realtime drop does not lose jobs.
- A hub only claims kinds it has a printer for. A failed print retries after 2 s and 5 s on the
  failed printer only; then the app shows it with a retry button. Recent prints offer retry /
  reprint.
- Receipts: each payment that finishes rounds prints one receipt for those rounds, so split
  tenders across rounds can produce several receipts.
- `printing` module settings: `paperWidthMm` (58/80), `printKitchenTicketOnSend`,
  `printReceiptOnPayment`.
- Known risk: if a claim response is lost, the job counts as claimed but is not printed; staff
  use **Print bill** or a reprint. `print_jobs` has no retention cleanup yet.

## 4. Deployment (proposed)

| Component            | Production                                                            | Notes                                                                       |
| -------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| API                  | Container (≥ 2 instances) behind a load balancer; `node dist/main.js` | `TRUST_PROXY` = LB IP ranges; health checks `/health/live`, `/health/ready` |
| Migrations           | Separate job using `pnpm db:migrate` as `fnb_owner`                   | Advisory lock + checksum; never run from the API                            |
| admin-web, order-web | Node containers (`next start`) behind CDN/WAF                         | Set `TRUSTED_PROXY_HOPS` to proxy count; separate domain per app            |
| PostgreSQL 18        | Managed (TLS, PITR, encryption at rest)                               | Roles `fnb_app`, `fnb_platform`, `fnb_owner`, `fnb_lookup`                  |
| Valkey/Redis         | Managed, TLS + ACL                                                    | Rate limiting, lockout, realtime pub/sub                                    |
| App                  | Store (iOS/Android) + MDM for restaurant tablets                      | `API_URL` over HTTPS via `--dart-define`                                    |
| Observability        | JSON logs (pino) without tokens/real URLs, metrics, tracing           | Alerting per SECURITY §3                                                    |

Environments: `dev` (local Docker Compose), `staging` (synthetic data, production-like),
`production`. Environment configuration is validated with Zod at startup
(`apps/api/src/config/config.ts`); missing or invalid values prevent startup.
