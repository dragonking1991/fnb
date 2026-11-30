# ADR 0001 — NestJS (TypeScript) backend instead of Go

- Status: Accepted · Date: 2026-11-26

## Context

The product needs a multi-tenant API with substantial business logic, a small team, and
shared types with two Next.js web apps and the Flutter app (through code generation).

## Decision

Use NestJS 12 (ESM) + strict TypeScript. Share Zod contracts from
`packages/contracts` across the API and web apps, and generate Dart from them.

## Consequences

- (+) One language for API + web; standard DI, guards, and pipes; large ecosystem.
- (−) Lower raw performance than Go — offset with Fastify, efficient SQL queries, and
  horizontal scaling.
- Security invariants do not rely on the framework: they live in the DB (RLS, triggers)
  and tests.
