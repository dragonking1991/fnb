# Security

> Report vulnerabilities privately to the development team (the project's security
> email); do **not** open a public issue. We respond within 72 hours.

Principle: **defense in depth**. Enforce each important invariant at the lowest possible
layer (DB constraints/RLS → API guards → client checks for usability only) and cover it
with CI tests.

## 1. Threat model & mitigations

| #   | Severity | Threat                                                                                                                                                   | Implemented mitigation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Location                                                                                                                                                                      |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | 🔴       | Cross-tenant/branch data exposure                                                                                                                        | Every tenant table uses `ENABLE` + `FORCE` RLS; runtime role `fnb_app` has `NOBYPASSRLS` and owns no tables; transaction-scoped `set_config(…, true)` context; composite `(tenant_id, id)` FKs; `RESTRICTIVE` branch policy; allowlisted `SECURITY DEFINER` functions with `search_path=''`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `db/migrations/0001`, `infra/database/database.ts`, `test/database.int.test.ts`                                                                                               |
| C2  | 🔴       | Forged/mismatched bank webhook closes an order                                                                                                           | Official HMAC formats (SePay SHA-256 + timestamp ±300 s; Casso V2 SHA-512 canonical JSON); per-endpoint AES-256-GCM secret (AAD binds tenant + endpoint); idempotency by `(tenant, provider, txn_id)`; strict match (inbound direction, account, reference, expiry, order version, amount); mismatches require review                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `modules/payments/*`                                                                                                                                                          |
| C3  | 🔴       | Realtime-room takeover / forged events                                                                                                                   | Websocket-only; server assigns rooms from token + surface + permissions; no client event handlers; limit 60 packets/minute and 16 KB/packet; disconnect on token expiry; validate Origin                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `modules/realtime/*`                                                                                                                                                          |
| C4  | 🔴       | Forged offline-sync data                                                                                                                                 | `device_events` is append-only with unique `(device, seq)`; **event signing with device keys is Phase 2**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `db/migrations/0004`                                                                                                                                                          |
| H1  | 🟠       | Internal cash fraud                                                                                                                                      | DB triggers calculate money (client cannot submit price/total); CHECK blocks overpayment; closed shifts locked; blind cash count; refunds/vouchers/voids/discounts require a different approver (DB CHECK) who types their password on the device, with an append-only discount ledger; reprints are always numbered "REPRINT #n" and audited; append-only audit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `db/migrations/0003`, `0013`                                                                                                                                                  |
| H2  | 🟠       | Payout-account substitution / transfer fraud                                                                                                             | Only owner has `payout_account.manage`; server generates QR from saved account; `payments.*`, `auth.*`, `errors.*`, `vietqr.*`, `paymentReview.*`, `payoutAccounts.*` text is locked; guest text (`qr.*`, `common.*`) is owner-only and rejects account/phone numbers and payment terms (validated by API on write/read and by app); audit stores old → new; payout changes take 2 steps: request (password re-entry) → approval on another POS/owner device enrolled before the request → 24-hour cooling-off, decided by a DB trigger; mismatched transfers go to a review queue and never close orders automatically                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `packages/i18n`, `app-config/*`, `payments/*`, `db/migrations/0014`                                                                                                           |
| H3  | 🟠       | QR-order abuse (kitchen spam, table-code discovery)                                                                                                      | 192-bit QR token, hash-based lookup (ciphertext only for reprinting, see H8), rotation supported; staff must open table; at most 5 pending approvals/table and 10 QR orders/table/10 min in all configurations (including auto-confirm and no open session); per-table advisory lock serializes submissions; rate-limit by **(table, IP)** and lock out token-probing IPs (20 failures/10 min); server-calculated prices; sanitized notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `modules/public-qr/*`, `common/throttle`                                                                                                                                      |
| H4  | 🟠       | ESC/POS command injection / LAN-printer SSRF                                                                                                             | All printed text passes control-byte filtering (ESC/GS/DLE…); IPv4 RFC 1918 + port 9100 only; hostnames forbidden; the API files print jobs, a hub needs `payment.collect` on a POS device and each job is claimed once (DB); the app validates and sanitises print documents; raster sends an image, not raw text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `apps/mobile/lib/{core,features}/printing/*`, `modules/printing/*`, `db/migrations/0015`                                                                                      |
| H5  | 🟠       | XSS / prototype pollution through custom text                                                                                                            | Overrides are plain text: reject `<>` and unexpected braces, preserve placeholders, cap length; validate on write, read, and client; React/Flutter render as text; nonce CSP with `strict-dynamic`; lint forbids `dangerouslySetInnerHTML`; safe merge excludes `__proto__`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `packages/i18n`, `packages/web-kit`, `apps/*/proxy.ts`                                                                                                                        |
| H6  | 🟠       | Staff/device account takeover                                                                                                                            | Argon2id; account lockout after 5 attempts/15 min — attempts reserved atomically (Redis Lua) **before** password check to prevent parallel bypass, plus IP rate limit; timing-safe comparison (dummy verify); generic errors; fixed JWT algorithm, 15-minute expiry; rotating refresh + reuse detection revokes full session; web uses `__Host-` HttpOnly cookie (BFF), app uses Keychain/Keystore                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `modules/auth/*`, `apps/admin-web/src/lib/session.ts`                                                                                                                         |
| H7  | 🟠       | Privilege escalation via staff/role management (self-promotion, stronger-account takeover, backdoor account)                                             | Assign/create roles only when permissions ⊆ actor's; manage only weaker accounts in allowed branches, never self; seed roles immutable (DB trigger); always ≥ 1 owner (advisory lock); granting ⚠ permissions/resetting another user's password requires **password re-entry** (5-minute session step-up; failed attempts count toward login lockout); lock/password changes revoke sessions + realtime; all changes audited (old → new)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `modules/staff/*`, `modules/auth/step-up.service.ts`, `db/migrations/0006`, `test/staff.int.test.ts`                                                                          |
| H8  | 🟠       | Table QR leakage/abuse; floor-plan changes bypass branch closure                                                                                         | Store token hash for lookup + AES-256-GCM ciphertext (key outside DB, AAD binds tenant + table) for reprinting; trigger erases old ciphertext when hash changes; export requires `table.manage` + `qr_ordering`, is audited, `no-store`, and print links are not prefetched; rotation requires password re-entry and immediately invalidates old token; QR URL only from `ORDER_WEB_ORIGIN` (HTTPS in production); DB forbids control characters in printed names; API-locked and trigger-enforced branch/area/table caps; branch closure requires password re-entry and DB blocks new orders/shifts/table sessions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `modules/floor/*`, `db/migrations/0007`, `apps/admin-web/src/lib/order-web.ts`, `test/floor.int.test.ts`                                                                      |
| M1  | 🟡       | SSRF/XML when calling e-invoice providers                                                                                                                | Schema/interface exist; Phase 2 adapters must use host allowlists, timeouts, and XML parsers with entities disabled                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `db/migrations/0004`                                                                                                                                                          |
| M2  | 🟡       | “Disable module” only hides UI                                                                                                                           | API guard removes permissions for disabled modules; tests enumerate every route                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `common/security/access.guard.ts`                                                                                                                                             |
| M3  | 🟡       | Inventory edits conceal loss                                                                                                                             | Append-only inventory ledger, signed quantities by transaction type, four-eyes approval for adjustments                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `db/migrations/0004`                                                                                                                                                          |
| M4  | 🟡       | CSV formula injection in report exports                                                                                                                  | `escapeSpreadsheetCell`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `packages/contracts/src/text.ts`                                                                                                                                              |
| M5  | 🟡       | Infrastructure (Redis/CORS/headers/proxy)                                                                                                                | Redis password, dev bound only to 127.0.0.1; CORS allowlist; 64 KB body limit; security headers; `TRUST_PROXY` must list exact addresses (not `true`/hop count); rate-limit bucket chosen by route policy — session bucket only after JWT signature verification (a forged `Authorization` header cannot create a fresh bucket) — plus coarse 3000 requests/minute/IP limit for all routes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `bootstrap.ts`, `config/config.ts`, `common/throttle`                                                                                                                         |
| M6  | 🟡       | Spoofed `X-Forwarded-For` at Next.js BFF bypasses rate limits/corrupts audit                                                                             | BFF trusts only the value written by its proxy (`TRUSTED_PROXY_HOPS`) and forwards **one** validated client IP to the API                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `packages/web-kit/src/server.ts`                                                                                                                                              |
| M7  | 🟡       | Mass logout during API overload / parallel refresh                                                                                                       | BFF clears a session only on definitive refresh rejection (400/401, not a race); 429/5xx/network failures preserve the session                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `apps/admin-web/src/proxy.ts`                                                                                                                                                 |
| M8  | 🟡       | Voice ordering: eavesdropping/voice leakage, malicious content injected through speech, spamming the draft API, malicious text read aloud in the kitchen | Speech is recognised **on the phone/browser**; the app/web **does not record, store or send audio** — only text; the UI says speech may be processed by Google/Apple. The mic opens only when the user taps and closes after 20 s at most; `Permissions-Policy: microphone=(self)` **only on the guest web** (admin web `microphone=()`, iframes/other origins cannot use it); Android `RECORD_AUDIO`, iOS has bilingual mic + speech-recognition explanations. Speech is untrusted data: `plainText` ≤ 500 characters (control/invisible characters removed, NFC), `strictObject`; the parser is pure with bounded complexity (≤ 200 words, index by first word), portion/line caps for staff (99/50) or guests (20/≤ 30); speech is **neither logged nor stored**. The draft API has **no side effects**: an order is created only when the user reviews and submits it through the order API (server-side prices, idempotency, QR limits in H3). Rate limits: staff 30/min; guests 20/min per (table, IP) + IP lockout for token probing; requires the `voice_ordering` module (+ `guestVoice` for guests). Kitchen read-aloud: text is cleaned before speaking (`<` `>` removed so engines cannot treat it as SSML, whitespace collapsed, ≤ 3,900 characters), queue ≤ 5 tickets, only Kitchen & Bar devices auto-read, leaving the screen or disabling the module stops it at once | `modules/voice/*`, `modules/public-qr/*`, `packages/web-kit/src/{server,speech}.ts`, `apps/mobile/lib/core/speech/*`, `apps/mobile/lib/features/kitchen/kitchen_tickets.dart` |

