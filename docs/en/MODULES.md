# Modules & per-restaurant customization

Each tenant enables/disables features based on needs and subscription plan, configures
each module, and customizes labels (e.g. “Tables” → “Rooms”). All enforcement happens in
the **API**; the UI only reflects the result.

## 1. Current catalog

| Module               | Tier     | Can disable         | Dependencies            | Navigation (surface:route)                                                                                                                             |
| -------------------- | -------- | ------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `core`               | core     | no (foundation)     | —                       | admin:/dashboard, /insights, /staff, /roles, /branches, /settings/modules, /settings/texts, /audit · owner:/dashboard · pos/waiter/kds/owner:/settings |
| `customers`          | core     | yes, off by default | —                       | admin, pos, waiter:/customers                                                                                                                          |
| `appointments`       | core     | yes, off by default | customers               | admin:/resources, /appointments; pos, waiter:/appointments                                                                                             |
| `cashbook`           | core     | yes, off by default | —                       | admin:/cashbook · pos, owner:/cashbook                                                                                                                 |
| `reminders`          | core     | yes, off by default | appointments            | admin:/messages                                                                                                                                        |
| `online_booking`     | core     | yes, off by default | appointments            | admin:/booking · guest page `/b/<token>` on order-web                                                                                                  |
| `treatment_packages` | core     | yes, off by default | customers, appointments | admin, pos, owner, waiter:/treatment-packages                                                                                                          |
| `menu`               | core     | no (foundation)     | —                       | admin:/menu · pos, waiter, kds:/sold-out                                                                                                               |
| `orders`             | core     | no (foundation)     | menu                    | admin, pos, waiter:/orders                                                                                                                             |
| `tables`             | core     | yes                 | orders                  | admin, pos, waiter:/tables                                                                                                                             |
| `payments`           | core     | no (foundation)     | orders                  | —                                                                                                                                                      |
| `printing`           | core     | yes                 | orders                  | admin:/settings/printers · pos:/printers                                                                                                               |
| `kitchen`            | standard | yes                 | orders                  | kds:/kitchen                                                                                                                                           |
| `vietqr`             | standard | yes                 | payments                | admin:/settings/bank-accounts                                                                                                                          |
| `shifts`             | standard | yes                 | payments                | admin:/shifts · pos:/shift                                                                                                                             |
| `reports`            | standard | yes                 | orders                  | admin, owner:/reports                                                                                                                                  |
| `inventory`          | pro      | yes                 | menu                    | admin:/inventory                                                                                                                                       |
| `qr_ordering`        | pro      | yes                 | tables, orders, menu    | admin:/qr-ordering · pos, waiter:/qr-requests                                                                                                          |
| `einvoice`           | pro      | yes                 | payments                | admin:/einvoices                                                                                                                                       |
| `voice_ordering`     | standard | yes                 | orders, menu            | — (mic button on the app order screen and the guest QR menu; "Read aloud" button on the kitchen screen)                                                |

Toggle rules (`checkModuleToggle`, tested): cannot enable modules outside the plan; cannot
enable without dependencies; cannot disable a module while another enabled module
depends on it; foundation modules cannot be disabled. The UI explains why (e.g. “Disable
QR table ordering first”).

The QR print page (`/tables/print`) belongs to the `tables` floor plan but is available
only when `qr_ordering` is enabled: the `qr-codes` API requires that module; when QR
ordering is off, print/rotate actions disappear and the API rejects requests.

**Voice ordering** (`voice_ordering`) has no page of its own; it plugs into existing
screens: the mic button on the app's order screen (requires `order.create`), on the guest QR
menu (also requires `qr_ordering` and the `guestVoice` setting), and the **Read aloud**
button / **Read new tickets aloud** switch on the kitchen screen. Disabling the module ⇒ the
draft API returns `403 module_disabled`, these controls disappear, and a kitchen device that
is reading stops at once. Details: [ADR 0008](adr/0008-voice-ordering.md).

