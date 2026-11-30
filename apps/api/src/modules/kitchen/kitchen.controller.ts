import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import {
  branchParamsSchema,
  updateKitchenItemsRequestSchema,
  type KitchenItemsUpdated,
  type KitchenTicketView,
  type UpdateKitchenItemsRequest,
} from '@fnb/contracts';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import { KitchenService } from './kitchen.service.js';

/** Kitchen/bar display of one branch (the access guard checks `:branchId`). */
@Controller('v1/branches/:branchId/kitchen')
export class KitchenController {
  constructor(private readonly kitchen: KitchenService) {}

  @Get('tickets')
  @RequirePermissions('kitchen.view')
  @RequireModule('kitchen')
  tickets(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ): Promise<KitchenTicketView[]> {
    return this.kitchen.tickets(principal, params.branchId);
  }

  @Patch('items')
  @RequirePermissions('kitchen.update_status')
  @RequireModule('kitchen')
  updateItems(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: updateKitchenItemsRequestSchema }) body: UpdateKitchenItemsRequest,
  ): Promise<KitchenItemsUpdated> {
    return this.kitchen.updateItems(principal, params.branchId, body);
  }
}
