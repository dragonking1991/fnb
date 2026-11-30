# UX/UI — principles & design system

Goal: **clean, bright, professional, clear, and hard to mis-tap** — for busy staff with
wet hands and poor kitchen lighting, and for restaurant owners who are not tech-savvy.

## 1. Design tokens (one source for web + app)

`packages/design-tokens/src/tokens.ts` → CSS variables + Tailwind v4 (`bg-surface`,
`text-fg-muted`, `bg-primary-soft`, etc.) and Dart (`FnbPalette`, `FnbSpacing`,
`FnbRadii`, etc.).

| Token group                                                               | Purpose                                 |
| ------------------------------------------------------------------------- | --------------------------------------- |
| `canvas`, `surface`, `surface-muted`                                      | Page background, cards, secondary areas |
| `fg`, `fg-muted`, `line`, `line-strong`                                   | Primary/secondary text, borders         |
| `primary` (+`-soft`)                                                      | Main actions, selected item             |
| `success` / `warning` / `danger` / `info` / `reserved` (+`-soft`, `on-*`) | Statuses                                |
| `ring`                                                                    | Keyboard focus outline                  |

Every background/text pair is **tested for WCAG AA contrast** in both themes. Do not use
hard-coded colors in components.

## 2. Light / dark

- Three choices: **Light**, **Dark**, **System** — in web top bar, guest QR page, and app
  device settings.
- Web: save in a cookie and apply server-side (`<html data-theme>`) ⇒ **no white flash**
  during page load and no inline script (keeps CSP strict).
- App: `ThemeMode` + `ThemeData` generated from tokens, saved on device.

## 3. Presentation rules

1. **One primary action per screen** (solid `primary` button); secondary actions use
   outline/ghost styles.
2. **Status = icon + text + color**; never color alone (color-blind users, kitchen displays).
3. Touch targets ≥ **44 px** (web/guest), **48 px** (app), **56 px** for busy POS screens.
4. Every list has **loading / empty (with guidance) / error (with Retry)** states.
5. Write errors in user language and say **what to do next** (e.g. “Disable QR table
   ordering first”); show beside the problem and hide technical details.
6. Irreversible actions (void, refund, close shift) require confirmation + reason + a
   different approver for ⚠ permissions.
7. Right-align money, use `tabular-nums`, format for locale; totals are always
   server-calculated; guest ordering clearly says “Final price is confirmed by the restaurant”.
8. Responsive layout: web uses sidebar + top bar; app uses **NavigationRail** on tablets
   and **bottom navigation** on phones; guest QR is mobile-first (bottom sheet, fixed
   bottom button, safe-area padding).
9. Tenant-provided text (item names, custom text) may be long: never break the layout.
   **Identifying names** (branch, area, table) must **wrap**
   (`wrap-break-word`), never truncate with “…”; two long names sharing a prefix would
   otherwise look identical. Clamp only supplementary text (address, description).
10. **Pair Lucide SVG icons with labels** wherever people need quick recognition: page
    titles (same icon as navigation), actions (Save, Cancel, Add, Delete…), statuses,
    dialog titles, option groups, empty/error states. Web uses `lucide-react` (SVG); app
    uses `lucide_icons_flutter`; catalog icon names share `IconName` and are mapped 1:1 in
    `apps/admin-web/src/components/icons.tsx` and
    `apps/mobile/lib/core/modules/module_registry.dart` (tested for completeness). Icons
    are decorative (`aria-hidden`); meaning is always in accompanying text. Dangerous
    actions use a danger icon + color (e.g. lock account, delete role).
11. **Reordering without drag-and-drop**: floor-plan “Arrange” mode uses labelled
    buttons (areas: Up/Down; tables: Earlier/Later), keyboard and screen-reader accessible;
    order is persisted only after Save.
12. **Print page** (`/tables/print`): print content only (hide sidebar/top bar with
    `print:hidden`), six cards per A4 page, white background/black text regardless of
    theme; each card has branch, table, area, QR code, and scan instructions in **both
    locales** (including tenant overrides). Never truncate table names: long names reduce
    font size and wrap; scan instructions are limited to two lines per locale; only the
    QR code shrinks to fit the fixed 92 mm card, preventing page overflow and cropped
    diacritics.

## 4. Accessibility (a11y)

- “Skip to main content” link, landmarks (`header`, `nav`, `main`), heading hierarchy;
  option groups use `radiogroup`.
- Icon-only buttons have labels (`aria-label`/`tooltip`); labels include visible text.
- Dynamic announcements (`role="alert"`, `aria-live`, `Semantics(liveRegion)`); move
  focus to results after order submission.
- Respect `prefers-reduced-motion`; use native `<dialog>` (focus trap, Escape key).
- Nested dialogs (e.g. step-up authentication over “Create new QR”): when the top dialog
  closes and focus falls to `body` (its opener is busy/disabled), return focus to the
  still-open dialog underneath, never to the page behind it.
- Disabled inputs must be visibly distinct from editable ones (`surface-muted` background,
  `fg-muted` text, “not allowed” cursor) and remain readable in both themes.
- Run a11y lint (`jsx-a11y`) in CI.

## 5. Reference screenshots

Login, Dashboard, Modules (toggle with dependency explanations), Custom text (HTML blocked
inline), and guest QR ordering (light/dark, vi/en, bottom sheet, order confirmation) have
been checked in a browser in both themes and locales.
