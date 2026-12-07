# Database

PostgreSQL 18, **one shared schema for all tenants**, isolated with Row-Level Security.
Migrations are numbered, append-only plain SQL files in `apps/api/db/migrations`, run
with `pnpm db:migrate` (advisory lock + checksum — edits to an applied migration are
rejected).

## 1. Roles (least privilege)

| Role           | Used by                                         | Permissions                                                                                                                          |
| -------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `fnb_owner`    | Migration job                                   | Owns schema; never used for requests                                                                                                 |
| `fnb_app`      | API runtime                                     | `NOBYPASSRLS`, owns no tables, column-level GRANTs (cannot UPDATE money columns or read `secret_ciphertext`); `statement_timeout 5s` |
| `fnb_platform` | Tenant creation, seeding, back office           | Also subject to RLS (must set context)                                                                                               |
| `fnb_lookup`   | (NOLOGIN) owner of `SECURITY DEFINER` functions | Only 3 lookup functions: `resolve_tenant`, `resolve_qr_token`, `resolve_webhook_endpoint` (`search_path=''`)                         |

## 2. Tenant/branch isolation

```sql
-- Every tenant table:
SELECT app.apply_tenant_rls('orders', 'branch_id');  -- ENABLE + FORCE RLS,
-- tenant_isolation policy: tenant_id = (SELECT app.current_tenant_id())
-- branch_scope policy (RESTRICTIVE): app.branch_allowed(branch_id)
```

The API sets context **inside each transaction** (`Database.withTenant`):
`app.tenant_id`, `app.user_id`, `app.all_branches`, `app.branch_ids` via
`set_config(…, true)` — context ends with the transaction and cannot leak to another
request through the pool. Composite foreign keys `(tenant_id, id)` prevent cross-tenant
references even if application code is wrong.

## 3. Tables by migration

| Migration                      | Tables                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Append-only                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `0001_foundation`              | tenants, branches, users, roles, role_permissions, user_roles, user_branches, auth_sessions, refresh_tokens, devices, tenant_modules, tenant_texts, audit_log, idempotency_keys                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | audit_log                                                    |
| `0002_catalog_orders`          | areas, dining_tables, table_sessions, menu_categories, products, modifiers, product_modifiers, order_counters, orders, order_items, order_item_modifiers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | —                                                            |
| `0003_payments_shifts`         | shifts, bank_accounts, payment_webhook_endpoints, bank_transactions, payment_intents, payments, cash_vouchers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | payments                                                     |
| `0004_inventory_einvoice_sync` | ingredients, recipes, recipe_lines, inventory_transactions, einvoice_configs, einvoices, device_events                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | recipes, recipe_lines, inventory_transactions, device_events |
| `0005_qr_order_caps`           | Index `orders_qr_table_recent` for per-table QR order limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | —                                                            |
| `0006_roles_admin`             | Triggers `roles_guard`, `role_permissions_guard`: API may create/update/delete only `custom_*` roles; seed roles and permissions can be changed only by migration/provisioning; assigned roles cannot be deleted                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | —                                                            |
| `0007_floor_admin`             | `dining_tables.qr_token_ciphertext` column + trigger to erase old ciphertext when hash changes; case-insensitive unique branch/area/table names; rejects control characters; `enforce_floor_caps`; `require_active_branch` prevents new orders/shifts/table sessions in closed branches                                                                                                                                                                                                                                                                                                                                                                                              | —                                                            |
| `0008_kitchen_progress`        | trigger `guard_order_items`: the kitchen can still move items of a paid order but change nothing else and never void them; only the kitchen's moves are allowed — one step back to undo a mis-tap, "served" is final; lines of an unconfirmed order cannot be started; cooking progress no longer recalculates the order's money, only voiding does                                                                                                                                                                                                                                                                                                                                  | —                                                            |
| `0009_menu`                    | modifier_groups, product_modifier_groups, branch_products, branch_modifiers: shared option groups with min/max pick rules, linked to items as whole groups; per-branch prices and sold-out flags (the old `is_available` columns are dropped; only rows that differ from the default are kept); case-insensitive unique category/item/group/option names; `require_store_wide` lets only an all-branches context change the shared menu; `enforce_menu_caps` mirrors `MENU_LIMITS`; `price_order_item` / `price_order_item_modifier` copy name + price from the menu and refuse hidden or sold-out items/options; `check_order_item_options` (deferred) checks group rules at commit | —                                                            |
| `0010_device_enrollment`       | `devices.enrollment_expires_at`, `devices.device_secret_hash`; tenant-scoped device FK on `auth_sessions`; unique index for unused enrollment-code hashes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | —                                                            |
| `0011_shift_payment_lock`      | Locks the shift while recording payments; adds indexes for branch/date sales reports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | —                                                            |
| `0012_industry_preset`         | `tenants.industry_key`, defaults to `fnb`, CHECK-constrained to registered presets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | —                                                            |
| `0013_table_operations`        | order_discounts (approved discount ledger; approver ≠ requester); `guard_orders` lets `discount_vnd` change only with a ledger row in the same transaction; voided lines must name an approver; splitting a bill only **moves** lines (`UPDATE order_id`) between two unpaid rounds of the same table, never re-inserts them (which would re-price)                                                                                                                                                                                                                                                                                                                                  | order_discounts                                              |
| `0014_payment_review_payout`   | `guard_payments`: a transfer payment must equal the incoming amount of its bank transaction; `guard_bank_transactions`: review decisions are final and name the reviewer; `bank_accounts` gains request/approval/disable columns, and `guard_bank_accounts` requires approval on another device enrolled before the request, within 24 hours, followed by a 24-hour cooling-off; disabling is final; staff can only file `pending` requests                                                                                                                                                                                                                                          | —                                                            |
| `0015_print_hub`               | `menu_categories.station` (`kitchen`/`bar`); print_jobs (kitchen ticket/bill/receipt jobs, copies 1–20, unique per kind + rounds + copy); `guard_print_jobs`: rounds must belong to the branch and each job can be claimed once; the app may only write the claim columns                                                                                                                                                                                                                                                                                                                                                                                                            | —                                                            |

