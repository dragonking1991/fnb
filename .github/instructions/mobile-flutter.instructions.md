---
applyTo: "apps/mobile/**"
---
# Flutter Multi-Mode POS / Waiter / KDS / Owner App Standards

- **Generated Assets**: Consume DTOs, permissions, i18n messages, and design tokens exclusively from `lib/generated` (`pnpm codegen`). Never edit generated files manually.
- **Single App, Multi-Mode**: Respect surface/mode switching (`POS`, `Waiter`, `KDS`, `Owner`) driven by `app-config` permissions and enabled `tenant_modules`.
- **Print Hub (LAN ESC/POS)**:
  - Only enable Print Hub when `payment.collect` permission is present and local printers are configured.
  - Poll `GET /v1/branches/:b/print-jobs/pending` on connect and every 45s as fallback to Socket.io `print.job`.
  - Route kitchen tickets by category station (`kitchen` vs `bar` + `cashier`); retry TCP 9100 failures at 2s and 5s before surfacing manual retry UI; always call `POST .../printed` after successful raster/ASCII output.
- **Accessibility & Devices**: Support dynamic text scaling from **130% to 200%** without layout overflow (`UX.md`), handle intermittent LAN/WAN drops gracefully, and inject `API_URL` via `--dart-define`.
- **File Split Pattern**: Keep Dart files `<= 300` lines by separating state controllers, section widgets, and hardware/printer adapters.
