---
mode: "agent"
agent: "fnb-architect"
description: "Skill: Implement or debug Print Hub jobs, LAN TCP 9100 routing, and receipt/kitchen ticket flows."
---
Implement or troubleshoot the Print Hub flow strictly following `docs/ARCHITECTURE.md` (§3.5) and `docs/SECURITY.md`:
1. Backend (`apps/api`): File `print_jobs` inside the **same DB transaction** as order/payment commit; emit `print.job` post-commit; enforce 2-minute claim lease and max 3 claims (`migration 0029`); retain jobs 90 days under RLS.
2. Mobile Print Hub (`apps/mobile`): Require `payment.collect` permission; poll `GET /v1/branches/:b/print-jobs/pending` on connect and every 45s; claim via `POST .../claim` (handle 409 gracefully); route kitchen tickets by category station (`kitchen` vs `bar` + `cashier`); retry TCP 9100 failures at 2s and 5s; confirm via `POST .../printed`.
3. Web POS (`admin-web`): Support 72mm `window.print` (`.fnb-print`) while keeping LAN ESC/POS routed through Print Hub.
4. Verify all modified files remain `<= 300` lines.
