# Implementation roadmap

> Based on [`note.md`](../../note.md): **Phase 1 (MVP) can sell and close out payments**
> in about 8 weeks; **Phase 2** retains customers and upgrades subscriptions. The current
> foundation (Phase 0) already provides security, multi-tenancy, toggleable modules,
> custom text, internationalization, and light/dark themes.

Legend: ✅ implemented in the foundation · 🟡 foundation exists (schema/contract/partial API)
· ⬜ not implemented.

## Phase 0 — Foundation (completed)

| Item                                                                                                                 | Status | Location                                     |
| -------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------- |
| pnpm + Turborepo monorepo, supply-chain policy (release age, trust policy, build allowlist)                          | ✅     | `pnpm-workspace.yaml`, `turbo.json`          |
| Shared contracts: permissions, roles, modules, Zod DTOs, error codes                                                 | ✅     | `packages/contracts`                         |
| vi/en i18n + tenant overrides (sensitive keys locked)                                                                | ✅     | `packages/i18n`                              |
| Light/dark design tokens (WCAG AA) → CSS + Dart                                                                      | ✅     | `packages/design-tokens`, `tools/codegen`    |
| NestJS API: auth (Argon2id, 15-minute JWT, rotating refresh + reuse detection), multi-tenant RLS, fail-closed guards | ✅     | `apps/api`                                   |
| Module toggles + dependencies + plans; custom text                                                                   | ✅     | `/v1/settings/modules`, `/v1/settings/texts` |
| Orders (server-calculated prices), idempotency, VietQR (EMVCo), SePay/Casso webhooks, transaction matching           | ✅     | `apps/api/src/modules/{orders,payments}`     |
| Realtime (Socket.io, server-assigned rooms)                                                                          | ✅     | `apps/api/src/modules/realtime`              |
| Guest QR table ordering                                                                                              | ✅     | `apps/order-web`                             |
| Admin web: login, dashboard, modules, text                                                                           | ✅     | `apps/admin-web`                             |
| Flutter app: login, device-mode selection, module navigation, floor plan, settings, LAN printer                      | ✅     | `apps/mobile`                                |
| Shifts/cash vouchers, BOM inventory, e-invoicing, offline sync: **DB schema + constraints**                          | 🟡     | `apps/api/db/migrations/0003-0004`           |
| CI: lint, typecheck, tests, integration (Postgres + Valkey), Flutter, CodeQL, dependency review, gitleaks            | ✅     | `.github/workflows`                          |

## Phase 1 — MVP: sell and close out payments (8 weeks)

Two weeks per sprint. Every feature must meet the Definition of Done at the end of this
document.

### Sprint 1 (weeks 1–2) — Set up the restaurant

| #      | Work                                                                            | Surface                                         | Technical notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------ | ------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1 ✅ | Staff CRUD, role and branch assignment; change own password                     | Admin web                                       | `staff.manage`; manage only users whose permissions are a subset of your own and who are within your branches (no self-edit); lock instead of delete → revoke all devices immediately; role/branch changes apply next request and app reconnects realtime; always retain ≥ 1 owner                                                                                                                                                                                                                                                                                                                                                                                                 |
| 1.2 ✅ | Custom roles (clone a seed role)                                                | Admin web                                       | `role.manage`; seed roles are read-only (also enforced in DB, `0006`); granting ⚠ permissions or resetting another user's password requires re-authentication (5 min/session, shared login lockout counter); unique names; cannot impersonate seed roles                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 1.3 ✅ | Branches, areas, floor plan; print/rotate table QR codes                        | Admin web                                       | `branch.manage` (all branches only), `table.manage` (per allowed branch); closing a branch/rotating QR requires re-authentication; DB blocks new orders/shifts/table sessions in closed branches (`0007`); AES-GCM-encrypted QR tokens allow reprinting without rotation; rotation immediately invalidates old QR; every QR export is audited; app reloads on `floor.changed`                                                                                                                                                                                                                                                                                                      |
| 1.4 ✅ | Menu: categories, items, options (sizes/toppings), branch pricing, availability | Admin web + app (POS, Waiter, Kitchen) + QR web | `menu.manage`: the menu is **one list for the whole store**, changed only by staff covering every branch (API + DB trigger, `0009`); branch managers set their own branches' prices. Shared option groups with min/max pick rules; the DB copies the name and price of every order line and option from the menu and checks the group rules at commit. `menu.toggle_availability`: mark items/options sold out per branch in admin web and on the app's **Sold out** screen; every screen updates at once (`menu.changed`) and the API refuses orders with sold-out items/options. Every change is audited (`menu.*`, including old → new prices). Item images: later (EXTENSIONS) |
| 1.5    | Device enrollment using a manager-generated 6-digit code                        | Admin web + App                                 | Per-device key; remote revocation; restrict surface by device                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 1.6    | Activity log screen (audit)                                                     | Admin web                                       | `audit.view`; append-only table already exists                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