## 2. Supply chain

- pnpm: install only releases ≥ 3 days old (`minimumReleaseAge`), `trustPolicy:
no-downgrade`, block unknown dependency sources (git/tarball), allowlist build scripts,
  require lockfile (`--frozen-lockfile`).
- CI still blocks high/critical audit findings. The affected `cross-spawn` 7.x range is
  overridden to `7.1.1` for GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh and
  GHSA-w3gc-668g-rf8f; no advisory is ignored.
- Flutter: commit `pubspec.lock`; CI runs `pub get --enforce-lockfile`; minimize
  dependencies and prefer `flutter.dev` / `dart.dev` publishers.
- GitHub Actions: pin actions to **commit SHAs**, use `permissions: contents: read` and
  `persist-credentials: false`; CodeQL (JS/TS + workflows), dependency review (block
  high+), gitleaks; Dependabot has a 7-day `cooldown`.
- Android builds use the official Gradle cache action, writable only from main. Transient
  dependency downloads (429/5xx/timeouts) get at most three attempts with 30/60-second
  backoff; compilation errors are not retried. Exhaustion still fails CI; repositories and
  APK/cold-start checks are unchanged. Run `pnpm test:ci` for SDK-free retry fixture tests.

## 3. Pre-production checklist

- [ ] TLS everywhere (HSTS preload for domains); web reverse proxy/CDN overwrites
      `X-Forwarded-For`; set `TRUSTED_PROXY_HOPS` and API `TRUST_PROXY` to the correct
      proxy addresses.
