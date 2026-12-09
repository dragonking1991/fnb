import { z } from 'zod';
import type { PermissionKey } from '../permissions.js';
import type { Plan, Surface } from '../surfaces.js';
import type { ModuleKey } from './keys.js';
import { hasNoDuplicates, plainText } from '../schemas/common.js';
import { onlineBookingSettingsSchema } from '../schemas/booking.js';
import { reminderSettingsSchema } from '../schemas/messaging.js';

/** Caps for the orders module's `quickNotes` chips. */
export const QUICK_NOTE_LIMITS = { countMax: 12, lengthMax: 40 } as const;

/** Semantic icon names; each client maps them to its own icon set. */
export type IconName =
  | 'layout-dashboard'
  | 'layout-grid'
  | 'utensils'
  | 'receipt'
  | 'chef-hat'
  | 'wallet'
  | 'landmark'
  | 'qr-code'
  | 'clock'
  | 'bar-chart'
  | 'package'
  | 'file-text'
  | 'printer'
  | 'settings'
  | 'users'
  | 'store'
  | 'bell'
  | 'puzzle'
  | 'languages'
  | 'shield'
  | 'scroll-text'
  | 'mic'
  | 'ban'
  | 'inbox'
  | 'book-open'
  | 'calendar-check'
  | 'network';

export interface NavEntry {
  readonly surface: Surface;
  /** Route path inside the surface (web path or Flutter go_router path). */
  readonly route: string;
  readonly labelKey: string;
  readonly icon: IconName;
  /** Permission needed to see the entry; omitted = any signed-in user. */
  readonly requires?: PermissionKey;
  /** Ascending sort order; tenants may override per module. */
  readonly order: number;
}

export interface ModuleDefinition {
  readonly key: ModuleKey;
  /** Product architecture, separate from the subscription tier below. */
  readonly layer: ModuleLayer;
  /** Lowest plan that includes the module. */
  readonly tier: Plan;
  /** Core building blocks cannot be switched off. */
  readonly canDisable: boolean;
  /** Enabled for new tenants (when entitled). */
  readonly defaultEnabled: boolean;
  readonly dependsOn: readonly ModuleKey[];
  readonly icon: IconName;
  /** i18n keys: `modules.<key>.name` / `modules.<key>.description`. */
  readonly labelKey: string;
  readonly descriptionKey: string;
  readonly nav: readonly NavEntry[];
  /** Tenant-configurable settings. Strict: unknown keys are rejected. */
  readonly settings?: z.ZodType<Record<string, unknown>>;
}

export type ModuleLayer = 'core' | 'shared' | 'vertical';

const MODULE_LAYERS: Record<ModuleKey, ModuleLayer> = {
  core: 'core',
  menu: 'vertical',
  orders: 'vertical',
  tables: 'vertical',
  payments: 'core',
  printing: 'vertical',
  kitchen: 'vertical',
  vietqr: 'vertical',
  shifts: 'shared',
  reports: 'shared',
  inventory: 'vertical',
  qr_ordering: 'vertical',
  einvoice: 'vertical',
  voice_ordering: 'vertical',
  momo: 'vertical',
  customers: 'shared',
  appointments: 'shared',
  cashbook: 'shared',
  reminders: 'shared',
  online_booking: 'shared',
  treatment_packages: 'vertical',
  memberships: 'vertical',
  trainer_shifts: 'vertical',
  patient_records: 'vertical',
  recall: 'vertical',
  quotes: 'vertical',
  project_milestones: 'vertical',
  installment_billing: 'vertical',
};

const def = (
  d: Omit<ModuleDefinition, 'labelKey' | 'descriptionKey' | 'layer'>,
): ModuleDefinition => ({
  ...d,
  layer: MODULE_LAYERS[d.key],
  labelKey: `modules.${d.key}.name`,
  descriptionKey: `modules.${d.key}.description`,
});

