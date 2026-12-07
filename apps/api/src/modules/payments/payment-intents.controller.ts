import { Body, Controller, Param, Post } from '@nestjs/common';
import {
  bankNameOf,
  createPaymentIntentRequestSchema,
  type PaymentIntentView,
} from '@fnb/contracts';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { randomCode } from '../../common/security/crypto.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { loadModuleState, moduleSetting } from '../app-config/module-state.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { buildVietQrPayload } from './vietqr.js';

const paramsSchema = z.strictObject({ branchId: z.uuid(), orderId: z.uuid() });

@Controller('v1/branches/:branchId/orders/:orderId/payment-intents')
export class PaymentIntentsController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  /**
   * Creates (or returns the still-valid) VietQR intent for the order's exact
   * unpaid balance. The amount is computed server-side; the code is random.
   */
  @Post()
  @RequirePermissions('payment.collect')
  @RequireModule('vietqr')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: paramsSchema }) params: z.infer<typeof paramsSchema>,
    @Body({ schema: createPaymentIntentRequestSchema })
    body: z.infer<typeof createPaymentIntentRequestSchema>,
    @Client() client: ClientMeta,
  ): Promise<PaymentIntentView> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const order = await trx
        .selectFrom('orders')
        .select(['id', 'status', 'version', 'total_vnd', 'paid_vnd', 'table_id'])
        .where('id', '=', params.orderId)
        .where('branch_id', '=', params.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!order) throw ApiError.notFound();
      if (order.status !== 'open' && order.status !== 'awaiting_payment')
        throw ApiError.conflict('conflict', 'order is not payable');
      const balance = order.total_vnd - order.paid_vnd;
      if (balance <= 0) throw ApiError.conflict('conflict', 'nothing to pay');

      let accountQuery = trx
        .selectFrom('bank_accounts')
        .select(['id', 'bank_bin', 'account_number', 'account_name'])
        .where('status', '=', 'active')
        .where('activates_at', '<=', new Date());
      if (body.bankAccountId) accountQuery = accountQuery.where('id', '=', body.bankAccountId);
      const account = await accountQuery.orderBy('created_at').executeTakeFirst();
      if (!account)
        throw ApiError.validation([{ path: 'bankAccountId', message: 'no_active_payout_account' }]);

      const view = (intent: {
        id: string;
        code: string;
        amount_vnd: number;
        order_version: number;
        expires_at: Date;
      }): PaymentIntentView => ({
        id: intent.id,
        code: intent.code,
        amountVnd: intent.amount_vnd,
        orderVersion: intent.order_version,
        expiresAt: intent.expires_at.toISOString(),
        qrPayload: buildVietQrPayload({
          bankBin: account.bank_bin,
          accountNumber: account.account_number,
          amountVnd: intent.amount_vnd,
          purpose: intent.code,
        }),
        bank: {
          bin: account.bank_bin,
          name: bankNameOf(account.bank_bin),
          accountNumber: account.account_number,
          accountName: account.account_name,
        },
      });

      const existing = await trx
        .selectFrom('payment_intents')
        .select(['id', 'code', 'amount_vnd', 'expires_at', 'order_version', 'bank_account_id'])
        .where('order_id', '=', order.id)
        .where('status', '=', 'pending')
        .forUpdate()
        .executeTakeFirst();
      if (existing) {
        const reusable =
          existing.order_version === order.version &&
          existing.bank_account_id === account.id &&
          existing.expires_at.getTime() > Date.now() + 60_000;
        if (reusable) return view(existing);
        await trx
          .updateTable('payment_intents')
          .set({ status: 'cancelled' })
          .where('id', '=', existing.id)
          .execute();
      }

      const modules = await loadModuleState(trx, principal.plan);
      const ttlMinutes = moduleSetting(modules, 'vietqr', 'intentTtlMinutes', 10);
      const intent = await trx
        .insertInto('payment_intents')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          order_id: order.id,
          order_version: order.version,
          bank_account_id: account.id,
          code: `FNB${randomCode(10)}`,
          amount_vnd: balance,
          expires_at: new Date(Date.now() + ttlMinutes * 60_000),
          created_by: principal.userId,
        })
        .returning(['id', 'code', 'amount_vnd', 'order_version', 'expires_at'])
        .executeTakeFirstOrThrow();
      if (order.status === 'open') {
        await trx
          .updateTable('orders')
          .set({ status: 'awaiting_payment' })
          .where('id', '=', order.id)
          .execute();
      }
      if (order.table_id) {
        await trx
          .updateTable('dining_tables')
          .set({ status: 'awaiting_payment' })
          .where('id', '=', order.table_id)
          .execute();
      }
      await this.audit.record(trx, principal.tenantId, {
        action: 'payment.intent_created',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'order',
        entityId: order.id,
        data: { amountVnd: balance, intentId: intent.id },
        ip: client.ip,
        requestId: client.requestId,
      });
      return view(intent);
    });
  }
}
