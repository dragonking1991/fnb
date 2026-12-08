import { describe, expect, it } from 'vitest';
import {
  buildNavigation,
  checkModuleToggle,
  effectivePermissions,
  resolveEnabledModules,
} from './resolve.js';
import { DEFAULT_ROLE_PERMISSIONS } from '../roles.js';

describe('resolveEnabledModules', () => {
  it('limits modules to the plan entitlement', () => {
    const core = resolveEnabledModules('core', [{ key: 'inventory', enabled: true }]);
    expect(core.has('inventory')).toBe(false);
    expect(core.has('kitchen')).toBe(false);
    expect(core.has('orders')).toBe(true);
  });

  it('keeps non-disableable modules on and drops modules with missing deps', () => {
    const enabled = resolveEnabledModules('pro', [
      { key: 'orders', enabled: false },
      { key: 'qr_ordering', enabled: true },
      { key: 'tables', enabled: false },
    ]);
    expect(enabled.has('orders')).toBe(true);
    expect(enabled.has('tables')).toBe(false);
    expect(enabled.has('qr_ordering')).toBe(false);
  });
});

describe('checkModuleToggle', () => {
  const current = resolveEnabledModules('pro', []);

  it('rejects enabling a module outside the plan', () => {
    const standard = resolveEnabledModules('standard', []);
    expect(checkModuleToggle('standard', standard, 'inventory', true)).toMatchObject({
      ok: false,
      reason: 'not_entitled',
    });
  });

  it('reports dependents before disabling and refuses core modules', () => {
    const withQr = new Set([...current, 'qr_ordering' as const]);
    expect(checkModuleToggle('pro', withQr, 'tables', false)).toEqual({
      ok: false,
      reason: 'has_dependents',
      modules: ['qr_ordering'],
    });
    expect(checkModuleToggle('pro', current, 'payments', false)).toMatchObject({
      reason: 'cannot_disable',
    });
  });

  it('reports missing dependencies when enabling', () => {
    const noTables = new Set(current);
    noTables.delete('tables');
    expect(checkModuleToggle('pro', noTables, 'qr_ordering', true)).toEqual({
      ok: false,
      reason: 'missing_dependencies',
      modules: ['tables'],
    });
  });
});

describe('navigation & permissions', () => {
  it('only exposes mobile customers when both the module and view permission allow it', () => {
    for (const surface of ['pos', 'waiter'] as const) {
      const modules = resolveEnabledModules('standard', [{ key: 'customers', enabled: true }]);
      expect(
        buildNavigation(surface, modules, new Set(['customer.view'])).map((n) => n.route),
      ).toContain('/customers');
      expect(
        buildNavigation(surface, modules, new Set(['customer.edit'])).map((n) => n.route),
      ).not.toContain('/customers');
      modules.delete('customers');
      expect(
        buildNavigation(surface, modules, new Set(['customer.view'])).map((n) => n.route),
      ).not.toContain('/customers');
    }
  });
  it('only exposes mobile appointments when the module and view permission allow it', () => {
    for (const surface of ['pos', 'waiter'] as const) {
      const modules = resolveEnabledModules('standard', [
        { key: 'customers', enabled: true },
        { key: 'appointments', enabled: true },
      ]);
      const routes = (perms: string[]) =>
        buildNavigation(surface, modules, new Set(perms)).map((n) => n.route);
      expect(routes(['appointment.view'])).toContain('/appointments');
      expect(routes(['appointment.edit'])).not.toContain('/appointments');
      expect(routes(['appointment.view'])).not.toContain('/resources');
      modules.delete('appointments');
      expect(routes(['appointment.view'])).not.toContain('/appointments');
    }
  });
  const enabled = resolveEnabledModules('standard', []);

  it('builds a cashier POS menu without admin-only entries', () => {
    const perms = new Set<string>(DEFAULT_ROLE_PERMISSIONS.cashier);
    const nav = buildNavigation('pos', enabled, perms).map((n) => n.route);
    expect(nav).toEqual([
      '/tables',
      '/orders',
      '/sold-out',
      '/shift',
      '/cash-vouchers',
      '/settings',
    ]);
  });

  it('applies tenant sort overrides', () => {
    const perms = new Set<string>(DEFAULT_ROLE_PERMISSIONS.cashier);
    const nav = buildNavigation('pos', enabled, perms, new Map([['shifts', 1]]));
    expect(nav[0]?.route).toBe('/shift');
  });

  it('drops permissions whose module is disabled', () => {
    const noKitchen = new Set(enabled);
    noKitchen.delete('kitchen');
    const perms = effectivePermissions(['kitchen.view', 'order.view', 'bogus.perm'], noKitchen);
    expect([...perms]).toEqual(['order.view']);
  });
});
