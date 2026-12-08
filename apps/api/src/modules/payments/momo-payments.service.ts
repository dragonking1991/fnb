import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { MOMO_RULES, type MomoPaymentStatus, type MomoPaymentView } from '@fnb/contracts';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { ApiError } from '../../common/http/api-error.js';
import { randomCode } from '../../common/security/crypto.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { loadModuleState, moduleSetting } from '../app-config/module-state.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { announcePrintJob, queueReceipt } from '../printing/print-jobs.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { closePaidTable } from './close-paid-table.js';
import {
  MOMO_GATEWAY,
  MomoGateway,
  MomoUnavailableError,
  verdictOf,
  type MomoCredentials,
} from './momo-gateway.js';
import { MomoMerchantsService, type ResolvedMomoMerchant } from './momo-merchants.service.js';

type PaymentRow = {
  id: string;
  status: MomoPaymentStatus;
  amount_vnd: number;
  order_version: number;
  expires_at: Date;
  qr_code: string | null;
  pay_url: string | null;
  deeplink: string | null;
};

/** A verdict from MoMo itself: a verified IPN or our own status query. */
export interface MomoReport {
  readonly momoOrderId: string;
  readonly amountVnd: number;
  readonly resultCode: number;
  readonly transId: number | null;
}

export type SettleOutcome =
  'unknown' | 'duplicate' | 'pending' | 'failed' | 'matched' | 'needs_review';

const PAYMENT_COLUMNS = [
  'id',
  'status',
  'amount_vnd',
  'order_version',
  'expires_at',
  'qr_code',
  'pay_url',
  'deeplink',
] as const;

/**
 * MoMo wallet payments for one order round. The amount is the round's unpaid
 * balance computed here, our MoMo orderId is random, and a payment settles
 * only from MoMo's own verdict (signed IPN or server-side query) for the
 * exact amount, once. Anything that no longer fits the order (paid another
 * way, changed, cancelled) is kept as `needs_review` for a refund in the
 * MoMo portal, never silently booked.
 */
