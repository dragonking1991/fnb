# ADR 0007 — Flutter stack: material_ui, Riverpod 3, go_router

- Status: Accepted · Date: 2026-11-27

## Context

Flutter 3.47+ separates Material from the core SDK (`package:flutter/material.dart` is
deprecated). The app needs easy DI/testing, guarded navigation, and few dependencies
(supply-chain security).

## Decision

Use `material_ui` (publisher flutter.dev), `flutter_riverpod` 3 (Notifier/AsyncNotifier,
retry only network errors), `go_router` 18 (session + device-mode guards),
`flutter_secure_storage`, `shared_preferences` (key allowlist), `http`, and
`socket_io_client`. One app, multiple modes (surfaces).

## Consequences

Screens are registered in `ScreenRegistry`; if the app does not yet have a screen for a
server-provided route, it displays “Coming soon”, so enabling a new module does not break
older app versions.
