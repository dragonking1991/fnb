/** Stable module identifiers (persisted in DB — never rename, only add). */
export const MODULE_KEYS = [
  'core',
  'menu',
  'orders',
  'tables',
  'payments',
  'printing',
  'kitchen',
  'vietqr',
  'shifts',
  'reports',
  'inventory',
  'qr_ordering',
  'einvoice',
  'voice_ordering',
  'momo',
  'customers',
  'appointments',
  'cashbook',
  'reminders',
  'online_booking',
  'treatment_packages',
  'memberships',
  'trainer_shifts',
  'patient_records',
  'recall',
  'quotes',
  'project_milestones',
  'installment_billing',
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export function isModuleKey(value: string): value is ModuleKey {
  return (MODULE_KEYS as readonly string[]).includes(value);
}
