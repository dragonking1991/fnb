import { z } from 'zod';
import { currentPasswordSchema, hasNoDuplicates, idList, plainText, uuidSchema } from './common.js';
import type { TableStatus } from './orders.js';

/**
 * Caps per tenant / branch (abuse and accident guard). The database enforces
 * the same numbers for the runtime role (migration 0007) — change both.
 */
export const FLOOR_LIMITS = {
  branchesPerTenant: 50,
  areasPerBranch: 30,
  tablesPerBranch: 300,
  /** Tables created by one request (e.g. "T1" … "T40" in one go). */
  tablesPerRequest: 100,
} as const;

/** Branch, area and table names are unique per scope, ignoring case ("T1" = "t1"). */
export const nameKey = (name: string): string => name.normalize('NFC').toLowerCase();

const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });
/** Natural order for names: "T2" before "T10". */
export const compareNames = (a: string, b: string): number => collator.compare(a, b);

export const branchNameSchema = plainText(120);
export const branchAddressSchema = plainText(300, 0);
export const areaNameSchema = plainText(60);
export const tableNameSchema = plainText(40);
export const seatsSchema = z.int().min(1).max(100);

// ---------------------------------------------------------------------------
// Branches (store settings)
// ---------------------------------------------------------------------------

export const createBranchRequestSchema = z.strictObject({
  name: branchNameSchema,
  /** Empty = no address. */
  address: branchAddressSchema.optional(),
});
export type CreateBranchRequest = z.infer<typeof createBranchRequestSchema>;

export const updateBranchRequestSchema = z
  .strictObject({
    name: branchNameSchema.optional(),
    address: branchAddressSchema.optional(),
    isActive: z.boolean().optional(),
    currentPassword: currentPasswordSchema.optional(),
  })
  .refine(
    ({ currentPassword: _, ...changes }) => Object.values(changes).some((x) => x !== undefined),
    'empty_update',
  );
export type UpdateBranchRequest = z.infer<typeof updateBranchRequestSchema>;

/** Not `branchId`: inactive branches must stay addressable (to reactivate them). */
export const branchAdminParamsSchema = z.strictObject({ id: uuidSchema });

export interface BranchAdminView {
  readonly id: string;
  readonly name: string;
  readonly address: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
  /** Active tables. */
  readonly tableCount: number;
  /** Active staff assigned to this branch by name (all-branch staff not included). */
  readonly staffCount: number;
}

export interface BranchesOverview {
  readonly branches: readonly BranchAdminView[];
  /** Branch changes affect the whole store: only staff covering every branch make them. */
  readonly canManage: boolean;
}

// ---------------------------------------------------------------------------
// Floor plan: areas and tables of one branch
// ---------------------------------------------------------------------------

export const areaParamsSchema = z.strictObject({ branchId: uuidSchema, areaId: uuidSchema });
export const tableParamsSchema = z.strictObject({ branchId: uuidSchema, tableId: uuidSchema });

export const areaRequestSchema = z.strictObject({ name: areaNameSchema });
export type AreaRequest = z.infer<typeof areaRequestSchema>;

/** New display order: every listed id gets its position (ids of other branches are rejected). */
export const reorderFloorRequestSchema = z
  .strictObject({
    areaIds: idList(FLOOR_LIMITS.areasPerBranch).optional(),
    tableIds: idList(FLOOR_LIMITS.tablesPerBranch).optional(),
  })
  .refine((v) => v.areaIds !== undefined || v.tableIds !== undefined, 'empty_update');
export type ReorderFloorRequest = z.infer<typeof reorderFloorRequestSchema>;

/** One table or a numbered series ("T1" … "T20") sharing area and seats. */
export const createTablesRequestSchema = z.strictObject({
  areaId: uuidSchema.nullable(),
  names: z
    .array(tableNameSchema)
    .min(1)
    .max(FLOOR_LIMITS.tablesPerRequest)
    .refine((names) => hasNoDuplicates(names, nameKey), 'duplicate_names'),
  seats: seatsSchema,
});
export type CreateTablesRequest = z.infer<typeof createTablesRequestSchema>;

export const updateTableRequestSchema = z
  .strictObject({
    name: tableNameSchema.optional(),
    /** null = no area. */
    areaId: uuidSchema.nullable().optional(),
    seats: seatsSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'empty_update');
export type UpdateTableRequest = z.infer<typeof updateTableRequestSchema>;

export interface FloorAreaView {
  readonly id: string;
  readonly name: string;
}

export interface FloorTableView {
  readonly id: string;
  readonly name: string;
  readonly areaId: string | null;
  readonly seats: number;
  readonly isActive: boolean;
  readonly status: TableStatus;
  /** The current QR code can be printed (codes made before reprinting existed need a new one). */
  readonly qrPrintable: boolean;
  readonly qrUpdatedAt: string | null;
}

/** Areas and tables in display order (position, then natural name order). */
export interface FloorView {
  readonly branchId: string;
  readonly areas: readonly FloorAreaView[];
  readonly tables: readonly FloorTableView[];
}

export const resolveTableQrRequestSchema = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{22,64}$/),
});

export interface TableQrView {
  readonly branchId: string;
  readonly branchName: string;
  readonly tableId: string;
  readonly tableName: string;
}

// ---------------------------------------------------------------------------
// Table QR codes
// ---------------------------------------------------------------------------

export const qrCodesQuerySchema = z.strictObject({ tableId: uuidSchema.optional() });

export interface QrCodeView {
  readonly tableId: string;
  readonly tableName: string;
  readonly areaName: string | null;
  /** Capability token of the table's order page — treat like a key. */
  readonly token: string;
}

export interface QrCodeSheet {
  readonly branchId: string;
  readonly branchName: string;
  readonly codes: readonly QrCodeView[];
  /** Active tables whose code cannot be printed until a new one is made. */
  readonly missing: readonly { readonly tableId: string; readonly tableName: string }[];
}

/** New codes for these tables; the printed ones stop working immediately. */
export const rotateQrRequestSchema = z.strictObject({
  tableIds: idList(FLOOR_LIMITS.tablesPerBranch),
  currentPassword: currentPasswordSchema.optional(),
});
export type RotateQrRequest = z.infer<typeof rotateQrRequestSchema>;

export interface RotateQrResult {
  readonly rotated: number;
}
