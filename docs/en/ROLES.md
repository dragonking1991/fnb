# Roles, surfaces & permissions

> Source of truth: `packages/contracts/src/{permissions,roles}.ts`. The table below is
> derived from code. When the catalog changes, update this document (and run
> `pnpm codegen` for the app).

## 1. Surfaces — who uses which device

| Surface  | App                                      | Typical device | Purpose                                                                       |
| -------- | ---------------------------------------- | -------------- | ----------------------------------------------------------------------------- |
| `admin`  | Admin web (`apps/admin-web`)             | Laptop/PC      | Restaurant setup, menu, staff, modules, text, reports                         |
| `pos`    | Flutter — **Cashier** mode               | Counter tablet | Floor plan, orders, payments, printing, shifts; branch Print Hub              |
| `waiter` | Flutter — **Waiter** mode                | Staff phone    | Take table orders (tap or **speak**), receive QR requests                     |
| `kds`    | Flutter — **Kitchen & Bar** mode         | Kitchen tablet | Realtime tickets, update item status, **hear tickets read aloud**             |
| `owner`  | Flutter — **Owner** mode                 | Owner phone    | Dashboard and reports (read-only)                                             |
| (guest)  | Guest QR ordering web (`apps/order-web`) | Guest phone    | Browse menu, submit an order — tap or speak (anonymous, tightly rate-limited) |

Each device selects **one** surface during setup. The server returns navigation for that
surface (`/v1/app-config?surface=…`) and assigns realtime rooms based on surface and
permissions.

## 2. Default roles

| Role      | Surfaces                | Summary                                                                                |
| --------- | ----------------------- | -------------------------------------------------------------------------------------- |
| `owner`   | admin, owner, pos       | Full access, including sensitive settings (modules, payout accounts, roles)            |
| `manager` | admin, pos, waiter, kds | Daily operations; approve voids, discounts, cash vouchers; reports                     |
| `cashier` | pos                     | Take orders, collect payments, manage shifts, create cash vouchers (approval required) |
| `waiter`  | waiter                  | Take orders, transfer tables, confirm QR requests                                      |
| `kitchen` | kds                     | View/update item status, report out-of-stock                                           |

Custom roles are created by **copying** a seed role and then removing/adding
permissions. `text.customize` allows editing text in staff-facing apps; guest-visible text
(QR ordering page) additionally requires `settings.manage` (owner), preventing anyone
else from inserting transfer instructions shown to guests.

Safety rules (`apps/api/src/modules/staff/staff-policy.ts`, covered by unit and integration
tests):

- **No granting permissions you do not have**: assign a role only if all its permissions
  are within the assigner's permissions; create/update a custom role only if all old and
  new permissions are within the editor's permissions. Compare **granted** permissions,
  including those belonging to disabled modules.
- **Do not manage a stronger user or yourself**: edit/lock/reset passwords only for users
  whose permissions are a subset of your own; change your own password under “My account”.
- **Branch scope**: branch-limited managers can see/assign staff only in their branches;
  only a “all branches” user can grant “all branches”.
- **Seed roles are read-only** (API + DB trigger `0006`); clone before editing. Role names
  must not collide (case/diacritic insensitive) or impersonate a seed role.
- **At least one active owner** must always remain (checked in a locked transaction).
- **Re-authentication** (session-bound 5-minute step-up) is required to grant ⚠
  permissions, restore an account with ⚠ permissions, or reset another user's password.
  Failed attempts count toward the login lockout.
- Locking an account revokes all sessions and disconnects realtime immediately. Role/branch
  changes apply on the next request (permissions are recalculated per request); the app
  receives `access.changed` and reloads navigation/rejoins the correct realtime rooms.

### Branches & floor plan

Implemented in `apps/api/src/modules/floor`, tested in `apps/api/test/floor.int.test.ts`:

- **Branches** (`branch.manage`): only users allowed across **all branches** may
  add/edit/close; branch-limited users can only view. Branches are closed, not deleted;
  re-authentication is required. Cannot close the last branch or one with unfinished
  orders, an open shift, or occupied tables. Once closed, staff are disconnected from
  realtime and the DB rejects new orders/shifts/table sessions.
- **Areas & tables** (`table.manage`, `tables` module): only in allowed branches. Cannot
  hide an occupied table or one with unfinished orders; an area can be deleted only when
  it has no in-use tables.
- **Table QR codes** (`table.manage` + `qr_ordering` module): every export for printing is
  audited; **rotation** requires re-authentication and immediately invalidates the old code.

Voice ordering & kitchen screen (`voice_ordering`, `kitchen` modules):

