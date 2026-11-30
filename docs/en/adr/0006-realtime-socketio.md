# ADR 0006 — Server-push realtime with Socket.io

- Status: Accepted · Date: 2026-11-26

## Context

POS/KDS/waiter need updates in < 1 second; clients include Flutter and web; the system
must scale across multiple instances.

## Decision

Use Socket.io with `websocket` transport only, `/realtime` path, and Redis adapter. The
server assigns rooms based on token + surface + permissions (tenant, branch, KDS, print
station, payment review). Clients **do not send business events** — all changes go through
permission-checked REST endpoints. Disconnect when tokens expire; limit packet size/rate.

## Consequences

Business logic stays in REST (easy to test, idempotent); realtime is notification-only.