export const MODULE_CATALOG: readonly ModuleDefinition[] = [
  ...(
    [
      ['memberships', ['appointments'], '/memberships', 'membership.view', 'book-open'],
      ['trainer_shifts', ['appointments'], '/trainer-shifts', 'trainer_shift.manage', 'clock'],
      ['patient_records', ['customers'], '/patient-records', 'patient_record.view', 'shield'],
      ['recall', ['appointments', 'patient_records'], '/recall', 'recall.manage', 'bell'],
      ['quotes', ['customers'], '/quotes', 'quote.view', 'file-text'],
      ['project_milestones', ['quotes'], '/projects', 'project.manage', 'layout-grid'],
      [
        'installment_billing',
        ['project_milestones'],
        '/installments',
        'installment.view',
        'wallet',
      ],
    ] as const
  ).map(([key, dependsOn, route, requires, icon], index) =>
    def({
      key,
      dependsOn,
      tier: 'core',
      canDisable: true,
      defaultEnabled: false,
      icon,
      nav: (['admin', 'pos', 'owner'] as const).map((surface) => ({
        surface,
        route,
        requires,
        icon,
        labelKey: `nav.${key}`,
        order: 380 + index,
      })),
    }),
  ),
  def({
    key: 'customers',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: [],
    icon: 'users',
    nav: [
      ...(['pos', 'waiter', 'owner'] as const).map((surface) => ({
        surface,
        route: '/customers',
        labelKey: 'terms.clients',
        icon: 'users' as const,
        requires: 'customer.view' as const,
        order: 310,
      })),
      {
        surface: 'admin',
        route: '/customers',
        labelKey: 'terms.clients',
        icon: 'users',
        requires: 'customer.view',
        order: 310,
      },
    ],
  }),
  def({
    key: 'appointments',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['customers'],
    icon: 'clock',
    nav: [
      ...(['pos', 'waiter', 'owner'] as const).map((surface) => ({
        surface,
        route: '/appointments',
        labelKey: 'terms.appointments',
        icon: 'clock' as const,
        requires: 'appointment.view' as const,
        order: 320,
      })),
      {
        surface: 'admin',
        route: '/appointments',
        labelKey: 'terms.appointments',
        icon: 'clock',
        requires: 'appointment.view',
        order: 320,
      },
      {
        surface: 'admin',
        route: '/resources',
        labelKey: 'terms.resources',
        icon: 'layout-grid',
        requires: 'resource.view',
        order: 330,
      },
      ...(['pos', 'owner'] as const).map((surface) => ({
        surface,
        route: '/resources',
        labelKey: 'terms.resources',
        icon: 'layout-grid' as const,
        requires: 'resource.view' as const,
        order: 330,
      })),
    ],
  }),
  def({
    key: 'cashbook',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: [],
    icon: 'book-open',
    nav: [
      {
        surface: 'admin',
        route: '/cashbook',
        labelKey: 'nav.cashbook',
        icon: 'book-open',
        requires: 'cashbook.view',
        order: 340,
      },
      ...(['pos', 'owner'] as const).map((surface) => ({
        surface,
        route: '/cashbook',
        labelKey: 'nav.cashbook',
        icon: 'book-open' as const,
        requires: 'cashbook.create' as const,
        order: 340,
      })),
    ],
  }),
  def({
    key: 'reminders',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['appointments'],
    icon: 'bell',
    nav: [
      {
        surface: 'admin',
        route: '/messages',
        labelKey: 'nav.messages',
        icon: 'bell',
        requires: 'message.view',
        order: 350,
      },
    ],
    // Read by the appointment trigger in SQL (0021_messaging) as well as the dispatcher.
    settings: reminderSettingsSchema,
  }),
  def({
    key: 'online_booking',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['appointments'],
    icon: 'calendar-check',
    nav: [
      {
        surface: 'admin',
        route: '/booking',
        labelKey: 'nav.booking',
        icon: 'calendar-check',
        requires: 'booking.manage',
        order: 360,
      },
    ],
    settings: onlineBookingSettingsSchema,
  }),
  def({
    key: 'treatment_packages',
    tier: 'core',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['customers', 'appointments'],
    icon: 'book-open',
    nav: [
      ...(['pos', 'owner', 'waiter'] as const).map((surface) => ({
        surface,
        route: '/treatment-packages',
        labelKey: 'nav.treatmentPackages',
        icon: 'book-open' as const,
        requires: 'treatment_package.view' as const,
        order: 370,
      })),
      {
        surface: 'admin',
        route: '/treatment-packages',
        labelKey: 'nav.treatmentPackages',
        icon: 'book-open',
        requires: 'treatment_package.view',
        order: 370,
      },
    ],
  }),
  def({
    key: 'core',
    tier: 'core',
    canDisable: false,
    defaultEnabled: true,
    dependsOn: [],
    icon: 'settings',
    nav: [
      {
        surface: 'admin',
        route: '/dashboard',
        labelKey: 'nav.dashboard',
        icon: 'layout-dashboard',
        requires: 'dashboard.view',
        order: 0,
      },
      {
        surface: 'admin',
        route: '/staff',
        labelKey: 'nav.staff',
        icon: 'users',
        requires: 'staff.manage',
        order: 800,
      },
      {
        surface: 'admin',
        route: '/roles',
        labelKey: 'nav.roles',
        icon: 'shield',
        requires: 'role.manage',
        order: 805,
      },
      {
        surface: 'admin',
        route: '/branches',
        labelKey: 'nav.branches',
        icon: 'store',
        requires: 'branch.manage',
        order: 810,
      },
      {
        surface: 'admin',
        route: '/devices',
        labelKey: 'nav.devices',
        icon: 'settings',
        requires: 'device.manage',
        order: 815,
      },
      {
        surface: 'admin',
        route: '/settings/modules',
        labelKey: 'nav.modules',
        icon: 'puzzle',
        requires: 'module.configure',
        order: 900,
      },
      {
        surface: 'admin',
        route: '/settings/texts',
        labelKey: 'nav.texts',
        icon: 'languages',
        requires: 'text.customize',
        order: 910,
      },
      {
        surface: 'admin',
        route: '/audit',
        labelKey: 'nav.audit',
        icon: 'scroll-text',
        requires: 'audit.view',
        order: 920,
      },
      {
        surface: 'admin',
        route: '/insights',
        labelKey: 'nav.insights',
        icon: 'network',
        requires: 'insight.view',
        order: 5,
      },
      {
        surface: 'owner',
        route: '/dashboard',
        labelKey: 'nav.dashboard',
        icon: 'layout-dashboard',
        requires: 'dashboard.view',
        order: 0,
      },
      {
        surface: 'pos',
        route: '/settings',
        labelKey: 'nav.deviceSettings',
        icon: 'settings',
        order: 999,
      },
      {
        surface: 'waiter',
        route: '/settings',
        labelKey: 'nav.deviceSettings',
        icon: 'settings',
        order: 999,
      },
      {
        surface: 'kds',
        route: '/settings',
        labelKey: 'nav.deviceSettings',
        icon: 'settings',
        order: 999,
      },
      {
        surface: 'owner',
        route: '/settings',
        labelKey: 'nav.deviceSettings',
        icon: 'settings',
        order: 999,
      },
    ],
  }),
  def({
    key: 'menu',
    tier: 'core',
    canDisable: false,
    defaultEnabled: true,
    dependsOn: [],
    icon: 'utensils',
    nav: [
      {
        surface: 'admin',
        route: '/menu',
        labelKey: 'nav.menu',
        icon: 'utensils',
        requires: 'menu.manage',
        order: 100,
      },
      {
        surface: 'pos',
        route: '/sold-out',
        labelKey: 'nav.soldOut',
        icon: 'ban',
        requires: 'menu.toggle_availability',
        order: 40,
      },
      {
        surface: 'waiter',
        route: '/sold-out',
        labelKey: 'nav.soldOut',
        icon: 'ban',
        requires: 'menu.toggle_availability',
        order: 40,
      },
      {
        surface: 'kds',
        route: '/sold-out',
        labelKey: 'nav.soldOut',
        icon: 'ban',
        requires: 'menu.toggle_availability',
        order: 20,
      },
    ],
  }),
  def({
    key: 'orders',
    tier: 'core',
    canDisable: false,
    defaultEnabled: true,
    dependsOn: ['menu'],
    icon: 'receipt',
    nav: [
      {
        surface: 'admin',
        route: '/pos',
        labelKey: 'nav.pos',
        icon: 'store',
        requires: 'order.create',
        order: 190,
      },
      {
        surface: 'admin',
        route: '/orders',
        labelKey: 'nav.orders',
        icon: 'receipt',
        requires: 'order.view',
        order: 200,
      },
      {
        surface: 'pos',
        route: '/orders',
        labelKey: 'nav.orders',
        icon: 'receipt',
        requires: 'order.view',
        order: 20,
      },
      {
        surface: 'waiter',
        route: '/orders',
        labelKey: 'nav.orders',
        icon: 'receipt',
        requires: 'order.view',
        order: 20,
      },
    ],
    settings: z.strictObject({
      requireTableForDineIn: z.boolean().default(true),
      maxDiscountPercentWithoutApproval: z.int().min(0).max(100).default(10),
      /** Tap-to-add line note chips; empty = the app's built-in, translatable set. */
      quickNotes: z
        .array(plainText(QUICK_NOTE_LIMITS.lengthMax))
        .max(QUICK_NOTE_LIMITS.countMax)
        .refine((v) => hasNoDuplicates(v, (s) => s.toLocaleLowerCase()), 'duplicate_quick_notes')
        .default([]),
    }),
  }),
  def({
    key: 'tables',
    tier: 'core',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'layout-grid',
    nav: [
      {
        surface: 'admin',
        route: '/tables',
        labelKey: 'nav.tables',
        icon: 'layout-grid',
        requires: 'table.manage',
        order: 150,
      },
      {
        surface: 'pos',
        route: '/tables',
        labelKey: 'nav.tables',
        icon: 'layout-grid',
        requires: 'table.view',
        order: 10,
      },
      {
        surface: 'waiter',
        route: '/tables',
        labelKey: 'nav.tables',
        icon: 'layout-grid',
        requires: 'table.view',
        order: 10,
      },
    ],
    settings: z.strictObject({ showSeats: z.boolean().default(true) }),
  }),
  def({
    key: 'payments',
    tier: 'core',
    canDisable: false,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'wallet',
    nav: [],
  }),
  def({
    key: 'printing',
    tier: 'core',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'printer',
    nav: [
      {
        surface: 'admin',
        route: '/settings/printers',
        labelKey: 'nav.printers',
        icon: 'printer',
        requires: 'printer.manage',
        order: 920,
      },
      {
        surface: 'pos',
        route: '/printers',
        labelKey: 'nav.printers',
        icon: 'printer',
        requires: 'printer.manage',
        order: 90,
      },
    ],
    settings: z.strictObject({
      paperWidthMm: z.union([z.literal(58), z.literal(80)]).default(80),
      printKitchenTicketOnSend: z.boolean().default(true),
      printReceiptOnPayment: z.boolean().default(true),
    }),
  }),
  def({
    key: 'kitchen',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'chef-hat',
    nav: [
      {
        surface: 'admin',
        route: '/kitchen',
        labelKey: 'nav.kitchen',
        icon: 'chef-hat',
        requires: 'kitchen.view',
        order: 210,
      },
      {
        surface: 'kds',
        route: '/kitchen',
        labelKey: 'nav.kitchen',
        icon: 'chef-hat',
        requires: 'kitchen.view',
        order: 10,
      },
    ],
  }),
  def({
    key: 'vietqr',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['payments'],
    icon: 'qr-code',
    nav: [
      {
        surface: 'admin',
        route: '/settings/bank-accounts',
        labelKey: 'nav.bankAccounts',
        icon: 'landmark',
        requires: 'payout_account.manage',
        order: 930,
      },
      {
        surface: 'admin',
        route: '/payments/review',
        labelKey: 'nav.paymentReview',
        icon: 'inbox',
        requires: 'payment.confirm_manual_transfer',
        order: 250,
      },
      {
        surface: 'pos',
        route: '/payout-accounts',
        labelKey: 'nav.bankAccounts',
        icon: 'landmark',
        requires: 'payout_account.manage',
        order: 930,
      },
      {
        surface: 'owner',
        route: '/payout-accounts',
        labelKey: 'nav.bankAccounts',
        icon: 'landmark',
        requires: 'payout_account.manage',
        order: 930,
      },
    ],
    settings: z.strictObject({ intentTtlMinutes: z.int().min(2).max(30).default(10) }),
  }),
  def({
    key: 'shifts',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['payments'],
    icon: 'clock',
    nav: [
      ...(['admin', 'pos'] as const).map((surface) => ({
        surface,
        route: '/cash-vouchers',
        labelKey: 'nav.cashVouchers',
        icon: 'wallet' as const,
        requires:
          surface === 'admin'
            ? ('cash_voucher.approve' as const)
            : ('cash_voucher.create' as const),
        order: 305,
      })),
      {
        surface: 'admin',
        route: '/shifts',
        labelKey: 'nav.shifts',
        icon: 'clock',
        requires: 'shift.view_all',
        order: 300,
      },
      {
        surface: 'pos',
        route: '/shift',
        labelKey: 'nav.shift',
        icon: 'clock',
        requires: 'shift.open',
        order: 80,
      },
    ],
    settings: z.strictObject({
      blindCashCount: z.boolean().default(true),
      voucherApprovalThresholdVnd: z.int().min(0).max(100_000_000).default(500_000),
    }),
  }),
  def({
    key: 'reports',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders'],
    icon: 'bar-chart',
    nav: [
      {
        surface: 'admin',
        route: '/reports',
        labelKey: 'nav.reports',
        icon: 'bar-chart',
        requires: 'report.view',
        order: 400,
      },
      {
        surface: 'owner',
        route: '/reports',
        labelKey: 'nav.reports',
        icon: 'bar-chart',
        requires: 'report.view',
        order: 20,
      },
    ],
  }),
  def({
    key: 'inventory',
    tier: 'pro',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['menu'],
    icon: 'package',
    nav: [
      {
        surface: 'admin',
        route: '/inventory',
        labelKey: 'nav.inventory',
        icon: 'package',
        requires: 'inventory.view',
        order: 500,
      },
    ],
    settings: z.strictObject({
      lowStockAlert: z.boolean().default(true),
      adjustmentApprovalThresholdVnd: z.int().min(0).max(100_000_000).default(200_000),
    }),
  }),
  def({
    key: 'qr_ordering',
    tier: 'pro',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['tables', 'orders', 'menu'],
    icon: 'qr-code',
    nav: [
      {
        surface: 'admin',
        route: '/qr-ordering',
        labelKey: 'nav.qrOrdering',
        icon: 'qr-code',
        requires: 'qr_ordering.manage',
        order: 600,
      },
      {
        surface: 'pos',
        route: '/qr-requests',
        labelKey: 'nav.qrRequests',
        icon: 'bell',
        requires: 'qr_ordering.confirm',
        order: 30,
      },
      {
        surface: 'waiter',
        route: '/qr-requests',
        labelKey: 'nav.qrRequests',
        icon: 'bell',
        requires: 'qr_ordering.confirm',
        order: 30,
      },
    ],
    settings: z.strictObject({
      requireStaffOpenedSession: z.boolean().default(true),
      autoConfirm: z.boolean().default(false),
      maxItemsPerOrder: z.int().min(1).max(50).default(20),
    }),
  }),
  def({
    key: 'einvoice',
    tier: 'pro',
    canDisable: true,
    defaultEnabled: false,
    dependsOn: ['payments'],
    icon: 'file-text',
    nav: [
      {
        surface: 'admin',
        route: '/einvoices',
        labelKey: 'nav.einvoices',
        icon: 'file-text',
        requires: 'einvoice.issue',
        order: 700,
      },
    ],
  }),
  def({
    key: 'voice_ordering',
    tier: 'standard',
    canDisable: true,
    defaultEnabled: true,
    dependsOn: ['orders', 'menu'],
    icon: 'mic',
    // Lives inside existing screens (order composer, guest menu): no own nav.
    nav: [],
    settings: z.strictObject({
      /** Guests may dictate on the QR menu (needs `qr_ordering` too). */
      guestVoice: z.boolean().default(true),
    }),
  }),
  def({
    key: 'momo',
    tier: 'standard',
    canDisable: true,
    // Needs the shop's own MoMo Business credentials first.
    defaultEnabled: false,
    dependsOn: ['payments'],
    icon: 'wallet',
    nav: [
      {
        surface: 'admin',
        route: '/settings/momo',
        labelKey: 'nav.momo',
        icon: 'wallet',
        requires: 'momo.manage',
        order: 935,
      },
    ],
    settings: z.strictObject({ paymentTtlMinutes: z.int().min(2).max(30).default(10) }),
  }),
];

const BY_KEY = new Map<ModuleKey, ModuleDefinition>(MODULE_CATALOG.map((m) => [m.key, m]));

export function getModule(key: ModuleKey): ModuleDefinition {
  const found = BY_KEY.get(key);
  if (!found) throw new Error(`Unknown module: ${key}`);
  return found;
}

export type ModuleSettingsResult =
  { ok: true; value: Record<string, unknown> } | { ok: false; issues: string[] };

/** Validates tenant settings for a module and fills in defaults. */
export function parseModuleSettings(key: ModuleKey, input: unknown): ModuleSettingsResult {
  const schema = getModule(key).settings;
  if (!schema) {
    const empty =
      input === undefined ||
      (typeof input === 'object' && input !== null && Object.keys(input).length === 0);
    return empty ? { ok: true, value: {} } : { ok: false, issues: ['module has no settings'] };
  }
  const parsed = schema.safeParse(input ?? {});
  return parsed.success
    ? { ok: true, value: parsed.data }
    : {
        ok: false,
        issues: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
      };
}
