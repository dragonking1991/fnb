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
   bottom button, safe-area padding). The phone bottom bar holds at most 5 items; with more,
   it keeps 4 (pinned screens first) plus **More**, which opens the full list.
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

## 5. Voice ordering & kitchen screen

**Voice ordering** (the same bottom sheet in the staff app and on the guest web):

1. **Never send an order straight from speech.** Speak → the heard sentence appears (editable,
   or type instead) → **Find dishes** builds a list of dishes + quantities + notes → the user
   edits/removes each line → **Add to order** (app) / **Add to my order** (guest) → review the
   cart/order → only then send.
2. **Uncertainty must show.** A line that is a guess (partial/approximate match, quantity
   capped, unusually long note, low recognition confidence) carries a **Check this** tag (icon
   - text), with "Heard: …" and **Or did you mean:** suggestions to swap the dish in one tap.
     Unrecognised dishes, sold-out dishes and over-long orders are reported separately, right in
     the sheet.
3. **Layered noise handling** (no DSP filter — see [ADR 0008](adr/0008-voice-ordering.md) for
   why):
   - on-screen tips ("Somewhere noisy? Keep the microphone close…") and an example sentence
     built from the shop's own menu;
   - listening stops when the speaker pauses (app: 3 s of silence, 6 s if nothing was heard
     yet; web: as the browser decides), after 20 s at most even if the noise never stops;
   - only noise captured (no letters/digits) ⇒ "We couldn't hear that clearly…", no API call;
   - recognition confidence < 0.6 or an unfinished phrase ⇒ every line of that sentence gets
     **Check this** and "That was hard to hear (maybe noise)" is shown;
   - the server drops hesitations ("ờ", "ừm", "uh"…); notes longer than 8 words are flagged
     for checking.
4. **Spoken language** is chosen separately (Tiếng Việt / English) and defaults to the UI
   language. Unsupported browser (e.g. Firefox) ⇒ the mic is hidden, typing still works;
   mic blocked ⇒ instructions to allow it, and type instead. One line states plainly that
   speech is turned into text on the device (possibly through Google/Apple services) and only
   the text is sent.

**Kitchen screen (KDS)**:

1. **One tile** per table (or takeaway order), longest wait first. A tile shows the table name
   (up to 2 lines; takeaway shows "Takeaway" + the order code on its own line), the table's
   slowest status, the item count and the ticket age — **≥ 10′ amber, ≥ 20′ red with an alarm
   clock icon**, refreshed every 30 s.
2. Adaptive layout: the column count follows the screen width **and the system text size**
   (larger text ⇒ fewer, wider columns); each row is as tall as its tallest tile, so no text is
   clipped at 130–200% text size.
3. Tap a tile ⇒ the table page: each ordering round, each item with its notes, **Start / Mark
   ready / Served** buttons, **Mark all ready**. Mis-tap ⇒ **Undo** within 5 s; "Served" is
   final, so it is only sent to the server once the 5 s undo window ends.
4. **Read aloud** (a button pinned to the bottom of the table page) reads the items still to
   cook: "Table B1. 2 Phở bò, note: ít hành. 1 Trà đá"; tap again to **Stop reading**. Kitchen
   & Bar devices have a **Read new tickets aloud** switch (per device, off by default): new
   tickets are read one after another, never interrupting. A device without a voice for the
   language ⇒ says so instead of staying silent.
5. A new ticket always shows a "New ticket · {table}" banner for 8 s (even when not reading
   aloud); after the network drops and returns ⇒ automatic reload; failed load ⇒ the last data
   stays on screen with a warning, pull down to retry.

## 6. Menu, options & sold out

**Picking options** (the same sheet in the staff app and on the guest web):

1. An item with options opens a sheet when tapped; an item without options is still added in
   one tap. Each group states its rule in words ("Required · pick 1", "Optional · up to 3").
   Pick-one groups use radio buttons (optional groups add "None"); pick-many groups use
   checkboxes, and once the maximum is reached the remaining boxes are locked.
