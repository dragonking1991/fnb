import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import {
  dismissBankTransactionRequestSchema,
  idempotencyKeySchema,
  matchBankTransactionRequestSchema,
  paymentReviewParamsSchema,
  type DismissBankTransactionRequest,
  type MatchBankTransactionRequest,
  type PaymentReviewCandidateView,
  type PaymentReviewItemView,
  type PaymentReviewResolvedView,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { PaymentReviewService } from './payment-review.service.js';

function keyOf(value: string | undefined): string {
  const key = idempotencyKeySchema.safeParse(value);
  if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
  return key.data;
}

/** Transfers that need a person: book onto an unpaid round, or set aside. */
@Controller('v1/payments/review')
@RequireModule('vietqr')
export class PaymentReviewController {
  constructor(private readonly review: PaymentReviewService) {}

  @Get()
  @RequirePermissions('payment.confirm_manual_transfer')
  list(@CurrentPrincipal() principal: Principal): Promise<PaymentReviewItemView[]> {
    return this.review.list(principal);
  }

  @Get(':id/candidates')
  @RequirePermissions('payment.confirm_manual_transfer')
  candidates(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: paymentReviewParamsSchema }) params: { id: string },
  ): Promise<PaymentReviewCandidateView[]> {
    return this.review.candidatesFor(principal, params.id);
  }

  @Post(':id/match')
  @HttpCode(200)
  @RequirePermissions('payment.confirm_manual_transfer')
  match(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: paymentReviewParamsSchema }) params: { id: string },
    @Body({ schema: matchBankTransactionRequestSchema }) body: MatchBankTransactionRequest,
    @Headers('idempotency-key') key: string | undefined,
    @Client() client: ClientMeta,
  ): Promise<PaymentReviewResolvedView> {
    return this.review.match(principal, params.id, body, keyOf(key), client);
  }

  @Post(':id/dismiss')
  @HttpCode(200)
  @RequirePermissions('payment.confirm_manual_transfer')
  dismiss(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: paymentReviewParamsSchema }) params: { id: string },
    @Body({ schema: dismissBankTransactionRequestSchema }) body: DismissBankTransactionRequest,
    @Headers('idempotency-key') key: string | undefined,
    @Client() client: ClientMeta,
  ): Promise<PaymentReviewResolvedView> {
    return this.review.dismiss(principal, params.id, body, keyOf(key), client);
  }
}