**Acceptance:** An owner can set up one restaurant with 2 branches, 20 items, 15 tables,
and 5 staff in under 30 minutes without support.

### Sprint 2 (weeks 3–4) — Realtime ordering

| #      | Work                                                                                                                                                                                             | Surface                       | Technical notes                                                                                                                                                                                                                                                                                                                                                                                       |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 ✅ | Open table → order screen (item grid, search, options, notes) → send to kitchen                                                                                                                  | POS + Waiter                  | Tap a table → item grid by category, search, notes, review, then send (`Idempotency-Key` per submission; server always calculates prices). Items with options open a size/topping sheet (required groups preselected, sold-out options cannot be picked); the same item with the same options is one line; an option that just ran out marks its line to be picked again before the order can be sent |
| 2.2    | Transfer/merge tables, split checks                                                                                                                                                              | POS                           | `order.split_merge`, `table.transfer`; order `version` prevents lost updates                                                                                                                                                                                                                                                                                                                          |
| 2.3    | Void items / discounts with approval                                                                                                                                                             | POS                           | ⚠ `order.void_item`, `order.discount`; approver ≠ requester; audit                                                                                                                                                                                                                                                                                                                                    |
| 2.4 ✅ | Kitchen display (KDS): realtime tickets, status changes, overdue alerts                                                                                                                          | KDS                           | `kitchen.view` / `kitchen.update_status`; one tile per table, longest wait first; ticket age uses color + icon (≥ 10′ amber, ≥ 20′ red); 5 s undo, "Served" is only sent once the undo window ends; reloads after reconnecting, warns when showing stale data after a failed load                                                                                                                     |
| 2.5    | Confirm guest QR ordering requests                                                                                                                                                               | POS + Waiter                  | `qr_ordering.confirm`; realtime notification exists                                                                                                                                                                                                                                                                                                                                                   |
| 2.6 ✅ | **Voice ordering**: staff (app) or guests (QR web) speak items + notes → check, edit → send; the kitchen taps a table to **hear the ticket read aloud**, or turns on auto-reading of new tickets | POS + Waiter + QR guest + KDS | `voice_ordering` module. Speech is recognised on the phone/browser; only **text** (≤ 500 characters) goes to an API that builds a **draft order** from the real menu (nothing stored, no order created); the order is created only when the user submits through the normal order API. Layered noise handling. See [ADR 0008](adr/0008-voice-ordering.md)                                             |

**Acceptance:** Three devices (POS, waiter, KDS) on one branch see changes in < 1 second;
30 seconds offline causes no lost orders.

### Sprint 3 (weeks 5–6) — Printing & payments

| #   | Work                                                                                             | Surface                | Technical notes                                                                |
| --- | ------------------------------------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------ |
| 3.1 | POS Print Hub receives `print.job`, routes kitchen/bar by category, reprints marked “REPRINT #n” | POS                    | Internal IP + port 9100 only; control-byte filtering exists in `EscPosBuilder` |
| 3.2 | 58/80 mm receipt templates; raster Vietnamese printing                                           | POS                    | Currently prints ASCII without diacritics; raster is an upgrade                |
| 3.3 | Cash and multiple payment methods per order                                                      | POS                    | DB prevents overpayment; calculate change                                      |
| 3.4 | Dynamic VietQR: exact amount QR, webhook auto-confirmation                                       | POS + customer display | Expiring intent, match amount/order version; mismatches go to review queue     |
| 3.5 | Payout account with two-step verification                                                        | Admin web              | ⚠ `payout_account.manage`; prevent payout-account takeover (H2)                |

