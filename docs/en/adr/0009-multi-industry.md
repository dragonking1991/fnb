# ADR 0009 — Multi-industry platform: shared core + industry packs

- Status: Accepted · Catalog and terminology foundation in progress · Date: 2026-12-07

## Context

The foundation currently serves food & beverage. Many small service businesses share about
80% of their needs: **appointments, customers, income/expenses, reminders and message
notifications**, on top of the existing staff/roles/branches/payments/reports. Only about 20% is
industry-specific workflow and wording:

| Industry                         | Shared core                                  | Specific part (industry pack)                                 |
| -------------------------------- | -------------------------------------------- | ------------------------------------------------------------- |
| Spa / Beauty                     | Appointments, customers, cashbook, reminders | **Treatment packages** (N sessions, deduct per visit, expiry) |
| Clinic / Dental                  | Appointments, customers, cashbook, reminders | **Patient records**, **follow-up recall**                     |
| PT / Yoga / Pilates studio       | Appointments, customers, cashbook, reminders | **Trainer shifts**, **memberships** (sessions/duration)       |
| Interior / Repair / Small agency | Customers, cashbook, reminders, messages     | **Quotes**, **milestone progress**, **installment billing**   |
| F&B (current)                    | Customers, cashbook, shifts, reports         | Menu, tables, kitchen, QR ordering, voice                     |

Each account must choose and change its own feature mix without splitting into several
products or branching code by industry.

## Decision

1. **Three module tiers in the same catalog** (`packages/contracts/src/modules/catalog.ts`):
   - `core`: platform (tenant, staff, roles, branches, payments, audit, i18n).
   - `shared`: for every industry — `customers`, `appointments`, `cashbook`, `reminders`,
     `messaging`, plus the existing `shifts` and `reports`.
   - `vertical`: industry-specific — `treatment_packages`, `patient_records`, `recall`,
     `trainer_shifts`, `memberships`, `quotes`, `project_milestones`, `installment_billing`,
     and the existing F&B modules (`menu`, `tables`, `kitchen`, `qr_ordering`, …).

   Plan gating, dependencies and toggling (`checkModuleToggle`) stay the same for all tiers; the
   API remains the enforcement point.

2. **An industry preset is data, not a code branch.** Each industry is a declaration in
   `packages/contracts/src/industries/catalog.ts`: default modules, default module settings, a
   terminology pack, navigation order per surface, role templates and sample data. It is
   chosen at sign-up; afterwards the owner toggles individual modules as today. Changing
   industry requires re-authentication and **deletes no data** — disabled modules are only
   hidden and refused by the API. Core code contains **no** `if (industry === …)` checks;
   CI enforces this with lint/grep.

3. **Terminology in three layers:** base translations (vi/en) → industry terminology pack →
   account overrides (the existing text override mechanism). Keys are neutral, e.g.
   `terms.resource` = "Table" / "Bed" / "Dental chair" / "Trainer"; `terms.client` =
   "Customer" / "Patient" / "Member"; `terms.site` = "Restaurant" / "Location" / "Clinic".
   Sensitive keys (security and legal notices) stay locked as today.

4. **Data: generic core tables + industry-pack tables, no EAV.**
   - Core: `customers`, `resources` (people/rooms/chairs/machines), `resource_availability`,
     `appointments` (double booking prevented in the DB by an exclusion constraint on a
     `tstzrange` per resource), `reminder_jobs`, `message_outbox`; money uses
     `payments`/`cash_vouchers`.
   - Industry packs: their own migrations, composite `(tenant_id, id)` foreign keys to core
     tables, `FORCE` RLS like every other table.
   - Custom fields (if needed): typed definitions (text/number/date/select), at most 20 per
     entity, validated in the API (Zod generated from the definition) and in the DB; never used
     for money, state or data that reports must query.

5. **Code organized by module, side by side:** API `apps/api/src/modules/<module>`, app
   `apps/mobile/lib/features/<module>`, web `apps/admin-web/src/app/(app)/<route>`. Screens
   register through the existing registry (routes without a screen stay hidden). Surfaces stay
   (`admin`, `pos`, `waiter`, `kds`, `owner`) with display names from the terminology pack; a
   customer booking portal is a separate public web app (like QR ordering).

6. **Reminders & messages through an outbox.** `message_outbox` is written in the same
   transaction as the business change; a worker sends through adapters (Zalo ZNS, SMS, email,
   push) with idempotency, quiet hours, per-account rate limits and opt-out; only approved
   templates are sent; delivery status is logged without sensitive content.

7. **Health data is sensitive personal data** (Decree 13/2023): patient records use column
   encryption (AES-GCM, key outside the DB, AAD binding tenant + record), dedicated
   `patient_record.view` / `patient_record.edit` permissions, audit of **reads too**, recorded
   consent, exclusion from shared CSV/reports, and never sent in messages.

## Consequences

- (+) One codebase serves many industries; a new industry is mostly a preset + terminology +
  a few specific modules.
- (+) Each account assembles its own mix (e.g. a spa with retail, a café with table booking)
  without a separate build.
- (−) The catalog and test matrix grow: every module is tested with the module disabled, other
  tenants and other branches per the current DoD; presets need a "dependencies satisfied" test.
- (−) Neutral terminology requires disciplined i18n keys; every `terms.*` key must be checked for
  a translation in each pack.
- (−) Medical data raises security/legal requirements; the clinic pack ships only after a
  dedicated security review.

## Rejected alternatives

- **One product fork per industry:** duplicates bug and security fixes.
- **Free-form EAV/JSON for everything:** loses DB constraints, hard to report on, error-prone
  for money.
- **`if industry` scattered through code:** hard to test; every new industry edits the core.
