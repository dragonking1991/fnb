# Web and app user guide

For owners, managers and staff: how to use the admin web, the guest pages and the POS/phone app, and
how to handle common problems. Every screenshot comes from a real build running on the demo data
(`pnpm db:seed:demo`). Vietnamese original: [docs/vn/USER_GUIDE.md](../vn/USER_GUIDE.md).

> What you see depends on your **role** (see [ROLES.md](ROLES.md)), the **features turned on** (see
> [MODULES.md](MODULES.md)) and the business **industry**. If something in this guide is missing for
> you, see [§9 Troubleshooting](#9-troubleshooting).

## Contents

1. [Try it with demo data](#1-try-it-with-demo-data)
2. [Web: sign-in and basics](#2-web-sign-in-and-basics)
3. [Web: business map](#3-web-business-map)
4. [Web: daily operations](#4-web-daily-operations)
5. [Web: by industry](#5-web-by-industry)
6. [Web: setup](#6-web-setup)
7. [Guest pages](#7-guest-pages)
8. [POS / phone app](#8-pos--phone-app)
9. [Troubleshooting](#9-troubleshooting)
10. [Updating the screenshots](#10-updating-the-screenshots)

## 1. Try it with demo data

```bash
pnpm infra:up
SEED_PASSWORD='dev-password' pnpm db:seed:demo   # development only
```

This creates five businesses, one per industry. Each has three accounts that share the
`SEED_PASSWORD` password:

| Store code      | Industry            | Accounts                                               |
| --------------- | ------------------- | ------------------------------------------------------ |
| `demo-fnb`      | Food & beverage     | `owner`, `manager` (manages the first branch), `staff` |
| `demo-spa`      | Spa / beauty        | same                                                   |
| `demo-clinic`   | Clinic              | same                                                   |
| `demo-fitness`  | Fitness             | same                                                   |
| `demo-services` | Services / projects | same                                                   |

`staff` has the cashier role. Demo data details: [INSIGHTS_GRAPH.md §6](INSIGHTS_GRAPH.md).

## 2. Web: sign-in and basics

### Sign in

Enter the **store code**, **username** and **password**. A mistake always shows the same message,
“Store code, username or password is incorrect.”, so it never reveals which part was right. Repeated
failures are blocked for a while (“Too many requests…”).

| Sign in                                      | Wrong details                                            |
| -------------------------------------------- | -------------------------------------------------------- |
| ![Sign in](../assets/guide/en/web-login.png) | ![Wrong details](../assets/guide/en/web-login-error.png) |

### Dashboard and top bar

![Dashboard](../assets/guide/en/web-dashboard.png)

The top bar, left to right:

- **☰** (narrow screens) opens the side menu.
- **Search** (or `Ctrl+K` / `⌘K`): type a screen name, use ↑/↓ to choose, Enter to open, Esc to
  close. It lists only the screens you may open.
- **Theme**: light, dark or system.
- **Language**: VI / EN.
- **Account** and **Sign out**.

The **Getting started** panel lists the steps still missing (branch, menu, tables and QR, teammates,
payout account); click a step to open the right screen.

The “Today” cards on the dashboard show the branch’s **real figures** for the day (in the branch’s
time zone): revenue, paid orders, average ticket and tables in service (when the floor plan is on).
The “updated …” line tells when the figures were read; click **Refresh** to read them again. With more
than one branch, pick the branch in the box next to it. Date ranges and best sellers are in
**Reports**.

| Search (`Ctrl+K`)                            | Dark theme                               |
| -------------------------------------------- | ---------------------------------------- |
| ![Search](../assets/guide/en/web-search.png) | ![Dark](../assets/guide/en/web-dark.png) |

### Pin the screens you use most

In the side menu, click **Choose pinned screens** and tick the screens you use most; they appear in
the **Pinned screens** group at the top. Pins are saved in this browser for the current account; any
screen you lose access to hides itself. If saving fails, click **Reset pins**.

![Pins](../assets/guide/en/web-pins.png)

### On a phone

The side menu folds into the **☰** button; tables become stacked cards.

| Phone                                      | Menu open                                      |
| ------------------------------------------ | ---------------------------------------------- |
| ![Phone](../assets/guide/en/web-phone.png) | ![Menu](../assets/guide/en/web-phone-menu.png) |

## 3. Web: business map

The **Business map** (`/insights`) draws the running setup as a node-and-link graph: the business,
industry pack, branches, features (core / shared / industry) and roles. Colour shows the kind of
object; the icon shows its status. The top row sums up branches, features on/total and items that
**Needs attention**.

- Drag the background to move; scroll or **+/−** to zoom; press **0** to fit the screen.
- Click a node to see its figures and links in the right panel; **Open this page** goes to the screen
  that manages it.
- Drag a node to pin its position; double-click to release it. Keyboard: Tab to a node, then Enter.
- **Find a node**, filter with **Show object types**, turn on **Show inactive**; **List view (all objects)**
  shows every object as a table.
- It refreshes every minute; **Pause motion and auto-refresh** stops both.
- Managers see only the branches they manage; figures outside their access are hidden.

| Overview                                    | One node                                          |
| ------------------------------------------- | ------------------------------------------------- |
| ![Map](../assets/guide/en/web-insights.png) | ![Node](../assets/guide/en/web-insights-node.png) |

Manager view: ![Manager](../assets/guide/en/web-manager-insights.png)

Full design: [INSIGHTS_GRAPH.md](INSIGHTS_GRAPH.md).

## 4. Web: daily operations

### Menu and tables (food & beverage)

- **Menu**: categories, items, prices, option groups; hide an item instead of deleting it.
- **Tables**: areas and tables. Each table has its own QR code (**Print QR code**). **New code** stops
  the old code at once — use it when a code was photographed or printed by mistake, then print the
  new code and replace it on the table.

| Menu                                     | Tables                                       | Table QR code                               |
| ---------------------------------------- | -------------------------------------------- | ------------------------------------------- |
| ![Menu](../assets/guide/en/web-menu.png) | ![Tables](../assets/guide/en/web-tables.png) | ![QR](../assets/guide/en/web-tables-qr.png) |

### Counter sales on the web (no POS device or app needed)

A shop with no POS device and no phone app can still run a full day in a browser (desktop,
laptop, tablet). Pick a device setup in [INFRASTRUCTURE.md §6](INFRASTRUCTURE.md#6-in-the-shop).

| Page                         | Used by         | What it does                                                                                                  |
| ---------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------- |
| **Point of sale** `/pos`     | Cashier, waiter | Order by table or takeaway, send to kitchen, confirm QR orders, move/merge/split, take payment, shifts, print |
| **Kitchen & bar** `/kitchen` | Kitchen, bar    | See kitchen tickets, tap **Start** / **Mark ready** per item                                                  |

![Counter sales](../assets/guide/en/web-pos.png)

1. **Open a shift**: the bar at the top shows whether a shift is open. Without one you can still
   take orders, but **Take payment** is disabled.
2. **Pick a table** (or **New takeaway order**) → **Order** tab → tap items, change quantities, add
   notes → **Send to kitchen**. Turn on **Print kitchen ticket after sending** if the kitchen uses
   paper tickets.
3. **Bill** tab: the table's rounds, void items, **Discount** (needs an approver), **Print
   pre-bill**, **VietQR**, **Take payment**. Cash has quick note buttons; confirm is enabled only once
   the cash received covers the amount. After payment, use **Print receipt**.

| Table bill                                   | Payment                                        |
| -------------------------------------------- | ---------------------------------------------- |
| ![Bill](../assets/guide/en/web-pos-bill.png) | ![Payment](../assets/guide/en/web-pos-pay.png) |

**QR orders, moving, merging, splitting**

![QR requests](../assets/guide/en/web-pos-qr.png)

- A guest orders by QR: the **QR requests** card appears at the top of the left column and the
  table shows **New QR order**. Click the request → check items, options and notes (the waiting
  round is always first) → **Confirm & send to kitchen**. If the guest has just changed the order,
  the page says so and reloads so you confirm the latest version. QR orders are only accepted while
  the table is open (in service).
- **Move table**: moves the whole bill to an **available** table. **Merge tables**: merges into a
  table **in service**. The dialog lists only valid tables and the confirm button reads “→ table”.
- **Split bill** (on a round): pick the lines to move to a separate bill on the same table; at least
  one line must stay. Only rounds with no payment and no discount can be split.
- A table with a QR order waiting for confirmation cannot be moved or merged — confirm it first.

**When the connection drops**

![Offline on the web](../assets/guide/en/web-pos-offline.png)

- The top shows **Connected** / **Offline** / **Syncing…** and how many actions are **waiting**.
  Click it to open **Sync queue on this device**, **Send now** or **Discard this action**.
- Still works offline: ordering and sending to the kitchen, kitchen statuses, shift open/close,
  cash vouchers, printing. Actions are saved in the browser and sent in order when the connection
  returns (retry every 15 seconds); each carries a duplicate-proof key, so a resend never creates a
  second order.
- Needs a connection: payment, void, discount, move/merge/split, QR confirmation — those buttons
  are disabled offline. Bills and the floor show the last saved copy with its time.
- If the server refuses an action (for example an item just sold out), it moves to **refused** with
  the reason; later actions keep going. Review it, then redo or discard it.
- The page must **already be open** before the connection drops; reloading while offline will not
  open it. The queue is kept per account in that browser: **Sign out** clears the saved floor/bill copies
  but keeps **waiting** actions, which are sent once the same person signs in again in this browser.

**Kitchen display on the web**

![Kitchen display](../assets/guide/en/web-kitchen.png)

Open **Kitchen & bar** on a computer or tablet in the kitchen. Tickets refresh every 5 seconds; tap
**Start** → **Mark ready** (or **Mark all ready**). Offline taps still work and are sent when the
connection returns.

**Printing without a print hub**: the **Print** buttons open the browser's print dialog — use a USB
thermal printer, a network printer or an office printer installed on the computer. Slips are 72 mm
wide (fit 80 mm rolls, still readable on A4). The first time, pick the right printer and turn off
margins/headers in the print dialog.

### Customers, messages, booking

| Customers                                          | Customer messages                                | Online booking                                 |
| -------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------- |
| ![Customers](../assets/guide/en/web-customers.png) | ![Messages](../assets/guide/en/web-messages.png) | ![Booking](../assets/guide/en/web-booking.png) |

- **Customer messages**: the reminder/confirmation queue. Messages go only to customers who agreed to
  receive them.
- **Online booking**: turn on the booking page, choose the services and the people/rooms that take
  bookings, and see what customers booked.

### Money: transfers, cash vouchers, cashbook, reports

| Transfers to review                                      | Cash vouchers                                         |
| -------------------------------------------------------- | ----------------------------------------------------- |
| ![Transfers](../assets/guide/en/web-payments-review.png) | ![Vouchers](../assets/guide/en/web-cash-vouchers.png) |

| Cashbook                                         | Reports                                        |
| ------------------------------------------------ | ---------------------------------------------- |
| ![Cashbook](../assets/guide/en/web-cashbook.png) | ![Reports](../assets/guide/en/web-reports.png) |

- **Transfers to review**: money reached the account but could not be matched to an order (wrong
  amount, wrong receiving account). Assign it to the right order, or **Set aside**. Each decision is
  final.
- **Cash vouchers** record cash in/out during a shift; the **Cashbook** groups entries by day and
  branch. Staff who may view the cashbook and export reports can press **Export CSV** to
  download every entry in the date range (each export is logged). Check the amount and description before confirming — it cannot be undone.
- **Reports**: revenue, order count and best sellers by date range and branch. Dates follow the
  branch time zone; export CSV on the web.

### Orders, shifts, QR ordering, printers

| Orders                                       | Shifts                                       |
| -------------------------------------------- | -------------------------------------------- |
| ![Orders](../assets/guide/en/web-orders.png) | ![Shifts](../assets/guide/en/web-shifts.png) |

| QR ordering                                            | Printers                                         |
| ------------------------------------------------------ | ------------------------------------------------ |
| ![QR ordering](../assets/guide/en/web-qr-ordering.png) | ![Printers](../assets/guide/en/web-printers.png) |

- **Orders**: one day’s orders for a branch, newest first; filter by day, status and source (POS, QR,
  booking). Click an order code to see its items, voided lines, discount, total and amount paid. The
  page is read-only; work on orders in **Point of sale** (web) or the app. A very busy day shows the newest 200 orders (with a
  note).
- **Shifts**: shifts in a date range (up to 31 days): who opened/closed, opening float, counted cash,
  expected cash and the difference (**Balanced** / **Short** / **Over**). Open shifts hide the expected
  cash (“blind count”) so cashiers count the drawer, not the screen.
- **QR ordering**: how table QR works, **Print QR codes** / **Manage tables**, and today’s QR orders;
  orders **Waiting for confirmation** are confirmed in **Point of sale** on the web, the POS app or the waiter app.
- **Printers**: shows whether a **print hub** (a POS device with “Use this device as the print hub” on)
  is online, how many jobs are waiting, and the print jobs of the last 24 hours (document, orders,
  table, requester, device that printed). Printers and kitchen/bar stations are set up in the app; the
  station for each category is picked in **Menu**.

## 5. Web: by industry

Each industry pack turns on its own screens and renames terms (for example “Customer” becomes
“Patient”).

| Industry | Screens                                       | Images                                                                                                                                                             |
| -------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Spa      | Appointments, Treatment packages, Rooms/staff | ![Appointments](../assets/guide/en/web-appointments.png) ![Packages](../assets/guide/en/web-treatment-packages.png) ![Rooms](../assets/guide/en/web-resources.png) |
| Clinic   | Clinical records, Follow-up                   | ![Records](../assets/guide/en/web-patient-records.png) ![Follow-up](../assets/guide/en/web-recall.png)                                                             |
| Fitness  | Memberships, Trainer shifts                   | ![Memberships](../assets/guide/en/web-memberships.png) ![Trainer shifts](../assets/guide/en/web-trainer-shifts.png)                                                |
| Services | Quotes, Project milestones, Installments      | ![Quotes](../assets/guide/en/web-quotes.png) ![Projects](../assets/guide/en/web-projects.png) ![Installments](../assets/guide/en/web-installments.png)             |

Notes:

- **Clinical records** need the patient’s explicit consent and a dedicated permission; notes are
  encrypted and every read is logged. Notes are append-only — to correct one, add a new note.
- **Follow-up**: store the follow-up date and link an appointment; reminders carry no medical details.
- **Quotes** are versioned and sent to the customer through an expiring link. A new link cancels the
  old one; **Create next version** cancels every old link. An accepted quote becomes a project; the
  **Installments** must add up to the accepted quote.

## 6. Web: setup

### Staff and roles

| List                                       | Add staff                                    | View staff                                     |
| ------------------------------------------ | -------------------------------------------- | ---------------------------------------------- |
| ![Staff](../assets/guide/en/web-staff.png) | ![Add](../assets/guide/en/web-staff-new.png) | ![View](../assets/guide/en/web-staff-view.png) |

- Each person has their own username, a role and the branches they work at.
- You can only assign roles whose permissions **do not exceed** your own.
- When someone leaves: **disable the account** (not delete, so history stays) and revoke the devices
  they used.
- Sensitive actions (changing permissions, locking an owner…) ask for your password again.

**Roles & permissions**: built-in roles are read-only; click **Duplicate** to make your own role.

![Roles](../assets/guide/en/web-roles.png)

### Branches and devices

| Branches                                         | Devices                                        | Activation code                                  |
| ------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------ |
| ![Branches](../assets/guide/en/web-branches.png) | ![Devices](../assets/guide/en/web-devices.png) | ![Code](../assets/guide/en/web-devices-code.png) |

To pair a new POS or phone:

1. Go to **Devices** → **Add device**, choose the branch and the device kind (cashier, waiter,
   kitchen, owner).
2. A **10-digit activation code** appears. It is shown **once** and expires after **10 minutes**.
3. In the app, enter the store code and the activation code (see [§8.1](#81-getting-started)).

If a device is lost or a staff member leaves, click **Revoke device**; the device is signed out at once.

### Features, texts, payout accounts

| Features                                        | Industry pack preview                                  |
| ----------------------------------------------- | ------------------------------------------------------ |
| ![Features](../assets/guide/en/web-modules.png) | ![Preview](../assets/guide/en/web-modules-preview.png) |

- **Features**: turn each module on or off. Dependencies are checked (turn the base module on first;
  a module others depend on cannot be turned off). Changes reach every device within a minute.
- **Industry pack preview** shows what will be turned on and which terms change before you apply it.
- **Custom texts**: change on-screen wording on the VI/EN tabs; search by key or text; filter
  “customized only”; **Save**. Payment and sign-in texts are locked. Guest pages may not show account
  or phone numbers, or payment instructions.
- **Payout accounts**: bank accounts used for VietQR. Adding or changing one must be approved on
  another enrolled device, not the one that sent the request.

| Custom texts                               | Payout accounts                                       |
| ------------------------------------------ | ----------------------------------------------------- |
| ![Texts](../assets/guide/en/web-texts.png) | ![Accounts](../assets/guide/en/web-bank-accounts.png) |

### Activity log and your account

| Activity log                               | Account                                        |
| ------------------------------------------ | ---------------------------------------------- |
| ![Audit](../assets/guide/en/web-audit.png) | ![Account](../assets/guide/en/web-account.png) |

The activity log records who did what, when and on which device — use it to trace a change.

### Without permission

Opening an address you may not use shows the generic “not found” page, which does not reveal whether
that screen exists.

![No access](../assets/guide/en/web-forbidden.png)

## 7. Guest pages

Guests do not sign in. The pages support light/dark and VI/EN.

| Table QR menu                              | Cart                                             | Booking                                          | Quote                                        | Invalid QR                                       |
| ------------------------------------------ | ------------------------------------------------ | ------------------------------------------------ | -------------------------------------------- | ------------------------------------------------ |
| ![Menu](../assets/guide/en/guest-menu.png) | ![Cart](../assets/guide/en/guest-cart-sheet.png) | ![Booking](../assets/guide/en/guest-booking.png) | ![Quote](../assets/guide/en/guest-quote.png) | ![Invalid](../assets/guide/en/guest-invalid.png) |

- **QR ordering**: the guest scans the table code, picks items (or taps **Speak your order**), adds
  notes, and taps **Send order**. The order lands in **QR requests** for staff to confirm; final
  prices are confirmed by the restaurant. **Call staff** and **Request bill** are always available.
- **Booking**: choose a person/room, a date and a free time, then enter name and phone. The reminder
  consent box is never pre-ticked.
- **Quote**: the customer sees the items, the total and the link expiry, and ticks the review box
  before **Accept quote**. Accepting is not a payment.

## 8. POS / phone app

### 8.1. Getting started

| 1. Activate the device                         | 2. Sign in                                   | 3. Choose a work mode                     |
| ---------------------------------------------- | -------------------------------------------- | ----------------------------------------- |
| ![Activate](../assets/guide/en/app-enroll.png) | ![Sign in](../assets/guide/en/app-login.png) | ![Mode](../assets/guide/en/app-setup.png) |

1. **Activate** (once per device): store code + the 10-digit code made on the web **Devices** page.
2. **Sign in** with the store code and the staff member’s username and password.
3. **Choose a mode**: only modes allowed for the activated device kind appear (a cashier device only
   shows “Cashier”). Modes: cashier (POS), waiter, kitchen (KDS), owner.

When a session expires, the app returns to sign-in with the red notice “Your session has expired”.

![Session expired](../assets/guide/en/app-login-expired.png)

### 8.2. Cashier: table → order → payment

| Tables (tablet)                                     | Order                                      | Cart                                           | Bill                                     |
| --------------------------------------------------- | ------------------------------------------ | ---------------------------------------------- | ---------------------------------------- |
| ![Tables](../assets/guide/en/app-tables-tablet.png) | ![Order](../assets/guide/en/app-order.png) | ![Cart](../assets/guide/en/app-order-cart.png) | ![Bill](../assets/guide/en/app-bill.png) |

1. Tap a free table to start an order, or an occupied one to see its bill.
2. Pick items by category, or tap the **microphone** and say the order (for example “two iced milk
   coffees”). The bottom bar shows the item count and total; tap it to send to the kitchen.
3. On the bill: **split**, **void items** (needs an approver beyond your rights), **order more**,
   **discount**, **payment** (cash or VietQR), **guest screen** (full-screen QR) and **print**.
4. A shift must be **open** before taking payment.

### 8.3. Other cashier screens

| QR requests                                           | Sold out                                                 | My shift                                           | Orders                                               |
| ----------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------- |
| ![QR](../assets/guide/en/app-fnb-pos-qr-requests.png) | ![Sold out](../assets/guide/en/app-fnb-pos-sold-out.png) | ![Shift](../assets/guide/en/app-fnb-pos-shift.png) | ![Orders](../assets/guide/en/app-fnb-pos-orders.png) |

| Cash vouchers                                                 | Cashbook                                                 | Printers                                                 | Settings                                                 |
| ------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------- |
| ![Vouchers](../assets/guide/en/app-fnb-pos-cash-vouchers.png) | ![Cashbook](../assets/guide/en/app-fnb-pos-cashbook.png) | ![Printers](../assets/guide/en/app-fnb-pos-printers.png) | ![Settings](../assets/guide/en/app-fnb-pos-settings.png) |

- **QR requests**: confirm or reject orders guests placed themselves.
- **Orders**: today’s orders for the branch with their status (icon + text); filter **In progress** /
  **Paid** / **Cancelled** / **All**, pull down to refresh. Tap an order to see its items and the
  amount paid. The list updates itself when orders or payments come in.
- **Sold out**: switch an item off for now; the guest QR page updates at once.
- **Printers**: turn on “print hub” on one device and assign printers for cashier, kitchen and bar. A
  failed print shows a notice with **Retry**.
- **Settings**: light/dark/system theme, language, switch work mode, one-hand mode, large text, sign
  out.

### 8.4. Waiter, kitchen, owner

| Waiter                                                  | Kitchen (KDS)                                          |
| ------------------------------------------------------- | ------------------------------------------------------ |
| ![Waiter](../assets/guide/en/app-fnb-waiter-tables.png) | ![Kitchen](../assets/guide/en/app-fnb-kds-kitchen.png) |

- **Kitchen**: tickets in order; tap to move status. You can turn on **auto-read new tickets** and
  **voice commands**.

| Dashboard                                                    | Reports                                                  | Customers                                                    | Payout accounts                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------- |
| ![Dashboard](../assets/guide/en/app-fnb-owner-dashboard.png) | ![Reports](../assets/guide/en/app-fnb-owner-reports.png) | ![Customers](../assets/guide/en/app-fnb-owner-customers.png) | ![Accounts](../assets/guide/en/app-fnb-owner-payout-accounts.png) |

Owners approve payout account changes right in the app.

### 8.5. Phone, pins, dark theme

On a phone the bottom bar shows at most 5 items. With more screens it shows 4 (pinned screens first)
plus **More**, which opens the full list. Pin or unpin with the pin icon in the title bar (**Pin this
screen** / **Unpin this screen**).

| Bottom bar + More                        | Tables on a phone                                       | Dark theme                                      |
| ---------------------------------------- | ------------------------------------------------------- | ----------------------------------------------- |
| ![More](../assets/guide/en/app-more.png) | ![Phone](../assets/guide/en/app-fnb-cashier-tables.png) | ![Dark](../assets/guide/en/app-tables-dark.png) |

### 8.6. Industry screens

| Spa                                                                                                                                                                            | Clinic                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| ![Appointments](../assets/guide/en/app-spa-appointments.png) ![Packages](../assets/guide/en/app-spa-treatment-packages.png) ![Rooms](../assets/guide/en/app-spa-resources.png) | ![Records](../assets/guide/en/app-clinic-patient-records.png) ![Follow-up](../assets/guide/en/app-clinic-recall.png) |

| Fitness                                                                                                                             | Services                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Memberships](../assets/guide/en/app-fitness-memberships.png) ![Trainer shifts](../assets/guide/en/app-fitness-trainer-shifts.png) | ![Quotes](../assets/guide/en/app-services-quotes.png) ![Projects](../assets/guide/en/app-services-projects.png) ![Installments](../assets/guide/en/app-services-installments.png) |

## 9. Troubleshooting

![Offline](../assets/guide/en/app-offline.png)

| Situation / message                                                        | Cause                                                                            | What to do                                                                                                                    |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| “Store code, username or password is incorrect.”                           | One of the three is wrong                                                        | Check the store code (lower case, with hyphens). Forgot the password: ask a manager to reset it in **Staff**.                 |
| “Too many requests. Please slow down.”                                     | Too many attempts or requests                                                    | Wait a few minutes and try again.                                                                                             |
| “Your session has expired” / “You were signed out of this device.”         | Expired, or the account/device was disabled or revoked                           | Sign in again. If it keeps happening, ask a manager whether the account or device was disabled/revoked.                       |
| “That code is invalid, expired or already used.” (activation)              | Code older than 10 minutes or already used                                       | Make a new code on the web **Devices** page.                                                                                  |
| “This device is registered for a different role.”                          | The chosen mode does not fit the device kind                                     | Choose the right mode, or revoke and re-activate the device with another kind.                                                |
| The app shows it is offline, with **Try again** / **Sign out**             | No network or the server is not responding                                       | Check Wi-Fi and tap **Try again**. Failed kitchen sends show “… kitchen sends awaiting retry” — retry once online.            |
| Web **Point of sale**/**Kitchen & bar** shows **Offline** with “… waiting” | No network; actions are kept in the browser                                      | Keep working; it sends when back online. Do not reload while offline; before switching people, wait until nothing is waiting. |
| “This needs a connection (payment, void, …)”                               | Payments, voids/discounts, move/merge/split and QR confirmation are never queued | Wait for the connection; print a **pre-bill** for the guest if needed.                                                        |
| The queue has **refused** actions                                          | The server said no (sold out, shift closed, lost permission…)                    | Open the queue to see why, redo the action or **Discard this action**.                                                        |
| “The queue on this device is full.”                                        | More than 200 actions waiting                                                    | Connect to send them; use another device during a long outage.                                                                |
| **Print** on the web prints nothing                                        | Wrong printer or paper size in the print dialog                                  | Pick the thermal/USB printer, turn off margins and headers; test with a pre-bill.                                             |
| A print fails                                                              | Printer off, out of paper, wrong address                                         | Tap **Retry** on the notice; check **Printers**. Only one hub prints each ticket.                                             |
| “Open a shift before taking payment.”                                      | No open shift                                                                    | App: **My shift** → open a shift; web: **Open shift** at the top of **Point of sale**.                                        |
| “The table’s bill just changed…” / “Someone else just changed this.”       | Another device just edited the same order                                        | Review the bill and repeat the action.                                                                                        |
| “The table has a QR order waiting for confirmation.”                       | A guest just sent a QR order                                                     | Confirm or reject it in **QR requests** first.                                                                                |
| A customer paid by transfer but the bill did not close                     | Wrong amount or missing reference                                                | Handle it on the web **Transfers to review** page.                                                                            |
| A table QR leaked and strangers order                                      | The code was photographed                                                        | **Tables** → **New code**, then print the new code.                                                                           |
| Guests see “This QR code is not valid”                                     | Old code replaced, table hidden or wrong link                                    | Print the table’s current code.                                                                                               |
| A screen or button is missing                                              | The feature is off or the role lacks the permission                              | The owner turns it on in **Features** or adds the permission in **Roles & permissions**.                                      |
| An address opens the “not found” page                                      | No permission to view that screen                                                | As above.                                                                                                                     |
| “This feature is turned off.”                                              | The module is off (maybe just changed on the web)                                | Turn it on in **Features**; devices pick up the change within a minute.                                                       |
| **MoMo wallet** is missing                                                 | The MoMo module is off or `momo.manage` is not granted                           | Turn the module on and grant the permission.                                                                                  |
| “Today” card figures look wrong                                            | Another branch is selected, or the figures predate new orders                    | Pick the right branch and click **Refresh**; the day follows the branch’s time zone.                                          |
| **Printers** says “No print hub online” and jobs wait                      | No POS device is acting as the print hub                                         | Open the POS app on the device wired to the printers, go to **Printers** and turn on “Use this device as the print hub”.      |
| “The approver must be someone other…” / “Approve on an enrolled device…”   | The action needs a second person or device to approve                            | Ask a manager/owner to approve on their device.                                                                               |
| “This text is locked for safety.” / “Guest pages can't show account…”      | Safety rules for custom texts                                                    | Keep the `{...}` placeholders; remove account/phone numbers from guest-facing text.                                           |
| “The business must always keep at least one active owner.”                 | Disabling or changing the role of the last owner                                 | Give the owner role to someone else first.                                                                                    |
| A staff member leaves                                                      | —                                                                                | **Staff** → disable the account; **Devices** → revoke the devices they hold.                                                  |
| You need to know who changed what                                          | —                                                                                | Check the **Activity log**.                                                                                                   |

Other known limitations: [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

## 10. Updating the screenshots

Images live in `docs/assets/guide/{vi,en}/`, named `web-*`, `guest-*`, `app-*`.

- **Web/guest**: taken with Playwright against a production build running on the demo data, at
  1440×900 (phone 390×844), once per language.
- **App**: `apps/mobile/guide_shots/guide_shots_test.dart` renders the real `FnbApp` in the test
  environment (no app window opens) against API responses recorded from the demo data:

  ```bash
  cd apps/mobile
  flutter test guide_shots/guide_shots_test.dart --update-goldens \
    --dart-define=SHOTS=/tmp/fnb-shots   # reads fixtures/<profile>.json, writes app/{vi,en}/*.png
  ```

  Options: `--dart-define=LOCALES=vi`, `--dart-define=ONLY=app-login,app-bill`. Requests missing from
  the fixtures are written to `.missing`; run the API on the demo data, then
  `SEED_PASSWORD='…' node guide_shots/record.mjs` to record them, and render again. `guide_shots/` sits outside `test/`, so a normal
  `flutter test` does not run it.

After a significant UI change, retake both languages and update this guide together with the
Vietnamese original.