- [ ] Managed Postgres: TLS, encryption at rest, PITR, periodic restore drills; use
      `fnb_owner` only for migration jobs.
- [ ] Managed Redis/Valkey with TLS + ACL; never expose to the Internet.
- [ ] Store JWT, SecretBox keys, and DB passwords in a secret manager; define key rotation.
- [ ] Admin web `ORDER_WEB_ORIGIN` must be the **HTTPS** origin of guest ordering; if
      empty, QR printing is disabled. A printed QR is a “key” to a table: rotate it
      immediately if photographed/copied.
- [ ] Allowlist provider IPs for webhooks at the WAF — SePay: `172.236.138.20`,
      `172.233.83.68`, `171.244.35.2`, `151.158.108.68`, `151.158.109.79`,
      `103.255.238.139`, `45.57.137.67` (verify the current list in SePay documentation
      before applying).
- [ ] Alert on invalid-signature webhooks, `needs_review` transactions,
      `auth.refresh_reuse_detected`, unusual 401/429 rates, and print failures.
- [ ] Sign app releases with keys in the secret manager (never debug keys);
      `--obfuscate --split-debug-info`; consider certificate pinning when the domain is fixed.
- [ ] Conduct an independent penetration test before broad launch; periodically review
      permissions.

## 4. Security review results (2026-11-27)

