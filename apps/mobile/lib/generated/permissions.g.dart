// GENERATED CODE - DO NOT MODIFY BY HAND.
// Source: packages/contracts/src/permissions.ts
// Regenerate with `pnpm codegen` (CI runs `pnpm codegen:check`).
// coverage:ignore-file
// ignore_for_file: type=lint

/// Permission keys (`resource.action`). The API is the authority; the app
/// only uses these to hide what the user cannot do.
abstract final class Perm {
  static const String dashboardView = 'dashboard.view';
  static const String settingsManage = 'settings.manage';
  static const String staffManage = 'staff.manage';
  static const String roleManage = 'role.manage';
  static const String branchManage = 'branch.manage';
  static const String deviceManage = 'device.manage';
  static const String moduleConfigure = 'module.configure';
  static const String textCustomize = 'text.customize';
  static const String auditView = 'audit.view';
  static const String customerView = 'customer.view';
  static const String customerEdit = 'customer.edit';
  static const String customerExport = 'customer.export';
  static const String resourceView = 'resource.view';
  static const String resourceManage = 'resource.manage';
  static const String appointmentView = 'appointment.view';
  static const String appointmentEdit = 'appointment.edit';
  static const String menuView = 'menu.view';
  static const String menuManage = 'menu.manage';
  static const String menuToggleAvailability = 'menu.toggle_availability';
  static const String orderView = 'order.view';
  static const String orderCreate = 'order.create';
  static const String orderUpdate = 'order.update';
  static const String orderSplitMerge = 'order.split_merge';
  static const String orderVoidItem = 'order.void_item';
  static const String orderDiscount = 'order.discount';
  static const String tableView = 'table.view';
  static const String tableManage = 'table.manage';
  static const String tableTransfer = 'table.transfer';
  static const String paymentCollect = 'payment.collect';
  static const String paymentRefund = 'payment.refund';
  static const String printerManage = 'printer.manage';
  static const String kitchenView = 'kitchen.view';
  static const String kitchenUpdateStatus = 'kitchen.update_status';
  static const String payoutAccountManage = 'payout_account.manage';
  static const String paymentConfirmManualTransfer = 'payment.confirm_manual_transfer';
  static const String momoManage = 'momo.manage';
  static const String shiftOpen = 'shift.open';
  static const String shiftClose = 'shift.close';
  static const String shiftViewAll = 'shift.view_all';
  static const String cashVoucherCreate = 'cash_voucher.create';
  static const String cashVoucherApprove = 'cash_voucher.approve';
  static const String reportView = 'report.view';
  static const String reportExport = 'report.export';
  static const String inventoryView = 'inventory.view';
  static const String inventoryManage = 'inventory.manage';
  static const String inventoryAdjust = 'inventory.adjust';
  static const String qrOrderingManage = 'qr_ordering.manage';
  static const String qrOrderingConfirm = 'qr_ordering.confirm';
  static const String einvoiceIssue = 'einvoice.issue';
  static const String einvoiceConfigure = 'einvoice.configure';
}

/// Money/stock/security actions: shown with a lock icon, audited server-side.
const Set<String> kSensitivePermissions = {
  'settings.manage',
  'staff.manage',
  'role.manage',
  'branch.manage',
  'device.manage',
  'module.configure',
  'customer.export',
  'order.void_item',
  'order.discount',
  'payment.refund',
  'payout_account.manage',
  'payment.confirm_manual_transfer',
  'momo.manage',
  'cash_voucher.create',
  'cash_voucher.approve',
  'report.export',
  'inventory.adjust',
  'einvoice.issue',
  'einvoice.configure',
};

/// Permission → owning module (a disabled module disables its permissions).
const Map<String, String> kPermissionModule = {
  'dashboard.view': 'core',
  'settings.manage': 'core',
  'staff.manage': 'core',
  'role.manage': 'core',
  'branch.manage': 'core',
  'device.manage': 'core',
  'module.configure': 'core',
  'text.customize': 'core',
  'audit.view': 'core',
  'customer.view': 'customers',
  'customer.edit': 'customers',
  'customer.export': 'customers',
  'resource.view': 'appointments',
  'resource.manage': 'appointments',
  'appointment.view': 'appointments',
  'appointment.edit': 'appointments',
  'menu.view': 'menu',
  'menu.manage': 'menu',
  'menu.toggle_availability': 'menu',
  'order.view': 'orders',
  'order.create': 'orders',
  'order.update': 'orders',
  'order.split_merge': 'orders',
  'order.void_item': 'orders',
  'order.discount': 'orders',
  'table.view': 'tables',
  'table.manage': 'tables',
  'table.transfer': 'tables',
  'payment.collect': 'payments',
  'payment.refund': 'payments',
  'printer.manage': 'printing',
  'kitchen.view': 'kitchen',
  'kitchen.update_status': 'kitchen',
  'payout_account.manage': 'vietqr',
  'payment.confirm_manual_transfer': 'vietqr',
  'momo.manage': 'momo',
  'shift.open': 'shifts',
  'shift.close': 'shifts',
  'shift.view_all': 'shifts',
  'cash_voucher.create': 'shifts',
  'cash_voucher.approve': 'shifts',
  'report.view': 'reports',
  'report.export': 'reports',
  'inventory.view': 'inventory',
  'inventory.manage': 'inventory',
  'inventory.adjust': 'inventory',
  'qr_ordering.manage': 'qr_ordering',
  'qr_ordering.confirm': 'qr_ordering',
  'einvoice.issue': 'einvoice',
  'einvoice.configure': 'einvoice',
};
