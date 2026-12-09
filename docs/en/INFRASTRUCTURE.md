# Infrastructure needed to run the app

The infrastructure, accounts and devices needed to run FnB Cloud on a dev machine, in
staging, in production and in the shop. Acceptance status lives in
[ROADMAP.md](ROADMAP.md) (Sprint 4.5–4.6) and [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)
(KL-25, KL-26). Detailed runbooks are in [ARCHITECTURE.md](ARCHITECTURE.md) §4–§6.

Legend: ✅ in the repo · ⬜ must be provided or decided · 🔒 secret, keep only in a secret
manager.

## 1. Running components

| Component      | Technology                                  | Role                                                                                 | Dev port |
| -------------- | ------------------------------------------- | ------------------------------------------------------------------------------------ | -------- |
| `apps/api`     | Node 24 · NestJS/Fastify · Socket.io        | REST `/v1`, realtime (WebSocket only), webhooks                                      | 4000     |
| Migrate job    | `pnpm db:migrate` with the `fnb_owner` role | Runs checksummed SQL migrations before each API release                              | —        |
| `admin-web`    | Next.js 16 (`next start`), cookie BFF       | Back office; counter sales `/pos`, kitchen display `/kitchen`; prints table QR codes | 3000     |
| `order-web`    | Next.js 16 (`next start`)                   | Guests ordering by table QR                                                          | 3001     |
| PostgreSQL 18  | RLS, 4 roles (see §3.2)                     | Primary data, money invariants, audit                                                | 55432    |
| Valkey 8       | Redis-compatible, password/ACL              | Rate limits, login lockout, Socket.io pub/sub                                        | 56379    |
| Flutter app    | Android/iOS (POS, waiter, kitchen, owner)   | Ordering, kitchen, LAN printing, voice, QR scanning                                  | —        |
| Printers       | ESC/POS over LAN (TCP 9100)                 | Kitchen/receipt printing through one POS acting as Print Hub                         | —        |
| Printers (web) | The browser print dialog                    | USB/network/office printers installed on the web computer                            | —        |

## 2. Dev machine ✅

- Node 24 (`.nvmrc`), pnpm 12, Docker (Postgres + Valkey through
  `infra/docker/docker-compose.yml`, bound to `127.0.0.1` only).
- Flutter 3.50 for the app. Native builds also need the Android SDK (AAB/APK) and Xcode +
  CocoaPods (iOS). Without the SDKs, `flutter analyze` and `flutter test` still work.