- **Speaking an order has no permission of its own**: staff need exactly `order.create`, as
  when tapping items, because speech only builds a **draft** (nothing stored, no order
  created); the order is created only when that person reviews it and submits through the
  order API, with every permission/price check any order gets. The `kitchen` role lacks
  `order.create`, so it never sees the mic button.
- **QR guests** do not sign in: they use the table token as for QR ordering, need
  `qr_ordering` + `voice_ordering` + the `guestVoice` setting enabled, and have tighter
  limits (≤ 20 portions per item, lines ≤ the QR order cap, 20 requests/min per table + IP).
- **Kitchen screen**: `kitchen.view` to see tickets and hear them read; `kitchen.update_status`
  to change status — without it the kitchen screen is view-only (no status buttons, and the
  API refuses too). **Read new tickets aloud** exists only on devices in Kitchen & Bar mode
  and is switched on per device (off by default).

Menu (`menu` module, `apps/api/src/modules/catalog`, tested in `apps/api/test/menu.int.test.ts`):

- **One shared menu for the whole store** (`menu.manage`): categories, items, option groups
  and their order are added/edited only by users allowed across **all branches**;
  branch-limited users get `403 branch_forbidden`, and the DB trigger `require_store_wide`
  still blocks it if API code is wrong. A category that still has items cannot be deleted;
  items and options are never deleted but **hidden**, so past orders keep the name + price
  they were ordered at.
- **Branch prices** (`menu.manage`): branch managers set prices for the branches they cover;
  any other branch ⇒ `403 branch_forbidden`.
- **Sold out** (`menu.view` + `menu.toggle_availability`): per branch, only in allowed
  branches (route `/v1/branches/:branchId/menu/availability`, RLS filters too). Cashiers and
  Kitchen/Bar have this permission; waiters do not, so they never see the **Sold out** entry,
  but they still see which items are sold out while ordering.
- **Orders cannot include sold-out items**: the API checks the branch's menu before creating
  an order (`422 validation_failed`: `product_unavailable`, `option_unavailable`,
  `option_required`, `option_too_many`); the DB checks again and copies the name + price
  itself, so a client can neither set prices nor order hidden/sold-out items.
- **Audit & realtime**: every change is audited as `menu.*` (price edits record old → new);
  open screens receive `menu.changed` and reload — store-wide for shared-menu edits, per branch
  for branch prices and sold-out changes.

## Device enrollment and management

- `device.manage` can create activation codes on `/devices`, list devices in the user's
  permitted branches and revoke them. A 10-digit code is HMAC-SHA-256 hashed, shown once and
  expires after 10 minutes; attempts are limited per IP and tenant. Each app stores its own
  random key in Keychain/Keystore.
- App login sends the device ID and key; the API creates a session only for an active device.
  Each session is restricted to the registered branch and surface; revocation ends its sessions
  and realtime connections immediately. Direct app login requires device credentials; web
  sign-in uses a separate BFF endpoint protected by a shared server-side secret.

## 3. Permission matrix

Optional `customers`/`appointments` modules currently have admin screens and default to
off. Customers use `customer.view`/`customer.edit`; CSV also needs `customer.export` and
is audited. Resources use `resource.view`/`resource.manage`; appointments use
`appointment.view`/`appointment.edit`. APIs enforce tenant/branch scope, module access
and mutation versions; appointment realtime exposes identifiers only to authorized
connections. Industry preview/change requires `settings.manage`; applying uses step-up
and does not delete data or bypass module permissions.

New flows: POS/waiter QR review requires `qr_ordering.confirm` and `order.view` for
details. Shift screens and cash collection operate on the user's own shift;
the web **Shifts** history (blind count while a shift is open) needs `shift.view_all`; web
**Printers** needs `printer.manage` and **QR ordering** needs `qr_ordering.manage`. Cash collection requires
`payment.collect` + `shift.open`; web reports require `report.view`, and CSV also needs
`report.export`. Approved cash vouchers do not yet have a UI.

⚠ = sensitive permission: the action is audited; money/inventory operations require a
different approver from the person performing the action (four-eyes, enforced by DB).

