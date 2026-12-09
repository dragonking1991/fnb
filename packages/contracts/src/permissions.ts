import type { ModuleKey } from './modules/keys.js';

export interface PermissionMeta {
  /** Module that owns the permission; a disabled module disables its permissions. */
  readonly module: ModuleKey;
  /**
   * Sensitive actions (money, stock, security). The UI marks them, the API
   * audits them and — where configured — requires a second person's approval.
   */
  readonly sensitive: boolean;
}

/**
 * Permission catalog: `resource.action`. Keys are persisted in tenant roles,
 * so never rename — deprecate and add new keys instead.
 */
export const PERMISSIONS = {
  'dashboard.view': { module: 'core', sensitive: false },
  'settings.manage': { module: 'core', sensitive: true },
  'staff.manage': { module: 'core', sensitive: true },
  'role.manage': { module: 'core', sensitive: true },
  'branch.manage': { module: 'core', sensitive: true },
  'device.manage': { module: 'core', sensitive: true },
  'module.configure': { module: 'core', sensitive: true },
  'text.customize': { module: 'core', sensitive: false },
  'audit.view': { module: 'core', sensitive: false },
  /** Read-only configuration/status graph; each metric still needs its own view permission. */
  'insight.view': { module: 'core', sensitive: false },
  'customer.view': { module: 'customers', sensitive: false },
  'customer.edit': { module: 'customers', sensitive: false },
  'customer.export': { module: 'customers', sensitive: true },
  'resource.view': { module: 'appointments', sensitive: false },
  'resource.manage': { module: 'appointments', sensitive: false },
  'appointment.view': { module: 'appointments', sensitive: false },
  'appointment.edit': { module: 'appointments', sensitive: false },
  'cashbook.view': { module: 'cashbook', sensitive: true },
  'cashbook.create': { module: 'cashbook', sensitive: true },
  'cashbook.approve': { module: 'cashbook', sensitive: true },
  'cashbook.manage': { module: 'cashbook', sensitive: false },
  'message.view': { module: 'reminders', sensitive: true },
  'message.manage': { module: 'reminders', sensitive: false },
  'booking.manage': { module: 'online_booking', sensitive: false },
  'treatment_package.view': { module: 'treatment_packages', sensitive: false },
  'treatment_package.sell': { module: 'treatment_packages', sensitive: true },
  'treatment_package.refund_request': { module: 'treatment_packages', sensitive: true },
  'treatment_package.refund_approve': { module: 'treatment_packages', sensitive: true },
  'membership.view': { module: 'memberships', sensitive: false },
  'membership.sell': { module: 'memberships', sensitive: true },
  'membership.freeze': { module: 'memberships', sensitive: true },
  'trainer_shift.manage': { module: 'trainer_shifts', sensitive: false },
  'patient_record.view': { module: 'patient_records', sensitive: true },
  'patient_record.edit': { module: 'patient_records', sensitive: true },
  'patient_record.consent': { module: 'patient_records', sensitive: true },
  'recall.manage': { module: 'recall', sensitive: true },
  'quote.view': { module: 'quotes', sensitive: false },
  'quote.manage': { module: 'quotes', sensitive: true },
  'project.manage': { module: 'project_milestones', sensitive: false },
  'installment.view': { module: 'installment_billing', sensitive: true },
  'installment.reconcile': { module: 'installment_billing', sensitive: true },

  'menu.view': { module: 'menu', sensitive: false },
  'menu.manage': { module: 'menu', sensitive: false },
  'menu.toggle_availability': { module: 'menu', sensitive: false },

  'order.view': { module: 'orders', sensitive: false },
  'order.create': { module: 'orders', sensitive: false },
  'order.update': { module: 'orders', sensitive: false },
  'order.split_merge': { module: 'orders', sensitive: false },
  'order.void_item': { module: 'orders', sensitive: true },
  'order.discount': { module: 'orders', sensitive: true },

  'table.view': { module: 'tables', sensitive: false },
  'table.manage': { module: 'tables', sensitive: false },
  'table.transfer': { module: 'tables', sensitive: false },

  'payment.collect': { module: 'payments', sensitive: false },
  'payment.refund': { module: 'payments', sensitive: true },

  'printer.manage': { module: 'printing', sensitive: false },

  'kitchen.view': { module: 'kitchen', sensitive: false },
  'kitchen.update_status': { module: 'kitchen', sensitive: false },

  'payout_account.manage': { module: 'vietqr', sensitive: true },
  'payment.confirm_manual_transfer': { module: 'vietqr', sensitive: true },
  'momo.manage': { module: 'momo', sensitive: true },

  'shift.open': { module: 'shifts', sensitive: false },
  'shift.close': { module: 'shifts', sensitive: false },
  'shift.view_all': { module: 'shifts', sensitive: false },
  'cash_voucher.create': { module: 'shifts', sensitive: true },
  'cash_voucher.approve': { module: 'shifts', sensitive: true },

  'report.view': { module: 'reports', sensitive: false },
  'report.export': { module: 'reports', sensitive: true },

  'inventory.view': { module: 'inventory', sensitive: false },
  'inventory.manage': { module: 'inventory', sensitive: false },
  'inventory.adjust': { module: 'inventory', sensitive: true },

  'qr_ordering.manage': { module: 'qr_ordering', sensitive: false },
  'qr_ordering.confirm': { module: 'qr_ordering', sensitive: false },

  'einvoice.issue': { module: 'einvoice', sensitive: true },
  'einvoice.configure': { module: 'einvoice', sensitive: true },
} as const satisfies Record<string, PermissionMeta>;

export type PermissionKey = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export function isPermissionKey(value: string): value is PermissionKey {
  return Object.hasOwn(PERMISSIONS, value);
}

/** Modules that must be enabled for every given permission to be usable. */
export function modulesForPermissions(permissions: readonly PermissionKey[]): ModuleKey[] {
  return [...new Set(permissions.map((p) => PERMISSIONS[p].module))];
}
