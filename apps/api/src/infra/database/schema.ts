import type { ColumnType, Generated } from 'kysely';
import type {
  IndustryKey,
  MessageStatus,
  MessageTemplate,
  ModuleKey,
  Plan,
  PrintJobKind,
  PrintStation,
} from '@fnb/contracts';

/** Kysely table types for the tables the API touches (see db/migrations). */
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type CreatedAt = ColumnType<Date, Date | string | undefined, never>;

export interface TenantsTable {
  id: Generated<string>;
  code: string;
  name: string;
  plan: Plan;
  industry_key: Generated<IndustryKey>;
  status: 'active' | 'suspended';
  config_version: Generated<number>;
  created_at: CreatedAt;
}

export interface BranchesTable {
  id: Generated<string>;
  tenant_id: string;
  name: string;
  address: string | null;
  timezone: Generated<string>;
  is_active: Generated<boolean>;
  created_at: CreatedAt;
}

export interface UsersTable {
  id: Generated<string>;
  tenant_id: string;
  username: string;
  display_name: string;
  password_hash: string;
  all_branches: Generated<boolean>;
  status: Generated<'active' | 'disabled'>;
  password_changed_at: Timestamp;
  created_at: CreatedAt;
}

export interface RolesTable {
  id: Generated<string>;
  tenant_id: string;
  key: string;
  name: string;
  is_system: Generated<boolean>;
  created_at: CreatedAt;
}

export interface RolePermissionsTable {
  tenant_id: string;
  role_id: string;
  permission: string;
}

export interface UserRolesTable {
  tenant_id: string;
  user_id: string;
  role_id: string;
  granted_by: string | null;
  granted_at: CreatedAt;
}

export interface UserBranchesTable {
  tenant_id: string;
  user_id: string;
  branch_id: string;
}

export interface AuthSessionsTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  device_id: string | null;
  user_agent: string | null;
  ip: string | null;
  created_at: CreatedAt;
  last_seen_at: Timestamp;
  expires_at: Timestamp;
  revoked_at: Timestamp | null;
  revoke_reason: 'logout' | 'reuse_detected' | 'admin' | 'password_changed' | null;
}

export interface DevicesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  name: string;
  kind: 'pos' | 'waiter' | 'kds' | 'hub' | 'owner';
  status: Generated<'pending' | 'active' | 'revoked'>;
  public_key: Buffer | null;
  enrollment_code_hash: Buffer | null;
  enrollment_expires_at: Timestamp | null;
  device_secret_hash: Buffer | null;
  enrolled_at: Timestamp | null;
  revoked_at: Timestamp | null;
  created_at: CreatedAt;
}

export interface RefreshTokensTable {
  id: Generated<string>;
  tenant_id: string;
  session_id: string;
  token_hash: Buffer;
  created_at: CreatedAt;
  used_at: Timestamp | null;
}

export interface TenantModulesTable {
  tenant_id: string;
  module_key: ModuleKey;
  enabled: boolean;
  settings: ColumnType<Record<string, unknown>, string | undefined, string>;
  sort_order: number | null;
  updated_at: Timestamp;
  updated_by: string | null;
}

export interface TenantTextsTable {
  tenant_id: string;
  locale: 'vi' | 'en';
  key: string;
  value: string;
  updated_at: Timestamp;
  updated_by: string | null;
}

export interface AuditLogTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string | null;
  actor_type: 'user' | 'system' | 'webhook' | 'guest' | 'platform';
  actor_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  data: ColumnType<Record<string, unknown>, string, never>;
  ip: string | null;
  request_id: string | null;
  created_at: CreatedAt;
}

export interface IdempotencyKeysTable {
  tenant_id: string;
  scope: string;
  key: string;
  request_hash: Buffer;
  response: ColumnType<unknown, string | null, string>;
  created_at: CreatedAt;
}

export interface AreasTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  name: string;
  sort_order: Generated<number>;
}

export interface DiningTablesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  area_id: string | null;
  name: string;
  seats: Generated<number>;
  status: Generated<'available' | 'occupied' | 'awaiting_payment' | 'reserved'>;
  sort_order: Generated<number>;
  is_active: Generated<boolean>;
  qr_token_hash: Buffer | null;
  qr_rotated_at: Timestamp | null;
  /** SecretBox(token) bound to tenant + table (common/security/qr-token.ts); null before 0007. */
  qr_token_ciphertext: Buffer | null;
}

