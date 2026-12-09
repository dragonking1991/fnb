import { z } from 'zod';
import { MODULE_CATALOG } from '../modules/catalog.js';
import type { ModuleKey } from '../modules/keys.js';
import { LOCALES, type Locale, type Plan } from '../surfaces.js';
import { resolveEnabledModules } from '../modules/resolve.js';
import type { NavItem } from '../modules/resolve.js';

export const INDUSTRY_KEYS = ['fnb', 'spa', 'clinic', 'fitness', 'services'] as const;
export type IndustryKey = (typeof INDUSTRY_KEYS)[number];
export const industryKeySchema = z.enum(INDUSTRY_KEYS);

export const INDUSTRY_TERM_KEYS = [
  'terms.client',
  'terms.resource',
  'terms.site',
  'terms.staff',
  'terms.appointment',
  'terms.project',
  'terms.clients',
  'terms.resources',
  'terms.appointments',
] as const;
export type IndustryTermKey = (typeof INDUSTRY_TERM_KEYS)[number];
export type IndustryTerms = Readonly<Record<IndustryTermKey, string>>;

export interface IndustryDefinition {
  readonly key: IndustryKey;
  readonly availability: 'available' | 'planned';
  readonly name: Readonly<Record<Locale, string>>;
  readonly description: Readonly<Record<Locale, string>>;
  /** Omitted module settings inherit the module catalog's safe defaults. */
  readonly moduleDefaults: Readonly<Partial<Record<ModuleKey, boolean>>>;
  /** Feature modules that are planned but not yet part of MODULE_KEYS. */
  readonly plannedModules: readonly string[];
  readonly terminology: Readonly<Record<Locale, IndustryTerms>>;
  readonly hiddenNavigationModules?: readonly ModuleKey[];
  readonly hiddenNavigationRoutes?: readonly string[];
}

const terms = (vi: IndustryTerms, en: IndustryTerms): Readonly<Record<Locale, IndustryTerms>> => ({
  vi,
  en,
});

const SHARED_DEFAULTS: Partial<Record<ModuleKey, boolean>> = {
  customers: true,
  appointments: true,
  cashbook: true,
  reminders: true,
  online_booking: true,
  tables: false,
  kitchen: false,
  printing: false,
  shifts: false,
  reports: false,
  inventory: false,
  qr_ordering: false,
  voice_ordering: false,
  treatment_packages: false,
  memberships: false,
  trainer_shifts: false,
  patient_records: false,
  recall: false,
  quotes: false,
  project_milestones: false,
  installment_billing: false,
};
const NEUTRAL_NAVIGATION = {
  hiddenNavigationModules: ['menu', 'orders'] as const,
  hiddenNavigationRoutes: ['/dashboard'],
};

/** Presets change presentation, never access rules or stored business data. */
export function industryNavigation(
  industry: IndustryDefinition,
  nav: readonly NavItem[],
  toggles: ReadonlyMap<ModuleKey, boolean>,
): NavItem[] {
  return nav.filter(
    (entry) =>
      !industry.hiddenNavigationRoutes?.includes(entry.route) &&
      (!industry.hiddenNavigationModules?.includes(entry.moduleKey) ||
        toggles.get(entry.moduleKey) === true),
  );
}

