# FnB Cloud — mobile app (Flutter)

One app for every in-store device. A device is set up once as **POS
(cashier)**, **waiter**, **kitchen display (KDS)** or **owner**; navigation then
comes from the server (`/v1/app-config?surface=…`): only modules the tenant has
enabled and the user is allowed to use appear, with the tenant's own wording.

## Run

```sh
flutter pub get --enforce-lockfile
flutter analyze
flutter test
# Android emulator → API on the host machine (debug builds only allow plain HTTP to it)
flutter run --dart-define=API_URL=http://10.0.2.2:4000
# Release builds refuse anything but HTTPS
flutter build apk --release --obfuscate --split-debug-info=build/symbols \
  --dart-define=API_URL=https://api.example.com
```

Shared code is generated from `packages/*` — never edit `lib/generated/`; run
`pnpm codegen` at the repo root (CI fails on drift with `pnpm codegen:check`).

## Structure

```
lib/
  main.dart, app/            bootstrap, router (guards), screen registry
  core/                      cross-cutting, no UI
    auth/                    secure token store, session controller
    network/                 API client (refresh rotation, RFC 9457 errors)
    config/                  server app-config + translator provider
    i18n/ text/              translator with validated tenant overrides
    realtime/                socket.io client (websocket only, server push only)
    printing/                ESC/POS builder + LAN printer allowlist
    preferences/ theme/      theme/locale/device mode, Material theme from tokens
    modules/                 nav icons + ScreenRegistry
  features/<feature>/        screens and widgets per feature
  generated/                 tokens, messages, permissions, module catalog
```

Adding a module screen: catalog entry in `packages/contracts` → `pnpm codegen`
→ build the screen under `features/` → register its route in
`app/screens.dart`. Routes the server sends that a build does not know show a
"coming soon" screen, so enabling a module never breaks older app versions.

## Security notes

- Tokens: Keychain / Android Keystore (AES-GCM) via `flutter_secure_storage`;
  Android backups are disabled. Refresh tokens rotate; a rejected refresh ends
  the session.
- Network: HTTPS only in release, system CAs only (Android network security
  config), no redirects followed, 10 s timeouts, relative API paths only.
- Tenant texts are re-validated and rendered as plain `Text` (no HTML widgets).
- Printing: private IPv4 + port 9100 only; text is stripped of control bytes so
  names/notes cannot inject ESC/POS commands (e.g. cash-drawer kick).
- Never launch builds unattended on shared machines; tests run headless.
