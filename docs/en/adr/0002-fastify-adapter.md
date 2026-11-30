# ADR 0002 — Fastify adapter for NestJS

- Status: Accepted · Date: 2026-11-26

## Context

NestJS 12 recommends its new `NodeAdapter`; Fastify is mature and fast, with built-in body
limits, flexible `trustProxy`, pino logging, and raw-body access for webhooks.

## Decision

Use `@nestjs/platform-fastify`: `bodyLimit` 64 KB,
`routerOptions.maxParamLength` 200, do not trust client-supplied `x-request-id`, accept
only explicit addresses for `trustProxy`, and preserve raw bodies for HMAC verification.

## Consequences

Revisit when NodeAdapter is stable and has equivalent features (rawBody, trusted proxy).
