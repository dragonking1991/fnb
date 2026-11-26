import { MODULE_CATALOG, getModule, type NavEntry } from './catalog.js';
import type { ModuleKey } from './keys.js';
import { PERMISSIONS, type PermissionKey } from '../permissions.js';
import type { Plan, Surface } from '../surfaces.js';

const PLAN_RANK: Record<Plan, number> = { core: 0, standard: 1, pro: 2 };

export function isEntitled(plan: Plan, key: ModuleKey): boolean {
  return PLAN_RANK[getModule(key).tier] <= PLAN_RANK[plan];
}

export interface TenantModuleOverride {
  readonly key: ModuleKey;
  readonly enabled: boolean;
  readonly sortOrder?: number | null;
}

/**
 * Effective module set for a tenant: plan entitlement ∩ tenant toggles,
 * then any module whose dependency is missing is dropped (fail closed).
 * Non-disableable modules are always on when entitled.
 */
export function resolveEnabledModules(
  plan: Plan,
  overrides: readonly TenantModuleOverride[],
): Set<ModuleKey> {
  const toggles = new Map(overrides.map((o) => [o.key, o.enabled]));
  const enabled = new Set<ModuleKey>();
  for (const m of MODULE_CATALOG) {
    if (!isEntitled(plan, m.key)) continue;
    if (!m.canDisable || (toggles.get(m.key) ?? m.defaultEnabled)) enabled.add(m.key);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const key of enabled) {
      if (getModule(key).dependsOn.some((d) => !enabled.has(d))) {
        enabled.delete(key);
        changed = true;
      }
    }
  }
  return enabled;
}

export type ModuleToggleCheck =
  | { ok: true; enabled: Set<ModuleKey> }
  | {
      ok: false;
      reason: 'not_entitled' | 'cannot_disable' | 'missing_dependencies' | 'has_dependents';
      modules: ModuleKey[];
    };

/** Validates a single enable/disable request against plan and dependencies. */
export function checkModuleToggle(
  plan: Plan,
  current: ReadonlySet<ModuleKey>,
  key: ModuleKey,
  enable: boolean,
): ModuleToggleCheck {
  const m = getModule(key);
  if (enable) {
    if (!isEntitled(plan, key)) return { ok: false, reason: 'not_entitled', modules: [key] };
    const missing = m.dependsOn.filter((d) => !current.has(d));
    if (missing.length > 0) return { ok: false, reason: 'missing_dependencies', modules: missing };
    return { ok: true, enabled: new Set([...current, key]) };
  }
  if (!m.canDisable) return { ok: false, reason: 'cannot_disable', modules: [key] };
  const dependents = MODULE_CATALOG.filter(
    (d) => current.has(d.key) && d.dependsOn.includes(key),
  ).map((d) => d.key);
  if (dependents.length > 0) return { ok: false, reason: 'has_dependents', modules: dependents };
  const next = new Set(current);
  next.delete(key);
  return { ok: true, enabled: next };
}

/** A permission is effective only if its owning module is enabled. */
export function effectivePermissions(
  granted: Iterable<string>,
  enabled: ReadonlySet<ModuleKey>,
): Set<PermissionKey> {
  const result = new Set<PermissionKey>();
  for (const p of granted) {
    if (!Object.hasOwn(PERMISSIONS, p)) continue;
    const key = p as PermissionKey;
    if (enabled.has(PERMISSIONS[key].module)) result.add(key);
  }
  return result;
}

export interface NavItem extends NavEntry {
  readonly moduleKey: ModuleKey;
}

/**
 * Navigation for one surface: only enabled modules, only entries the user
 * is permitted to see, ordered by tenant override → catalog order → route.
 */
export function buildNavigation(
  surface: Surface,
  enabled: ReadonlySet<ModuleKey>,
  permissions: ReadonlySet<string>,
  sortOverrides: ReadonlyMap<ModuleKey, number> = new Map(),
): NavItem[] {
  const rows: { item: NavItem; base: number }[] = [];
  for (const m of MODULE_CATALOG) {
    if (!enabled.has(m.key)) continue;
    const override = sortOverrides.get(m.key);
    for (const entry of m.nav) {
      if (entry.surface !== surface) continue;
      if (entry.requires && !permissions.has(entry.requires)) continue;
      rows.push({
        item: { ...entry, order: override ?? entry.order, moduleKey: m.key },
        base: entry.order,
      });
    }
  }
  return rows
    .sort(
      (a, b) =>
        a.item.order - b.item.order || a.base - b.base || a.item.route.localeCompare(b.item.route),
    )
    .map((r) => r.item);
}
