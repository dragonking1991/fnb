---
applyTo: "apps/admin-web/**,apps/order-web/**,packages/web-kit/**"
---
# Next.js 16 BFF, Security & UX Standards

## BFF & Security (ADR 0004, SECURITY.md)
- **HttpOnly Cookies Only**: All auth sessions in `admin-web` MUST live in server-side `HttpOnly`, `Secure`, `SameSite` cookies via Next.js Server Actions / BFF routes. NEVER expose access/refresh tokens to browser JS or `localStorage`.
- **Web-Kit**: Route all API calls, CSP nonces, security headers, validated client IP forwarding, and i18n formatting through `packages/web-kit`.

## UX, Localization & Offline Web POS (UX.md, I18N.md, KNOWN_LIMITATIONS.md)
- **I18N & Tenant Text Overrides**: Use `packages/i18n` (`vi`/`en`) and respect `tenant_texts` overrides (reloading on `config.changed` events). Never hardcode user-facing copy.
- **Design Tokens**: Style with Tailwind v4 mapped to `packages/design-tokens` supporting both light and dark modes.
- **Web POS Offline Outbox (`admin-web`)**:
  - Store queued mutations in `localStorage` under `fnb.pos.v1.outbox.<userId>` (cap at 200 items, fixed `Idempotency-Key`, FIFO flush every 15s).
  - Allow offline queueing ONLY for: orders, kitchen status, shift open/close, cash vouchers. Keep payments, voids, discounts, table merge/split, and QR confirmations strictly online.
  - Clear cached floor/bill/kitchen views on sign-out while preserving user-scoped outbox safely.
- **Guest QR (`order-web`)**: Mobile-first lightweight UI; poll `/live` every 15s (active order) or 30s (idle), pause when `document.hidden`, and refresh menu when `menuStamp` changes.
- **File Split Pattern**: Keep files `<= 300` lines by isolating Server Actions (`actions.ts`), sub-components (`components/*`), and hooks (`hooks/*`).
