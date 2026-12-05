import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import {
  branchParamsSchema,
  branchPricesRequestSchema,
  createCategoryRequestSchema,
  createOptionGroupRequestSchema,
  createOptionRequestSchema,
  createProductRequestSchema,
  menuItemParamsSchema,
  optionParamsSchema,
  reorderMenuRequestSchema,
  updateAvailabilityRequestSchema,
  updateCategoryRequestSchema,
  updateOptionGroupRequestSchema,
  updateOptionRequestSchema,
  updateProductRequestSchema,
  type BranchPricesRequest,
  type CreateCategoryRequest,
  type CreateOptionGroupRequest,
  type CreateOptionRequest,
  type CreateProductRequest,
  type MenuAdminView,
  type MenuView,
  type ReorderMenuRequest,
  type UpdateAvailabilityRequest,
  type UpdateCategoryRequest,
  type UpdateOptionGroupRequest,
  type UpdateOptionRequest,
  type UpdateProductRequest,
} from '@fnb/contracts';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { MenuService } from './menu.service.js';

/**
 * Menu management. Every answer is the whole catalog in display order, so
 * screens simply replace what they show.
 */
@Controller('v1/menu')
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  @Get()
  @RequirePermissions('menu.manage')
  overview(@CurrentPrincipal() principal: Principal): Promise<MenuAdminView> {
    return this.menu.overview(principal);
  }

  @Put('order')
  @RequirePermissions('menu.manage')
  reorder(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: reorderMenuRequestSchema }) body: ReorderMenuRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.reorder(principal, body, client);
  }

  @Post('categories')
  @RequirePermissions('menu.manage')
  createCategory(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createCategoryRequestSchema }) body: CreateCategoryRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.createCategory(principal, body, client);
  }

  @Patch('categories/:id')
  @RequirePermissions('menu.manage')
  updateCategory(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: menuItemParamsSchema }) params: { id: string },
    @Body({ schema: updateCategoryRequestSchema }) body: UpdateCategoryRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.updateCategory(principal, params.id, body, client);
  }

  @Delete('categories/:id')
  @RequirePermissions('menu.manage')
  deleteCategory(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: menuItemParamsSchema }) params: { id: string },
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.deleteCategory(principal, params.id, client);
  }

  @Post('products')
  @RequirePermissions('menu.manage')
  createProduct(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createProductRequestSchema }) body: CreateProductRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.createProduct(principal, body, client);
  }

  @Patch('products/:id')
  @RequirePermissions('menu.manage')
  updateProduct(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: menuItemParamsSchema }) params: { id: string },
    @Body({ schema: updateProductRequestSchema }) body: UpdateProductRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.updateProduct(principal, params.id, body, client);
  }

  /** Branch managers set their own branches' prices (every listed branch must be theirs). */
  @Put('products/:id/branch-prices')
  @RequirePermissions('menu.manage')
  setBranchPrices(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: menuItemParamsSchema }) params: { id: string },
    @Body({ schema: branchPricesRequestSchema }) body: BranchPricesRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.setBranchPrices(principal, params.id, body, client);
  }

  @Post('option-groups')
  @RequirePermissions('menu.manage')
  createOptionGroup(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createOptionGroupRequestSchema }) body: CreateOptionGroupRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.createOptionGroup(principal, body, client);
  }

  @Patch('option-groups/:id')
  @RequirePermissions('menu.manage')
  updateOptionGroup(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: menuItemParamsSchema }) params: { id: string },
    @Body({ schema: updateOptionGroupRequestSchema }) body: UpdateOptionGroupRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.updateOptionGroup(principal, params.id, body, client);
  }

  @Post('option-groups/:id/options')
  @RequirePermissions('menu.manage')
  createOption(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: menuItemParamsSchema }) params: { id: string },
    @Body({ schema: createOptionRequestSchema }) body: CreateOptionRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.createOption(principal, params.id, body, client);
  }

  @Patch('option-groups/:groupId/options/:optionId')
  @RequirePermissions('menu.manage')
  updateOption(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: optionParamsSchema }) params: { groupId: string; optionId: string },
    @Body({ schema: updateOptionRequestSchema }) body: UpdateOptionRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.menu.updateOption(principal, params.groupId, params.optionId, body, client);
  }
}

/** Sold-out items of one branch (the access guard checks `:branchId` against the caller's scope). */
@Controller('v1/branches/:branchId/menu')
export class BranchMenuController {
  constructor(private readonly menu: MenuService) {}

  @Put('availability')
  @RequirePermissions('menu.toggle_availability')
  updateAvailability(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: updateAvailabilityRequestSchema }) body: UpdateAvailabilityRequest,
    @Client() client: ClientMeta,
  ): Promise<MenuView> {
    return this.menu.updateAvailability(principal, params.branchId, body, client);
  }
}