export interface TableSessionsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  table_id: string;
  status: Generated<'open' | 'closed'>;
  opened_by: string;
  opened_at: CreatedAt;
  closed_at: Timestamp | null;
}

export interface MenuCategoriesTable {
  id: Generated<string>;
  tenant_id: string;
  name: string;
  sort_order: Generated<number>;
  is_active: Generated<boolean>;
  station: Generated<PrintStation>;
}

export interface ProductsTable {
  id: Generated<string>;
  tenant_id: string;
  category_id: string;
  name: string;
  price_vnd: number;
  is_active: Generated<boolean>;
  sort_order: Generated<number>;
  created_at: CreatedAt;
}

export interface ModifierGroupsTable {
  id: Generated<string>;
  tenant_id: string;
  name: string;
  min_select: Generated<number>;
  max_select: Generated<number>;
  sort_order: Generated<number>;
  is_active: Generated<boolean>;
  created_at: CreatedAt;
}

export interface ModifiersTable {
  id: Generated<string>;
  tenant_id: string;
  // An option never moves to another group (order history quotes it under its group).
  group_id: ColumnType<string, string, never>;
  name: string;
  price_vnd: Generated<number>;
  sort_order: Generated<number>;
  is_active: Generated<boolean>;
}

/** Groups a product offers; they show in the groups' own (store-wide) order. */
export interface ProductModifierGroupsTable {
  tenant_id: string;
  product_id: string;
  group_id: string;
}

/** Branch overrides: a row only exists while it differs from the store default. */
export interface BranchProductsTable {
  tenant_id: string;
  branch_id: string;
  product_id: string;
  price_vnd: number | null;
  is_available: Generated<boolean>;
  updated_at: Timestamp;
  updated_by: string | null;
}

export interface BranchModifiersTable {
  tenant_id: string;
  branch_id: string;
  modifier_id: string;
  is_available: Generated<boolean>;
  updated_at: Timestamp;
  updated_by: string | null;
}

export interface OrderCountersTable {
  tenant_id: string;
  branch_id: string;
  day: ColumnType<Date, string, never>;
  last_value: number;
}

export type OrderStatusDb =
  'open' | 'pending_confirmation' | 'awaiting_payment' | 'paid' | 'cancelled';

export interface OrdersTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  code: string;
  source: 'pos' | 'waiter' | 'qr';
  table_id: string | null;
  table_session_id: string | null;
  shift_id: string | null;
  status: Generated<OrderStatusDb>;
  // Money columns are derived by database triggers (read-only for the API).
  subtotal_vnd: ColumnType<number, never, never>;
  discount_vnd: ColumnType<number, never, number>;
  tax_vnd: ColumnType<number, never, never>;
  total_vnd: ColumnType<number, never, never>;
  paid_vnd: ColumnType<number, never, never>;
  version: ColumnType<number, never, never>;
  created_by: string | null;
  created_at: CreatedAt;
  updated_at: Timestamp;
  closed_at: ColumnType<Date | null, never, never>;
}

export interface OrderItemsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  order_id: string;
  product_id: string;
  // Copied from the catalog by a database trigger (read-only for the API).
  name_snapshot: ColumnType<string, never, never>;
  unit_price_vnd: ColumnType<number, never, never>;
  quantity: number;
  note: string | null;
  kitchen_status: Generated<'pending' | 'preparing' | 'ready' | 'served' | 'voided'>;
  created_by: string | null;
  created_at: CreatedAt;
  voided_at: Timestamp | null;
  voided_by: string | null;
  void_reason: string | null;
  void_approved_by: string | null;
}

/** Append-only discount approvals (0013); the order keeps the current amount. */
export interface OrderDiscountsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  order_id: string;
  amount_vnd: number;
  percent: number | null;
  reason: string;
  requested_by: string;
  approved_by: string | null;
  created_at: CreatedAt;
}

export interface OrderItemModifiersTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  order_item_id: string;
  modifier_id: string;
  // Copied from the catalog by a database trigger (read-only for the API).
  name_snapshot: ColumnType<string, never, never>;
  group_name_snapshot: ColumnType<string | null, never, never>;
  price_vnd: ColumnType<number, never, never>;
  quantity: ColumnType<number, never, never>;
}

