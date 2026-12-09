// GENERATED CODE - DO NOT MODIFY BY HAND.
// Source: packages/contracts/src/modules/catalog.ts
// Regenerate with `pnpm codegen` (CI runs `pnpm codegen:check`).
// coverage:ignore-file
// ignore_for_file: type=lint

/// Application surfaces (one UX per job).
enum AppSurface { admin, pos, waiter, kds, owner }

abstract final class ModuleKeys {
  static const String core = 'core';
  static const String menu = 'menu';
  static const String orders = 'orders';
  static const String tables = 'tables';
  static const String payments = 'payments';
  static const String printing = 'printing';
  static const String kitchen = 'kitchen';
  static const String vietqr = 'vietqr';
  static const String shifts = 'shifts';
  static const String reports = 'reports';
  static const String inventory = 'inventory';
  static const String qrOrdering = 'qr_ordering';
  static const String einvoice = 'einvoice';
  static const String voiceOrdering = 'voice_ordering';
  static const String momo = 'momo';
  static const String customers = 'customers';
  static const String appointments = 'appointments';
  static const String cashbook = 'cashbook';
  static const String reminders = 'reminders';
  static const String onlineBooking = 'online_booking';
  static const String treatmentPackages = 'treatment_packages';
  static const String memberships = 'memberships';
  static const String trainerShifts = 'trainer_shifts';
  static const String patientRecords = 'patient_records';
  static const String recall = 'recall';
  static const String quotes = 'quotes';
  static const String projectMilestones = 'project_milestones';
  static const String installmentBilling = 'installment_billing';
  static const List<String> all = ['core', 'menu', 'orders', 'tables', 'payments', 'printing', 'kitchen', 'vietqr', 'shifts', 'reports', 'inventory', 'qr_ordering', 'einvoice', 'voice_ordering', 'momo', 'customers', 'appointments', 'cashbook', 'reminders', 'online_booking', 'treatment_packages', 'memberships', 'trainer_shifts', 'patient_records', 'recall', 'quotes', 'project_milestones', 'installment_billing'];
}

class NavEntryDef {
  const NavEntryDef({
    required this.surface,
    required this.route,
    required this.labelKey,
    required this.icon,
    required this.requires,
    required this.order,
  });

  final AppSurface surface;
  final String route;
  final String labelKey;
  final String icon;

  /// Permission needed to see the entry; null = any signed-in user.
  final String? requires;
  final int order;
}

class ModuleDef {
  const ModuleDef({
    required this.key,
    required this.layer,
    required this.tier,
    required this.canDisable,
    required this.defaultEnabled,
    required this.dependsOn,
    required this.icon,
    required this.labelKey,
    required this.descriptionKey,
    required this.nav,
  });

  final String key;
  final String layer;
  final String tier;
  final bool canDisable;
  final bool defaultEnabled;
  final List<String> dependsOn;
  final String icon;
  final String labelKey;
  final String descriptionKey;
  final List<NavEntryDef> nav;
}

