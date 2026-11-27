import { Inject, Injectable, Logger } from '@nestjs/common';
import type { BankTransaction } from '@fnb/contracts';
import { sql } from 'kysely';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { SecretBox } from '../../common/security/crypto.js';
import { Database } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { evaluateMatch } from './matching.js';
import { extractIntentCode } from './providers.js';
import { endpointSecretAad } from './secrets.js';
import type { WebhookAuthScheme } from './webhook-auth.js';

export interface WebhookEndpoint {
  readonly id: string;
  readonly tenantId: string;
  readonly provider: 'sepay' | 'casso';
  readonly authScheme: WebhookAuthScheme;
  readonly bankAccountId: string;
  readonly accountNumber: string;
  readonly secret: string;
}

export type IngestOutcome = 'duplicate' | 'matched' | 'needs_review' | 'ignored';

@Injectable()
export class SettlementService {
  private readonly logger = new Logger(SettlementService.name);
  private readonly box: SecretBox;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {
    this.box = new SecretBox(config.SECRETS_ENCRYPTION_KEY);
  }

  /** Resolves an endpoint before any tenant context exists (narrow DEFINER lookup). */
  async resolveEndpoint(endpointId: string, provider: string): Promise<WebhookEndpoint | null> {
    const row = await this.db.lookup(async (db) => {
      const { rows } = await sql<{
        tenant_id: string;
        provider: 'sepay' | 'casso';
        auth_scheme: WebhookAuthScheme;
        bank_account_id: string;
        account_number: string;
        secret_ciphertext: Buffer;
        status: string;
      }>`SELECT * FROM app.resolve_webhook_endpoint(${endpointId}::uuid)`.execute(db);
      return rows[0];
    });
    if (!row || row.status !== 'active' || row.provider !== provider) return null;
    try {
      return {
        id: endpointId,
        tenantId: row.tenant_id,
        provider: row.provider,
        authScheme: row.auth_scheme,
        bankAccountId: row.bank_account_id,
        accountNumber: row.account_number,
        secret: this.box.decrypt(
          row.secret_ciphertext,
          endpointSecretAad(row.tenant_id, endpointId),
        ),
      };
    } catch {
      this.logger.error(
        { endpointId },
        'webhook secret cannot be decrypted (wrong key or tampered row)',
      );
      return null;
    }
  }