@Injectable()
export class MomoPaymentsService {
  private readonly logger = new Logger(MomoPaymentsService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MOMO_GATEWAY) private readonly gateway: MomoGateway,
    private readonly db: Database,
    private readonly merchants: MomoMerchantsService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(
    principal: Principal,
    branchId: string,
    orderId: string,
    client: ClientMeta,
  ): Promise<MomoPaymentView> {
    const base = this.config.PUBLIC_API_URL;
    if (!base) throw new ApiError(503, 'momo_not_configured');

    const prepared = await this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const order = await trx
        .selectFrom('orders')
        .select(['id', 'code', 'status', 'version', 'total_vnd', 'paid_vnd', 'table_id'])
        .where('id', '=', orderId)
        .where('branch_id', '=', branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!order) throw ApiError.notFound();
      if (order.status !== 'open' && order.status !== 'awaiting_payment')
        throw ApiError.conflict('conflict', 'order is not payable');
      const balance = order.total_vnd - order.paid_vnd;
      if (balance <= 0) throw ApiError.conflict('conflict', 'nothing to pay');
      if (balance < MOMO_RULES.minVnd || balance > MOMO_RULES.maxVnd)
        throw ApiError.conflict('momo_amount_out_of_range');

      const merchant = await this.merchants.current(trx);
      if (!merchant) throw ApiError.conflict('momo_not_configured');

      const existing = await trx
        .selectFrom('momo_payments')
        .select([...PAYMENT_COLUMNS, 'merchant_id'])
        .where('order_id', '=', order.id)
        .where('status', '=', 'pending')
        .forUpdate()
        .executeTakeFirst();
      if (existing) {
        const reusable =
          existing.order_version === order.version &&
          existing.amount_vnd === balance &&
          existing.merchant_id === merchant.id &&
          existing.qr_code !== null &&
          existing.expires_at.getTime() > Date.now() + 60_000;
        if (reusable)
          return { kind: 'reuse', view: this.view(existing, merchant.environment) } as const;
        await trx
          .updateTable('momo_payments')
          .set({ status: 'cancelled' })
          .where('id', '=', existing.id)
          .execute();
      }

      const modules = await loadModuleState(trx, principal.plan);
      const ttlMinutes = moduleSetting(modules, 'momo', 'paymentTtlMinutes', 10);
      const payment = await trx
        .insertInto('momo_payments')
        .values({
          tenant_id: principal.tenantId,
          branch_id: branchId,
          order_id: order.id,
          order_version: order.version,
          merchant_id: merchant.id,
          momo_order_id: `FNBM${randomCode(16)}`,
          amount_vnd: balance,
          expires_at: new Date(Date.now() + ttlMinutes * 60_000),
          created_by: principal.userId,
        })
        .returning(['id', 'momo_order_id', 'expires_at'])
        .executeTakeFirstOrThrow()
        .catch((err: unknown) => {
          if ((err as { code?: string }).code === '23505') throw ApiError.conflict('conflict');
          throw err;
        });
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
        action: 'payment.momo_created',
        actorType: 'user',
        actorId: principal.userId,
        branchId,
        entityType: 'order',
        entityId: order.id,
        data: { amountVnd: balance, momoPaymentId: payment.id },
        ip: client.ip,
        requestId: client.requestId,
      });
      return {
        kind: 'fresh',
        fresh: {
          ...payment,
          merchantId: merchant.id,
          amountVnd: balance,
          orderVersion: order.version,
          orderCode: order.code,
          ttlMinutes,
        },
      } as const;
    });
    if (prepared.kind === 'reuse') return prepared.view;

    // The call to MoMo happens after commit: no row lock is held over the network.
    const p = prepared.fresh;
    const merchant = await this.merchants.resolve(p.merchantId);
    const ctx = contextOf(principal, branchId);
    try {
      if (!merchant) throw new MomoUnavailableError('merchant unavailable');
      const result = await this.gateway.create(merchant, {
        orderId: p.momo_order_id,
        requestId: randomUUID(),
        amountVnd: p.amountVnd,
        orderInfo: `FnB ${p.orderCode}`,
        ipnUrl: `${this.config.PUBLIC_API_URL}/v1/webhooks/momo/${p.merchantId}`,
        redirectUrl: this.config.MOMO_REDIRECT_URL ?? `${this.config.PUBLIC_API_URL}/`,
        expireMinutes: p.ttlMinutes,
        lang: 'vi',
      });
      if (result.resultCode !== 0 || !(result.qrCodeUrl ?? result.payUrl))
        throw new MomoUnavailableError(`resultCode ${result.resultCode}`);
      return await this.db.withTenant(ctx, async (trx) => {
        const row = await trx
          .updateTable('momo_payments')
          .set({
            qr_code: result.qrCodeUrl ?? null,
            pay_url: result.payUrl ?? null,
            deeplink: result.deeplink ?? null,
          })
          .where('id', '=', p.id)
          .where('status', '=', 'pending')
          .returning(PAYMENT_COLUMNS)
          .executeTakeFirst();
        if (!row) throw ApiError.conflict('conflict', 'payment changed meanwhile');
        return this.view(row, merchant.environment);
      });
    } catch (err) {
      if (!(err instanceof MomoUnavailableError)) throw err;
      this.logger.warn({ momoPaymentId: p.id, reason: err.message }, 'MoMo create failed');
      await this.db.withTenant(ctx, (trx) =>
        trx
          .updateTable('momo_payments')
          .set({ status: 'cancelled' })
          .where('id', '=', p.id)
          .where('status', '=', 'pending')
          .execute(),
      );
      throw new ApiError(503, 'payment_provider_unavailable');
    }
  }

  /** Asks MoMo for the verdict (lost IPN, flaky network) and settles from it. */
  async refresh(
    principal: Principal,
    branchId: string,
    orderId: string,
    paymentId: string,
  ): Promise<MomoPaymentView> {
    const ctx = contextOf(principal, branchId);
    const row = await this.db.withTenant(ctx, (trx) =>
      trx
        .selectFrom('momo_payments')
        .select(['momo_order_id', 'merchant_id', 'status'])
        .where('id', '=', paymentId)
        .where('order_id', '=', orderId)
        .executeTakeFirst(),
    );
    if (!row) throw ApiError.notFound();
    const merchant = await this.merchants.resolve(row.merchant_id);
    if (row.status === 'pending' || row.status === 'cancelled') {
      if (!merchant || merchant.tenantId !== principal.tenantId)
        throw new ApiError(503, 'payment_provider_unavailable');
      const report = await this.query(merchant, row.momo_order_id);
      await this.settle(merchant, report, 'query');
    }
    return this.db.withTenant(ctx, async (trx) => {
      const fresh = await trx
        .selectFrom('momo_payments')
        .select(PAYMENT_COLUMNS)
        .where('id', '=', paymentId)
        .executeTakeFirstOrThrow();
      return this.view(fresh, merchant?.environment ?? 'production');
    });
  }

  private async query(merchant: MomoCredentials, momoOrderId: string): Promise<MomoReport> {
    try {
      const r = await this.gateway.query(merchant, momoOrderId, randomUUID());
      return {
        momoOrderId,
        amountVnd: r.amount,
        resultCode: r.resultCode,
        transId: r.transId ?? null,
      };
    } catch (err) {
      if (err instanceof MomoUnavailableError)
        throw new ApiError(503, 'payment_provider_unavailable');
      throw err;
    }
  }

  /**
   * Applies MoMo's verdict idempotently. Success books a `momo` payment only
   * when the exact amount still pays the same order version; otherwise the
   * money is parked as `needs_review` (audited, owners alerted).
   */
  async settle(
    merchant: ResolvedMomoMerchant,
    report: MomoReport,
    source: 'ipn' | 'query',
    requestId?: string,
  ): Promise<SettleOutcome> {
    const verdict = verdictOf(report.resultCode);
    const now = new Date();
    const result = await this.db.withTenant(
      { tenantId: merchant.tenantId, branches: '*' },
      async (trx) => {
        if (source === 'ipn') {
          await trx
            .updateTable('momo_merchants')
            .set({ last_ipn_at: now })
            .where('id', '=', merchant.id)
            .execute();
        }
        const payment = await trx
          .selectFrom('momo_payments')
          .select(['id', 'branch_id', 'order_id', 'order_version', 'amount_vnd', 'status'])
          .where('momo_order_id', '=', report.momoOrderId)
          .where('merchant_id', '=', merchant.id)
          .forUpdate()
          .executeTakeFirst();
        if (!payment) return { outcome: 'unknown' as const };
        if (payment.status !== 'pending' && payment.status !== 'cancelled')
          return { outcome: 'duplicate' as const };
        if (verdict === 'pending') return { outcome: 'pending' as const };
        if (verdict === 'failed') {
          await trx
            .updateTable('momo_payments')
            .set({ status: 'failed', result_code: report.resultCode })
            .where('id', '=', payment.id)
            .execute();
          return { outcome: 'failed' as const };
        }
        if (report.transId === null) return { outcome: 'pending' as const };

        const order = await trx
          .selectFrom('orders')
          .select(['id', 'status', 'version', 'total_vnd', 'paid_vnd', 'table_id'])
          .where('id', '=', payment.order_id)
          .forUpdate()
          .executeTakeFirstOrThrow();
        const reason =
          report.amountVnd !== payment.amount_vnd
            ? 'amount_mismatch'
            : payment.status === 'cancelled'
              ? 'payment_cancelled'
              : order.status !== 'open' && order.status !== 'awaiting_payment'
                ? 'order_not_payable'
                : order.version !== payment.order_version
                  ? 'order_changed'
                  : order.total_vnd - order.paid_vnd < payment.amount_vnd
                    ? 'overpayment'
                    : null;
        if (reason) {
          await trx
            .updateTable('momo_payments')
            .set({
              status: 'needs_review',
              trans_id: report.transId,
              result_code: report.resultCode,
              settled_at: now,
            })
            .where('id', '=', payment.id)
            .execute();
          await this.audit.record(trx, merchant.tenantId, {
            action: 'payment.review_required',
            actorType: 'webhook',
            branchId: payment.branch_id,
            entityType: 'momo_payment',
            entityId: payment.id,
            data: {
              reason,
              amountVnd: report.amountVnd,
              provider: 'momo',
              transId: report.transId,
            },
            requestId: requestId ?? null,
          });
          return { outcome: 'needs_review' as const, paymentId: payment.id, reason };
        }

        await trx
          .updateTable('momo_payments')
          .set({
            status: 'succeeded',
            trans_id: report.transId,
            result_code: report.resultCode,
            settled_at: now,
          })
          .where('id', '=', payment.id)
          .execute();
        // The payments trigger recomputes the order (paid amount → status 'paid').
        await trx
          .insertInto('payments')
          .values({
            tenant_id: merchant.tenantId,
            branch_id: payment.branch_id,
            order_id: order.id,
            kind: 'payment',
            method: 'momo',
            amount_vnd: payment.amount_vnd,
            payment_intent_id: null,
            bank_transaction_id: null,
            momo_payment_id: payment.id,
          })
          .execute();
        await closePaidTable(trx, order, now);
        const print = await queueReceipt(trx, {
          tenantId: merchant.tenantId,
          branchId: payment.branch_id,
          orderIds: [order.id],
          requestedBy: null,
        });
        await this.audit.record(trx, merchant.tenantId, {
          action: 'payment.succeeded',
          actorType: 'webhook',
          branchId: payment.branch_id,
          entityType: 'order',
          entityId: order.id,
          data: {
            amountVnd: payment.amount_vnd,
            provider: 'momo',
            momoPaymentId: payment.id,
            transId: report.transId,
            source,
          },
          requestId: requestId ?? null,
        });
        return {
          outcome: 'matched' as const,
          branchId: payment.branch_id,
          orderId: order.id,
          amountVnd: payment.amount_vnd,
          print,
        };
      },
    );

    if (result.outcome === 'matched') {
      this.realtime.emit(
        rooms.branchStaff(merchant.tenantId, result.branchId),
        'payment.succeeded',
        {
          branchId: result.branchId,
          orderId: result.orderId,
          amountVnd: result.amountVnd,
          method: 'momo',
        },
      );
      announcePrintJob(this.realtime, merchant.tenantId, result.print);
    } else if (result.outcome === 'needs_review') {
      this.realtime.emit(rooms.paymentsReview(merchant.tenantId), 'payment.review_required', {
        momoPaymentId: result.paymentId,
        reason: result.reason,
      });
    }
    return result.outcome;
  }

  private view(row: PaymentRow, environment: 'sandbox' | 'production'): MomoPaymentView {
    return {
      id: row.id,
      status: row.status,
      amountVnd: row.amount_vnd,
      orderVersion: row.order_version,
      expiresAt: row.expires_at.toISOString(),
      qrCode: row.qr_code,
      payUrl: row.pay_url,
      deeplink: row.deeplink,
      sandbox: environment === 'sandbox',
    };
  }
}
