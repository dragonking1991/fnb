# Business map (insight graph)

Design of the central, Obsidian-style graph report where owners and managers see their
industry preset, features, branches, roles and live operating status. Vietnamese original:
[../vn/INSIGHTS_GRAPH.md](../vn/INSIGHTS_GRAPH.md).

> **For future AI/dev sessions:** read this whole document before changing the graph. When
> you add modules, metrics or node kinds, or change colours/statuses, update the code **and**
> the matching section here (both languages), then add a row to
> [§9 Change log](#9-change-log).

## 1. Scope

| Scope                                             | Status              | Notes                                                                  |
| ------------------------------------------------- | ------------------- | ---------------------------------------------------------------------- |
| **Tenant** (one business, the viewer's branches)  | ✅ built            | Admin web `/insights`, API `GET /v1/insights/graph`, existing RLS      |
| **Platform console** (operator sees every tenant) | 📐 design only (§7) | Needs separate accounts/MFA/API; no code — never reuse tenant accounts |

The page is read-only. "Open this page" links to the matching management page, where write
permissions are checked as usual.

## 2. Data and API

| Part              | Location                                                             |
| ----------------- | -------------------------------------------------------------------- |
| Contract          | `packages/contracts/src/schemas/insights.ts` (`InsightGraphView`)    |
| Permission        | `insight.view` (module `core`), owner + manager by default           |
| Migration         | `apps/api/db/migrations/0027_insights.sql` — grants existing tenants |
| API               | `apps/api/src/modules/reports/insights.controller.ts`                |
| Integration tests | `apps/api/test/insights.int.test.ts`                                 |
| Navigation        | `core` admin nav `/insights`, icon `network`, order 5                |

### 2.1 Nodes

| `kind`     | `id`             | Source                                              | Size (`weight`)                              |
| ---------- | ---------------- | --------------------------------------------------- | -------------------------------------------- |
| `tenant`   | `tenant:self`    | `tenants` table                                     | 10 (always centred, pinned)                  |
| `industry` | `industry:<key>` | `INDUSTRY_CATALOG` (all five presets)               | 8 when current, otherwise 3                  |
| `module`   | `module:<key>`   | `MODULE_CATALOG` (every module) + `loadModuleState` | 5 vertical / 4 other when on, 2 when off     |
| `branch`   | `branch:<uuid>`  | `branches` **within `principal.branchIds`**         | 4 + log2(1 + orders + appointments + tables) |
| `role`     | `role:<uuid>`    | `roles` — only when the viewer has `role.manage`    | 2 + log2(1 + active users)                   |

### 2.2 Edges

| `kind`     | From → to                                               | Meaning                                          |
| ---------- | ------------------------------------------------------- | ------------------------------------------------ |
| `uses`     | tenant → current industry; tenant → each enabled module | Configuration in effect                          |
| `depends`  | module → required module                                | Catalog `dependsOn`                              |
| `preset`   | industry → `vertical` module                            | Industry modules the preset enables (plan-aware) |
| `operates` | tenant → branch                                         | Branches the viewer may access                   |
| `staffs`   | tenant → role                                           | The business's roles                             |

### 2.3 Statuses

| `status`    | When                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| `ok`        | On/in use with no metric needing attention                                                                   |
| `attention` | A metric with `attention` tone, **or** a module switched on with a dependency off (fact `missingDependency`) |
| `critical`  | A metric with `critical` tone (currently: failed messages)                                                   |
| `off`       | Module off, branch closed, preset not selected, role without users                                           |
| `locked`    | Module outside the plan                                                                                      |

The tenant takes the worst branch/tenant-metric status; a module takes the worst status of
its own metrics.

### 2.4 Metrics — never widen access

A metric is returned only when its **module is enabled** _and_ the viewer **already holds the
permission that shows the same number elsewhere**. Counts only, never content (no customer
names, no clinical text). "Today" uses **each branch's time zone**. All branch figures come
from **one SQL statement** (one snapshot).

| Metric                        | Permission                        | Rolled up to          | Tone when > 0 |
| ----------------------------- | --------------------------------- | --------------------- | ------------- |
| `receiptsTodayVnd`            | `dashboard.view`                  | —                     |               |
| `paidOrdersToday`             | `dashboard.view`                  | `orders`              |               |
| `openTables`                  | `table.view`                      | `tables`              |               |
| `appointmentsToday`           | `appointment.view`                | `appointments`        |               |
| `checkedInToday`              | `appointment.view`                | `appointments`        |               |
| `noShowToday`                 | `appointment.view`                | `appointments`        | attention     |
| `pendingCashbook`             | `cashbook.view`                   | `cashbook`            | attention     |
| `queuedMessages`              | `message.view`                    | `reminders`           |               |
| `failedMessages`              | `message.view`                    | `reminders`           | critical      |
| `activeMemberships`           | `membership.view`                 | `memberships`         |               |
| `activePackages`              | `treatment_package.view`          | `treatment_packages`  |               |
| `overdueRecalls`              | `recall.manage`                   | `recall`              | attention     |
| `openQuotes`                  | `quote.view`                      | `quotes`              |               |
| `acceptedQuotes`              | `quote.view`                      | `quotes`              |               |
| `outstandingInstallmentsVnd`  | `installment.view`                | `installment_billing` |               |
| `staff`                       | `staff.manage`                    | —                     |               |
| `activeDevices`               | `device.manage`                   | —                     |               |
| `customers` (tenant)          | `customer.view`                   | `customers`           |               |
| `transfersToReview` (tenant)  | `payment.confirm_manual_transfer` | `vietqr`              | attention     |
| `users`, `permissions` (role) | `role.manage`                     | —                     |               |

The source of truth is `METRIC_PERMISSION`, `METRIC_MODULE` and `ATTENTION` in the controller.

## 3. Security

- `@RequirePermissions('insight.view')`; data is read inside `withTenant(contextOf(principal))`,
  so RLS blocks other tenants; branches are also filtered by `principal.branchIds`.
- No cross-tenant endpoint. No phone numbers, customer names, clinical note content or payment
  secrets. Branch/role/business names are tenant-entered text rendered as React text, never HTML.
- Integration tests prove 401/403, a branch manager sees only their branch and no roles, and a
  waiter granted `insight.view` still cannot see receipts, appointments or customers.

## 4. UI and UX

Files: `apps/admin-web/src/app/(app)/insights/{page.tsx,insight-graph.tsx}`, force layout
`apps/admin-web/src/lib/insight-graph.ts` (tests `apps/admin-web/test/insight-graph.test.mjs`),
animations in `apps/admin-web/src/app/globals.css` (`insight-` prefix).

### 4.1 Page layout

1. Summary cards: branches, features on/total, items needing attention, last update (live dot).
2. "Needs attention" row: a chip per `attention`/`critical` node — click to fly to it.
3. Graph (SVG) + toolbar: accent-insensitive search, node-kind filters, "Show inactive" switch,
   legend, zoom in/out, fit, pause, refresh.
4. Detail panel (right on desktop, below on mobile): icon, kind, layer, status (icon + text),
   module description, metric grid (warnings tinted), facts, "Open this page", and clickable
   connections to keep exploring (Obsidian-style navigation).
5. "List view": every node by kind — an alternative that needs neither mouse nor graph.

### 4.2 Colour per object (readable in light and dark)

| Object           | Colour    | Icon (Lucide) |
| ---------------- | --------- | ------------- |
| Business         | `#14B8A6` | Building2     |
| Industry preset  | `#8B5CF6` | Layers        |
| Branch           | `#10B981` | Store         |
| Role             | `#EC4899` | ShieldCheck   |
| Core feature     | `#3B82F6` | module icon   |
| Shared feature   | `#06B6D4` | module icon   |
| Industry feature | `#F97316` | module icon   |

Status is **never colour alone**: border + pulsing halo (warning/danger tokens), a "!" badge,
faded dashed nodes when off, and always icon + text in the panel and aria-label.

### 4.3 Interaction and motion

- Hand-written force simulation (repulsion, collision, per-edge-kind springs, weak centring);
  the tenant is pinned at the centre. Positions are written **straight to the DOM each frame**
  (no React re-render), smooth at 60 fps for ~50–150 nodes. Refreshes **keep known positions**,
  so nothing jumps.
- Drag background = pan; wheel/`+`/`−` = zoom around the pointer; `0` = fit; drag a node = pin;
  double-click = release; Tab to a node + Enter = details; Esc = deselect.
- Hover/selection dims unrelated nodes; related edges brighten and flow (dash animation).
- Entrance: nodes pop in in sequence; nodes needing attention emit a ripple; the panel slides up.
- Auto-fit on resize and when the layout settles — stops once the user pans/zooms/drags or
  picks from a list; the "Fit" button turns it back on.
- Module labels hide when zoomed out (< 0.65); inactive labels show only on hover/selection or
  close zoom (> 1.3).
- Auto-refresh every 60 s while the tab is visible (`router.refresh()`); pause stops both motion
  and auto-refresh.
- `prefers-reduced-motion`: the layout settles synchronously; no tweens or animations.

## 5. Extending (checklist)

**Add a metric**

1. Add the key to `InsightMetricKey` (contract).
2. Add it to `METRIC_PERMISSION` (the permission that already shows the number elsewhere),
   `METRIC_MODULE`, `ATTENTION` if needed, and a column in the branch SQL (or tenant query).
3. Label `insights.metrics.<key>` in `packages/i18n/src/locales/{vi,en}/admin.json`.
4. Extend `apps/api/test/insights.int.test.ts` (correct value + hidden without permission).
5. Update the table in §2.4 (vi + en).

**New module**: the graph shows it automatically from `MODULE_CATALOG` (colour by `layer`, icon
by `icon`); add metrics only if it has operating status worth watching.

**New node kind**: contract `INSIGHT_NODE_KINDS`, controller, `KIND_COLOR`/`KIND_ICON`, `RING`
in `insight-graph.ts`, `insights.kinds.*` labels, tables §2.1 + §4.2.

## 6. Demo data

```bash
pnpm infra:up && pnpm build && pnpm db:migrate
SEED_PASSWORD='dev-password' pnpm db:seed:demo
```

`apps/api/src/cli/seed-demo.ts` (refuses `NODE_ENV=production`, idempotent) creates five
businesses, one per industry, with users `owner` / `manager` (first branch) / `staff` (cashier).
Activity is created **through the real API running in-process**, so it passes every permission,
RLS, idempotency and trigger rule:

| Code            | Industry | Data                                                                                         |
| --------------- | -------- | -------------------------------------------------------------------------------------------- |
| `demo-fnb`      | F&B      | Menu, tables, 3 tables with open orders                                                      |
| `demo-spa`      | Spa      | 4 treatment packages, rooms/therapist, today + tomorrow bookings, package check-ins, no-show |
| `demo-clinic`   | Clinic   | Clinical consent, encrypted notes (synthetic text), follow-ups (1 overdue, 1 linked)         |
| `demo-fitness`  | Fitness  | 5 memberships (session/time), trainers, membership check-ins, 1 freeze                       |
| `demo-services` | Services | 3 quotes (1 accepted via the public link, 1 awaiting, 1 draft), milestones, 3 installments   |

Every business: 8 customers (half consent to messages → queued reminders), a cashbook with one
voucher approved by another person and two pending. "Today" figures depend on when you run the
seed: slots already past become check-ins/completions/no-shows.

## 7. Platform console design (not built)

Goal: the SaaS operator sees **all tenants** by industry/plan, health and feature adoption.

- **Separate surface** `apps/ops-web` (own domain, no shared admin cookies) + API `v1/ops/*`.
- **Separate accounts** in `platform_operators` (not tenant users), mandatory MFA (WebAuthn),
  IP allow-list, short sessions, step-up for every export.
- **Database**: new role `fnb_ops` with `SELECT` on **aggregate views** only (counts per
  tenant/branch); no access to business tables, no personal/clinical/secret columns. No new
  `SECURITY DEFINER` without a dedicated review.
- **Graph**: platform → industry → tenant (coloured by industry, sized by 7-day activity) →
  branch; tenant status from failed messages, long-pending transfer reviews, modules on with
  missing dependencies, N days inactive. Reuse `insight-graph.ts` and the graph component
  (extract into a shared package when building).
- **No** "log in as tenant"; detailed data needs a break-glass process with tenant consent, two
  approvers and audit.
- **Audit** every operator view/export; alert on unusual queries.
- Order: (1) aggregate views + `fnb_ops` role + RLS tests; (2) operator auth + MFA; (3) read-only
  API; (4) graph UI; (5) dedicated security review before enabling.

## 8. Current limitations

See KL-37 in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md): 60-second polling (no realtime push),
no history/trends, O(n²) layout suited to ≤ ~300 nodes, platform console not built, checked
only in Chromium (desktop + 390 px, light/dark, vi/en) with no physical devices or screen readers.

## 9. Change log

| Date       | Change                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-09 | First version: API `/v1/insights/graph`, `insight.view` permission (migration 0027), `/insights` page, `db:seed:demo`, platform console design |