  /**
   * Idempotently records a verified bank transaction and, only when every
   * rule in evaluateMatch() holds, settles the matching payment intent.
   */
  async ingest(
    endpoint: WebhookEndpoint,
    txn: BankTransaction,
    requestId: string,
  ): Promise<IngestOutcome> {
    const receivedAt = new Date();
    const result = await this.db.withTenant(
      { tenantId: endpoint.tenantId, branches: '*' },
      async (trx) => {
        const inserted = await trx
          .insertInto('bank_transactions')
          .values({
            tenant_id: endpoint.tenantId,
            endpoint_id: endpoint.id,
            provider: txn.provider,
            provider_txn_id: txn.providerTxnId,
            account_number: txn.accountNumber,
            direction: txn.direction,
            amount_vnd: txn.amountVnd,
            content: txn.content,
            occurred_at: txn.occurredAt,
          })
          .onConflict((oc) => oc.columns(['tenant_id', 'provider', 'provider_txn_id']).doNothing())
          .returning('id')
          .executeTakeFirst();
        await trx
          .updateTable('payment_webhook_endpoints')
          .set({ last_received_at: receivedAt })
          .where('id', '=', endpoint.id)
          .execute();
        if (!inserted) return { outcome: 'duplicate' as const };

        const code = extractIntentCode(txn.content);
        const intent = code
          ? await trx
              .selectFrom('payment_intents')
              .select([
                'id',
                'branch_id',
                'order_id',
                'order_version',
                'bank_account_id',
                'amount_vnd',
                'status',
                'expires_at',
              ])
              .where('code', '=', code)
              .forUpdate()
              .executeTakeFirst()
          : undefined;
        const order = intent
          ? await trx
              .selectFrom('orders')
              .select([
                'id',
                'status',
                'version',
                'total_vnd',
                'paid_vnd',
                'table_session_id',
                'table_id',
              ])
              .where('id', '=', intent.order_id)
              .forUpdate()
              .executeTakeFirst()
          : undefined;

        const decision = evaluateMatch({
          txn,
          endpoint,
          code,
          intent: intent
            ? {
                status: intent.status,
                amountVnd: intent.amount_vnd,
                expiresAt: intent.expires_at,
                orderVersion: intent.order_version,
                bankAccountId: intent.bank_account_id,
              }
            : null,
          order: order
            ? {
                status: order.status,
                version: order.version,
                totalVnd: order.total_vnd,
                paidVnd: order.paid_vnd,
              }
            : null,
          receivedAt,
        });

        if (!decision.ok || !intent || !order) {
          const reason = decision.ok ? 'intent_not_found' : decision.reason;
          const status: 'ignored' | 'needs_review' =
            reason === 'direction_out' ? 'ignored' : 'needs_review';
          await trx
            .updateTable('bank_transactions')
            .set({
              match_status: status,
              match_reason: reason,
              payment_intent_id: intent?.id ?? null,
            })
            .where('id', '=', inserted.id)
            .execute();
          if (status === 'needs_review') {
            await this.audit.record(trx, endpoint.tenantId, {
              action: 'payment.review_required',
              actorType: 'webhook',
              branchId: intent?.branch_id ?? null,
              entityType: 'bank_transaction',
              entityId: inserted.id,
              data: { reason, amountVnd: txn.amountVnd, provider: txn.provider },
              requestId,
            });
          }
          return {
            outcome: status,
            bankTransactionId: inserted.id,
            reason,
            branchId: intent?.branch_id ?? null,
          };
        }

        await trx
          .updateTable('payment_intents')
          .set({ status: 'succeeded', succeeded_at: receivedAt, bank_transaction_id: inserted.id })
          .where('id', '=', intent.id)
          .execute();
        // The payments trigger recomputes the order (paid amount → status 'paid').
        await trx
          .insertInto('payments')
          .values({
            tenant_id: endpoint.tenantId,
            branch_id: intent.branch_id,
            order_id: order.id,
            kind: 'payment',
            method: 'bank_transfer',
            amount_vnd: txn.amountVnd,
            bank_transaction_id: inserted.id,
            payment_intent_id: intent.id,
          })
          .execute();
        await trx
          .updateTable('bank_transactions')
          .set({ match_status: 'matched', match_reason: null, payment_intent_id: intent.id })
          .where('id', '=', inserted.id)
          .execute();
        if (order.table_session_id) {
          await trx
            .updateTable('table_sessions')
            .set({ status: 'closed', closed_at: receivedAt })
            .where('id', '=', order.table_session_id)
            .where('status', '=', 'open')
            .execute();
        }
        if (order.table_id) {
          await trx
            .updateTable('dining_tables')
            .set({ status: 'available' })
            .where('id', '=', order.table_id)
            .execute();
        }
        await this.audit.record(trx, endpoint.tenantId, {
          action: 'payment.succeeded',
          actorType: 'webhook',
          branchId: intent.branch_id,
          entityType: 'order',
          entityId: order.id,
          data: { amountVnd: txn.amountVnd, provider: txn.provider, intentId: intent.id },
          requestId,
        });
        return {
          outcome: 'matched' as const,
          orderId: order.id,
          branchId: intent.branch_id,
          amountVnd: txn.amountVnd,
        };
      },
    );

    if (result.outcome === 'matched') {
      this.realtime.emit(
        rooms.branchStaff(endpoint.tenantId, result.branchId),
        'payment.succeeded',
        {
          orderId: result.orderId,
          amountVnd: result.amountVnd,
        },
      );
      this.realtime.emit(rooms.branchPrintHub(endpoint.tenantId, result.branchId), 'print.job', {
        jobId: `receipt:${result.orderId}`,
        kind: 'receipt',
        orderId: result.orderId,
      });
    } else if (result.outcome === 'needs_review') {
      this.realtime.emit(rooms.paymentsReview(endpoint.tenantId), 'payment.review_required', {
        bankTransactionId: result.bankTransactionId,
        reason: result.reason,
      });
    }
    return result.outcome;
  }
}
