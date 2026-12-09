import { describe, expect, it } from 'vitest';
import { MODULE_CATALOG, getModule, parseModuleSettings } from './catalog.js';
import { MODULE_KEYS } from './keys.js';
import { PERMISSIONS } from '../permissions.js';
import { PLANS } from '../surfaces.js';

const rank = (p: (typeof PLANS)[number]) => PLANS.indexOf(p);

describe('module catalog invariants', () => {
  it('defines every module key exactly once', () => {
    expect(MODULE_CATALOG.map((m) => m.key).sort()).toEqual([...MODULE_KEYS].sort());
  });

  it('classifies modules by architecture independently of subscription tier', () => {
    expect(
      MODULE_CATALOG.filter((m) => m.layer === 'core')
        .map((m) => m.key)
        .sort(),
    ).toEqual(['core', 'payments']);
    expect(
      MODULE_CATALOG.filter((m) => m.layer === 'shared')
        .map((m) => m.key)
        .sort(),
    ).toEqual([
      'appointments',
      'cashbook',
      'customers',
      'online_booking',
      'reminders',
      'reports',
      'shifts',
    ]);
    expect(MODULE_CATALOG.every((m) => ['core', 'shared', 'vertical'].includes(m.layer))).toBe(
      true,
    );
  });

  it('has an acyclic dependency graph of known modules', () => {
    const visiting = new Set<string>();
    const done = new Set<string>();
    const visit = (key: (typeof MODULE_KEYS)[number]): void => {
      if (done.has(key)) return;
      expect(visiting.has(key), `cycle through ${key}`).toBe(false);
      visiting.add(key);
      for (const dep of getModule(key).dependsOn) visit(dep);
      visiting.delete(key);
      done.add(key);
    };
    MODULE_KEYS.forEach(visit);
  });

  it('never depends on a module from a higher plan or a disableable one when core', () => {
    for (const m of MODULE_CATALOG) {
      for (const depKey of m.dependsOn) {
        const dep = getModule(depKey);
        expect(rank(dep.tier), `${m.key} -> ${depKey}`).toBeLessThanOrEqual(rank(m.tier));
        if (!m.canDisable) expect(dep.canDisable, `${m.key} -> ${depKey}`).toBe(false);
      }
    }
  });

  it('only exposes nav entries guarded by permissions of the same module', () => {
    const seen = new Set<string>();
    for (const m of MODULE_CATALOG) {
      for (const n of m.nav) {
        expect(n.route.startsWith('/')).toBe(true);
        expect(n.labelKey).toMatch(
          /^(?:(?:[a-z][A-Za-z0-9]*\.)?nav\.|terms\.(?:client|appointment|resource)s$)/,
        );
        const id = `${n.surface}:${n.route}`;
        expect(seen.has(id), `duplicate nav ${id}`).toBe(false);
        seen.add(id);
        if (n.requires) expect(PERMISSIONS[n.requires].module).toBe(m.key);
      }
    }
  });

  it('validates module settings strictly and applies defaults', () => {
    expect(parseModuleSettings('qr_ordering', {})).toEqual({
      ok: true,
      value: { requireStaffOpenedSession: true, autoConfirm: false, maxItemsPerOrder: 20 },
    });
    expect(parseModuleSettings('qr_ordering', { autoConfirm: true, evil: 1 }).ok).toBe(false);
    expect(parseModuleSettings('printing', { paperWidthMm: 72 }).ok).toBe(false);
    expect(parseModuleSettings('menu', { anything: true }).ok).toBe(false);
  });

  it('sanitizes and caps order quick notes', () => {
    const parsed = parseModuleSettings('orders', { quickNotes: ['  Ít đá ', 'Mang về'] });
    expect(parsed.ok && parsed.value['quickNotes']).toEqual(['Ít đá', 'Mang về']);
    expect(parseModuleSettings('orders', {}).ok && true).toBe(true);
    expect(parseModuleSettings('orders', { quickNotes: ['Ít đá', 'ÍT ĐÁ'] }).ok).toBe(false);
    expect(parseModuleSettings('orders', { quickNotes: ['x'.repeat(41)] }).ok).toBe(false);
    expect(
      parseModuleSettings('orders', { quickNotes: Array.from({ length: 13 }, (_, i) => `n${i}`) })
        .ok,
    ).toBe(false);
    expect(parseModuleSettings('orders', { quickNotes: ['   '] }).ok).toBe(false);
  });
});
