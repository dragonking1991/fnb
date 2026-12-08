/**
 * Stable machine-readable error codes (RFC 9457 `code` extension member).
 * Clients translate them via i18n key `errors.<code>`.
 */
export const ERROR_CODES = [
  'validation_failed',
  'unauthenticated',
  'invalid_credentials',
  'invalid_enrollment',
  'device_surface_forbidden',
  'token_expired',
  'token_revoked',
  'forbidden',
  'branch_forbidden',
  'username_taken',
  'role_not_assignable',
  'role_read_only',
  'role_in_use',
  'role_name_taken',
  'role_holders_out_of_reach',
  'last_owner',
  'reauth_required',
  'module_disabled',
  'plan_upgrade_required',
  'module_missing_dependencies',
  'module_has_dependents',
  'module_cannot_disable',
  'text_key_unknown',
  'text_key_locked',
  'text_invalid',
  'text_payment_details',
  'branch_name_taken',
  'last_branch',
  'branch_busy',
  'area_name_taken',
  'area_not_empty',
  'table_name_taken',
  'table_busy',
  'category_name_taken',
  'category_not_empty',
  'product_name_taken',
  'option_group_name_taken',
  'option_name_taken',
  'kitchen_move_not_allowed',
  'approval_invalid',
  'approval_self',
  'approval_not_allowed',
  'bill_changed',
  'table_unavailable',
  'discount_too_large',
  'refund_required',
  'round_locked',
  'qr_round_pending',
  'amount_exceeds_due',
  'shift_required',
  'review_settled',
  'payout_account_exists',
  'payout_request_expired',
  'momo_not_configured',
  'momo_amount_out_of_range',
  'momo_change_pending',
  'payment_provider_unavailable',
  'realtime_unavailable',
  'device_approval_required',
  'print_job_claimed',
  'limit_reached',
  'not_found',
  'conflict',
  'stale_version',
  'idempotency_conflict',
  'rate_limited',
  'payload_too_large',
  'internal_error',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly code: ErrorCode;
  readonly detail?: string;
  readonly instance?: string;
  readonly requestId?: string;
  readonly errors?: readonly { readonly path: string; readonly message: string }[];
  readonly meta?: Record<string, unknown>;
}