Independent review of the entire foundation codebase. No CRITICAL/HIGH issues were found;
four issues were fixed, each with an integration test that **fails on the old code and
passes on the fixed code** (`apps/api/test/http.int.test.ts`).

| #   | Severity | Vulnerability                                                                                                                                     | Fix                                                                                                                                                                    |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 🟡       | Different forged `Authorization: Bearer <value>` on every request created a new bucket and bypassed public-route rate limits (login, QR, webhook) | Select buckets by route policy; use session buckets only after JWT verification; coarse per-IP limit for every route                                                   |
| 2   | 🟡       | Parallel password guesses could all observe “not locked” before failed attempts were recorded                                                     | Atomically reserve attempts (Lua `INCR` + `EXPIRE`) before password verification; clear on success                                                                     |
| 3   | ⚪       | Parallel requests exceeded the five-pending-orders/session cap; cap was not applied for auto-confirm or when no table session was required        | Advisory lock per table; count pending orders per session (including no-session); cap all QR orders at 10/table/10 min regardless of state; index `0005_qr_order_caps` |
| 4   | 🟡       | A manager with `text.customize` could insert “transfer to account…” instructions on guest page, bypassing owner-only payout-account changes       | Guest text is owner-only; block account/phone numbers and payment keywords (TS + Dart); audit old → new                                                                |

Additional observations (not exploitable):

- `ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE EXECUTE … FROM PUBLIC` (0001) has no
  effect (schema-level default privileges do not revoke the global `PUBLIC` grant). Helper
  and trigger functions in `app` remain callable by all roles but execute with caller
  privileges and are harmless; the 3 `SECURITY DEFINER` functions have individually had
  `PUBLIC` access revoked. Tighten this with a migration during DB privilege review.
- `TRUSTED_PROXY_HOPS` defaults to `1`, which is correct only when web is behind exactly
  one proxy that writes `X-Forwarded-For` (already documented in checklist §3).

### Staff & roles review (Sprint 1)

No CRITICAL/HIGH issues; two issues fixed, each with an integration test that fails on old
code and passes on new code (`apps/api/test/staff.int.test.ts`, “authority boundaries”).

