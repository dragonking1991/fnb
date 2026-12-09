import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Injectable,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { sql } from 'kysely';
import { z } from 'zod';
import {
  branchParamsSchema,
  quoteRequestSchema,
  quoteRevisionSchema,
  quotePublishSchema,
  quoteParamsSchema,
  quoteTokenSchema,
  quoteAcceptSchema,
  milestoneRequestSchema,
  milestoneDecisionSchema,
  installmentPlanSchema,
  installmentReconcileSchema,
  clinicalNotesQuerySchema,
  idempotencyKeySchema,
  type QuoteView,
  type PublicQuoteView,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { Public, RequireModule, RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { randomToken, SecretBox, sha256 } from '../../common/security/crypto.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { loadModuleState } from '../app-config/module-state.js';
import { QrProbeLimiter } from '../public-qr/qr-probe-limiter.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';

type QuoteParams = z.infer<typeof quoteParamsSchema>;
function keyOf(header: string | undefined) {
  const key = idempotencyKeySchema.safeParse(header);
  if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
  return key.data;
}
function selectQuotes(trx: Tx) {
  return trx
    .selectFrom('quotes as q')
    .innerJoin('quote_revisions as r', (join) =>
      join
        .onRef('r.tenant_id', '=', 'q.tenant_id')
        .onRef('r.branch_id', '=', 'q.branch_id')
        .onRef('r.quote_id', '=', 'q.id')
        .onRef('r.version', '=', 'q.version'),
    )
    .innerJoin('customers as c', (join) =>
      join.onRef('c.tenant_id', '=', 'q.tenant_id').onRef('c.id', '=', 'q.customer_id'),
    )
    .select([
      'q.id',
      'q.customer_id as customerId',
      'c.name as customerName',
      'r.title',
      'q.version',
      'r.items',
      'r.total_vnd as totalVnd',
      'q.accepted_version as acceptedVersion',
      'q.offered_version as offeredVersion',
      'q.expires_at',
    ]);
}
async function quoteView(trx: Tx, params: QuoteParams): Promise<QuoteView> {
  const row = await selectQuotes(trx)
    .where('q.branch_id', '=', params.branchId)
    .where('q.id', '=', params.quoteId)
    .executeTakeFirst();
  if (!row) throw ApiError.notFound();
  const { expires_at, ...rest } = row;
  return { ...rest, expiresAt: expires_at?.toISOString() ?? null };
}
async function lockQuote(trx: Tx, params: QuoteParams, accepted = false) {
  const row = await trx
    .selectFrom('quotes')
    .selectAll()
    .where('branch_id', '=', params.branchId)
    .where('id', '=', params.quoteId)
    .forUpdate()
    .executeTakeFirst();
  if (!row) throw ApiError.notFound();
  if (accepted ? row.accepted_version === null : row.accepted_version !== null)
    throw ApiError.conflict(
      'conflict',
      accepted ? 'accepted_quote_required' : 'accepted_quote_immutable',
    );
  return row;
}
const linkDataSchema = quoteParamsSchema.extend({
  tenantId: z.uuid(),
  version: z.int().positive(),
  nonce: z.string(),
});
const LINK_AAD = 'quote-link:v1';
@Injectable()
export class QuoteLinks {
  private readonly box: SecretBox;
  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly probes: QrProbeLimiter,
  ) {
    this.box = new SecretBox(config.SECRETS_ENCRYPTION_KEY);
  }
  create(data: Omit<z.infer<typeof linkDataSchema>, 'nonce'>) {
    const compact = [data.tenantId, data.branchId, data.quoteId].map((id) =>
      id.replaceAll('-', ''),
    );
    return this.box
      .encrypt([...compact, String(data.version), randomToken(8)].join('.'), LINK_AAD)
      .toString('base64url');
  }
  async resolve(token: string, ip: string) {
    await this.probes.assertAllowed(ip);
    try {
      const [tenant, branch, quote, version, nonce, extra] = this.box
        .decrypt(Buffer.from(token, 'base64url'), LINK_AAD)
        .split('.');
      const uuid = (part: string | undefined) =>
        part?.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
      if (extra !== undefined) throw new Error('invalid link envelope');
      return linkDataSchema.parse({
        tenantId: uuid(tenant),
        branchId: uuid(branch),
        quoteId: uuid(quote),
        version: Number(version),
        nonce,
      });
    } catch {
      await this.probes.registerMiss(ip);
      throw ApiError.notFound();
    }
  }
  async validate(trx: Tx, data: z.infer<typeof linkDataSchema>, token: string, ip: string) {
    const tenant = await trx
      .selectFrom('tenants')
      .select('plan')
      .where('id', '=', data.tenantId)
      .executeTakeFirst();
    if (!tenant || !(await loadModuleState(trx, tenant.plan)).enabled.has('quotes'))
      throw ApiError.notFound();
    const quote = await trx
      .selectFrom('quotes')
      .select(['id', 'accepted_version'])
      .where('branch_id', '=', data.branchId)
      .where('id', '=', data.quoteId)
      .where('version', '=', data.version)
      .where('offered_version', '=', data.version)
      .where('token_hash', '=', sha256(token))
      .where('expires_at', '>', new Date())
      .forUpdate()
      .executeTakeFirst();
    if (!quote) {
      await this.probes.registerMiss(ip);
      throw ApiError.notFound();
    }
    return quote;
  }
}

@Controller('v1/branches/:branchId/quotes')
@RequireModule('quotes')
export class ServicesController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly links: QuoteLinks,
  ) {}
  @Get()
  @RequirePermissions('quote.view')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: clinicalNotesQuerySchema }) query: z.infer<typeof clinicalNotesQuerySchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      let select = selectQuotes(trx)
        .where('q.branch_id', '=', params.branchId)
        .orderBy('q.id', 'desc')
        .limit(query.limit + 1);
      if (query.after) select = select.where('q.id', '<', query.after);
      const rows = await select.execute();
      const quotes = rows.slice(0, query.limit).map(({ expires_at, ...row }) => ({
        ...row,
        expiresAt: expires_at?.toISOString() ?? null,
      }));
      return { quotes, nextCursor: rows.length > query.limit ? quotes.at(-1)!.id : null };
    });
  }
  @Get(':quoteId')
  @RequirePermissions('quote.view')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema }) params: QuoteParams,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), (trx) =>
      quoteView(trx, params),
    );
  }
  @Post()
  @RequirePermissions('quote.manage')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: quoteRequestSchema }) body: z.infer<typeof quoteRequestSchema>,
    @Headers('idempotency-key') header: string | undefined,
  ) {
    const key = keyOf(header);
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const scope = `quote:${params.branchId}:${principal.userId}`;
      const claim = await claimIdempotencyKey<QuoteView>(
        trx,
        principal.tenantId,
        scope,
        key,
        requestHash(body),
      );
      if (claim.replay) return claim.response;
      if (
        !(await trx
          .selectFrom('customers')
          .select('id')
          .where('id', '=', body.customerId)
          .executeTakeFirst())
      )
        throw ApiError.notFound();
      const row = await trx
        .insertInto('quotes')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          customer_id: body.customerId,
          title: body.title,
          created_by: principal.userId,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await this.revision(trx, principal, { ...params, quoteId: row.id }, body, 1);
      const view = await quoteView(trx, { ...params, quoteId: row.id });
      await storeIdempotentResponse(trx, scope, key, view);
      return view;
    });
  }
  @Patch(':quoteId')
  @RequirePermissions('quote.manage')
  revise(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema }) params: QuoteParams,
    @Body({ schema: quoteRevisionSchema }) body: z.infer<typeof quoteRevisionSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const quote = await lockQuote(trx, params);
      if (quote.version !== body.version) throw ApiError.conflict('conflict', 'stale_version');
      if (quote.customer_id !== body.customerId)
        throw ApiError.validation([{ path: 'customerId', message: 'immutable_customer' }]);
      await trx
        .updateTable('quotes')
        .set({
          version: body.version + 1,
          title: body.title,
          offered_version: null,
          expires_at: null,
          token_hash: null,
        })
        .where('id', '=', quote.id)
        .execute();
      await this.revision(trx, principal, params, body, body.version + 1);
      return quoteView(trx, params);
    });
  }
  private async revision(
    trx: Tx,
    principal: Principal,
    params: QuoteParams,
    body: z.infer<typeof quoteRequestSchema>,
    version: number,
  ) {
    await trx
      .insertInto('quote_revisions')
      .values({
        tenant_id: principal.tenantId,
        branch_id: params.branchId,
        quote_id: params.quoteId,
        title: body.title,
        version,
        items: JSON.stringify(body.items),
        total_vnd: body.items.reduce((sum, item) => sum + item.quantity * item.unitPriceVnd, 0),
        created_by: principal.userId,
      })
      .execute();
    await this.audit.record(trx, principal.tenantId, {
      action: 'quote.revised',
      actorType: 'user',
      actorId: principal.userId,
      branchId: params.branchId,
      entityType: 'quote',
      entityId: params.quoteId,
      data: { version },
    });
  }
  @Post(':quoteId/link')
  @RequirePermissions('quote.manage')
  publish(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema }) params: QuoteParams,
    @Body({ schema: quotePublishSchema }) body: z.infer<typeof quotePublishSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const quote = await lockQuote(trx, params);
      if (quote.version !== body.version) throw ApiError.conflict('conflict', 'stale_version');
      const token = this.links.create({
        ...params,
        tenantId: principal.tenantId,
        version: body.version,
      });
      const expiresAt = new Date(Date.now() + body.validDays * 86400_000);
      await trx
        .updateTable('quotes')
        .set({ offered_version: quote.version, expires_at: expiresAt, token_hash: sha256(token) })
        .where('id', '=', quote.id)
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'quote.link_issued',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'quote',
        entityId: quote.id,
        data: { version: quote.version },
      });
      return { token, expiresAt: expiresAt.toISOString() };
    });
  }
  @Get(':quoteId/milestones')
  @RequireModule('project_milestones')
  @RequirePermissions('project.manage')
  milestones(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema }) params: QuoteParams,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      await quoteView(trx, params);
      return {
        milestones: await trx
          .selectFrom('project_milestones')
          .select([
            'id',
            'name',
            'done',
            'version',
            sql<string>`to_char(due_on, 'YYYY-MM-DD')`.as('dueOn'),
          ])
          .where('branch_id', '=', params.branchId)
          .where('quote_id', '=', params.quoteId)
          .orderBy('due_on')
          .orderBy('id')
          .limit(100)
          .execute(),
      };
    });
  }
  @Post(':quoteId/milestones')
  @RequireModule('project_milestones')
  @RequirePermissions('project.manage')
  addMilestone(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema }) params: QuoteParams,
    @Body({ schema: milestoneRequestSchema }) body: z.infer<typeof milestoneRequestSchema>,
    @Headers('idempotency-key') header: string | undefined,
  ) {
    const key = keyOf(header);
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      await lockQuote(trx, params, true);
      const scope = `milestone:${requestHash([params.branchId, params.quoteId, principal.userId]).toString('hex')}`;
      const claim = await claimIdempotencyKey<{ id: string }>(
        trx,
        principal.tenantId,
        scope,
        key,
        requestHash(body),
      );
      if (claim.replay) return claim.response;
      const count = await trx
        .selectFrom('project_milestones')
        .select((eb) => eb.fn.countAll<number>().as('n'))
        .where('quote_id', '=', params.quoteId)
        .executeTakeFirstOrThrow();
      if (count.n >= 100) throw ApiError.conflict('conflict', 'milestone_limit');
      const row = await trx
        .insertInto('project_milestones')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          quote_id: params.quoteId,
          name: body.name,
          due_on: body.dueOn,
          created_by: principal.userId,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await storeIdempotentResponse(trx, scope, key, row);
      await this.audit.record(trx, principal.tenantId, {
        action: 'project.milestone_created',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'milestone',
        entityId: row.id,
      });
      return row;
    });
  }
  @Post(':quoteId/milestones/:milestoneId/complete')
  @RequireModule('project_milestones')
  @RequirePermissions('project.manage')
  completeMilestone(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema.extend({ milestoneId: z.uuid() }) })
    params: QuoteParams & { milestoneId: string },
    @Body({ schema: milestoneDecisionSchema }) body: z.infer<typeof milestoneDecisionSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const row = await trx
        .updateTable('project_milestones')
        .set({ done: true, version: body.version + 1 })
        .where('id', '=', params.milestoneId)
        .where('branch_id', '=', params.branchId)
        .where('quote_id', '=', params.quoteId)
        .where('version', '=', body.version)
        .where('done', '=', false)
        .returning('id')
        .executeTakeFirst();
      if (!row) throw ApiError.conflict('conflict', 'stale_version');
      await this.audit.record(trx, principal.tenantId, {
        action: 'project.milestone_completed',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'milestone',
        entityId: row.id,
      });
      return row;
    });
  }
  @Get(':quoteId/installments')
  @RequireModule('installment_billing')
  @RequirePermissions('installment.view')
  installments(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema }) params: QuoteParams,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      await quoteView(trx, params);
      return {
        installments: await trx
          .selectFrom('installments as i')
          .select([
            'i.id',
            'i.name',
            'i.amount_vnd as amountVnd',
            sql<string>`to_char(i.due_on, 'YYYY-MM-DD')`.as('dueOn'),
            sql<number>`coalesce((SELECT sum(r.amount_vnd) FROM installment_receipts r WHERE r.tenant_id = i.tenant_id AND r.installment_id = i.id), 0)::bigint`.as(
              'paidVnd',
            ),
          ])
          .where('i.branch_id', '=', params.branchId)
          .where('i.quote_id', '=', params.quoteId)
          .orderBy('i.due_on')
          .orderBy('i.id')
          .limit(24)
          .execute(),
      };
    });
  }
  @Post(':quoteId/installments')
  @RequireModule('installment_billing')
  @RequirePermissions('installment.reconcile')
  plan(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema }) params: QuoteParams,
    @Body({ schema: installmentPlanSchema }) body: z.infer<typeof installmentPlanSchema>,
    @Headers('idempotency-key') header: string | undefined,
  ) {
    const key = keyOf(header);
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      await lockQuote(trx, params, true);
      const scope = `installment-plan:${requestHash([params.branchId, params.quoteId, principal.userId]).toString('hex')}`;
      const claim = await claimIdempotencyKey<{ ids: string[] }>(
        trx,
        principal.tenantId,
        scope,
        key,
        requestHash(body),
      );
      if (claim.replay) return claim.response;
      if (
        await trx
          .selectFrom('installments')
          .select('id')
          .where('quote_id', '=', params.quoteId)
          .executeTakeFirst()
      )
        throw ApiError.conflict('conflict', 'installment_plan_exists');
      const quote = await quoteView(trx, params);
      if (body.installments.reduce((sum, item) => sum + item.amountVnd, 0) !== quote.totalVnd)
        throw ApiError.validation([{ path: 'installments', message: 'must_equal_accepted_total' }]);
      const rows = await trx
        .insertInto('installments')
        .values(
          body.installments.map((item) => ({
            tenant_id: principal.tenantId,
            branch_id: params.branchId,
            quote_id: params.quoteId,
            name: item.name,
            amount_vnd: item.amountVnd,
            due_on: item.dueOn,
            created_by: principal.userId,
          })),
        )
        .returning('id')
        .execute();
      const result = { ids: rows.map((row) => row.id) };
      await storeIdempotentResponse(trx, scope, key, result);
      await this.audit.record(trx, principal.tenantId, {
        action: 'installment.plan_created',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'quote',
        entityId: params.quoteId,
      });
      return result;
    });
  }
  @Post(':quoteId/installments/:installmentId/receipts')
  @RequireModule('installment_billing')
  @RequirePermissions('installment.reconcile')
  reconcile(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: quoteParamsSchema.extend({ installmentId: z.uuid() }) })
    params: QuoteParams & { installmentId: string },
    @Body({ schema: installmentReconcileSchema }) body: z.infer<typeof installmentReconcileSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${principal.tenantId} || ':' || ${params.installmentId}, 0))`.execute(
        trx,
      );
      const installment = await trx
        .selectFrom('installments')
        .select('id')
        .where('branch_id', '=', params.branchId)
        .where('quote_id', '=', params.quoteId)
        .where('id', '=', params.installmentId)
        .executeTakeFirst();
      if (!installment) throw ApiError.notFound();
      const bank = await trx
        .selectFrom('bank_transactions')
        .select(['id', 'amount_vnd'])
        .where('id', '=', body.bankTransactionId)
        .forUpdate()
        .executeTakeFirst();
      if (!bank) throw ApiError.notFound();
      const existing = await trx
        .selectFrom('installment_receipts')
        .select(['id', 'installment_id'])
        .where('bank_transaction_id', '=', bank.id)
        .executeTakeFirst();
      if (existing) {
        if (existing.installment_id !== installment.id)
          throw ApiError.conflict('conflict', 'receipt_already_allocated');
        return { id: existing.id };
      }
      const row = await trx
        .insertInto('installment_receipts')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          installment_id: installment.id,
          bank_transaction_id: bank.id,
          amount_vnd: bank.amount_vnd,
          reason: body.reason,
          reconciled_by: principal.userId,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await this.audit.record(trx, principal.tenantId, {
        action: 'installment.reconciled',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'installment',
        entityId: installment.id,
        data: { receiptId: row.id, bankTransactionId: bank.id },
      });
      return row;
    });
  }
}

@Controller('v1/public/quotes/:token')
export class PublicQuotesController {
  constructor(
    private readonly db: Database,
    private readonly links: QuoteLinks,
    private readonly audit: AuditService,
  ) {}
  @Get()
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async info(
    @Param('token', { schema: quoteTokenSchema }) token: string,
    @Client() client: ClientMeta,
  ): Promise<PublicQuoteView> {
    const data = await this.links.resolve(token, client.ip);
    return this.db.withTenant(
      { tenantId: data.tenantId, branches: [data.branchId] },
      async (trx) => {
        const row = await this.links.validate(trx, data, token, client.ip);
        const view = await quoteView(trx, data);
        return {
          title: view.title,
          version: view.version,
          items: view.items,
          totalVnd: view.totalVnd,
          expiresAt: view.expiresAt,
          accepted: row.accepted_version !== null,
        };
      },
    );
  }
  @Post('accept')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async accept(
    @Param('token', { schema: quoteTokenSchema }) token: string,
    @Client() client: ClientMeta,
    @Body({ schema: quoteAcceptSchema }) body: z.infer<typeof quoteAcceptSchema>,
  ) {
    const data = await this.links.resolve(token, client.ip);
    return this.db.withTenant(
      { tenantId: data.tenantId, branches: [data.branchId] },
      async (trx) => {
        const quote = await this.links.validate(trx, data, token, client.ip);
        if (body.version !== data.version) throw ApiError.conflict('conflict', 'stale_version');
        if (quote.accepted_version === null) {
          await trx
            .updateTable('quotes')
            .set({ accepted_version: data.version })
            .where('id', '=', data.quoteId)
            .execute();
          await this.audit.record(trx, data.tenantId, {
            action: 'quote.accepted',
            actorType: 'system',
            branchId: data.branchId,
            entityType: 'quote',
            entityId: data.quoteId,
            data: { version: data.version },
            ip: client.ip,
            requestId: client.requestId,
          });
        }
        return { accepted: true, version: data.version };
      },
    );
  }
}
