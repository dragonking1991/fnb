import { describe, expect, it } from 'vitest';
import { PERMISSION_KEYS } from './permissions.js';
import { DEFAULT_ROLE_PERMISSIONS, canGrantPermissions } from './roles.js';

describe('roles', () => {
  it('seeds only catalog permissions and keeps payout/module control owner-only', () => {
    for (const perms of Object.values(DEFAULT_ROLE_PERMISSIONS)) {
      for (const p of perms) expect(PERMISSION_KEYS).toContain(p);
    }
    expect(DEFAULT_ROLE_PERMISSIONS.owner).toEqual(PERMISSION_KEYS);
    expect(DEFAULT_ROLE_PERMISSIONS.manager).not.toContain('payout_account.manage');
    expect(DEFAULT_ROLE_PERMISSIONS.manager).not.toContain('module.configure');
  });

  it('prevents privilege escalation when granting roles', () => {
    const manager = new Set<string>(DEFAULT_ROLE_PERMISSIONS.manager);
    expect(canGrantPermissions(manager, DEFAULT_ROLE_PERMISSIONS.cashier)).toBe(true);
    expect(canGrantPermissions(manager, DEFAULT_ROLE_PERMISSIONS.owner)).toBe(false);
    const cashier = new Set<string>(DEFAULT_ROLE_PERMISSIONS.cashier);
    expect(canGrantPermissions(cashier, ['order.view'])).toBe(false);
  });
});