| #   | Severity | Vulnerability                                                                                                                                    | Fix                                                                                                                                                                                                            |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 🟡       | Editing a custom role's permissions affected all holders, including staff in other branches or more privileged users the editor could not manage | Change permissions only if every role holder (except the editor) is within the editor's management scope (permission subset and branch); return `role_holders_out_of_reach`; UI locks role with an explanation |
| 2   | 🟡       | Expanding branch scope (e.g. to “all branches”) for an account with ⚠ permissions did not require password re-entry                              | Treat scope expansion as granting permissions and require step-up; scope reduction does not                                                                                                                    |

### Voice ordering & kitchen display review (Sprint 2, 2026-12-02)

Scope: voice-draft API (staff and QR guests), kitchen API, migration `0008_kitchen_progress`,
contracts, web-kit headers, voice on order-web, module switches in admin, and speech,
read-aloud, kitchen and ordering in the app. **No exploitable vulnerabilities were found.**
Checked:

- **Only text reaches the API:** transcripts are at most 500 characters, strict schema,
  neither stored nor logged; drafts have no side effects and orders still go through the
  normal order endpoints.
- **Access & isolation:** staff need `order.create` + the `voice_ordering` module + a branch
  in scope (RLS), 30 requests/min; guests need the QR token + the module + the `guestVoice`
  setting, 20 requests/min, with the same line/quantity caps as QR orders; the kitchen needs
  `kitchen.view` / `kitchen.update_status` + the `kitchen` module.
- **Kitchen state is guarded by the DB (0008):** only valid transitions; paid orders can only
  change kitchen status and never void items; unconfirmed orders cannot be started.
- **Microphone:** `Permissions-Policy: microphone=(self)` only on order-web; every other web
  app sends `microphone=()`.
- **What is shown and read aloud:** the app validates tickets (UUID ids, quantity, status)
  and strips bidi control and invisible characters before showing or reading them.

Observations (not exploitable):

- Guest voice drafts do not require an open table: they have no side effects and only return
  menu data that the public menu `GET` already returns.
- If an order's response is lost and the cart is then edited, the resend carries a new
  Idempotency-Key and can become a second order — by design: a changed cart is a new request.
- **Fixed:** switching branch on the kitchen display (or losing access to the branch on
  screen) could still read up to 5 queued tickets of the previous branch. Reading now stops
  and the queue is dropped; widget test "readings stop with the branch they were for"
  (`apps/mobile/test/kitchen_test.dart`).

### Menu review (Sprint 1.4, 2026-12-05)

Scope: migration `0009_menu`, the menu API (categories, items, option groups, branch prices,
sold out), options when creating/editing orders, the public QR menu, `menu.changed` realtime,
the admin `/menu` server actions, the option sheet on order-web, and the app's Sold out screen
and option sheet. **No exploitable vulnerabilities were found.** Checked:

- **Data isolation (0009):** the 4 new tables (`modifier_groups`, `product_modifier_groups`,
  `branch_products`, `branch_modifiers`) all have RLS, the two `branch_*` tables scoped by
  branch; foreign keys include `tenant_id`, so ids from another store cannot be linked; the
  runtime role may only update the columns it needs (column-level GRANTs).
- **Access:** editing the menu needs `menu.manage` and store-wide scope — checked by the API
  and again by the `require_store_wide` trigger (a missing session setting still counts as not
  store-wide); branch prices check every `branchId` with `canAccessBranch`; sold-out needs
  `menu.toggle_availability` and a branch in scope. Marking sold out only writes
  `is_available` and pricing only writes `price_vnd`, so neither permission can change the
  other's data.
- **Client prices are never trusted:** clients send only ids, quantity and note; DB triggers
  copy names/prices on insert and refuse hidden, sold-out or unrelated items/options; group
  min/max rules are re-checked at commit, so a menu change between the API check and the write
  cannot be exploited; duplicate options are dropped by the schema and blocked by a unique
  index.
- **QR guests:** the token is validated before use; guests only see items that are not hidden
  in the table's branch (sold-out items/options show as "Sold out" and cannot be picked), at
  that branch's prices, with no cost data; guests have no realtime connection (sockets are for
  authenticated staff only).