const List<ModuleDef> kModuleCatalog = [
  ModuleDef(
    key: 'memberships',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['appointments'],
    icon: 'book-open',
    labelKey: 'modules.memberships.name',
    descriptionKey: 'modules.memberships.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/memberships', labelKey: 'nav.memberships', icon: 'book-open', requires: 'membership.view', order: 380),
      NavEntryDef(surface: AppSurface.pos, route: '/memberships', labelKey: 'nav.memberships', icon: 'book-open', requires: 'membership.view', order: 380),
      NavEntryDef(surface: AppSurface.owner, route: '/memberships', labelKey: 'nav.memberships', icon: 'book-open', requires: 'membership.view', order: 380),
    ],
  ),
  ModuleDef(
    key: 'trainer_shifts',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['appointments'],
    icon: 'clock',
    labelKey: 'modules.trainer_shifts.name',
    descriptionKey: 'modules.trainer_shifts.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/trainer-shifts', labelKey: 'nav.trainer_shifts', icon: 'clock', requires: 'trainer_shift.manage', order: 381),
      NavEntryDef(surface: AppSurface.pos, route: '/trainer-shifts', labelKey: 'nav.trainer_shifts', icon: 'clock', requires: 'trainer_shift.manage', order: 381),
      NavEntryDef(surface: AppSurface.owner, route: '/trainer-shifts', labelKey: 'nav.trainer_shifts', icon: 'clock', requires: 'trainer_shift.manage', order: 381),
    ],
  ),
  ModuleDef(
    key: 'patient_records',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['customers'],
    icon: 'shield',
    labelKey: 'modules.patient_records.name',
    descriptionKey: 'modules.patient_records.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/patient-records', labelKey: 'nav.patient_records', icon: 'shield', requires: 'patient_record.view', order: 382),
      NavEntryDef(surface: AppSurface.pos, route: '/patient-records', labelKey: 'nav.patient_records', icon: 'shield', requires: 'patient_record.view', order: 382),
      NavEntryDef(surface: AppSurface.owner, route: '/patient-records', labelKey: 'nav.patient_records', icon: 'shield', requires: 'patient_record.view', order: 382),
    ],
  ),
  ModuleDef(
    key: 'recall',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['appointments', 'patient_records'],
    icon: 'bell',
    labelKey: 'modules.recall.name',
    descriptionKey: 'modules.recall.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/recall', labelKey: 'nav.recall', icon: 'bell', requires: 'recall.manage', order: 383),
      NavEntryDef(surface: AppSurface.pos, route: '/recall', labelKey: 'nav.recall', icon: 'bell', requires: 'recall.manage', order: 383),
      NavEntryDef(surface: AppSurface.owner, route: '/recall', labelKey: 'nav.recall', icon: 'bell', requires: 'recall.manage', order: 383),
    ],
  ),
  ModuleDef(
    key: 'quotes',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['customers'],
    icon: 'file-text',
    labelKey: 'modules.quotes.name',
    descriptionKey: 'modules.quotes.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/quotes', labelKey: 'nav.quotes', icon: 'file-text', requires: 'quote.view', order: 384),
      NavEntryDef(surface: AppSurface.pos, route: '/quotes', labelKey: 'nav.quotes', icon: 'file-text', requires: 'quote.view', order: 384),
      NavEntryDef(surface: AppSurface.owner, route: '/quotes', labelKey: 'nav.quotes', icon: 'file-text', requires: 'quote.view', order: 384),
    ],
  ),
  ModuleDef(
    key: 'project_milestones',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['quotes'],
    icon: 'layout-grid',
    labelKey: 'modules.project_milestones.name',
    descriptionKey: 'modules.project_milestones.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/projects', labelKey: 'nav.project_milestones', icon: 'layout-grid', requires: 'project.manage', order: 385),
      NavEntryDef(surface: AppSurface.pos, route: '/projects', labelKey: 'nav.project_milestones', icon: 'layout-grid', requires: 'project.manage', order: 385),
      NavEntryDef(surface: AppSurface.owner, route: '/projects', labelKey: 'nav.project_milestones', icon: 'layout-grid', requires: 'project.manage', order: 385),
    ],
  ),
  ModuleDef(
    key: 'installment_billing',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['project_milestones'],
    icon: 'wallet',
    labelKey: 'modules.installment_billing.name',
    descriptionKey: 'modules.installment_billing.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/installments', labelKey: 'nav.installment_billing', icon: 'wallet', requires: 'installment.view', order: 386),
      NavEntryDef(surface: AppSurface.pos, route: '/installments', labelKey: 'nav.installment_billing', icon: 'wallet', requires: 'installment.view', order: 386),
      NavEntryDef(surface: AppSurface.owner, route: '/installments', labelKey: 'nav.installment_billing', icon: 'wallet', requires: 'installment.view', order: 386),
    ],
  ),
  ModuleDef(
    key: 'customers',
    layer: 'shared',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: [],
    icon: 'users',
    labelKey: 'modules.customers.name',
    descriptionKey: 'modules.customers.description',
    nav: [
      NavEntryDef(surface: AppSurface.pos, route: '/customers', labelKey: 'terms.clients', icon: 'users', requires: 'customer.view', order: 310),
      NavEntryDef(surface: AppSurface.waiter, route: '/customers', labelKey: 'terms.clients', icon: 'users', requires: 'customer.view', order: 310),
      NavEntryDef(surface: AppSurface.owner, route: '/customers', labelKey: 'terms.clients', icon: 'users', requires: 'customer.view', order: 310),
      NavEntryDef(surface: AppSurface.admin, route: '/customers', labelKey: 'terms.clients', icon: 'users', requires: 'customer.view', order: 310),
    ],
  ),
  ModuleDef(
    key: 'appointments',
    layer: 'shared',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['customers'],
    icon: 'clock',
    labelKey: 'modules.appointments.name',
    descriptionKey: 'modules.appointments.description',
    nav: [
      NavEntryDef(surface: AppSurface.pos, route: '/appointments', labelKey: 'terms.appointments', icon: 'clock', requires: 'appointment.view', order: 320),
      NavEntryDef(surface: AppSurface.waiter, route: '/appointments', labelKey: 'terms.appointments', icon: 'clock', requires: 'appointment.view', order: 320),
      NavEntryDef(surface: AppSurface.owner, route: '/appointments', labelKey: 'terms.appointments', icon: 'clock', requires: 'appointment.view', order: 320),
      NavEntryDef(surface: AppSurface.admin, route: '/appointments', labelKey: 'terms.appointments', icon: 'clock', requires: 'appointment.view', order: 320),
      NavEntryDef(surface: AppSurface.admin, route: '/resources', labelKey: 'terms.resources', icon: 'layout-grid', requires: 'resource.view', order: 330),
      NavEntryDef(surface: AppSurface.pos, route: '/resources', labelKey: 'terms.resources', icon: 'layout-grid', requires: 'resource.view', order: 330),
      NavEntryDef(surface: AppSurface.owner, route: '/resources', labelKey: 'terms.resources', icon: 'layout-grid', requires: 'resource.view', order: 330),
    ],
  ),
  ModuleDef(
    key: 'cashbook',
    layer: 'shared',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: [],
    icon: 'book-open',
    labelKey: 'modules.cashbook.name',
    descriptionKey: 'modules.cashbook.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/cashbook', labelKey: 'nav.cashbook', icon: 'book-open', requires: 'cashbook.view', order: 340),
      NavEntryDef(surface: AppSurface.pos, route: '/cashbook', labelKey: 'nav.cashbook', icon: 'book-open', requires: 'cashbook.create', order: 340),
      NavEntryDef(surface: AppSurface.owner, route: '/cashbook', labelKey: 'nav.cashbook', icon: 'book-open', requires: 'cashbook.create', order: 340),
    ],
  ),
  ModuleDef(
    key: 'reminders',
    layer: 'shared',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['appointments'],
    icon: 'bell',
    labelKey: 'modules.reminders.name',
    descriptionKey: 'modules.reminders.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/messages', labelKey: 'nav.messages', icon: 'bell', requires: 'message.view', order: 350),
    ],
  ),
  ModuleDef(
    key: 'online_booking',
    layer: 'shared',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['appointments'],
    icon: 'calendar-check',
    labelKey: 'modules.online_booking.name',
    descriptionKey: 'modules.online_booking.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/booking', labelKey: 'nav.booking', icon: 'calendar-check', requires: 'booking.manage', order: 360),
    ],
  ),
  ModuleDef(
    key: 'treatment_packages',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['customers', 'appointments'],
    icon: 'book-open',
    labelKey: 'modules.treatment_packages.name',
    descriptionKey: 'modules.treatment_packages.description',
    nav: [
      NavEntryDef(surface: AppSurface.pos, route: '/treatment-packages', labelKey: 'nav.treatmentPackages', icon: 'book-open', requires: 'treatment_package.view', order: 370),
      NavEntryDef(surface: AppSurface.owner, route: '/treatment-packages', labelKey: 'nav.treatmentPackages', icon: 'book-open', requires: 'treatment_package.view', order: 370),
      NavEntryDef(surface: AppSurface.waiter, route: '/treatment-packages', labelKey: 'nav.treatmentPackages', icon: 'book-open', requires: 'treatment_package.view', order: 370),
      NavEntryDef(surface: AppSurface.admin, route: '/treatment-packages', labelKey: 'nav.treatmentPackages', icon: 'book-open', requires: 'treatment_package.view', order: 370),
    ],
  ),
  ModuleDef(
    key: 'core',
    layer: 'core',
    tier: 'core',
    canDisable: false,
    defaultEnabled: true,
    dependsOn: [],
    icon: 'settings',
    labelKey: 'modules.core.name',
    descriptionKey: 'modules.core.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/dashboard', labelKey: 'nav.dashboard', icon: 'layout-dashboard', requires: 'dashboard.view', order: 0),
      NavEntryDef(surface: AppSurface.admin, route: '/staff', labelKey: 'nav.staff', icon: 'users', requires: 'staff.manage', order: 800),
      NavEntryDef(surface: AppSurface.admin, route: '/roles', labelKey: 'nav.roles', icon: 'shield', requires: 'role.manage', order: 805),
      NavEntryDef(surface: AppSurface.admin, route: '/branches', labelKey: 'nav.branches', icon: 'store', requires: 'branch.manage', order: 810),
      NavEntryDef(surface: AppSurface.admin, route: '/devices', labelKey: 'nav.devices', icon: 'settings', requires: 'device.manage', order: 815),
      NavEntryDef(surface: AppSurface.admin, route: '/settings/modules', labelKey: 'nav.modules', icon: 'puzzle', requires: 'module.configure', order: 900),
      NavEntryDef(surface: AppSurface.admin, route: '/settings/texts', labelKey: 'nav.texts', icon: 'languages', requires: 'text.customize', order: 910),
      NavEntryDef(surface: AppSurface.admin, route: '/audit', labelKey: 'nav.audit', icon: 'scroll-text', requires: 'audit.view', order: 920),
      NavEntryDef(surface: AppSurface.admin, route: '/insights', labelKey: 'nav.insights', icon: 'network', requires: 'insight.view', order: 5),
      NavEntryDef(surface: AppSurface.owner, route: '/dashboard', labelKey: 'nav.dashboard', icon: 'layout-dashboard', requires: 'dashboard.view', order: 0),
      NavEntryDef(surface: AppSurface.pos, route: '/settings', labelKey: 'nav.deviceSettings', icon: 'settings', requires: null, order: 999),
      NavEntryDef(surface: AppSurface.waiter, route: '/settings', labelKey: 'nav.deviceSettings', icon: 'settings', requires: null, order: 999),
      NavEntryDef(surface: AppSurface.kds, route: '/settings', labelKey: 'nav.deviceSettings', icon: 'settings', requires: null, order: 999),
      NavEntryDef(surface: AppSurface.owner, route: '/settings', labelKey: 'nav.deviceSettings', icon: 'settings', requires: null, order: 999),
    ],
  ),
  ModuleDef(
    key: 'menu',
    layer: 'vertical',
    tier: 'core',
    canDisable: false,
    defaultEnabled: true,
    dependsOn: [],
    icon: 'utensils',
    labelKey: 'modules.menu.name',
    descriptionKey: 'modules.menu.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/menu', labelKey: 'nav.menu', icon: 'utensils', requires: 'menu.manage', order: 100),
      NavEntryDef(surface: AppSurface.pos, route: '/sold-out', labelKey: 'nav.soldOut', icon: 'ban', requires: 'menu.toggle_availability', order: 40),
      NavEntryDef(surface: AppSurface.waiter, route: '/sold-out', labelKey: 'nav.soldOut', icon: 'ban', requires: 'menu.toggle_availability', order: 40),
      NavEntryDef(surface: AppSurface.kds, route: '/sold-out', labelKey: 'nav.soldOut', icon: 'ban', requires: 'menu.toggle_availability', order: 20),
    ],
  ),
  ModuleDef(
    key: 'orders',
    layer: 'vertical',
    tier: 'core',
    canDisable: false,
    defaultEnabled: true,
    dependsOn: ['menu'],
    icon: 'receipt',
    labelKey: 'modules.orders.name',
    descriptionKey: 'modules.orders.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/pos', labelKey: 'nav.pos', icon: 'store', requires: 'order.create', order: 190),
      NavEntryDef(surface: AppSurface.admin, route: '/orders', labelKey: 'nav.orders', icon: 'receipt', requires: 'order.view', order: 200),
      NavEntryDef(surface: AppSurface.pos, route: '/orders', labelKey: 'nav.orders', icon: 'receipt', requires: 'order.view', order: 20),
      NavEntryDef(surface: AppSurface.waiter, route: '/orders', labelKey: 'nav.orders', icon: 'receipt', requires: 'order.view', order: 20),
    ],
  ),
  ModuleDef(
    key: 'tables',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'layout-grid',
    labelKey: 'modules.tables.name',
    descriptionKey: 'modules.tables.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/tables', labelKey: 'nav.tables', icon: 'layout-grid', requires: 'table.manage', order: 150),
      NavEntryDef(surface: AppSurface.pos, route: '/tables', labelKey: 'nav.tables', icon: 'layout-grid', requires: 'table.view', order: 10),
      NavEntryDef(surface: AppSurface.waiter, route: '/tables', labelKey: 'nav.tables', icon: 'layout-grid', requires: 'table.view', order: 10),
    ],
  ),
  ModuleDef(
    key: 'payments',
    layer: 'core',
    tier: 'core',
    canDisable: false,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'wallet',
    labelKey: 'modules.payments.name',
    descriptionKey: 'modules.payments.description',
    nav: [],
  ),
  ModuleDef(
    key: 'printing',
    layer: 'vertical',
    tier: 'core',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'printer',
    labelKey: 'modules.printing.name',
    descriptionKey: 'modules.printing.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/settings/printers', labelKey: 'nav.printers', icon: 'printer', requires: 'printer.manage', order: 920),
      NavEntryDef(surface: AppSurface.pos, route: '/printers', labelKey: 'nav.printers', icon: 'printer', requires: 'printer.manage', order: 90),
    ],
  ),
  ModuleDef(
    key: 'kitchen',
    layer: 'vertical',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'chef-hat',
    labelKey: 'modules.kitchen.name',
    descriptionKey: 'modules.kitchen.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/kitchen', labelKey: 'nav.kitchen', icon: 'chef-hat', requires: 'kitchen.view', order: 210),
      NavEntryDef(surface: AppSurface.kds, route: '/kitchen', labelKey: 'nav.kitchen', icon: 'chef-hat', requires: 'kitchen.view', order: 10),
    ],
  ),
  ModuleDef(
    key: 'vietqr',
    layer: 'vertical',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['payments'],
    icon: 'qr-code',
    labelKey: 'modules.vietqr.name',
    descriptionKey: 'modules.vietqr.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/settings/bank-accounts', labelKey: 'nav.bankAccounts', icon: 'landmark', requires: 'payout_account.manage', order: 930),
      NavEntryDef(surface: AppSurface.admin, route: '/payments/review', labelKey: 'nav.paymentReview', icon: 'inbox', requires: 'payment.confirm_manual_transfer', order: 250),
      NavEntryDef(surface: AppSurface.pos, route: '/payout-accounts', labelKey: 'nav.bankAccounts', icon: 'landmark', requires: 'payout_account.manage', order: 930),
      NavEntryDef(surface: AppSurface.owner, route: '/payout-accounts', labelKey: 'nav.bankAccounts', icon: 'landmark', requires: 'payout_account.manage', order: 930),
    ],
  ),
  ModuleDef(
    key: 'shifts',
    layer: 'shared',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['payments'],
    icon: 'clock',
    labelKey: 'modules.shifts.name',
    descriptionKey: 'modules.shifts.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/cash-vouchers', labelKey: 'nav.cashVouchers', icon: 'wallet', requires: 'cash_voucher.approve', order: 305),
      NavEntryDef(surface: AppSurface.pos, route: '/cash-vouchers', labelKey: 'nav.cashVouchers', icon: 'wallet', requires: 'cash_voucher.create', order: 305),
      NavEntryDef(surface: AppSurface.admin, route: '/shifts', labelKey: 'nav.shifts', icon: 'clock', requires: 'shift.view_all', order: 300),
      NavEntryDef(surface: AppSurface.pos, route: '/shift', labelKey: 'nav.shift', icon: 'clock', requires: 'shift.open', order: 80),
    ],
  ),
  ModuleDef(
    key: 'reports',
    layer: 'shared',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'bar-chart',
    labelKey: 'modules.reports.name',
    descriptionKey: 'modules.reports.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/reports', labelKey: 'nav.reports', icon: 'bar-chart', requires: 'report.view', order: 400),
      NavEntryDef(surface: AppSurface.owner, route: '/reports', labelKey: 'nav.reports', icon: 'bar-chart', requires: 'report.view', order: 20),
    ],
  ),
  ModuleDef(
    key: 'inventory',
    layer: 'vertical',
    tier: 'pro',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['menu'],
    icon: 'package',
    labelKey: 'modules.inventory.name',
    descriptionKey: 'modules.inventory.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/inventory', labelKey: 'nav.inventory', icon: 'package', requires: 'inventory.view', order: 500),
    ],
  ),
  ModuleDef(
    key: 'qr_ordering',
    layer: 'vertical',
    tier: 'pro',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['tables', 'orders', 'menu'],
    icon: 'qr-code',
    labelKey: 'modules.qr_ordering.name',
    descriptionKey: 'modules.qr_ordering.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/qr-ordering', labelKey: 'nav.qrOrdering', icon: 'qr-code', requires: 'qr_ordering.manage', order: 600),
      NavEntryDef(surface: AppSurface.pos, route: '/qr-requests', labelKey: 'nav.qrRequests', icon: 'bell', requires: 'qr_ordering.confirm', order: 30),
      NavEntryDef(surface: AppSurface.waiter, route: '/qr-requests', labelKey: 'nav.qrRequests', icon: 'bell', requires: 'qr_ordering.confirm', order: 30),
    ],
  ),
  ModuleDef(
    key: 'einvoice',
    layer: 'vertical',
    tier: 'pro',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['payments'],
    icon: 'file-text',
    labelKey: 'modules.einvoice.name',
    descriptionKey: 'modules.einvoice.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/einvoices', labelKey: 'nav.einvoices', icon: 'file-text', requires: 'einvoice.issue', order: 700),
    ],
  ),
  ModuleDef(
    key: 'voice_ordering',
    layer: 'vertical',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders', 'menu'],
    icon: 'mic',
    labelKey: 'modules.voice_ordering.name',
    descriptionKey: 'modules.voice_ordering.description',
    nav: [],
  ),
  ModuleDef(
    key: 'momo',
    layer: 'vertical',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['payments'],
    icon: 'wallet',
    labelKey: 'modules.momo.name',
    descriptionKey: 'modules.momo.description',
    nav: [
      NavEntryDef(surface: AppSurface.admin, route: '/settings/momo', labelKey: 'nav.momo', icon: 'wallet', requires: 'momo.manage', order: 935),
    ],
  ),
];
