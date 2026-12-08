import { Body, Controller, Get, HttpCode, Logger, Param, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  disableMomoMerchantRequestSchema,
  momoMerchantParamsSchema,
  momoPaymentParamsSchema,
  saveMomoMerchantRequestSchema,
  type DisableMomoMerchantRequest,
  type MomoMerchantView,
  type MomoPaymentView,
  type MomoSettingsView,
  type SaveMomoMerchantRequest,
} from '@fnb/contracts';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { Public, RequireModule, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { momoIpnSchema, verifyMomoIpn } from './momo-gateway.js';
import { MomoMerchantsService } from './momo-merchants.service.js';
import { MomoPaymentsService } from './momo-payments.service.js';

const orderParamsSchema = z.strictObject({ branchId: z.uuid(), orderId: z.uuid() });
const ipnParamsSchema = z.strictObject({ merchantId: z.uuid() });

/** POS: show a MoMo QR for the round's balance, and re-check it on demand. */
@Controller('v1/branches/:branchId/orders/:orderId/momo-payments')
@RequireModule('momo')
export class MomoPaymentsController {
  constructor(private readonly payments: MomoPaymentsService) {}

  @Post()
  @RequirePermissions('payment.collect')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: orderParamsSchema }) params: z.infer<typeof orderParamsSchema>,
    @Client() client: ClientMeta,
  ): Promise<MomoPaymentView> {
    return this.payments.create(principal, params.branchId, params.orderId, client);
  }

  @Post(':paymentId/check')
  @HttpCode(200)
  @RequirePermissions('payment.collect')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  check(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: momoPaymentParamsSchema }) params: z.infer<typeof momoPaymentParamsSchema>,
  ): Promise<MomoPaymentView> {
    return this.payments.refresh(principal, params.branchId, params.orderId, params.paymentId);
  }
}

/** Owner settings: MoMo Business credentials (step-up, 24 h cooling-off in production). */
@Controller('v1/payments/momo')
@RequireModule('momo')
export class MomoSettingsController {
  constructor(private readonly merchants: MomoMerchantsService) {}

  @Get()
  @RequirePermissions('momo.manage')
  settings(@CurrentPrincipal() principal: Principal): Promise<MomoSettingsView> {
    return this.merchants.settings(principal);
  }

  @Post()
  @RequirePermissions('momo.manage')
  save(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: saveMomoMerchantRequestSchema }) body: SaveMomoMerchantRequest,
    @Client() client: ClientMeta,
  ): Promise<MomoMerchantView> {
    return this.merchants.save(principal, body, client);
  }

  @Post(':id/disable')
  @HttpCode(200)
  @RequirePermissions('momo.manage')
  disable(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: momoMerchantParamsSchema }) params: { id: string },
    @Body({ schema: disableMomoMerchantRequestSchema }) body: DisableMomoMerchantRequest,
    @Client() client: ClientMeta,
  ): Promise<MomoMerchantView> {
    return this.merchants.disable(principal, params.id, body.currentPassword, client);
  }
}

/**
 * MoMo IPN. Unauthenticated by design: trusts only the HMAC signature made
 * with the merchant's own secret key, and settles idempotently. Replies 204
 * as MoMo expects; unknown orders are acknowledged so MoMo stops retrying.
 */
@Controller('v1/webhooks/momo')
export class MomoWebhookController {
  private readonly logger = new Logger(MomoWebhookController.name);

  constructor(
    private readonly merchants: MomoMerchantsService,
    private readonly payments: MomoPaymentsService,
  ) {}

  @Post(':merchantId')
  @Public()
  @HttpCode(204)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  async ipn(
    @Param({ schema: ipnParamsSchema }) params: z.infer<typeof ipnParamsSchema>,
    @Req() request: RawBodyRequest<FastifyRequest>,
    @Client() client: ClientMeta,
  ): Promise<void> {
    const raw = request.rawBody;
    if (!raw || raw.length === 0 || raw.length > 16_384)
      throw new ApiError(400, 'validation_failed');
    const merchant = await this.merchants.resolve(params.merchantId);
    if (!merchant) throw ApiError.unauthenticated();

    let body: unknown;
    try {
      body = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new ApiError(400, 'validation_failed');
    }
    const parsed = momoIpnSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, 'validation_failed');
    const ipn = parsed.data;
    if (ipn.partnerCode !== merchant.partnerCode) throw ApiError.unauthenticated();
    if (!verifyMomoIpn(ipn, merchant.accessKey, merchant.secretKey))
      throw ApiError.unauthenticated();

    const outcome = await this.payments.settle(
      merchant,
      {
        momoOrderId: ipn.orderId,
        amountVnd: ipn.amount,
        resultCode: ipn.resultCode,
        transId: ipn.transId,
      },
      'ipn',
      client.requestId,
    );
    if (outcome === 'unknown')
      this.logger.warn({ merchantId: merchant.id }, 'MoMo IPN for an unknown order');
  }
}
