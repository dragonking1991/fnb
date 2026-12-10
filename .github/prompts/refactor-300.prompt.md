---
mode: "agent"
agent: "fnb-architect"
description: "Skill: Decompose files exceeding 300 lines into clean, architecture-compliant modules."
---
Inspect the target file(s) or all recently modified files (`git diff --name-only`) and check line counts (`wc -l`).
For every source file exceeding **300 lines**:
1. Analyze responsibilities inside the file and plan cohesive splits matching the layer's pattern:
   - `apps/api`: `<feature>.controller.ts`, `<feature>.service.ts`, `<feature>.repository.ts`, `<feature>.policy.ts`, `<feature>.mapper.ts`.
   - `admin-web` / `order-web`: `actions.ts`, `components/*`, `hooks/*`, `utils/*`.
   - `apps/mobile`: state controllers, section widgets, hardware/printer adapters.
   - `packages/contracts`: per-domain schema/permission modules re-exported from `index.ts`.
2. Preserve all public exports, `Database.withTenant` boundaries, `AccessGuard` policies, and `apps/* -> packages/*` dependency direction.
3. Re-run `wc -l` and `pnpm lint` / `pnpm codegen:check` to confirm every file is `<= 300` lines and builds cleanly.