export interface BankAccountsTable {
  id: Generated<string>;
  tenant_id: string;
  bank_bin: string;
  account_number: string;
  account_name: string;
  status: Generated<'pending' | 'active' | 'disabled'>;
  activates_at: Timestamp;
  created_by: string | null;
  created_at: CreatedAt;
  requested_device_id: string | null;
  verified_by: string | null;
  verified_device_id: string | null;
  verified_at: Timestamp | null;
  disabled_by: string | null;
  disabled_at: Timestamp | null;
}

export interface PaymentWebhookEndpointsTable {
  id: string;
  tenant_id: string;
  bank_account_id: string;
  provider: 'sepay' | 'casso';
  auth_scheme: 'sepay_hmac' | 'sepay_apikey' | 'casso_v2';
  secret_ciphertext: ColumnType<never, Buffer, never>;
  secret_hint: string | null;
  status: Generated<'active' | 'disabled'>;
  created_by: string | null;
  created_at: CreatedAt;
  last_received_at: Timestamp | null;
}

export interface BankTransactionsTable {
  id: Generated<string>;
  tenant_id: string;
  endpoint_id: string;
  provider: 'sepay' | 'casso';
  provider_txn_id: string;
  account_number: string;
  direction: 'in' | 'out';
  amount_vnd: number;
  content: string;
  occurred_at: Timestamp | null;
  received_at: CreatedAt;
  match_status: Generated<'pending' | 'matched' | 'needs_review' | 'ignored'>;
  match_reason: string | null;
  payment_intent_id: string | null;
  reviewed_by: string | null;
  reviewed_at: Timestamp | null;
}

export interface PaymentIntentsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  order_id: string;
  order_version: number;
  bank_account_id: string;
  code: string;
  amount_vnd: number;
  status: Generated<'pending' | 'succeeded' | 'expired' | 'cancelled'>;
  expires_at: Timestamp;
  created_by: string | null;
  created_at: CreatedAt;
  succeeded_at: Timestamp | null;
  bank_transaction_id: string | null;
}

export interface PaymentsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  order_id: string;
  shift_id: string | null;
  kind: 'payment' | 'refund';
  method: 'cash' | 'bank_transfer' | 'card' | 'other' | 'momo';
  amount_vnd: number;
  bank_transaction_id: string | null;
  payment_intent_id: string | null;
  momo_payment_id: Generated<string | null>;
  approved_by: string | null;
  received_by: string | null;
  created_at: CreatedAt;
}

export interface MomoMerchantsTable {
  id: Generated<string>;
  tenant_id: string;
  environment: 'sandbox' | 'production';
  partner_code: string;
  access_key: string;
  secret_ciphertext: ColumnType<never, Buffer, never>;
  secret_hint: string;
  status: Generated<'active' | 'disabled'>;
  activates_at: Timestamp;
  created_by: string;
  created_at: CreatedAt;
  disabled_by: string | null;
  disabled_at: Timestamp | null;
  last_ipn_at: Timestamp | null;
}

export interface MomoPaymentsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  order_id: string;
  order_version: number;
  merchant_id: string;
  momo_order_id: string;
  amount_vnd: number;
  status: Generated<'pending' | 'succeeded' | 'failed' | 'cancelled' | 'needs_review'>;
  qr_code: Generated<string | null>;
  pay_url: Generated<string | null>;
  deeplink: Generated<string | null>;
  expires_at: Timestamp;
  created_by: string | null;
  created_at: CreatedAt;
  trans_id: Generated<number | null>;
  result_code: Generated<number | null>;
  settled_at: Generated<Date | null>;
}

export interface ShiftsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  status: Generated<'open' | 'closed'>;
  opened_by: string;
  opened_at: CreatedAt;
  opening_cash_vnd: number;
  closed_by: Generated<string | null>;
  closed_at: Generated<Date | null>;
  counted_cash_vnd: Generated<number | null>;
  expected_cash_vnd: ColumnType<number | null, never, never>;
}

export interface CashVouchersTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  shift_id: string;
  kind: 'in' | 'out' | 'handover';
  amount_vnd: number;
  category: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'confirmed';
  created_by: string;
  created_at: CreatedAt;
  approved_by: Generated<string | null>;
  approved_at: Generated<Date | null>;
}

export interface CashbookCategoriesTable {
  id: Generated<string>;
  tenant_id: string;
  kind: 'in' | 'out';
  name: string;
  is_active: Generated<boolean>;
  version: Generated<number>;
}