2. Required groups **come preselected** with their first options on sale (as many as the
   minimum), so a usual order is still just **Add**; sold-out options are tagged **Sold out**
   and cannot be picked.
3. Extra prices show next to each option (+5,000 ₫); the button at the bottom of the sheet
   always shows the **total for the picks and quantity**, spanning the full width — the label
   may shorten, the price is never cut off.
4. Rules not met ⇒ shown only after Add is pressed (nothing is red when the sheet opens), right
   at the group to fix (icon + text), and the user is taken to the first group to fix (the app
   scrolls to it, the web moves focus there).
5. The same item + the same options ⇒ one line; the line lists the chosen options, tap it to
   **Change options**. An option that just ran out or changed ⇒ the line is flagged "tap to
   choose again" and cannot be sent until it is picked again.

**Marking sold out** (the admin web's Sold out tab and the app's Sold out screen work the same
way):

1. Every item and every option (listed by group) has a switch; search by name without
   diacritics; filter **All / Sold out**; the header counts what is sold out.
2. A switch flips **as soon as it is tapped**; saving runs in the background, one change after
   another in the order they were made. A failed save ⇒ the switch flips back and "Couldn't
   save the change…" is shown; a change the server refuses ⇒ the reason is shown and the menu
   reloads.
3. While filtering to "Sold out", an entry put back on sale **stays where it is** until the
   filter changes, so the list never jumps under the finger and a mis-tap can be undone at once.
4. An item that is on sale but whose required option group has run out entirely is flagged
   "Can't be ordered: a required option group has run out", because guests still cannot order
   it.
5. **Put all back on sale** always asks first, listing exactly the items/options that will come
   back (options with their group, e.g. "L · Size"); Cancel sends nothing.
