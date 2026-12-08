import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  customerIdParamsSchema,
  customerListQuerySchema,
  customerRequestSchema,
  customerUpdateSchema,
  type CustomerListQuery,
  type CustomerRequest,
  type CustomerUpdate,
} from '@fnb/contracts';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import { CustomersService } from './customers.service.js';

@Controller('v1/customers')
@RequireModule('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RequirePermissions('customer.view')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query({ schema: customerListQuerySchema }) query: CustomerListQuery,
  ) {
    return this.customers.list(principal, query);
  }

  @Get('export')
  @RequirePermissions('customer.view', 'customer.export')
  export(@CurrentPrincipal() principal: Principal) {
    return this.customers.export(principal);
  }

  @Get(':customerId')
  @RequirePermissions('customer.view')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: customerIdParamsSchema }) params: { customerId: string },
  ) {
    return this.customers.get(principal, params.customerId);
  }

  @Post()
  @RequirePermissions('customer.edit')
  create(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: customerRequestSchema }) body: CustomerRequest,
  ) {
    return this.customers.create(principal, body);
  }

  @Patch(':customerId')
  @RequirePermissions('customer.edit')
  update(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: customerIdParamsSchema }) params: { customerId: string },
    @Body({ schema: customerUpdateSchema }) body: CustomerUpdate,
  ) {
    return this.customers.update(principal, params.customerId, body);
  }
}
