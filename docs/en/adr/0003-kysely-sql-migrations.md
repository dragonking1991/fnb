# ADR 0003 — Kysely + plain SQL migrations

- Status: Accepted · Date: 2026-11-26

## Context

Security relies heavily on PostgreSQL features (FORCE RLS, RESTRICTIVE policies, money
triggers, column-level GRANTs, `SECURITY DEFINER` functions) that ORMs often hide or
cannot generate.

## Decision

Use numbered, append-only `.sql` migration files with checksums and advisory locks; query
through Kysely (type-safe, no ORM). Lint forbids `sql.raw`.

## Consequences

- (+) Full DB control; SQL is reviewed directly; integration tests prove invariants.
- (−) More SQL to write; table types are declared manually in `schema.ts`.
