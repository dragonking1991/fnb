import { PERMISSION_KEYS, type PermissionKey } from './permissions.js';
import type { Surface } from './surfaces.js';

export const SYSTEM_ROLE_KEYS = ['owner', 'manager', 'cashier', 'waiter', 'kitchen'] as const;
export type SystemRoleKey = (typeof SYSTEM_ROLE_KEYS)[number];

const MANAGER_EXCLUDED: readonly PermissionKey[] = [
  'settings.manage',
  'role.manage',
  'branch.manage',
  'module.configure',
  'payout_account.manage',
  'momo.manage',
  'einvoice.configure',
  'patient_record.view',
  'patient_record.edit',
  'patient_record.consent',
  'recall.manage',
];

/**
 * Default permission sets seeded for every new tenant. Tenants may clone and
 * customise roles, but can never grant more than the granter holds
 * (see {@link canGrantPermissions}).
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<SystemRoleKey, readonly PermissionKey[]> = {
  owner: PERMISSION_KEYS,
  manager: PERMISSION_KEYS.filter((p) => !MANAGER_EXCLUDED.includes(p)),
  cashier: [
    'menu.view',
    'menu.toggle_availability',
    'order.view',
    'order.create',
    'order.update',
    'order.split_merge',
    'table.view',
    'table.transfer',
    'payment.collect',
    'kitchen.view',
    'shift.open',
    'shift.close',
    'cash_voucher.create',
    'cashbook.create',
    'qr_ordering.confirm',
    'einvoice.issue',
  ],
  waiter: [
    'menu.view',
    'order.view',
    'order.create',
    'order.update',
    'table.view',
    'table.transfer',
    'kitchen.view',
    'qr_ordering.confirm',
  ],
  kitchen: [
    'menu.view',
    'menu.toggle_availability',
    'order.view',
    'kitchen.view',
    'kitchen.update_status',
  ],
};

/** Surfaces a role normally works on (drives the app's start screen). */
export const DEFAULT_ROLE_SURFACES: Record<SystemRoleKey, readonly Surface[]> = {
  owner: ['admin', 'owner', 'pos'],
  manager: ['admin', 'pos', 'waiter', 'kds'],
  cashier: ['pos'],
  waiter: ['waiter'],
  kitchen: ['kds'],
};

/**
 * Privilege-escalation guard: a user may only grant a role whose permissions
 * are a subset of their own, and only if they can manage staff at all.
 */
export function canGrantPermissions(
  granterPermissions: ReadonlySet<string>,
  rolePermissions: readonly string[],
): boolean {
  if (!granterPermissions.has('staff.manage')) return false;
  return rolePermissions.every((p) => granterPermissions.has(p));
}
