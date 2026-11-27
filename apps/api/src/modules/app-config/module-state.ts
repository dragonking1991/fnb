import {
  MODULE_CATALOG,
  isModuleKey,
  parseModuleSettings,
  resolveEnabledModules,
  type ModuleKey,
  type Plan,
} from '@fnb/contracts';
import type { Tx } from '../../infra/database/database.js';

export interface ModuleState {
  readonly enabled: ReadonlySet<ModuleKey>;
  readonly settings: ReadonlyMap<ModuleKey, Record<string, unknown>>;
  readonly sortOrders: ReadonlyMap<ModuleKey, number>;
  readonly toggles: ReadonlyMap<ModuleKey, boolean>;
}

/** Effective module configuration of the tenant in the current RLS context. */
export async function loadModuleState(trx: Tx, plan: Plan): Promise<ModuleState> {
  const rows = await trx
    .selectFrom('tenant_modules')
    .select(['module_key', 'enabled', 'settings', 'sort_order'])
    .execute();
  const known = rows.filter((r) => isModuleKey(r.module_key));
  const toggles = new Map(known.map((r) => [r.module_key, r.enabled]));
  const enabled = resolveEnabledModules(
    plan,
    known.map((r) => ({ key: r.module_key, enabled: r.enabled })),
  );
  const byKey = new Map(known.map((r) => [r.module_key, r]));
  const settings = new Map<ModuleKey, Record<string, unknown>>();
  for (const m of MODULE_CATALOG) {
    const parsed = parseModuleSettings(m.key, byKey.get(m.key)?.settings ?? {});
    // Stored settings that no longer validate fall back to safe defaults.
    const value = parsed.ok
      ? parsed.value
      : (parseModuleSettings(m.key, {}) as { ok: true; value: Record<string, unknown> }).value;
    settings.set(m.key, value);
  }
  const sortOrders = new Map<ModuleKey, number>();
  for (const r of known) if (r.sort_order !== null) sortOrders.set(r.module_key, r.sort_order);
  return { enabled, settings, sortOrders, toggles };
}

export function moduleSetting<T>(state: ModuleState, key: ModuleKey, name: string, fallback: T): T {
  const value = state.settings.get(key)?.[name];
  return (value === undefined ? fallback : value) as T;
}
