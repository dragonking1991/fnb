import type { DeviceKind, ModuleKey, PermissionKey, Plan, Surface } from '@fnb/contracts';
import type { TenantContext } from '../../infra/database/database.js';
import { ApiError } from '../http/api-error.js';

/** Authenticated staff member, rebuilt from the database on every request. */
export interface Principal {
  readonly tenantId: string;
  readonly tenantCode: string;
  readonly tenantName: string;
  readonly plan: Plan;
  readonly configVersion: number;
  readonly userId: string;
  readonly username: string;
  readonly displayName: string;
  readonly sessionId: string;
  /** Enrolled device the session was opened on (bound by its secret at login). */
  readonly deviceId: string | null;
  readonly deviceKind: DeviceKind | null;
  readonly deviceBranchId: string | null;
  readonly roles: readonly string[];
  /** Effective permissions: granted AND owned by an enabled module. */
  readonly permissions: ReadonlySet<PermissionKey>;
  /**
   * Everything the user's roles grant, whatever the module state. Privilege
   * checks ("may this user hand out that role?") compare against this set,
   * so switching a module off never blocks assigning the standard roles.
   */
  readonly grantedPermissions: ReadonlySet<PermissionKey>;
  readonly enabledModules: ReadonlySet<ModuleKey>;
  readonly branchScope: '*' | readonly string[];
  /** Concrete branch ids the user may access (expanded for '*'). */
  readonly branchIds: readonly string[];
  readonly accessTokenExpiresAt: number;
}

export function canAccessBranch(principal: Principal, branchId: string): boolean {
  return principal.branchIds.includes(branchId);
}

/** The HTTP config and websocket handshake enforce the same registered work mode. */
export function assertDeviceSurface(principal: Principal, surface: Surface): void {
  const surfaceByDevice: Record<DeviceKind, Surface | null> = {
    pos: 'pos',
    waiter: 'waiter',
    kds: 'kds',
    owner: 'owner',
    hub: null,
  };
  if (principal.deviceKind && surfaceByDevice[principal.deviceKind] !== surface)
    throw ApiError.forbidden('device_surface_forbidden');
}

/** RLS context for this principal, optionally narrowed to one branch. */
export function contextOf(principal: Principal, branchId?: string): TenantContext {
  return {
    tenantId: principal.tenantId,
    userId: principal.userId,
    branches: branchId ? [branchId] : principal.branchScope,
  };
}

declare module 'fastify' {
  interface FastifyRequest {
    principal?: Principal;
  }
}