| Permission                        | Module       | ⚠   | owner | manager | cashier | waiter | kitchen |
| --------------------------------- | ------------ | --- | ----- | ------- | ------- | ------ | ------- |
| `dashboard.view`                  | core         |     | ✓     | ✓       |         |        |         |
| `settings.manage`                 | core         | ⚠   | ✓     |         |         |        |         |
| `staff.manage`                    | core         | ⚠   | ✓     | ✓       |         |        |         |
| `role.manage`                     | core         | ⚠   | ✓     |         |         |        |         |
| `branch.manage`                   | core         | ⚠   | ✓     |         |         |        |         |
| `device.manage`                   | core         | ⚠   | ✓     | ✓       |         |        |         |
| `module.configure`                | core         | ⚠   | ✓     |         |         |        |         |
| `text.customize`                  | core         |     | ✓     | ✓       |         |        |         |
| `audit.view`                      | core         |     | ✓     | ✓       |         |        |         |
| `insight.view`                    | core         |     | ✓     | ✓       |         |        |         |
| `customer.view`                   | customers    |     | ✓     | ✓       |         |        |         |
| `customer.edit`                   | customers    |     | ✓     | ✓       |         |        |         |
| `customer.export`                 | customers    | ⚠   | ✓     | ✓       |         |        |         |
| `resource.view`                   | appointments |     | ✓     | ✓       |         |        |         |
| `resource.manage`                 | appointments |     | ✓     | ✓       |         |        |         |
| `appointment.view`                | appointments |     | ✓     | ✓       |         |        |         |
| `appointment.edit`                | appointments |     | ✓     | ✓       |         |        |         |
| `menu.view`                       | menu         |     | ✓     | ✓       | ✓       | ✓      | ✓       |
| `menu.manage`                     | menu         |     | ✓     | ✓       |         |        |         |
| `menu.toggle_availability`        | menu         |     | ✓     | ✓       | ✓       |        | ✓       |
| `order.view`                      | orders       |     | ✓     | ✓       | ✓       | ✓      | ✓       |
| `order.create`                    | orders       |     | ✓     | ✓       | ✓       | ✓      |         |
| `order.update`                    | orders       |     | ✓     | ✓       | ✓       | ✓      |         |
| `order.split_merge`               | orders       |     | ✓     | ✓       | ✓       |        |         |
| `order.void_item`                 | orders       | ⚠   | ✓     | ✓       |         |        |         |
| `order.discount`                  | orders       | ⚠   | ✓     | ✓       |         |        |         |
| `table.view`                      | tables       |     | ✓     | ✓       | ✓       | ✓      |         |
| `table.manage`                    | tables       |     | ✓     | ✓       |         |        |         |
| `table.transfer`                  | tables       |     | ✓     | ✓       | ✓       | ✓      |         |
| `payment.collect`                 | payments     |     | ✓     | ✓       | ✓       |        |         |
| `payment.refund`                  | payments     | ⚠   | ✓     | ✓       |         |        |         |
| `payment.confirm_manual_transfer` | vietqr       | ⚠   | ✓     | ✓       |         |        |         |
| `printer.manage`                  | printing     |     | ✓     | ✓       |         |        |         |
| `kitchen.view`                    | kitchen      |     | ✓     | ✓       | ✓       | ✓      | ✓       |
| `kitchen.update_status`           | kitchen      |     | ✓     | ✓       |         |        | ✓       |
| `payout_account.manage`           | vietqr       | ⚠   | ✓     |         |         |        |         |
| `shift.open`                      | shifts       |     | ✓     | ✓       | ✓       |        |         |
| `shift.close`                     | shifts       |     | ✓     | ✓       | ✓       |        |         |
| `shift.view_all`                  | shifts       |     | ✓     | ✓       |         |        |         |
| `cash_voucher.create`             | shifts       | ⚠   | ✓     | ✓       | ✓       |        |         |
| `cash_voucher.approve`            | shifts       | ⚠   | ✓     | ✓       |         |        |         |
| `report.view`                     | reports      |     | ✓     | ✓       |         |        |         |
| `report.export`                   | reports      | ⚠   | ✓     | ✓       |         |        |         |
| `inventory.view`                  | inventory    |     | ✓     | ✓       |         |        |         |
| `inventory.manage`                | inventory    |     | ✓     | ✓       |         |        |         |
| `inventory.adjust`                | inventory    | ⚠   | ✓     | ✓       |         |        |         |
| `qr_ordering.manage`              | qr_ordering  |     | ✓     | ✓       |         |        |         |
| `qr_ordering.confirm`             | qr_ordering  |     | ✓     | ✓       | ✓       | ✓      |         |
| `einvoice.issue`                  | einvoice     | ⚠   | ✓     | ✓       | ✓       |        |         |
| `einvoice.configure`              | einvoice     | ⚠   | ✓     |         |         |        |         |

## 4. How permissions are calculated (every request)

```text
effective permissions = (user's role permissions) ∩ (permissions in enabled tenant modules)
route access = route declares a policy ∧ route module enabled
               ∧ permission granted ∧ URL branch is allowed
```

- Disable a module ⇒ all its permissions immediately become ineffective at the API, not
  merely hidden in navigation.
- A route without an access rule is **denied** (fail-closed; tests enumerate all routes
  and the allowlist of public routes).
- Branch scope is additionally enforced by DB RLS (`app.branch_allowed()`), even if API
  code is wrong.
- Hiding unauthorized navigation in web/app is **for usability only**; the API + DB make
  the final authorization decision.