- Steps: [README](../../README.md#chạy-nhanh-máy-dev). `pnpm setup:env` writes random dev
  secrets to `infra/docker/.env` and `apps/*/.env*` (never committed).

## 3. Staging and production ⬜

Staging must match production (TLS, proxies, rate limits) but hold only fake data. No
environment has been provided yet (KL-25).

### 3.1 Compute and network

| Item              | Requirement                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| Container runtime | Node 24 images for API, admin-web, order-web; API ≥ 2 instances                                         |
| Load balancer     | HTTPS, WebSocket upgrade, idle timeout ≥ 60 s. No sticky sessions needed (clients use WebSocket only)   |
| Health checks     | `GET /health/live` (alive) and `GET /health/ready` (DB + Valkey ready)                                  |
| Domains + TLS     | 3 domains: API, admin, order. **The order domain is printed on table QR codes**, so it must stay stable |
| CDN/WAF           | In front of admin-web and order-web; set the real proxy count (`TRUSTED_PROXY_HOPS`)                    |
| Private network   | DB and Valkey accept connections only from the API/job private network, never from the Internet         |
| Egress            | The API must reach MoMo (HTTPS). SePay/Casso/MoMo webhooks reach the API from the Internet              |

Starting estimate for a pilot of 50 shops × 10 devices (verify with real load, KL-25):
API 2 × (1 vCPU, 1–2 GB RAM); PostgreSQL 2 vCPU, 4 GB RAM, 50 GB SSD; Valkey 1 GB. Total
connections `DATABASE_POOL_MAX × instances` (default 20) must stay below the DB
`max_connections`.

### 3.2 PostgreSQL 18 (managed)

- TLS required, at-rest encryption, PITR. The product owner must decide retention and
  RPO/RTO.
- Create 4 roles as in `infra/docker/postgres/init/01-roles.sh`, all
  `NOSUPERUSER NOBYPASSRLS`:

  | Role           | Login | Used by                                             |
  | -------------- | ----- | --------------------------------------------------- |
  | `fnb_owner`    | Yes   | Migrate job only (`MIGRATION_DATABASE_URL`)         |
  | `fnb_app`      | Yes   | Running API (`DATABASE_URL`), always subject to RLS |
  | `fnb_platform` | Yes   | Seed/provisioning (`PLATFORM_DATABASE_URL`)         |
  | `fnb_lookup`   | No    | Owner of the narrow `SECURITY DEFINER` lookups      |

- Rehearse restores into a new DB, never over the live one; reconcile money and RLS
  (ARCHITECTURE §5).

### 3.3 Valkey/Redis (managed)

TLS (`rediss://`, required in production), password/ACL, private network only. Used for
rate limits, login lockout and the Socket.io adapter shared by API instances.

### 3.4 Secrets and environment variables

Keep every 🔒 value in a secret manager, separate per environment, never in images or the
repo. The API validates its configuration with zod at startup
(`apps/api/src/config/config.ts`) and refuses to start when anything is missing or invalid.

| App       | Variables                                                                                        | Notes                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| API       | `DATABASE_URL` 🔒, `MIGRATION_DATABASE_URL` 🔒 (migrate job only), `PLATFORM_DATABASE_URL` 🔒    | Each URL uses its role from §3.2                                                               |
| API       | `REDIS_URL` 🔒                                                                                   | `rediss://` in production                                                                      |
| API       | `JWT_ACCESS_SECRET` 🔒, `WEB_BFF_LOGIN_SECRET` 🔒                                                | ≥ 32 random bytes, base64url. Rotation forces sign-in again                                    |
| API       | `SECRETS_ENCRYPTION_KEY` 🔒                                                                      | Exactly 32 bytes base64; encrypts webhook/MoMo keys. **Losing it loses stored keys**           |
| API       | `CORS_ORIGINS`, `TRUST_PROXY`                                                                    | Exact https origins; load balancer IP ranges                                                   |
| API       | `PUBLIC_API_URL`, `MOMO_REDIRECT_URL`, `MOMO_ALLOW_SANDBOX`                                      | MoMo stays off while `PUBLIC_API_URL` is unset                                                 |
| API       | `MESSAGING_PROVIDER` (`disabled`\|`log`\|`twilio`), `MESSAGING_POLL_SECONDS` (5–600, default 30) | Keep production disabled until the provider/sender passes acceptance (KL-29).                  |
| API       | `WEBHOOK_IP_ALLOWLIST` (optional), `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT`                 |                                                                                                |
| admin-web | `API_URL`, `WEB_BFF_LOGIN_SECRET` 🔒, `APP_ORIGIN`, `ORDER_WEB_ORIGIN`, `TRUSTED_PROXY_HOPS`     | The https `ORDER_WEB_ORIGIN` prefixes every printed table QR and the `/b/<token>` booking link |
| order-web | `API_URL`, `APP_ORIGIN`, `TRUSTED_PROXY_HOPS`                                                    |                                                                                                |
| App       | `--dart-define=API_URL=https://…`                                                                | Origin only, no path or credentials                                                            |

### 3.5 Observability and alerts

- Collect JSON logs (pino) from the API and web apps; never log tokens, passwords or real
  QR URLs.
- Starting metrics and alerts: readiness failures, 5xx rate, 429s, p95 latency, DB pool,
  Valkey, socket count, payment/printing failures (ARCHITECTURE §5).
- Alert channel (email/chat/on-call) ⬜ to be chosen.

## 4. External services

| Service                        | Status         | What to prepare                                                                                                                       |
| ------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| VietQR + SePay/Casso           | ✅ code        | The shop's bank account and a SePay or Casso account; point the webhook to `https://<api>/v1/webhooks/<provider>/<endpointId>`        |
| MoMo                           | ✅ code        | A MoMo Business contract per shop (partner code, access key, secret key entered in admin); https `PUBLIC_API_URL` for IPN             |
| E-invoicing                    | ⬜             | Schema only; choose a provider (VNPT, Viettel, MISA…) and get an account                                                              |
| Zalo ZNS / SMS / email / push  | 🟡 SMS adapter | Optional Twilio SMS code with mocked tests; real account/sender/delivery acceptance required. ZNS/email/push adapters remain (KL-29). |
| Speech recognition, read-aloud | ✅ code        | Uses the OS services (Google/Apple). Devices need the Vietnamese language pack and usually Internet                                   |

### 4.1 SMS and industry-pack prerequisites

- Twilio is opt-in: set `MESSAGING_PROVIDER=twilio` with secret-managed
  `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_NUMBER`. Startup rejects
  incomplete/invalid credentials. Register a permitted sender and verify Vietnam
  delivery, billing and consent requirements with the provider.
- Allow API HTTPS egress to `api.twilio.com:443`. The adapter denies redirects and
  times out after 10 seconds. No real SMS was sent during validation.
  Provider acceptance is not delivery confirmation; uncertain retries may duplicate
  because Twilio does not deduplicate the outbox ID. No delivery callback exists.
- Apply migrations **0023–0026** with the migration role before deploying these views.
  Integration validation uses an isolated test database; it does not migrate regular
  dev/staging/production data.
- `SECRETS_ENCRYPTION_KEY` also encrypts clinical notes and quote capabilities.
  Keep a recoverable secret-manager backup and test restoration with encrypted notes.
  **Do not replace this key blindly:** existing notes/credentials become unreadable
  and quote links invalid. A re-encryption/key-rotation job is not implemented.
- Clinical production requires a **dedicated security/privacy/legal review**, explicit
  consent evidence, restricted clinical roles, retention/erasure decisions and
  Android/iOS privacy acceptance. This is an operator release gate, not a runtime
  feature flag. Code-ready clinic preset availability does not satisfy it.
- Use the stable HTTPS order-web domain for `/q/<token>` links. A quote acceptance
  link is a bearer capability, not identity verification or a payment receipt.
  Installments need configured bank/webhook accounts for verified transfers;
  installment-specific VietQR/MoMo intents remain unimplemented.

## 5. App release ⬜ (KL-26)

- Google Play Console and Apple Developer Program (with App Store Connect) accounts.
- Decide the application ID / bundle ID and domain ownership.
- Android upload key and iOS certificates/provisioning profiles, stored in a secret
  manager. The internal Android command `pnpm mobile:internal:android` reads
  `FNB_ANDROID_KEYSTORE`, `FNB_ANDROID_STORE_PASSWORD` 🔒, `FNB_ANDROID_KEY_ALIAS`,
  `FNB_ANDROID_KEY_PASSWORD` 🔒 and `FNB_PUBLIC_API_URL`.
- A build machine with the Android SDK; a macOS machine with Xcode and CocoaPods for iOS.
- Optional: MDM to manage shop tablets.

## 6. In the shop

| Item          | Requirement                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------- |
| Internet      | A stable main line plus a backup (4G) for payments and sync                                  |
| Wi-Fi/LAN     | App and printers on the same network; keep guest Wi-Fi separate from shop devices            |
| Printers      | ESC/POS thermal printers with LAN, static IP (or DHCP reservation), TCP 9100 open in the LAN |
| Print station | One POS device with Print Hub on, app open and on power                                      |
| Devices       | Android tablets/phones or iPads with a camera (QR scanning) and microphone (voice ordering)  |
| Table QR      | Print from admin-web once the order domain is final                                          |

### 6.1 Choosing a device setup

Each setup below runs the full sales flow; a shop can start on the web and add the app later
without moving data (same accounts, same API).

| Setup                                | Devices needed                                                                                                   | Works                                                                                                                       | Missing / notes                                                                                                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Web only** (no POS, no app yet) | One computer/laptop/tablet with a recent Chrome, Edge or Safari; optional second one in the kitchen; USB printer | Ordering, kitchen, QR confirmation, move/merge/split, cash/VietQR payment, shifts, cash vouchers, kitchen display, printing | Prints through the browser print dialog (no silent printing, no per-station ticket routing); no QR scanning or voice; offline only while the page is open (KL-39) |
| **B. Web + app**                     | As A, plus phones/tablets with the app for waiters or the kitchen                                                | As A; waiters order at the table in the app, scan QR to open tables, voice                                                  | App distributed internally (KL-26)                                                                                                                                |
| **C. Full**                          | A POS device running the app with Print Hub on, ESC/POS LAN printers, kitchen tablet                             | Automatic kitchen/receipt printing by station, plus everything in B                                                         | LAN printers need a static IP; the Print Hub device keeps the app open                                                                                            |

Common requirements for setup A:

- Browser: a recent Chrome/Edge (Windows, macOS, ChromeOS, Android tablet) or Safari (iPad, macOS),
  landscape from 1024 px wide; allow site data (no private/incognito mode).
- One account per person; on a shared computer, **Sign out** when switching people (unsent actions are
  kept per account and only sent when that person signs in again — send everything before switching).
- Printer: an 80 mm USB thermal printer (or a network printer) with its driver installed on the
  computer; the first time, pick the printer, paper size and turn off margins/headers in the print
  dialog.
- Network: ordinary Wi-Fi/4G is enough; payments, voids/discounts, move/merge/split and QR
  confirmation need the connection at that moment. During short outages ordering, kitchen, shifts
  and cash vouchers keep working and sync on their own (see
  [USER_GUIDE.md §4](USER_GUIDE.md#counter-sales-on-the-web-no-pos-device-or-app-needed)).

## 7. CI/CD

- GitHub Actions (`.github/workflows/ci.yml`) already runs lint, typecheck, tests, codegen,
  integration tests and a debug APK build for performance checks ✅.
- Still needed ⬜: an image registry, a staging → production deploy pipeline, a migrate step
  before switching API versions, and app release secrets in GitHub Environments with
  required reviewers.

## 8. Open decisions ⬜

1. Cloud provider and region (prefer hosting data in Vietnam if legal requirements demand it).
2. API/admin/order domains.
3. RPO/RTO and backup retention.
4. Operators, staging/production access and the alert channel.
5. Application ID / bundle ID and store accounts.
6. E-invoicing provider and messaging channels.