export const INDUSTRY_CATALOG: readonly IndustryDefinition[] = [
  {
    key: 'fnb',
    availability: 'available',
    name: { vi: 'Nhà hàng / Quán cà phê', en: 'Restaurant / Café' },
    description: {
      vi: 'Thực đơn, bàn, bếp và gọi món.',
      en: 'Menu, tables, kitchen and ordering.',
    },
    moduleDefaults: {},
    plannedModules: [],
    terminology: terms(
      {
        'terms.client': 'Khách',
        'terms.resource': 'Bàn',
        'terms.site': 'Quán',
        'terms.staff': 'Nhân viên',
        'terms.appointment': 'Đặt bàn',
        'terms.project': 'Đơn hàng',
        'terms.clients': 'Khách',
        'terms.resources': 'Bàn',
        'terms.appointments': 'Đặt bàn',
      },
      {
        'terms.client': 'Customer',
        'terms.resource': 'Table',
        'terms.site': 'Restaurant',
        'terms.staff': 'Staff',
        'terms.appointment': 'Reservation',
        'terms.project': 'Order',
        'terms.clients': 'Customers',
        'terms.resources': 'Tables',
        'terms.appointments': 'Reservations',
      },
    ),
  },
  {
    key: 'spa',
    availability: 'available',
    ...NEUTRAL_NAVIGATION,
    name: { vi: 'Spa / Thẩm mỹ', en: 'Spa / Beauty' },
    description: { vi: 'Lịch hẹn và liệu trình.', en: 'Appointments and treatment packages.' },
    moduleDefaults: { ...SHARED_DEFAULTS, treatment_packages: true },
    plannedModules: [],
    terminology: terms(
      {
        'terms.client': 'Khách',
        'terms.resource': 'Giường',
        'terms.site': 'Spa',
        'terms.staff': 'Kỹ thuật viên',
        'terms.appointment': 'Lịch hẹn',
        'terms.project': 'Liệu trình',
        'terms.clients': 'Khách',
        'terms.resources': 'Giường',
        'terms.appointments': 'Lịch hẹn',
      },
      {
        'terms.client': 'Customer',
        'terms.resource': 'Treatment bed',
        'terms.site': 'Spa',
        'terms.staff': 'Therapist',
        'terms.appointment': 'Appointment',
        'terms.project': 'Treatment package',
        'terms.clients': 'Customers',
        'terms.resources': 'Treatment beds',
        'terms.appointments': 'Appointments',
      },
    ),
  },
  {
    key: 'clinic',
    availability: 'available',
    ...NEUTRAL_NAVIGATION,
    name: { vi: 'Phòng khám / Nha khoa', en: 'Clinic / Dental' },
    description: {
      vi: 'Lịch khám, hồ sơ bệnh nhân và tái khám.',
      en: 'Appointments, patient records and follow-up.',
    },
    moduleDefaults: { ...SHARED_DEFAULTS, patient_records: true, recall: true },
    plannedModules: [],
    terminology: terms(
      {
        'terms.client': 'Bệnh nhân',
        'terms.resource': 'Phòng khám',
        'terms.site': 'Phòng khám',
        'terms.staff': 'Nhân viên y tế',
        'terms.appointment': 'Lịch khám',
        'terms.project': 'Hồ sơ bệnh án',
        'terms.clients': 'Bệnh nhân',
        'terms.resources': 'Phòng khám',
        'terms.appointments': 'Lịch khám',
      },
      {
        'terms.client': 'Patient',
        'terms.resource': 'Treatment room',
        'terms.site': 'Clinic',
        'terms.staff': 'Clinical staff',
        'terms.appointment': 'Appointment',
        'terms.project': 'Patient record',
        'terms.clients': 'Patients',
        'terms.resources': 'Treatment rooms',
        'terms.appointments': 'Appointments',
      },
    ),
  },
  {
    key: 'fitness',
    availability: 'available',
    ...NEUTRAL_NAVIGATION,
    name: { vi: 'PT / Yoga / Pilates', en: 'PT / Yoga / Pilates' },
    description: {
      vi: 'Lịch tập, ca huấn luyện viên và gói tập.',
      en: 'Sessions, trainer shifts and memberships.',
    },
    moduleDefaults: { ...SHARED_DEFAULTS, trainer_shifts: true, memberships: true },
    plannedModules: [],
    terminology: terms(
      {
        'terms.client': 'Hội viên',
        'terms.resource': 'Phòng tập',
        'terms.site': 'Studio',
        'terms.staff': 'Huấn luyện viên',
        'terms.appointment': 'Lịch tập',
        'terms.project': 'Gói tập',
        'terms.clients': 'Hội viên',
        'terms.resources': 'Phòng tập',
        'terms.appointments': 'Lịch tập',
      },
      {
        'terms.client': 'Member',
        'terms.resource': 'Studio',
        'terms.site': 'Studio',
        'terms.staff': 'Trainer',
        'terms.appointment': 'Training session',
        'terms.project': 'Membership',
        'terms.clients': 'Members',
        'terms.resources': 'Studios',
        'terms.appointments': 'Training sessions',
      },
    ),
  },
  {
    key: 'services',
    availability: 'available',
    ...NEUTRAL_NAVIGATION,
    name: { vi: 'Nội thất / Sửa chữa / Agency', en: 'Interior / Repair / Agency' },
    description: {
      vi: 'Báo giá, tiến độ và thu tiền theo đợt.',
      en: 'Quotes, project milestones and installments.',
    },
    moduleDefaults: {
      ...SHARED_DEFAULTS,
      quotes: true,
      project_milestones: true,
      installment_billing: true,
    },
    plannedModules: [],
    terminology: terms(
      {
        'terms.client': 'Khách hàng',
        'terms.resource': 'Nhân sự',
        'terms.site': 'Công ty',
        'terms.staff': 'Nhân viên',
        'terms.appointment': 'Cuộc hẹn',
        'terms.project': 'Dự án',
        'terms.clients': 'Khách hàng',
        'terms.resources': 'Nhân sự',
        'terms.appointments': 'Cuộc hẹn',
      },
      {
        'terms.client': 'Client',
        'terms.resource': 'Team member',
        'terms.site': 'Company',
        'terms.staff': 'Staff',
        'terms.appointment': 'Meeting',
        'terms.project': 'Project',
        'terms.clients': 'Clients',
        'terms.resources': 'Team members',
        'terms.appointments': 'Meetings',
      },
    ),
  },
];

export const INDUSTRIES: Readonly<Record<IndustryKey, IndustryDefinition>> = Object.fromEntries(
  INDUSTRY_CATALOG.map((industry) => [industry.key, industry]),
) as Record<IndustryKey, IndustryDefinition>;

export function getIndustry(key: IndustryKey): IndustryDefinition {
  const industry = INDUSTRIES[key];
  if (!industry) throw new Error(`Unknown industry preset: ${key}`);
  return industry;
}

/** Resolve only shipped presets; planned presets cannot enable missing modules. */
export function resolveIndustryModules(key: IndustryKey, plan: Plan): Set<ModuleKey> {
  const industry = getIndustry(key);
  if (industry.availability !== 'available')
    throw new Error(`Industry preset is not available yet: ${key}`);
  return resolveEnabledModules(
    plan,
    MODULE_CATALOG.map((module) => ({
      key: module.key,
      enabled: industry.moduleDefaults[module.key] ?? module.defaultEnabled,
    })),
  );
}

export function hasCompleteIndustryTranslations(industry: IndustryDefinition): boolean {
  return LOCALES.every((locale) =>
    INDUSTRY_TERM_KEYS.every((key) => industry.terminology[locale][key].trim().length > 0),
  );
}