**Menu** (`menu`) is a foundation module: ordering, QR, voice and inventory all depend on it,
so it cannot be disabled. The admin web page `/menu` (requires `menu.manage`) has three tabs:
**Items & categories** and **Options** edit the shared menu, and **Sold out** (also requires
`menu.toggle_availability`) marks items sold out per branch, within the user's branches. The
app has a **Sold out** entry (`/sold-out`) in Cashier, Waiter and Kitchen & Bar modes, shown
only with `menu.toggle_availability`: switch each item and each option of the current branch
on or off, filter to "Sold out", and **Put all back on sale** (asks first). Menu limits
(`MENU_LIMITS`) are checked by both the API and the DB.

## 2. Where modules are enforced

### Industry workflows

All five presets are selectable through provisioning and admin preview/change. Non-FnB
presets enable customers, appointments, cashbook, reminders and booking plus their
vertical modules. They disable restaurant-specific optional defaults and hide menu/order
navigation and the restaurant dashboard centrally. Core menu/orders/payments remain
enabled to preserve existing dependencies/data; explicitly enabling menu/orders restores
their navigation for hybrid businesses. Custom text/settings/data survive industry changes.
Customer/appointment/resource navigation uses the layered `terms.*` keys.

| Module                | Dependencies                  | Web/App routes                               | Permission families                            |
| --------------------- | ----------------------------- | -------------------------------------------- | ---------------------------------------------- |
| `memberships`         | customers, appointments       | `/memberships`                               | `membership.view/sell/freeze`                  |
| `trainer_shifts`      | appointments                  | `/trainer-shifts` (resource working windows) | `trainer_shift.manage`, `resource.view/manage` |
| `patient_records`     | customers                     | `/patient-records`                           | `patient_record.view/edit/consent`             |
| `recall`              | patient_records, appointments | `/recall`                                    | `recall.manage`                                |
| `quotes`              | customers                     | `/quotes`, public `/q/<token>`               | `quote.view/manage`                            |
| `project_milestones`  | quotes                        | `/projects`                                  | `quote.view`, `project.manage`                 |
| `installment_billing` | quotes                        | `/installments`                              | `installment.view/reconcile`                   |

These are core-tier, optional, off by default outside their presets. Effective permissions,
RLS, composite tenant/branch/customer FKs and version/idempotency checks remain enforced
by API/DB; hidden navigation is not an access-control substitute.

- Membership session check-in locks and deducts atomically; time plans allow unlimited
  visits during validity. A dated freeze extends expiry by inclusive days, at most 91
  days per freeze and 180 cumulatively. Frozen/expired/exhausted plans cannot check in.
- Clinical consent is separate from messaging consent. Notes are append-only,
  AES-256-GCM encrypted with tenant/branch/customer/record-bound AAD. Reads/writes
  are audited without text; revocation blocks access including idempotent replays.
  Only owner receives clinical permissions by default; grant custom clinical roles
  deliberately. Recall linkage does not independently send a notification.
- Quote revisions invalidate old links. Expiring encrypted acceptance links can be
  rotated; acceptance is serialized and never creates payment. An accepted quote is
  the project; its immutable installment plan must total the accepted amount.
  Reconciliation uses verified unallocated inbound bank receipts, one whole transfer
  per installment. Installment-specific VietQR/MoMo intents are not implemented.

New ledgers refresh explicitly; uncertain form retries retain the original payload/key
while the screen lives. No plaintext clinical drafts are persisted locally; backgrounding
clears loaded notes and masks draft dialogs. See KL-33–KL-36 and
[INFRASTRUCTURE.md](INFRASTRUCTURE.md) before production use.

**Treatment packages** (`treatment_packages`, `vertical` layer) reuse customers and
appointments. `treatment_package.view` reads balances and selects a package at
check-in; `treatment_package.sell` records a sold package (price/session count cannot
be edited afterwards). API/DB expiry uses the branch date. Cancelled appointments
retain consumed-session history.
`treatment_package.refund_request` requests **one session** back;
`treatment_package.refund_approve` approves/rejects on admin with a different approver.
Decisions are final, with one request per use. Cancellation never auto-refunds.
Returning a session neither refunds money nor extends expiry.
This is a sold-package ledger, **not a payment checkout**; see KL-32.