6. Every change gets a short message with an icon ("Phở bò marked sold out." / "Phở bò is back
   on sale."). The app reloads on `menu.changed` and when the network returns; a failed load ⇒
   the last data stays with a warning, pull down to retry. The admin web has a **Refresh**
   button.

**Editing the menu** (admin web):

- Users who do not cover every branch see a note explaining why they can only look — the menu
  is shared by the whole store — and what they can still do (branch prices, sold out).
- Categories, items, groups and options are reordered with labelled arrow buttons (no
  drag-and-drop) and saved only on **Save order**. Hidden entries are tucked away by default
  behind a "Show {count} hidden entries" switch.
- A category that still has items (hidden ones included) cannot be deleted, and the message
  says what to do (move them to another category first). An empty branch price = sell at the
  store price.

## 7. Device enrollment

- Admin web `/devices`: choose a branch, name and role; the 10-digit code appears once with its
  10-minute expiry. Revocation asks for confirmation and explains that the device is signed out
  immediately.
- The app has a separate **Activate this device** sign-in flow: enter the restaurant code and
  activation code; errors do not reveal the code's state. The per-device key is stored in
  Keychain/Keystore, not preferences.
- After sign-in, the device can select only the surface matching its registered role; the API
  enforces both surface and branch, rather than relying on hidden UI choices.

## 8. QR confirmation, shifts and reports

- POS/waiter apps have a per-branch QR queue; tap an order to review all items,
  options and notes before confirming. Network failures preserve the request key for
  safe retry; changed orders are reloaded. Reconnect reloads the queue and floor plan.
- **Shift** operates on the signed-in user's own drawer. Enter opening cash; on close,
  enter the counted cash before seeing expected cash. Expected, counted and difference
  appear only after the server successfully commits the close; failed saves retain input.
- Web `/reports` filters by branch and dates (1–93 days). Net receipts use payment dates
  in the branch timezone; top items use fully paid orders' closing dates.
  CSV export needs a separate permission; failures are shown instead of downloading an empty file.
- Cash collection UI, MoMo Business, Owner app reports and guest live updates remain on
  the roadmap; the cash API is not a complete payment UI flow.

## 9. Reference screenshots

Login, Dashboard, Modules (toggle with dependency explanations), Custom text (HTML blocked
inline), and guest QR ordering (light/dark, vi/en, bottom sheet, order confirmation, voice
ordering) have been checked in a browser in both themes and locales. The app's kitchen screen
has been checked at phone and tablet sizes, light/dark, at 130% and 200% text size. The admin
menu (all three tabs, marking an option sold out and back on sale) and the guest option sheet
(sold-out options locked, preselection, total on the button, changing options from the cart)
have been checked in both themes and locales.

## 10. Speed & mobile UX first (mandatory checklist)

The main users hold a phone in one hand, at peak hours, on a flaky network. Every feature must
pass this checklist (DoD item 9 in [ROADMAP.md](ROADMAP.md)). Budgets are measured on a
mid-range Android phone (4 GB RAM), profile/release build, 4G network:

| Area                   | Budget                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| App open (cold start)  | ≤ 2 s to the first usable screen; show cached data first, refresh in the background             |
| Tap feedback           | ≤ 100 ms visible response (pressed state, in-button spinner, optimistic change)                 |
| Navigation / scrolling | 60 fps, smooth scrolling through 500-row lists (`ListView.builder`, never build the whole list) |
| Main tasks             | ≤ 3 taps for frequent work (ordering, booking, check-in, taking payment)                        |
| Read APIs              | p95 ≤ 300 ms in-region; pages of ≤ 50 rows; return only the fields the screen needs             |
| Guest / admin web      | LCP ≤ 2.5 s, INP ≤ 200 ms on 4G; guest web first-load JS ≤ 150 KB gzip                          |
| Slow / no network      | Keep last data with a warning; safe retries with Idempotency-Key; never lose entered data       |

Mobile presentation rules:

- Primary actions sit in the **thumb zone** (bottom of the screen), touch targets ≥ 48 dp; no
  action is reachable only by hover or long-press.
- Money/quantity input uses a **numeric keypad**; suggest common amounts; format money while
  typing.
- Update **optimistically** where safe (switches, kitchen status) with undo; money actions wait
  for server confirmation but lock the button so nothing is sent twice.
- Skeletons instead of blank screens; errors say what to do and offer a retry button.
- Images always have fixed dimensions and are resized/cached; lists never load originals.
- Never block the UI thread with heavy work (large JSON parsing, PDF/print image rendering) —
  run it in an isolate.

How to check: Flutter DevTools (profile mode) and integration-test traces for start/scroll
times; Lighthouse for web. CI declares Android smoke gates: arm64 APK ≤ 50 MiB and the
median of five emulator `am start -W` runs ≤ 5 seconds. This is **not** a measurement of
Flutter reaching a usable screen within 2 seconds on hardware; the first CI run after
adding the scanner is also unverified. Frame/jank, iOS and web-bundle benchmarks remain;
track [KL-12/KL-20](KNOWN_LIMITATIONS.md).

## 11. Convenience and recovery

- **Admin header:** 44 px controls, non-shrinking icons and single-line labels; mobile
  navigation has reserved space. Long names/roles truncate visually but retain full
  accessible names and tooltips. Search/sign-out use icons on narrow screens; themes use
  a native mobile selector or three desktop icons; languages display as VI/EN.
- **Setup:** the dashboard checks only steps the user may manage, within accessible
  branches. Percent complete comes from saved data; API failures are explicit and never
  count as complete. This is not a certification that the shop is ready to trade.
- **Undo:** draft/voice-line removal has a five-second recovery window. Voids wait five
  seconds before sending; undo or sheet dismissal cancels the send without bypassing the
  separate approver.
- **Network loss:** server status and pending kitchen sends are explicit. Open an
  unknown-outcome send to retry its unchanged payload/Idempotency-Key. Editing stays
  locked; no automatic retries or payment queue. The queue is session-only
  ([KL-19](KNOWN_LIMITATIONS.md)), not complete offline-first support.
- **Browser-only web (`/pos`, `/kitchen`):** a **Connected / Offline / Syncing** badge with
  **waiting** and **refused** counts opens the queue (**Send now**, **Discard this action**).
  Orders, kitchen statuses, shift open/close and cash vouchers are kept durably in the browser and
  sent in order when back online (every 15 seconds, stopping at a network error so order is kept).
  Money actions, move/merge/split and QR confirmation are disabled offline with the reason shown.
  Old data shows its saved time; queued orders appear in the bill with a waiting label. Limits:
  [KL-39](KNOWN_LIMITATIONS.md).
- **One-hand/large text:** per-device controls; one-hand mode lowers content when the
  keyboard is closed; large text is at least 130% without shrinking system text. Haptics
  follow successful kitchen sends/payments only.
- **Guest total:** open from a table bill; the large amount follows the live balance due.
  Speech uses the UI language and stops when the amount changes, the app backgrounds or
  the screen closes; unavailable voices and stop failures are explicit. This is not a
  payment QR display.
- **Scan table:** camera or pasted link; never fetch the scanned URL. The API resolves
  only an active table token in the selected tenant/branch. Always confirm branch/table
  names, recheck modules/permissions and never create a session or send an order.
- **Pins:** store routes only, scoped to tenant/user and device/browser; current nav
  determines visible entries. Unpin is available; admin exposes storage errors and
  corrupt-data reset.
- **Bulk changes:** preview affected count and names. If an admin restore batch fails,
  stop immediately and show the saved count and failed batch names; no full-success
  message or automatic retry.
- **Context:** app table empty/error/access states and admin errors/404 give a next step
  in customizable vi/en text. Return links use permitted nav; guidance never suggests
  blindly repeating an unknown-outcome transaction.

## 12. MVP guide: cash vouchers and owner app

1. A manager enables **Shifts** and **Reports**, assigns branches and permissions.
   POS needs `shift.open`, `cash_voucher.create`; the approver needs `cash_voucher.approve`.
2. Staff open their shift on POS, then **Cash vouchers**: select branch, in/out, amount,
   category and reason, then **Submit for approval**. This records drawer movements,
   not sales. Every amount needs approval; no threshold-based auto-approval.
3. An uncertain result locks the fields. **Try again** sends the identical payload/
   idempotency key. Never create a replacement voucher blindly. After leaving the
   screen/restarting, refresh and check the list first; retry keys are not persisted.
4. A different person signs into admin → **Cash vouchers**, selects the branch, checks
   amount/category/reason, chooses **Approve** or **Reject**, then confirms again.
   Self-decisions are forbidden and decisions are final. Only approved vouchers affect
   drawer cash; rejected vouchers do not. This is not a cash-handover workflow.
5. Before closing, resolve pending vouchers, then enter the actual counted cash.
   Expected cash/difference appear only after a successful close; there is no mid-shift
   expected-cash endpoint.
6. In **Owner** mode → **Dashboard**, select a branch for net receipts, fully paid
   orders today and occupied tables. Dates use the branch timezone; UTC snapshot time
   is shown. Refresh follows events/reconnect and at most 30 seconds while visible.
   These are not accounting revenue or a substitute for payment reconciliation.
7. **Reports** supports branch/date ranges up to 93 days. Initial dates are today in
   UTC; the API interprets report dates in the branch timezone. View day/method, shift
   and paid-item sections; export CSV on web with `report.export`. Loading failures
   are explicit, never replaced with zero or sample values disguised as real data.
8. A single-person shop needs another authorized approver; do not bypass four-eyes.
   Physical-device checks and internal release remain per [ARCHITECTURE §6](ARCHITECTURE.md).
