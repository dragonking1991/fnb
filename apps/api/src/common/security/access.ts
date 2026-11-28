import { SetMetadata } from '@nestjs/common';
import type { ModuleKey, PermissionKey } from '@fnb/contracts';

export const ACCESS_RULE = 'fnb:access';
export const REQUIRED_MODULE = 'fnb:module';

export type AccessRule =
  | { readonly kind: 'public' }
  | { readonly kind: 'authenticated' }
  | {
      readonly kind: 'permissions';
      readonly permissions: readonly PermissionKey[];
      /** `all` (default): every listed permission; `any`: at least one. */
      readonly match?: 'all' | 'any';
    };

/**
 * Every route MUST declare exactly one access rule. The global AccessGuard
 * denies routes without one (fail closed) and a unit test enumerates all
 * routes to catch omissions before they ship.
 */
export const Public = () => SetMetadata(ACCESS_RULE, { kind: 'public' } satisfies AccessRule);
export const Authenticated = () =>
  SetMetadata(ACCESS_RULE, { kind: 'authenticated' } satisfies AccessRule);
export const RequirePermissions = (...permissions: [PermissionKey, ...PermissionKey[]]) =>
  SetMetadata(ACCESS_RULE, { kind: 'permissions', permissions } satisfies AccessRule);
/** For read endpoints shared by several screens (e.g. the role list on Staff and Roles). */
export const RequireAnyPermission = (
  ...permissions: [PermissionKey, PermissionKey, ...PermissionKey[]]
) =>
  SetMetadata(ACCESS_RULE, { kind: 'permissions', permissions, match: 'any' } satisfies AccessRule);

/** Rejects the request when the tenant has the module disabled or not in plan. */
export const RequireModule = (module: ModuleKey) => SetMetadata(REQUIRED_MODULE, module);
