import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  areaParamsSchema,
  areaRequestSchema,
  branchAdminParamsSchema,
  branchParamsSchema,
  createBranchRequestSchema,
  createTablesRequestSchema,
  qrCodesQuerySchema,
  reorderFloorRequestSchema,
  rotateQrRequestSchema,
  tableParamsSchema,
  updateBranchRequestSchema,
  updateTableRequestSchema,
  type AreaRequest,
  type BranchAdminView,
  type BranchesOverview,
  type CreateBranchRequest,
  type CreateTablesRequest,
  type FloorView,
  type QrCodeSheet,
  type ReorderFloorRequest,
  type RotateQrRequest,
  type RotateQrResult,
  type UpdateBranchRequest,
  type UpdateTableRequest,
} from '@fnb/contracts';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { BranchesService } from './branches.service.js';
import { FloorService } from './floor.service.js';

/**
 * Store settings → branches. Addressed by `:id` rather than `:branchId`
 * on purpose: inactive branches are outside everyone's branch scope and
 * must stay reachable here to be reactivated.
 */
@Controller('v1/settings/branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  @RequirePermissions('branch.manage')
  list(@CurrentPrincipal() principal: Principal): Promise<BranchesOverview> {
    return this.branches.overview(principal);
  }

  @Post()
  @RequirePermissions('branch.manage')
  create(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createBranchRequestSchema }) body: CreateBranchRequest,
    @Client() client: ClientMeta,
  ): Promise<BranchAdminView> {
    return this.branches.create(principal, body, client);
  }

  @Patch(':id')
  @RequirePermissions('branch.manage')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchAdminParamsSchema }) params: { id: string },
    @Body({ schema: updateBranchRequestSchema }) body: UpdateBranchRequest,
    @Client() client: ClientMeta,
  ): Promise<BranchAdminView> {
    return this.branches.update(principal, params.id, body, client);
  }
}

/** Floor plan of one branch (the access guard checks `:branchId` against the caller's scope). */
@Controller('v1/branches/:branchId')
export class FloorController {
  constructor(private readonly floor: FloorService) {}

  @Get('floor')
  @RequirePermissions('table.manage')
  @RequireModule('tables')
  view(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ): Promise<FloorView> {
    return this.floor.floor(principal, params.branchId);
  }

  @Put('floor/order')
  @RequirePermissions('table.manage')
  @RequireModule('tables')
  reorder(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: reorderFloorRequestSchema }) body: ReorderFloorRequest,
  ): Promise<FloorView> {
    return this.floor.reorder(principal, params.branchId, body);
  }

  @Post('areas')
  @RequirePermissions('table.manage')
  @RequireModule('tables')
  createArea(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: areaRequestSchema }) body: AreaRequest,
    @Client() client: ClientMeta,
  ): Promise<FloorView> {
    return this.floor.createArea(principal, params.branchId, body, client);
  }

  @Patch('areas/:areaId')
  @RequirePermissions('table.manage')
  @RequireModule('tables')
  updateArea(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: areaParamsSchema }) params: { branchId: string; areaId: string },
    @Body({ schema: areaRequestSchema }) body: AreaRequest,
    @Client() client: ClientMeta,
  ): Promise<FloorView> {
    return this.floor.updateArea(principal, params.branchId, params.areaId, body, client);
  }

  @Delete('areas/:areaId')
  @RequirePermissions('table.manage')
  @RequireModule('tables')
  deleteArea(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: areaParamsSchema }) params: { branchId: string; areaId: string },
    @Client() client: ClientMeta,
  ): Promise<FloorView> {
    return this.floor.deleteArea(principal, params.branchId, params.areaId, client);
  }

  @Post('tables')
  @RequirePermissions('table.manage')
  @RequireModule('tables')
  createTables(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: createTablesRequestSchema }) body: CreateTablesRequest,
    @Client() client: ClientMeta,
  ): Promise<FloorView> {
    return this.floor.createTables(principal, params.branchId, body, client);
  }

  @Patch('tables/:tableId')
  @RequirePermissions('table.manage')
  @RequireModule('tables')
  updateTable(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: tableParamsSchema }) params: { branchId: string; tableId: string },
    @Body({ schema: updateTableRequestSchema }) body: UpdateTableRequest,
    @Client() client: ClientMeta,
  ): Promise<FloorView> {
    return this.floor.updateTable(principal, params.branchId, params.tableId, body, client);
  }

  /** Reveals table capability tokens: audited, never cached (API default `no-store`). */
  @Get('qr-codes')
  @RequirePermissions('table.manage')
  @RequireModule('qr_ordering')
  qrCodes(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: qrCodesQuerySchema }) query: { tableId?: string },
    @Client() client: ClientMeta,
  ): Promise<QrCodeSheet> {
    return this.floor.qrCodes(principal, params.branchId, query.tableId, client);
  }

  @Post('qr-codes/rotate')
  @HttpCode(200)
  @RequirePermissions('table.manage')
  @RequireModule('qr_ordering')
  rotateQr(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: rotateQrRequestSchema }) body: RotateQrRequest,
    @Client() client: ClientMeta,
  ): Promise<RotateQrResult> {
    return this.floor.rotateQr(principal, params.branchId, body, client);
  }
}
