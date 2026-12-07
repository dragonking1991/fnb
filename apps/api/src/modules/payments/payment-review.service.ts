import { Injectable } from '@nestjs/common';
import {
  PAYMENT_REVIEW_LIMITS,
  type DismissBankTransactionRequest,
  type MatchBankTransactionRequest,
  type PaymentReviewCandidateView,
  type PaymentReviewItemView,
  type PaymentReviewResolvedView,
  type PrintJobEvent,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { canAccessBranch, contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';
import { announcePrintJob, queueReceipt } from '../printing/print-jobs.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { closePaidTable } from './close-paid-table.js';

const PAYABLE = ['open', 'awaiting_payment'] as const;

interface ReviewRow {
  readonly id: string;
  readonly provider: 'sepay' | 'casso';
  readonly amount_vnd: number;
  readonly content: string;
  readonly account_number: string;
  readonly received_at: Date;
  readonly occurred_at: Date | null;
  readonly match_reason: string | null;
  readonly payment_intent_id: string | null;
  readonly intent_order_id: string | null;
}

interface Resolution {
  readonly view: PaymentReviewResolvedView;
  readonly paid?: {
    readonly branchId: string;
    readonly amountVnd: number;
    readonly closed: boolean;
    readonly print: PrintJobEvent | null;
  };
}

/**
 * Incoming transfers the automatic matcher refused (wrong amount, expired or
 * missing code...). A person with `payment.confirm_manual_transfer` books
 * one onto an unpaid round or sets it aside; either decision is final,
 * audited and enforced by the database (`0014`).
 *
 * Transfers carry no branch. A reviewer limited to some branches only sees
 * those whose QR code was issued in one of them, plus those without a code.
 */
@Injectable()
export class PaymentReviewService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  list(principal: Principal): Promise<PaymentReviewItemView[]> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const rows = await this.reviewRows(trx)
        .orderBy('bt.received_at')
        .limit(PAYMENT_REVIEW_LIMITS.listMax)
        .execute();
      const visible = rows.filter((row) => this.visible(principal, row));
      const suggestions = await this.candidates(
        trx,
        visible.flatMap((row) => (row.intent_order_id ? [row.intent_order_id] : [])),
        null,
      );
      return visible.map((row) => {
        const suggestion = suggestions.find((c) => c.orderId === row.intent_order_id) ?? null;
        return {
          id: row.id,
          provider: row.provider,
          amountVnd: row.amount_vnd,
          content: row.content,
          accountTail: row.account_number.slice(-4),
          receivedAt: row.received_at.toISOString(),
          occurredAt: row.occurred_at?.toISOString() ?? null,
          reason: row.match_reason ?? 'unknown',
          suggestion:
            suggestion && suggestion.balanceVnd >= row.amount_vnd
              ? { ...suggestion, exact: suggestion.balanceVnd === row.amount_vnd }
              : null,
        };
      });
    });
  }

  /** Unpaid rounds in the reviewer's branches that the transfer can pay (exact first). */
  candidatesFor(principal: Principal, id: string): Promise<PaymentReviewCandidateView[]> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const row = await this.reviewRows(trx).where('bt.id', '=', id).executeTakeFirst();
      if (!row || !this.visible(principal, row)) throw ApiError.notFound();
      const found = await this.candidates(trx, null, row.amount_vnd);
      return found
        .map((c) => ({ ...c, exact: c.balanceVnd === row.amount_vnd }))
        .sort((a, b) => Number(b.exact) - Number(a.exact) || b.openedAt.localeCompare(a.openedAt))
        .slice(0, PAYMENT_REVIEW_LIMITS.candidatesMax);
    });
  }

  async match(
    principal: Principal,
    id: string,
    body: MatchBankTransactionRequest,
    key: string,
    meta: ClientMeta,
  ): Promise<PaymentReviewResolvedView> {
    if (!canAccessBranch(principal, body.branchId)) throw ApiError.forbidden('branch_forbidden');
    const request = { action: 'match', id, body, key, meta } as const;
    const done = await this.decide(principal, request, async (trx) => {
      const txn = await this.lockForReview(trx, principal, id);
      const order = await trx
        .selectFrom('orders')
        .select(['id', 'status', 'total_vnd', 'paid_vnd', 'table_id'])
        .where('id', '=', body.orderId)
        .where('branch_id', '=', body.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!order) throw ApiError.notFound();
      if (!PAYABLE.some((s) => s === order.status))
        throw ApiError.conflict('conflict', 'order is not payable');
      if (txn.amount_vnd <= 0 || txn.amount_vnd > order.total_vnd - order.paid_vnd)
        throw ApiError.conflict('amount_exceeds_due');

      const now = new Date();
      await trx
        .insertInto('payments')
        .values({
          tenant_id: principal.tenantId,
          branch_id: body.branchId,
          order_id: order.id,
          kind: 'payment',
          method: 'bank_transfer',
          amount_vnd: txn.amount_vnd,
          bank_transaction_id: txn.id,
          approved_by: principal.userId,
        })
        .execute();
      await trx
        .updateTable('bank_transactions')
        .set({ match_status: 'matched', reviewed_by: principal.userId, reviewed_at: now })
        .where('id', '=', txn.id)
        .execute();
      const after = await trx
        .selectFrom('orders')
        .select('status')
        .where('id', '=', order.id)
        .executeTakeFirstOrThrow();
      const closed = after.status === 'paid';
      if (closed) await closePaidTable(trx, order, now);
      const print = closed
        ? await queueReceipt(trx, {
            tenantId: principal.tenantId,
            branchId: body.branchId,
            orderIds: [order.id],
            requestedBy: principal.userId,
          })
        : null;
      return {
        resolution: {
          view: { id: txn.id, status: 'matched', orderId: order.id, orderStatus: after.status },
          paid: { branchId: body.branchId, amountVnd: txn.amount_vnd, closed, print },
        },
        audit: {
          action: 'payment.review_matched',
          branchId: body.branchId,
          entityType: 'order',
          entityId: order.id,
          data: {
            bankTransactionId: txn.id,
            amountVnd: txn.amount_vnd,
            reason: txn.match_reason,
            orderStatus: after.status,
          },
        },
      };
    });
    return this.announce(principal, done);
  }

  async dismiss(
    principal: Principal,
    id: string,
    body: DismissBankTransactionRequest,
    key: string,
    meta: ClientMeta,
  ): Promise<PaymentReviewResolvedView> {
    const request = { action: 'dismiss', id, body, key, meta } as const;
    const done = await this.decide(principal, request, async (trx) => {
      const txn = await this.lockForReview(trx, principal, id);
      await trx
        .updateTable('bank_transactions')
        .set({
          match_status: 'ignored',
          match_reason: `dismissed:${body.reason}`,
          reviewed_by: principal.userId,
          reviewed_at: new Date(),
        })
        .where('id', '=', txn.id)
        .execute();
      return {
        resolution: { view: { id: txn.id, status: 'ignored', orderId: null, orderStatus: null } },
        audit: {
          action: 'payment.review_dismissed',
          branchId: null,
          entityType: 'bank_transaction',
          entityId: txn.id,
          data: {
            reason: body.reason,
            note: body.note ?? null,
            amountVnd: txn.amount_vnd,
            matchReason: txn.match_reason,
          },
        },
      };
    });
    return this.announce(principal, done);
  }

  private async decide(
    principal: Principal,
    request: {
      readonly action: 'match' | 'dismiss';
      readonly id: string;
      readonly body: unknown;
      readonly key: string;
      readonly meta: ClientMeta;
    },
    work: (trx: Tx) => Promise<{
      resolution: Resolution;
      audit: {
        action: string;
        branchId: string | null;
        entityType: string;
        entityId: string;
        data: Record<string, unknown>;
      };
    }>,
  ): Promise<{ resolution: Resolution; replay: boolean }> {
    const { action, id, body, key, meta } = request;
    const scope = `payments.review.${action}:${principal.userId}`;
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const claim = await claimIdempotencyKey<Resolution>(
        trx,
        principal.tenantId,
        scope,
        key,
        requestHash({ id, body }),
      );
      if (claim.replay) return { resolution: claim.response, replay: true };
      const done = await work(trx);
      await storeIdempotentResponse(trx, scope, key, done.resolution);
      await this.audit.record(trx, principal.tenantId, {
        ...done.audit,
        actorType: 'user',
        actorId: principal.userId,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return { resolution: done.resolution, replay: false };
    });
  }

  private announce(
    principal: Principal,
    done: { resolution: Resolution; replay: boolean },
  ): PaymentReviewResolvedView {
    const { view, paid } = done.resolution;
    if (done.replay) return view;
    const t = principal.tenantId;
    this.realtime.emit(rooms.paymentsReview(t), 'payment.review_resolved', {
      bankTransactionId: view.id,
      status: view.status,
    });
    if (paid && view.orderId) {
      this.realtime.emit(rooms.branchStaff(t, paid.branchId), 'payment.succeeded', {
        branchId: paid.branchId,
        orderId: view.orderId,
        amountVnd: paid.amountVnd,
        method: 'bank_transfer',
      });
      announcePrintJob(this.realtime, t, paid.print);
    }
    return view;
  }

  private reviewRows(trx: Tx) {
    return trx
      .selectFrom('bank_transactions as bt')
      .leftJoin('payment_intents as pi', (j) =>
        j.onRef('pi.tenant_id', '=', 'bt.tenant_id').onRef('pi.id', '=', 'bt.payment_intent_id'),
      )
      .select([
        'bt.id',
        'bt.provider',
        'bt.amount_vnd',
        'bt.content',
        'bt.account_number',
        'bt.received_at',
        'bt.occurred_at',
        'bt.match_reason',
        'bt.payment_intent_id',
        'pi.order_id as intent_order_id',
      ])
      .where('bt.match_status', '=', 'needs_review')
      .where('bt.direction', '=', 'in');
  }

  /** Branch-limited reviewers see transfers of their own QR codes, or with no code. */
  private visible(principal: Principal, row: ReviewRow): boolean {
    return (
      principal.branchScope === '*' ||
      row.payment_intent_id === null ||
      row.intent_order_id !== null
    );
  }

  private async lockForReview(trx: Tx, principal: Principal, id: string) {
    const row = await this.reviewRows(trx).where('bt.id', '=', id).executeTakeFirst();
    if (!row || !this.visible(principal, row)) {
      const settled = await trx
        .selectFrom('bank_transactions')
        .select('id')
        .where('id', '=', id)
        .where('match_status', 'in', ['matched', 'ignored'])
        .executeTakeFirst();
      if (settled) throw ApiError.conflict('review_settled');
      throw ApiError.notFound();
    }
    const locked = await trx
      .selectFrom('bank_transactions')
      .select(['id', 'amount_vnd', 'match_status', 'match_reason'])
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirstOrThrow();
    if (locked.match_status !== 'needs_review') throw ApiError.conflict('review_settled');
    return locked;
  }

  /** Unpaid rounds, either the given ones or every one with at least `minBalance` left. */
  private async candidates(
    trx: Tx,
    orderIds: readonly string[] | null,
    minBalance: number | null,
  ): Promise<PaymentReviewCandidateView[]> {
    if (orderIds !== null && orderIds.length === 0) return [];
    let query = trx
      .selectFrom('orders as o')
      .innerJoin('branches as b', (j) =>
        j.onRef('b.tenant_id', '=', 'o.tenant_id').onRef('b.id', '=', 'o.branch_id'),
      )
      .leftJoin('dining_tables as t', (j) =>
        j.onRef('t.tenant_id', '=', 'o.tenant_id').onRef('t.id', '=', 'o.table_id'),
      )
      .select([
        'o.id',
        'o.branch_id',
        'b.name as branch_name',
        't.name as table_name',
        'o.total_vnd',
        'o.paid_vnd',
        'o.created_at',
      ])
      .where('o.status', 'in', PAYABLE);
    if (orderIds !== null) query = query.where('o.id', 'in', orderIds);
    if (minBalance !== null)
      query = query
        .where((eb) => eb(eb('o.total_vnd', '-', eb.ref('o.paid_vnd')), '>=', minBalance))
        .orderBy('o.created_at', 'desc')
        .limit(200);
    const rows = await query.execute();
    return rows.map((r) => ({
      branchId: r.branch_id,
      branchName: r.branch_name,
      orderId: r.id,
      tableName: r.table_name,
      totalVnd: r.total_vnd,
      balanceVnd: r.total_vnd - r.paid_vnd,
      openedAt: r.created_at.toISOString(),
      exact: false,
    }));
  }
}