- **Guest order status (`/live`):** only orders with a valid HMAC **ticket** bound to shop +
  table + order are returned (tickets of other tables/shops or tampered ones are ignored),
  source `qr`, within 12 hours; at most 10 tickets per call, 120 calls/min per table + IP; only
  item names, quantities, kitchen status, order status and total — no notes, staff names or
  payments. The next party reusing the QR link cannot see earlier guests' orders. Tickets travel
  in a POST body (never in URLs/logs) and are kept in `localStorage` per table.
- **Realtime:** `menu.changed` only carries `{}` (the store's room) or `{branchId}` (that
  branch's staff room).
- **Display & read-aloud:** React/Flutter escape text; item, option and note text is cleaned
  and `<`, `>` are stripped before the kitchen screen reads it aloud.
- **SQL & mass assignment:** parameterised queries, the one dynamic table name comes from a
  fixed list; inserts/updates name each column; strict schemas bounded by `MENU_LIMITS`.

Observations:

- The guest ordering page does not receive live menu updates yet: guests may see a stale
  state until they reload, but the DB still refuses the order on submit
  (`422 validation_failed`: `product_unavailable` / `option_unavailable`), so it cannot be
  bypassed — a UX item (EXTENSIONS: live QR menu).
- **Fixed:** the `menu.branch_prices_updated` audit used to record only the new prices. It now
  records `changes: [{ branchId, from, to }]` (null = the store price) like item price edits,
  and a save that changes nothing is neither audited nor broadcast as `menu.changed`;
  integration test "prices products per branch…" (`apps/api/test/menu.int.test.ts`).

### Device enrollment (1.5)

- Ten-digit activation codes are HMAC-SHA-256 hashed, single-use, and expire after 10 minutes.
  The endpoint is limited to 5 attempts/minute per IP and 60/minute per tenant to reduce
  distributed guessing.
- A random 256-bit device key is returned only during activation; the server stores its
  SHA-256 hash and the app stores it in Keychain/Keystore. App login requires the device ID
  and key; sessions are bound to their branch and surface, and revocation invalidates sessions
  and disconnects realtime.
- Web login uses a separate BFF endpoint protected by a 256-bit secret shared only between the
  API and admin-web servers.

### QR, cash, shifts and report exports

- QR confirmation checks permission, branch, version and status under an order lock;
  idempotency prevents duplicate kitchen/print announcements on retry. Realtime also
  checks the enrolled device surface before room entry rather than trusting the client.
- Cash collection requires `payment.collect` + `shift.open` and the collector's own
  open shift; the server calculates the unpaid balance, not the customer's tender.
  A DB shift lock prevents close/payment races; expected cash is returned only after
  the count commits.
- Reports require `report.view`; CSV additionally requires `report.export` and is audited.
  Tenant/branch scope uses RLS, ranges are bounded to 1–93 days, and every section shares
  one SQL snapshot. CSV quotes every cell and escapes formulas; aggregates outside the
  safe integer range are rejected.

### Table operations, payments, payout accounts & print hub (Sprint 1.6–3.5)

- The activity log is read-only and needs `audit.view`; branch-limited staff only see their
  branches, and store-wide entries (roles, settings, logins) are only visible to people who
  look after every branch.
- Voids and discounts: the approver types username + password on the same device; attempts
  share the login lockout counter (locked → 429); a wrong password returns `approval_invalid`
  and is audited as `auth.approval_failed`. The approver must differ from the requester, hold
  the permission (filtered by enabled modules) and belong to the branch, otherwise
  `approval_not_allowed`. The DB requires voided lines to name the approver and discounts to
  come with an `order_discounts` ledger row (`0013`).
- Transfer, merge, split: both tables are locked in id order (no deadlocks) and every round's
  `version` is checked; a split only moves lines, so prices cannot change. Payments and
  discounts use a `{orderId, version}` bill snapshot and fail with `bill_changed` if it moved;
  cash only goes into the collector's open shift; Idempotency-Keys are scoped to the sender.
- Transfer review queue: `payment.confirm_manual_transfer` moved to the `vietqr` module
  (turning VietQR off removes review rights); reviewers only see transactions and orders in
  their branches (RLS); the payment books exactly what the bank reported; decisions are final
  (`0014`).
- Payout accounts: at most 3 pending requests, each expiring after 24 hours. Approval needs a
  POS/owner device session (`device_approval_required`) and password re-entry; the approving
  device must have been enrolled **before** the request and must not be the requester's; the
  account goes live 24 hours later. Every step is audited and pushed to owners in realtime.
  Residual risk: a hijacked owner session could enroll a new device to approve requests filed
  afterwards; mitigated by the cooling-off, notifications and audit.
- Print hub: a device joins the print-hub room only when its handshake says `printHub: true`,
  its surface is POS, the `printing` module is on and the user holds `payment.collect`. Each
  job is claimed by one device (trigger `0015`, later claims get 409); only unclaimed jobs from
  the last 120 minutes are returned, at most 50. Reprints need an Idempotency-Key, are capped at
  20 copies, always print "REPRINT #n" and are audited as `print.reprinted`; provisional bills
  follow the bill snapshot (`print.bill_requested`). The app validates every field of a print
  document (uuid, copy, amounts, types) and sanitises all text before printing; printers are
  internal IPs only.
- `vietqr.*`, `paymentReview.*` and `payoutAccounts.*` text is now locked: tenants cannot reword
  money-routing screens (anti-phishing, H2).

### Web selling `/pos`, `/kitchen` (KL-39)

- Every action goes through a server action → the API with the httpOnly session; permissions,
  approvals (discount, void) and RLS are checked in the API as for the app. The web has no
  shortcut of its own.
- The queue holds only order/shift/voucher content; never tokens, approver passwords or payments.
  Every write has an Idempotency-Key, so resending never creates duplicates.
- Queue and cache are separated per user; sign-out clears the cache. Unencrypted `localStorage`
  is an accepted risk (anyone with access to the device can read saved orders) — see KL-39.

### MoMo (3.6, `0016`)

- Only the owner has `momo.manage`; saving needs a password re-entry (`reauth_required`).
  `secretKey` is sealed with AES-256-GCM, AAD `momo:<tenant>:<id>`; the `fnb_app` role cannot
  SELECT `secret_ciphertext` and the API never returns the secret (only the accessKey's last 4).
- Production credentials go live after **24 hours** (DB trigger, cannot be shortened); one
  pending change at a time (`momo_change_pending`); disabling is final. Sandbox is blocked in
  production by default (`MOMO_ALLOW_SANDBOX`). Every step is audited and pushed in realtime.
- Creating a payment: the server computes the amount from unpaid rounds against a
  `{orderId, version}` snapshot, writes the row first, then calls MoMo; on failure the row is
  cancelled and 503 returned. MoMo's response is checked (https `payUrl`, `momo://` deeplink,
  matching orderId/amount).
- IPN `POST /v1/webhooks/momo/:merchantId`: public but limited to 300/min, body ≤ 16 KB,
  partnerCode + HMAC-SHA256 signature checked (constant time), otherwise 401. Idempotent per
  `momo_order_id`; only an exact amount on the same order version records a payment, anything
  else is `needs_review` (never closes the order). The status check is limited to 20/min.
- `momo.*` and `momoSettings.*` texts are locked. Residual risk: KL-14, KL-15 in
  [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

## 5. Remaining roadmap items

Signing offline events, owner MFA, a customer-facing VietQR display, principal
caching (currently reloaded from DB every request — secure but costly), and per-tenant rate
limits. See [ROADMAP.md](ROADMAP.md) and [EXTENSIONS.md](EXTENSIONS.md).