export interface CashbookEntriesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  kind: 'in' | 'out';
  category_id: string;
  amount_vnd: number;
  method: 'cash' | 'bank_transfer' | 'card' | 'momo' | 'other';
  occurred_on: ColumnType<Date, string, never>;
  reason: string;
  status: Generated<'pending' | 'approved' | 'rejected'>;
  created_by: string;
  created_at: CreatedAt;
  approved_by: Generated<string | null>;
  approved_at: Generated<Date | null>;
}

export interface MessageOutboxTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  customer_id: string;
  appointment_id: string | null;
  template: MessageTemplate;
  dedupe_key: string;
  send_after: Date;
  expires_at: Date;
  status: Generated<MessageStatus>;
  attempts: Generated<number>;
  locked_until: Generated<Date | null>;
  last_error: Generated<string | null>;
  provider_ref: Generated<string | null>;
  sent_at: Generated<Date | null>;
  created_at: CreatedAt;
}

export interface PrintJobsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  kind: PrintJobKind;
  order_ids: string[];
  copy: Generated<number>;
  requested_by: string | null;
  claimed_by: string | null;
  claimed_device_id: string | null;
  claimed_at: Timestamp | null;
  /** Set by the claiming hub once printed; an unconfirmed claim is a 2-minute lease. */
  printed_at: Generated<Date | null>;
  claims: Generated<number>;
  created_at: CreatedAt;
}

export interface CustomersTable {
  id: Generated<string>;
  tenant_id: string;
  name: string;
  phone: string;
  search_key: string;
  tags: string[];
  notes: string;
  messaging_consent: boolean;
  consent_updated_at: Generated<Date>;
  version: Generated<number>;
  created_at: CreatedAt;
}

export interface ResourcesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  name: string;
  kind: 'person' | 'room' | 'chair' | 'equipment';
  is_active: boolean;
  version: Generated<number>;
}

export interface ResourceAvailabilityTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  resource_id: string;
  starts_at: Timestamp;
  ends_at: Timestamp;
}

export interface AppointmentsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  customer_id: string;
  resource_id: string;
  starts_at: Timestamp;
  ends_at: Timestamp;
  status: Generated<import('@fnb/contracts').AppointmentStatus>;
  version: Generated<number>;
  created_by: string | null;
  source: Generated<'staff' | 'online'>;
  treatment_package_id: Generated<string | null>;
  membership_id: Generated<string | null>;
  created_at: CreatedAt;
}

export interface TreatmentPackagesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  customer_id: string;
  name: string;
  sessions_total: number;
  sessions_remaining: number;
  price_vnd: number;
  expires_on: ColumnType<Date | null, string | null, never>;
  idempotency_key: string;
  created_by: string;
  created_at: CreatedAt;
}

export interface TreatmentPackageUsesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  package_id: string;
  appointment_id: string;
  consumed_at: CreatedAt;
}

export interface TreatmentPackageRefundsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  use_id: string;
  reason: string;
  requested_by: string;
  status: Generated<'pending' | 'approved' | 'rejected'>;
  decided_by: Generated<string | null>;
  decided_at: Generated<Date | null>;
}

export interface BookingLinksTable {
  tenant_id: string;
  branch_id: string;
  token_hash: Buffer;
  token_ciphertext: Buffer;
  is_enabled: Generated<boolean>;
  version: Generated<number>;
  rotated_at: Generated<Date>;
}