**Acceptance:** Correct transfers are auto-confirmed in < 5 s; an incorrect amount never
automatically closes an order.

### Sprint 4 (weeks 7–8) — Shifts, reports, launch readiness

| #   | Work                                                                                                                               | Surface           | Technical notes                                                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------- |
| 4.1 | Open/close shifts; blind cash count (enter count before seeing expected cash)                                                      | POS               | Closed shifts are locked in DB                                 |
| 4.2 | Cash vouchers with approval                                                                                                        | POS + Admin       | ⚠ `cash_voucher.approve`                                       |
| 4.3 | Reports: revenue by day/shift/method, best-selling items; safe CSV export                                                          | Admin + Owner app | Prevent CSV formula injection (`escapeSpreadsheetCell` exists) |
| 4.4 | Owner app: realtime dashboard                                                                                                      | Owner app         | Read-only                                                      |
| 4.5 | Operations: PITR backups, monitoring (logs, metrics, alerts), environment-based rate limits, load test 50 restaurants × 10 devices | Infrastructure    | See ARCHITECTURE deployment section                            |
| 4.6 | User documentation, sample data, internal store release (TestFlight / Internal testing)                                            | All               | Sign releases using keys in a secret manager                   |

**Launch acceptance:** Two pilot restaurants operate continuously for two weeks without
software-caused cash discrepancies at shift close.

## Phase 2 — Retain customers & upgrade plans (weeks 9–16)

| Priority | Feature                                                                  | Existing foundation                                         | Main work                                                                                    |
| -------- | ------------------------------------------------------------------------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1        | **Inventory & BOM**: receive stock, deduct ingredients, low-stock alerts | Append-only inventory ledger, versioned recipes, stock view | Receive/issue/count screens; deduct when order is `paid`; four-eyes approval for adjustments |
| 2        | **Advanced table QR**: item photos, VietQR at table, call staff          | Guest web + per-table rate limit                            | Photos via CDN; guest VietQR intent                                                          |
| 3        | **E-invoicing** (Viettel, VNPT, MISA)                                    | E-invoice tables, lock order after issue                    | Provider adapters, retry queue, SSRF/XML protection                                          |
| 4        | **Complete offline-first**                                               | `device_events` table (seq, append-only)                    | Local app DB; sign events with device key; conflict reconciliation                           |
| 5        | Loyalty and vouchers                                                     | —                                                           | See EXTENSIONS                                                                               |

## Phase 3 — Scale (after week 16)

Automated subscription billing, partner portal (scoped API keys), chain SSO, multi-region
data, reporting warehouse (read replica / OLAP), module marketplace.

## Definition of Done (all features)

1. **Contract** in `packages/contracts` (`z.strictObject`; clients cannot submit prices/totals).
2. **API**: route access rules (module + permission + branch); unit + integration tests
   (other tenant/branch, missing permission, disabled module).
3. **DB**: new tables use `FORCE RLS` + tenant/branch policies; money/state invariants live
   in DB.
4. **UI**: i18n strings (vi + en), light/dark, loading/empty/error states, a11y (labels,
   contrast, touch targets ≥ 44 px), never use color as the only signal.
5. **Module**: catalog entry (+ surface navigation); run `pnpm codegen`.
6. **Security**: complete [SECURITY.md](SECURITY.md) checklist; audit sensitive actions.
7. **Green CI**: lint, typecheck, tests, integration, codegen:check, Flutter, CodeQL.
8. **Docs**: update relevant docs (MODULES/ROLES/SECURITY) and ADR when an architectural
   decision is made.
