import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  createPayoutAccountRequestSchema,
  disablePayoutAccountRequestSchema,
  payoutAccountParamsSchema,
  verifyPayoutAccountRequestSchema,
  type CreatePayoutAccountRequest,
  type DisablePayoutAccountRequest,
  type PayoutAccountView,
  type VerifyPayoutAccountRequest,
} from '@fnb/contracts';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { PayoutAccountsService } from './payout-accounts.service.js';

/** Where VietQR money lands: filed by an owner, approved on an enrolled device. */
@Controller('v1/payout-accounts')
@RequireModule('vietqr')
export class PayoutAccountsController {
  constructor(private readonly accounts: PayoutAccountsService) {}

  @Get()
  @RequirePermissions('payout_account.manage')
  list(@CurrentPrincipal() principal: Principal): Promise<PayoutAccountView[]> {
    return this.accounts.list(principal);
  }

  @Post()
  @RequirePermissions('payout_account.manage')
  create(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createPayoutAccountRequestSchema }) body: CreatePayoutAccountRequest,
    @Client() client: ClientMeta,
  ): Promise<PayoutAccountView> {
    return this.accounts.create(principal, body, client);
  }

  @Post(':id/verify')
  @HttpCode(200)
  @RequirePermissions('payout_account.manage')
  verify(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: payoutAccountParamsSchema }) params: { id: string },
    @Body({ schema: verifyPayoutAccountRequestSchema }) body: VerifyPayoutAccountRequest,
    @Client() client: ClientMeta,
  ): Promise<PayoutAccountView> {
    return this.accounts.verify(principal, params.id, body.currentPassword, client);
  }

  @Post(':id/disable')
  @HttpCode(200)
  @RequirePermissions('payout_account.manage')
  disable(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: payoutAccountParamsSchema }) params: { id: string },
    @Body({ schema: disablePayoutAccountRequestSchema }) body: DisablePayoutAccountRequest,
    @Client() client: ClientMeta,
  ): Promise<PayoutAccountView> {
    return this.accounts.disable(principal, params.id, body.currentPassword, client);
  }
}