export interface DB {
  quotes: {
    id: Generated<string>;
    tenant_id: string;
    branch_id: string;
    customer_id: string;
    title: string;
    version: Generated<number>;
    offered_version: Generated<number | null>;
    accepted_version: Generated<number | null>;
    expires_at: Generated<Date | null>;
    token_hash: Generated<Buffer | null>;
    created_by: string;
    created_at: CreatedAt;
  };
  quote_revisions: {
    tenant_id: string;
    branch_id: string;
    quote_id: string;
    version: number;
    title: string;
    items: ColumnType<import('@fnb/contracts').QuoteView['items'], string, never>;
    total_vnd: number;
    created_by: string;
    created_at: CreatedAt;
  };
  project_milestones: {
    id: Generated<string>;
    tenant_id: string;
    branch_id: string;
    quote_id: string;
    name: string;
    due_on: ColumnType<Date, string, never>;
    done: Generated<boolean>;
    version: Generated<number>;
    created_by: string;
    created_at: CreatedAt;
  };
  installments: {
    id: Generated<string>;
    tenant_id: string;
    branch_id: string;
    quote_id: string;
    name: string;
    due_on: ColumnType<Date, string, never>;
    amount_vnd: number;
    created_by: string;
    created_at: CreatedAt;
  };
  installment_receipts: {
    id: Generated<string>;
    tenant_id: string;
    branch_id: string;
    installment_id: string;
    bank_transaction_id: string;
    amount_vnd: number;
    reason: string;
    reconciled_by: string;
    created_at: CreatedAt;
  };
  clinical_consents: {
    tenant_id: string;
    branch_id: string;
    customer_id: string;
    granted: boolean;
    version: number;
  };
  clinical_consent_events: {
    id: Generated<string>;
    tenant_id: string;
    branch_id: string;
    customer_id: string;
    version: number;
    granted: boolean;
    method: 'written' | 'verbal';
    evidence: string;
    actor_id: string;
    created_at: CreatedAt;
  };
  clinical_notes: {
    id: string;
    tenant_id: string;
    branch_id: string;
    customer_id: string;
    ciphertext: Buffer;
    author_id: string;
    created_at: CreatedAt;
  };
  clinical_recalls: {
    id: Generated<string>;
    tenant_id: string;
    branch_id: string;
    customer_id: string;
    due_on: ColumnType<Date, string, never>;
    appointment_id: Generated<string | null>;
    created_by: string;
    created_at: CreatedAt;
  };
  memberships: {
    id: Generated<string>;
    tenant_id: string;
    branch_id: string;
    customer_id: string;
    name: string;
    kind: 'sessions' | 'time';
    sessions: number | null;
    remaining: number | null;
    starts_on: ColumnType<Date, string, never>;
    ends_on: ColumnType<Date, string, string>;
    price_vnd: number;
    version: Generated<number>;
    created_by: string;
    created_at: CreatedAt;
  };
  membership_freezes: {
    id: Generated<string>;
    tenant_id: string;
    branch_id: string;
    membership_id: string;
    starts_on: ColumnType<Date, string, never>;
    ends_on: ColumnType<Date, string, never>;
    reason: string;
    created_by: string;
    created_at: CreatedAt;
  };
  customers: CustomersTable;
  resources: ResourcesTable;
  resource_availability: ResourceAvailabilityTable;
  appointments: AppointmentsTable;
  treatment_packages: TreatmentPackagesTable;
  treatment_package_uses: TreatmentPackageUsesTable;
  treatment_package_refunds: TreatmentPackageRefundsTable;
  tenants: TenantsTable;
  branches: BranchesTable;
  users: UsersTable;
  roles: RolesTable;
  role_permissions: RolePermissionsTable;
  user_roles: UserRolesTable;
  user_branches: UserBranchesTable;
  auth_sessions: AuthSessionsTable;
  devices: DevicesTable;
  refresh_tokens: RefreshTokensTable;
  tenant_modules: TenantModulesTable;
  tenant_texts: TenantTextsTable;
  audit_log: AuditLogTable;
  idempotency_keys: IdempotencyKeysTable;
  areas: AreasTable;
  dining_tables: DiningTablesTable;
  table_sessions: TableSessionsTable;
  menu_categories: MenuCategoriesTable;
  products: ProductsTable;
  modifier_groups: ModifierGroupsTable;
  modifiers: ModifiersTable;
  product_modifier_groups: ProductModifierGroupsTable;
  branch_products: BranchProductsTable;
  branch_modifiers: BranchModifiersTable;
  order_counters: OrderCountersTable;
  orders: OrdersTable;
  order_items: OrderItemsTable;
  order_discounts: OrderDiscountsTable;
  order_item_modifiers: OrderItemModifiersTable;
  bank_accounts: BankAccountsTable;
  payment_webhook_endpoints: PaymentWebhookEndpointsTable;
  bank_transactions: BankTransactionsTable;
  payment_intents: PaymentIntentsTable;
  payments: PaymentsTable;
  momo_merchants: MomoMerchantsTable;
  momo_payments: MomoPaymentsTable;
  shifts: ShiftsTable;
  cash_vouchers: CashVouchersTable;
  cashbook_categories: CashbookCategoriesTable;
  cashbook_entries: CashbookEntriesTable;
  message_outbox: MessageOutboxTable;
  booking_links: BookingLinksTable;
  print_jobs: PrintJobsTable;
}