| Layer         | Mechanism                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| API           | `@RequireModule` / route access rules; permissions for disabled modules are excluded from effective permissions |
| Realtime      | Rooms for enabled modules only (KDS, print station, payment review)                                             |
| App-config    | `nav` contains only enabled-module entries that match permissions and surface                                   |
| Web/App       | Build menus from `nav`; redirect when a route is no longer allowed                                              |
| Configuration | Validate module `settings` with Zod `strictObject` (unknown keys rejected)                                      |

## 3. Adding a module (example: `loyalty`)

1. **Module key** — add `'loyalty'` to `MODULE_KEYS`
   (`packages/contracts/src/modules/keys.ts`). Keys are stored in the DB: **never rename
   them**, only add new ones.
2. **Permissions** — add `loyalty.view`, `loyalty.manage` (mark `sensitive` if money is
   involved) in `permissions.ts`; assign them to seed roles in `roles.ts`.
3. **Catalog** — declare it in `catalog.ts`:
   ```ts
   def({
     key: 'loyalty',
     tier: 'pro',
     canDisable: true,
     defaultEnabled: false,
     dependsOn: ['orders'],
     icon: 'gift',
     nav: [
       { surface: 'admin', route: '/loyalty', labelKey: 'nav.loyalty', icon: 'gift', requires: 'loyalty.manage', order: 650 },
       { surface: 'pos', route: '/loyalty', labelKey: 'nav.loyalty', icon: 'gift', requires: 'loyalty.view', order: 40 },
     ],
     settings: z.strictObject({ pointsPerVnd: z.int().min(1).max(1_000_000).default(10_000) }),
   }),
   ```
   New icon: add it to `IconName`, map it to Lucide in
   `apps/admin-web/src/components/icons.tsx` and to a Material icon in
   `apps/mobile/lib/core/modules/module_registry.dart`.
4. **Text** — add `modules.loyalty.name`, `modules.loyalty.description`, and
   `nav.loyalty` to both `vi` and `en` (tests require matching keys and placeholders).
5. **Generate code** — run `pnpm codegen` (updates Dart); CI runs `codegen:check`.
6. **DB** — add `apps/api/db/migrations/000N_loyalty.sql`: tenant tables need `tenant_id`,
   `SELECT app.apply_tenant_rls('…', 'branch_id')`, least-privilege GRANTs for `fnb_app`,
   and data constraints. Never edit an applied migration (checksum).
7. **API** — add a NestJS module at `apps/api/src/modules/loyalty`; controllers use
   `@RequireModule('loyalty')`, every route uses `@RequirePermissions(...)` (or
   `@Public()` if truly public; add it to the `access.spec.ts` allowlist); register it in
   `FEATURE_MODULES`. Integration tests must reject other tenants, missing permissions,
   and disabled modules.
8. **UI** — add admin page `apps/admin-web/src/app/(app)/loyalty/page.tsx`; add app screens
   under `apps/mobile/lib/features/loyalty/` and register in
   `apps/mobile/lib/app/screens.dart`. If a route has no screen, the app shows “Coming
   soon”, so enabling a new module does not break older app versions.
9. **Docs** — update this table and the matrix in [ROLES.md](ROLES.md).

## 4. Per-module settings

`PATCH /v1/settings/modules/:key` with `{ enabled?, settings?, sortOrder? }`:

- Validate `settings` with the module schema and fill defaults automatically.
- Audit changes, increment `config_version`, and publish `config.changed` to all devices.

Example `qr_ordering` settings: `requireStaffOpenedSession` (enabled by default),
`autoConfirm`, `maxItemsPerOrder`; `voice_ordering`: `guestVoice` (enabled by default —
guests may order by voice on the QR menu).

The admin **Features** page shows switches for on/off settings right under each enabled
module, labelled from `modules.<key>.settings.<name>`. Only settings the API **actually
applies** are listed (`apps/admin-web/src/lib/module-switches.ts`), so there are no
switches that do nothing.

## 5. Custom text

- The admin **Customize text** screen lists every key, its default, and the tenant value
  for each locale; it can filter to “customized only”; blank resets to default.
- Accept **plain text only**: no HTML tags, preserve placeholders (`{table}`, `{count}`,
  etc.), ≤ 200 characters, strip control/hidden characters.
