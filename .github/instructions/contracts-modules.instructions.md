---
applyTo: "packages/**,tools/codegen/**"
---
# Shared Packages, Contracts & Codegen Standards

- **Zero App Imports**: `packages/*` must remain strictly independent of `apps/*`.
- **Contracts (`packages/contracts`)**: Define permissions, roles, module catalogs/dependencies, Zod DTOs, and RFC 9457 error codes as the single source of truth.
- **Extensions (`EXTENSIONS.md`)**: Keep industry-specific hooks and workflow points decoupled via typed extension interfaces rather than hardcoded conditionals.
- **Codegen (`tools/codegen`)**: Ensure every contract, i18n key, or design token change generates valid, deterministic Dart output (`pnpm codegen` & `pnpm codegen:check`).
- **File Split Pattern**: Split large domain schemas into per-domain modules (`orders.schema.ts`, `payments.schema.ts`, `kitchen.schema.ts`) under `<= 300` lines each.
