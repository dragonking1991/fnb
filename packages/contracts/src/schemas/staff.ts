import { z } from 'zod';
import { PERMISSION_KEYS, type PermissionKey } from '../permissions.js';
import { newPasswordSchema, plainText, usernameSchema, uuidSchema } from './common.js';

export const permissionKeySchema = z.enum(
  PERMISSION_KEYS as unknown as readonly [PermissionKey, ...PermissionKey[]],
);

export const STAFF_STATUSES = ['active', 'disabled'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

const roleIdsSchema = z.array(uuidSchema).min(1).max(10);
const branchIdsSchema = z.array(uuidSchema).max(200);

/**
 * The signed-in user's own password, re-entered to confirm a sensitive action
 * (granting sensitive permissions, resetting someone's password). Only needed
 * when the API answers `reauth_required`; a success unlocks a short window.
 */
export const currentPasswordSchema = z.string().min(1).max(128);

/** `allBranches` or at least one explicit branch. */
const hasBranchScope = (v: { allBranches?: boolean; branchIds?: readonly string[] }) =>
  v.allBranches === true || (v.branchIds?.length ?? 0) > 0;

export const createStaffRequestSchema = z
  .strictObject({
    username: usernameSchema,
    displayName: plainText(80),
    password: newPasswordSchema,
    roleIds: roleIdsSchema,
    allBranches: z.boolean(),
    branchIds: branchIdsSchema,
    currentPassword: currentPasswordSchema.optional(),
  })
  .refine(hasBranchScope, { message: 'branches_required', path: ['branchIds'] });
export type CreateStaffRequest = z.infer<typeof createStaffRequestSchema>;

export const updateStaffRequestSchema = z
  .strictObject({
    displayName: plainText(80).optional(),
    roleIds: roleIdsSchema.optional(),
    /** Sent together with `branchIds`: the branch scope is replaced as a whole. */
    allBranches: z.boolean().optional(),
    branchIds: branchIdsSchema.optional(),
    status: z.enum(STAFF_STATUSES).optional(),
    currentPassword: currentPasswordSchema.optional(),
  })
  .refine(
    ({ currentPassword: _, ...changes }) => Object.values(changes).some((x) => x !== undefined),
    'empty_update',
  )
  .refine((v) => (v.allBranches === undefined) === (v.branchIds === undefined), {
    message: 'branch_scope_incomplete',
    path: ['branchIds'],
  })
  .refine((v) => v.allBranches === undefined || hasBranchScope(v), {
    message: 'branches_required',
    path: ['branchIds'],
  });
export type UpdateStaffRequest = z.infer<typeof updateStaffRequestSchema>;

export const resetStaffPasswordRequestSchema = z.strictObject({
  password: newPasswordSchema,
  currentPassword: currentPasswordSchema.optional(),
});
export type ResetStaffPasswordRequest = z.infer<typeof resetStaffPasswordRequestSchema>;

export const staffParamsSchema = z.strictObject({ userId: uuidSchema });

export interface RoleSummary {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly isSystem: boolean;
}

export interface StaffMemberView {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly status: StaffStatus;
  readonly roles: readonly RoleSummary[];
  readonly allBranches: boolean;
  readonly branchIds: readonly string[];
  readonly createdAt: string;
  readonly isSelf: boolean;
  /** The current user may edit this account: never themselves or someone with more rights. */
  readonly manageable: boolean;
}

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------

const permissionsSchema = z.array(permissionKeySchema).max(PERMISSION_KEYS.length);

export const createRoleRequestSchema = z.strictObject({
  name: plainText(60),
  permissions: permissionsSchema,
  currentPassword: currentPasswordSchema.optional(),
});
export type CreateRoleRequest = z.infer<typeof createRoleRequestSchema>;

export const updateRoleRequestSchema = z
  .strictObject({
    name: plainText(60).optional(),
    permissions: permissionsSchema.optional(),
    currentPassword: currentPasswordSchema.optional(),
  })
  .refine((v) => v.name !== undefined || v.permissions !== undefined, 'empty_update');
export type UpdateRoleRequest = z.infer<typeof updateRoleRequestSchema>;

export const roleParamsSchema = z.strictObject({ roleId: uuidSchema });

export interface RoleView extends RoleSummary {
  readonly permissions: readonly PermissionKey[];
  readonly memberCount: number;
  /** Every permission of the role is held by the current user, so they may assign it. */
  readonly assignable: boolean;
  /** Custom role the current user may edit or delete (system roles are read-only). */
  readonly editable: boolean;
}

export interface RolesOverview {
  readonly roles: readonly RoleView[];
  /**
   * Permissions the current user holds, whatever the module state, and may
   * therefore put into a role (nobody grants more than they have).
   */
  readonly grantablePermissions: readonly PermissionKey[];
}
