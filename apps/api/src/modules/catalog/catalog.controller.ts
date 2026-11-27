import { Controller, Get, Param } from '@nestjs/common';
import { branchParamsSchema, type MenuView, type TableView } from '@fnb/contracts';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { readMenu, readTables } from './catalog.queries.js';

@Controller('v1/branches/:branchId')
export class CatalogController {
  constructor(private readonly db: Database) {}

  @Get('menu')
  @RequirePermissions('menu.view')
  menu(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ): Promise<MenuView> {
    return this.db.withTenant(contextOf(principal, params.branchId), (trx) =>
      readMenu(trx, { onlyAvailable: false }),
    );
  }

  @Get('tables')
  @RequirePermissions('table.view')
  @RequireModule('tables')
  tables(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ): Promise<TableView[]> {
    return this.db.withTenant(contextOf(principal, params.branchId), (trx) =>
      readTables(trx, params.branchId),
    );
  }
}