## 4. Database-enforced money & state

Migration `0011_shift_payment_lock` adds a `FOR UPDATE` shift lock to
`app.guard_payments`: the shift and payment share the transaction, so closing a drawer
cannot omit a concurrently collected payment. It also adds a
`(tenant_id, branch_id, created_at)` payments index and a paid-order closing-date index
for date-range reports.

- Money is an integer **VND** (`bigint`), with no fractional units.
- `app.guard_orders` trigger: new orders always start at 0; whenever items/payments
  change, totals are **recalculated** from order lines; automatically sets `paid` when
  fully collected; prevents edits to paid/cancelled/invoiced orders; increments `version`
  when totals change (invalidates old VietQR intents).
- `payments`: method-specific CHECKs (bank transfer requires a bank transaction or
  approver; cash must belong to a shift), negative refunds + a different approver, and
  overpayment blocked.
- Order line and option prices (`0009`): triggers copy the name + price from the menu (the
  branch's own price first) whatever the client sends; items/options that are hidden or sold
  out in the branch cannot be ordered, and options can only be added before the kitchen starts
  the line; at commit, every option group of the item must hold between its minimum and
  maximum number of picks.
- `app.guard_shifts`: closed shifts are frozen, expected cash is calculated by the DB,
  and a shift cannot close while vouchers await approval.
- Cash/bank payment APIs and order creation share the table lock. A table session closes
  and the table becomes available only when no `open`, `awaiting_payment` or
  `pending_confirmation` round remains.
- Voids and discounts (`0013`): a voided line names its approver; `discount_vnd` changes
  only with an `order_discounts` row in the same transaction (`xact_id`), and a discount
  never exceeds the subtotal.
- Bank transfers (`0014`): a payment tied to a bank transaction must equal exactly the
  incoming amount the bank reported; matched/ignored transactions cannot be reopened.
- Payout accounts (`0014`): only the trigger decides go-live (≥ 24 hours after approval on a
  POS/owner device other than the requester's, enrolled before the request); disabling is
  irreversible.
- Print jobs (`0015`): the API files jobs; a hub can only write the claimer columns, and a
  second claim is refused (`FN409` → `print_job_claimed`).
- Custom error codes: `FN409` → HTTP 409, `FN422` → HTTP 422.

## 5. Adding a table — example

```sql
-- 0010_loyalty.sql
CREATE TABLE loyalty_cards (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL,
  branch_id  uuid NOT NULL,
  phone_hash bytea NOT NULL CHECK (length(phone_hash) = 32),   -- never store raw phone numbers
  points     integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, branch_id, id),                           -- target for composite FK
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);
SELECT app.apply_tenant_rls('loyalty_cards', 'branch_id');
GRANT SELECT, INSERT, UPDATE (points) ON loyalty_cards TO fnb_app;  -- column-level GRANT
GRANT SELECT, INSERT, UPDATE ON loyalty_cards TO fnb_platform;
```

Then add the type to `apps/api/src/infra/database/schema.ts` and write an integration test
proving tenant B cannot read or write tenant A's data.
