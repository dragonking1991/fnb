# Valuable extensions to consider

Priorities: **P1** recommended after the MVP · **P2** differentiators/plan upgrades ·
**P3** once the product scales. Effort: S (≤ 1 week) · M (2–3 weeks) · L (> 1 month).
Each item should be a module in the catalog so restaurants can enable/disable it and
include it in a subscription plan (see [MODULES.md](MODULES.md)).

## 1. Restaurant operations

| Priority | Extension                                                                                                              | Value                                                            | Effort | Technical/security notes                                                                                                                                                                |
| -------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1       | **Device pairing + kiosk mode** (6-digit pairing code, per-device key, remote revocation, MDM/kiosk for tablets)       | Prevents stolen-account use; manages lost devices                | M      | `devices` table exists; bind `deviceId` to sessions; Play Integrity / App Attest                                                                                                        |
| P1       | **Offline-first** (local DB, signed event queue, reconciliation)                                                       | No lost orders during outages                                    | L      | `device_events` (seq, append-only) exists; sign with per-device Ed25519 key                                                                                                             |
| P1       | **Vietnamese receipt printing (raster)**, Bluetooth/USB printers, Sunmi/iMin SDKs                                      | Better receipts; supports popular POS Android devices in Vietnam | M      | Keep control-byte filtering; use MethodChannel for vendor SDKs                                                                                                                          |
| P2       | **Backup print station** (two tablets, automatic failover)                                                             | Avoids peak-hour interruptions                                   | M      | Elect a leader via realtime presence; idempotent print jobs                                                                                                                             |
| P2       | **Reservations & waitlist**, Zalo/SMS notifications                                                                    | Increase table utilization                                       | M      | Encrypt/hash phone numbers; rate-limit messaging to prevent spam                                                                                                                        |
| P2       | Time tracking and tip sharing                                                                                          | Reduce manual work                                               | M      | Prevent buddy punching: bind to restaurant device and network location                                                                                                                  |
| P1       | **"Open settings" button** when the mic permission is blocked; **keep the voice draft** when the app is closed/offline | No need to speak again; no lost dictated items                   | S      | Draft stored locally, expires with the shift; the existing `Idempotency-Key` makes resending safe from duplicates                                                                       |
| P2       | **Shop-specific names for voice** ("nâu đá" = "cà phê sữa đá", the shop's own short names)                             | Better dish recognition in busy, noisy shops                     | S      | `products.voice_aliases` column with count/length caps; the parser already has a shared synonym table ("cafe" = "cà phê"); feed into phrase biasing where platforms support it          |
| P2       | **Cloud speech recognition** (higher plans) for low-end phones and very noisy shops                                    | More accurate, independent of the guest's phone                  | M      | Audio leaves the device → explicit consent, no retention, data-region choice (Decree 13/2023); per-minute cost, per-shop limits                                                         |
| P3       | **Kitchen chooses the reading voice/language**, per-shop "late" thresholds (default 10′/20′)                           | Fits each kitchen                                                | S      | Add `kitchen` module settings with min/max bounds; voice stored per device                                                                                                              |
| P3       | KDS bump bar, kitchen station routing, prep-time analytics                                                             | Faster kitchen operations                                        | S      | Build on the existing `kitchen.ticket` / `kitchen.item_updated` and `PATCH …/kitchen/items`; analytics needs status-change times stored (not stored yet)                                |
| P1       | **Item images** for the QR menu and the order screen                                                                   | Faster choices, bigger orders                                    | M      | Upload through short-lived signed URLs into a private bucket; the server re-encodes images (strips EXIF, refuses SVG/HTML), caps file size and dimensions; served through a caching CDN |
| P2       | **Daily back-on-sale reset** at each branch's opening time                                                             | No forgotten sold-out items from the day before                  | S      | Job per `branches.timezone`, idempotent; audited as the system; shops switch it on in the `menu` module settings                                                                        |
| P2       | **Bilingual item names** (vi/en) for tourists                                                                          | Foreign guests can order on their own                            | M      | Per-locale name table validated like `tenant_texts` (no HTML, length caps); missing translation ⇒ the original name                                                                     |
| P2       | **Speaking options too** ("two milk teas size L less ice")                                                             | More complete voice ordering                                     | S      | The parser matches option names within the item's groups; an unclear required group ⇒ a **Check this** line                                                                             |
| P3       | **Live QR menu** when items sell out or prices change                                                                  | Guests do not pick something that just ran out                   | S      | A public per-table realtime room that only emits `menu.changed` (no data); connection limits per IP                                                                                     |

## 2. Revenue & customers

| Priority | Extension                                                                      | Value                           | Effort | Notes                                                                                       |
| -------- | ------------------------------------------------------------------------------ | ------------------------------- | ------ | ------------------------------------------------------------------------------------------- |
| P1       | **VietQR payment at the table** on the QR page, with a customer-facing display | Shorter checkout time           | S      | Reuse payment intents; protect `payments.*` text from modification                          |
| P2       | **Loyalty & vouchers**                                                         | Retain customers; upgrade plans | M      | Do not store raw phone numbers (hash + tenant-specific salt); limit and audit voucher abuse |
| P2       | **GrabFood/ShopeeFood/BeFood integrations** (menu sync, order intake)          | Consolidate orders              | L      | Partner webhooks: HMAC + IP allowlist like SePay/Casso                                      |
| P2       | Pricing rules: combos, happy hours, channel-specific prices                    | Increase revenue                | M      | Calculate on server/DB; clients never submit prices                                         |
| P3       | Online pre-orders/takeaway (reuse order-web)                                   | Add a sales channel             | M      | Rate limits + phone/OTP verification                                                        |

## 3. Administration & data

| Priority | Extension                                                                | Value                       | Effort | Notes                                                                    |
| -------- | ------------------------------------------------------------------------ | --------------------------- | ------ | ------------------------------------------------------------------------ |
| P1       | **Self-service subscription billing** (trials, plan upgrades/downgrades) | Automate SaaS revenue       | M      | Change `tenants.plan` only through `fnb_platform` (API cannot UPDATE it) |
| P2       | Advanced multi-branch reporting (basket size, peak hours, comparisons)   | Better decisions for chains | M      | Read replica/OLAP; safe CSV export                                       |
| P2       | Accounting exports (MISA, Fast), bulk e-invoicing                        | Reduce accounting work      | M      | Host allowlist adapters, timeouts, safe XML parser                       |
| P3       | Partner API + signed outbound HMAC webhooks                              | Build an ecosystem          | L      | Scoped API keys, rotation, per-key rate limits                           |

## 4. Technical platform

| Priority | Extension                                                                    | Value                           | Effort     | Notes                                                                           |
| -------- | ---------------------------------------------------------------------------- | ------------------------------- | ---------- | ------------------------------------------------------------------------------- |
| P1       | **E2E tests** (Playwright for web, Flutter `integration_test`) in CI         | Catch critical-flow regressions | M          | Headless; dedicated seeded data                                                 |
| P1       | **Observability**: OpenTelemetry, Sentry (PII filtering), SLOs + alerts      | Detect incidents early          | M          | Never log tokens or URLs containing QR tokens (route patterns are already used) |
| P2       | Shared UI package for both Next.js apps (`@fnb/ui`) + Storybook/visual tests | Consistent UX                   | M          | Tailwind v4 `@source` for the package                                           |
| P2       | Generate OpenAPI from Zod contracts → typed clients and contract tests       | Easier integrations             | S          |                                                                                 |
| P2       | Cache principals in Redis (invalidate by `config_version`)                   | Reduce DB load per request      | S          | Preserve immediate account-lock revocation                                      |
| P3       | Per-tenant feature flags (beta plans), gradual rollout                       | Safer launches                  | S          | Extend the module catalog                                                       |
| P3       | Additional languages (ko, zh, ja for tourist areas)                          | Expand market reach             | S/language | See [I18N.md](I18N.md)                                                          |

## 5. Security & compliance

| Priority | Extension                                                                       | Notes                                                       |
| -------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| P1       | **MFA (TOTP/passkey)** for owners/managers; re-authenticate sensitive actions   | Step-up auth for payout accounts, roles, and report exports |
| P1       | **Payout-account change: two-step verification + 24-hour delay + notification** | Prevent payout-account takeover (H2)                        |
| P2       | Anomaly detection: voids/discounts/cash discrepancies by employee               | Alert the owner                                             |
| P2       | Certificate pinning, App Attest/Play Integrity                                  | Once the API domain is fixed                                |
| P2       | Data export/deletion on request, retention policy                               | Comply with Vietnam's personal data protection regulations  |
| P3       | Store audit data in WORM storage; sign hash chains                              | Non-repudiation                                             |
