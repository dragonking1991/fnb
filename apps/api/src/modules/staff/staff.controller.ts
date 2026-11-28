import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  createRoleRequestSchema,
  createStaffRequestSchema,
  resetStaffPasswordRequestSchema,
  roleParamsSchema,
  staffParamsSchema,
  updateRoleRequestSchema,
  updateStaffRequestSchema,
  type CreateRoleRequest,
  type CreateStaffRequest,
  type ResetStaffPasswordRequest,
  type RoleView,
  type RolesOverview,
  type StaffMemberView,
  type UpdateRoleRequest,
  type UpdateStaffRequest,
} from '@fnb/contracts';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireAnyPermission, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { RolesService } from './roles.service.js';
import { StaffService } from './staff.service.js';

@Controller('v1/staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  @RequirePermissions('staff.manage')
  list(@CurrentPrincipal() principal: Principal): Promise<StaffMemberView[]> {
    return this.staff.list(principal);
  }

  @Post()
  @RequirePermissions('staff.manage')
  create(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createStaffRequestSchema }) body: CreateStaffRequest,
    @Client() client: ClientMeta,
  ): Promise<StaffMemberView> {
    return this.staff.create(principal, body, client);
  }

  @Patch(':userId')
  @RequirePermissions('staff.manage')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: staffParamsSchema }) params: { userId: string },
    @Body({ schema: updateStaffRequestSchema }) body: UpdateStaffRequest,
    @Client() client: ClientMeta,
  ): Promise<StaffMemberView> {
    return this.staff.update(principal, params.userId, body, client);
  }

  @Post(':userId/password')
  @HttpCode(204)
  @RequirePermissions('staff.manage')
  resetPassword(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: staffParamsSchema }) params: { userId: string },
    @Body({ schema: resetStaffPasswordRequestSchema }) body: ResetStaffPasswordRequest,
    @Client() client: ClientMeta,
  ): Promise<void> {
    return this.staff.resetPassword(principal, params.userId, body, client);
  }
}

@Controller('v1/roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  /** Read by the Staff screen (role picker) and the Roles screen. */
  @Get()
  @RequireAnyPermission('staff.manage', 'role.manage')
  list(@CurrentPrincipal() principal: Principal): Promise<RolesOverview> {
    return this.roles.list(principal);
  }

  @Post()
  @RequirePermissions('role.manage')
  create(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createRoleRequestSchema }) body: CreateRoleRequest,
    @Client() client: ClientMeta,
  ): Promise<RoleView> {
    return this.roles.create(principal, body, client);
  }

  @Patch(':roleId')
  @RequirePermissions('role.manage')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: roleParamsSchema }) params: { roleId: string },
    @Body({ schema: updateRoleRequestSchema }) body: UpdateRoleRequest,
    @Client() client: ClientMeta,
  ): Promise<RoleView> {
    return this.roles.update(principal, params.roleId, body, client);
  }

  @Delete(':roleId')
  @HttpCode(204)
  @RequirePermissions('role.manage')
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: roleParamsSchema }) params: { roleId: string },
    @Client() client: ClientMeta,
  ): Promise<void> {
    return this.roles.remove(principal, params.roleId, client);
  }
}