- `auth.*`, `errors.*`, `payments.*`, `vietqr.*`, `paymentReview.*`, and `payoutAccounts.*`
  **cannot be edited** (prevents tampering with payment/login instructions).
- Only the **owner** (`settings.manage`) can edit guest-visible text (`qr.*`, `common.*`);
  managers see a “Owner only” label. These texts cannot contain bank-account numbers,
  phone numbers (runs of ≥ 6 digits), or payment terms (account number, bank transfer,
  MoMo, etc.). Payment information is shown only via system-generated VietQR.
- Every save writes an audit entry with **old → new** values.
- Applied everywhere: admin web, app (after loading app-config), and guest QR page (only
  `qr.*`, `common.*`). See [I18N.md](I18N.md).

Sprint 4: `shifts` exposes `/cash-vouchers` on POS (`cash_voucher.create`) and admin
(`cash_voucher.approve`). Every amount needs another approver; no auto-approval
threshold or cash-handover flow is implemented. `reports` now has a real owner-app
`/reports` screen; CSV export remains on web. App `/dashboard` requires
`dashboard.view`, is independent of the reports module and never shows sample money.

## 6. Industry packs & terminology (multi-industry — partially implemented)

> Status: **foundation implemented; industry packs incomplete**. Design: [ADR 0009](adr/0009-multi-industry.md);
> roadmap: [ROADMAP.md — Phase 2B](ROADMAP.md).

Optional `customers` and `appointments` modules now have APIs and admin pages at
`/customers`, `/resources` and `/appointments`. Customer view/edit/export, appointment
view/edit and resource management have separate permissions; resources/appointments are
branch-scoped.
Flutter POS/Waiter now implements `/customers`: server-side search, 30 records per page,
create/edit and messaging consent (off by default). Opening requires `customer.view`;
saving also requires `customer.edit`. Disabling the module blocks the screen.
Version conflicts retain edits until **Discard changes and reload** is selected.
Saved data has an explicit refresh button; customers do not auto-sync over realtime.
Export remains web-only and requires `customer.export`.
Flutter POS/Waiter has `/appointments` (requires `appointment.view`): a day agenda, resource
filter and refresh on `appointment.changed`. `appointment.edit` allows status changes (cancel
and no-show ask for confirmation); booking and rescheduling also need `customer.view` and
`resource.view`. Resources and working hours stay on the web (KL-28).
Flutter resource/appointment screens, general cashbook, reminders, messaging and the
booking portal remain unimplemented.

Under **Features → Business type**, users with `settings.manage` can choose a pack and
**Preview changes** to modules/terminology. APIs:

- `GET /v1/settings/industries`: current industry, configuration version and catalog.
- `POST /v1/settings/industry/preview` with `{ industryKey }`: preview.
- `PUT /v1/settings/industry` with `{ industryKey, configVersion, currentPassword? }`:
  password re-entry through step-up, concurrency check and audit.

`planned` packs are preview-only and **cannot be enabled**. Changing industry does not
delete business data or overwrite module settings, roles or custom wording. Sign-up
selection, settings/nav/roles/sample-data presets and vertical modules remain planned as
described below; see [KL-13, KL-21, KL-22](KNOWN_LIMITATIONS.md).

- The catalog has three tiers: `core` (platform), `shared` (for every industry: `customers`,
  `appointments`, `cashbook`, `reminders`, `messaging`, `shifts`, `reports`) and `vertical`
  (specific: `treatment_packages`, `patient_records`, `recall`, `trainer_shifts`,
  `memberships`, `quotes`, `project_milestones`, `installment_billing`, plus the F&B modules).
- An **industry pack** (spa, clinic, studio, agency, F&B) is a data declaration: default
  modules, default settings, terminology, menu order, role templates and sample data. It is
  chosen at sign-up; afterwards each account still toggles individual modules under the rules
  in §1 (plan, dependencies).
- **Terminology** stacks three layers: base translations → industry pack → account overrides
  (§5). For example `terms.resource`: Table / Bed / Dental chair / Trainer; `terms.client`:
  Customer / Patient / Member.
- Adding an industry = a new preset + terminology pack + (if needed) `vertical` modules; no
  core code changes and no `if industry`.
