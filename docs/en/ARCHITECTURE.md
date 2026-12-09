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
- A claim holds for 2 minutes: after printing, the hub confirms with
  `POST …/print-jobs/:id/printed`; unconfirmed jobs return to the queue, at most 3 claims
  (migration 0029). An hourly job deletes jobs older than 90 days tenant by tenant under RLS; the
  database refuses to delete younger ones.

### 3.6 Web selling & offline sync

For shops with no POS device or app: `/pos` (floor, ordering, bill, payment, shift) and
`/kitchen` (kitchen screen) run in the admin web.

- The browser calls Next.js server actions; they relay to the API with the httpOnly session (BFF),
  so permissions and RLS are checked exactly as for the app. The browser holds no token.
- The outbox lives in `localStorage` per user (`fnb.pos.v1.outbox.<userId>`), at most 200
  actions, each with a fixed Idempotency-Key. It sends every 15 seconds in order; network/server errors, rate limits, a key still in progress or an expired session keep the entry and block later ones, other errors mark it **refused** so the user can read
  the reason and discard it.
- Queued: ordering, kitchen status, shift open/close, cash vouchers. Always online: payments,
  void, discount, move/merge/split, QR confirmation.
- Cached floor/bill/kitchen copies are viewable offline with their saved time. Floor and bill
  refresh every 10 seconds, kitchen every 5. Sign-out clears the cache; the queue stays with its
  owner.
- Printing: 72 mm slips through `window.print` (CSS class `.fnb-print`); LAN printing still uses
  the print hub in §3.5. Limits: KL-38, KL-39.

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

## 5. Operations acceptance runbook (Sprint 4.5)

These steps have **no staging/production execution evidence yet**. Configuration or
tool unit tests are not infrastructure acceptance.

1. Choose provider, data region, staging domains and an operator. Use synthetic data
   and a separate secret manager; never expose production secrets to local development
   or PR CI.
2. Enable managed PostgreSQL TLS, encryption at rest and PITR. Agree retention/RPO/RTO
   before deployment. Restore into a **new database**, never over the live database;
   verify tenant/RLS isolation, order balances, shift counts and migration checksums.
   Record actual recovery time and reconciliation evidence; remove rehearsal databases
   under the retention policy.
3. Collect redacted JSON logs; monitor readiness, HTTP 5xx/429, request p95, DB pools,
   Valkey/socket connections, payment confirmation latency and printing failures.
   Start with alerts for sustained readiness failure, HTTP 5xx > 1%/5 minutes and
   p95 > 1 second/5 minutes; calibrate under staging load and distinguish protective
   429s from server errors. Test delivery to the on-call operator.
4. Configure environment-specific rate limits/proxies using `apps/api/.env.example`;
   do not disable rate limiting for load tests. Run `pnpm test:int` first to check
   money invariants, RLS and idempotency.
5. App-config smoke: prepare **50 synthetic tenants × 10 distinct device sessions**
   with valid tokens. Keep a `0600` JSON file outside the repository containing an
   array of `{ tenantId, token, surface }`. Never commit/upload/log it; revoke the
   sessions and remove the fixture afterward.

   ```sh
   FNB_LOAD_ENV=staging \
   FNB_LOAD_URL=https://staging-api.example.com \
   FNB_LOAD_CONFIRM_HOST=staging-api.example.com \
   FNB_LOAD_FIXTURES=/absolute/private/devices.json \
   pnpm test:load:smoke
   ```

   The tool runs for 60 seconds with at most 20 in-flight requests, no redirects and
   a 10-second request timeout. It only reads app-config, checks returned tenant IDs,
   requires all 500 sessions to be visited, error rate ≤ 1% and p95 ≤ 1 second, and
   exits nonzero on failure. It does not create accounts or relax rate limits.
   This is **not** an ordering/payment/500-websocket load test.

6. Before launch, run staging scenarios with 500 sockets, ordering/kitchen/payments,
   network loss and reconnection. Measure sync p95 < 1 second, bank confirmation
   < 5 seconds, no duplicate sends/collections and reconciled cash before/after.
   Retain machine configuration, request/error counts, p95 and alert/PITR evidence;
   two pilot restaurants must still complete the two-week trial.

## 6. Internal release (Sprint 4.6)

- Demo data: follow README to run `pnpm db:migrate` then `pnpm db:seed` in a dedicated
  demo environment, never in an active production database.
- Android: confirm application ID/Play Console ownership and increment the version
  for each upload. Inject `FNB_ANDROID_KEYSTORE` (absolute path),
  `FNB_ANDROID_STORE_PASSWORD`, `FNB_ANDROID_KEY_ALIAS`, `FNB_ANDROID_KEY_PASSWORD`
  from the secret manager into a dedicated job, not password command-line arguments.
  Keep the keystore outside the repository.
- Set `FNB_PUBLIC_API_URL` to the staging HTTPS origin and `FLUTTER_BIN` when needed,
  then run `pnpm mobile:internal:android`. It builds an AAB with
  `fnbInternalRelease=true`; missing signing stops the build rather than using a
  debug key. Performance CI APKs retain their existing debug signing and are **not
  distribution builds**.
- Verify AAB signature, package ID and version; upload to **Internal testing** with
  a restricted tester group and test upgrades. Never expose AABs/signing keys/tokens
  in public logs.
- iOS needs Xcode/CocoaPods, a bundle ID/team, secret-managed certificates/profiles
  and App Store Connect access. Build a signed IPA with Flutter/Xcode and upload to
  internal TestFlight. No account configuration or build/upload is verified here.
- On physical Android/iOS devices, test login/enrollment, permissions/module-off,
  offline/retries, non-duplicate orders/payments, camera/TTS/printing, 130–200% text,
  startup and scrolling. Mark release complete only after testers install from the
  internal store and results are recorded.
