import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  branchParamsSchema,
  messageListQuerySchema,
  messageParamsSchema,
  type MessageList,
  type MessageView,
} from '@fnb/contracts';
import type { Selectable } from 'kysely';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import type { MessageOutboxTable } from '../../infra/database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { maskPhone } from './message-provider.js';

const PAGE = 50;

type Row = Selectable<MessageOutboxTable> & { customer_name: string; phone: string };

const selectMessages = (trx: Tx) =>
  trx
    .selectFrom('message_outbox as o')
    .innerJoin('customers as c', (join) =>
      join.onRef('c.tenant_id', '=', 'o.tenant_id').onRef('c.id', '=', 'o.customer_id'),
    )
    .selectAll('o')
    .select(['c.name as customer_name', 'c.phone']);

const view = (row: Row): MessageView => ({
  id: row.id,
  branchId: row.branch_id,
  template: row.template,
  status: row.status,
  customerId: row.customer_id,
  customerName: row.customer_name,
  phoneMasked: maskPhone(row.phone),
  appointmentId: row.appointment_id,
  sendAfter: row.send_after.toISOString(),
  sentAt: row.sent_at?.toISOString() ?? null,
  attempts: row.attempts,
  lastError: row.last_error,
});

@Controller('v1/branches/:branchId/messages')
@RequireModule('reminders')
export class MessagingController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('message.view')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: messageListQuerySchema }) query: z.infer<typeof messageListQuerySchema>,
  ): Promise<MessageList> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      let select = selectMessages(trx)
        .where('o.branch_id', '=', params.branchId)
        .orderBy('o.id', 'desc')
        .limit(PAGE + 1);
      if (query.after) select = select.where('o.id', '<', query.after);
      if (query.status) select = select.where('o.status', '=', query.status);
      const rows = await select.execute();
      const page = rows.slice(0, PAGE);
      return {
        messages: page.map(view),
        nextCursor: rows.length > PAGE ? page.at(-1)!.id : null,
      };
    });
  }

  /** Withdraws a queued message (e.g. the customer asked by phone not to be contacted). */
  @Post(':messageId/cancel')
  @HttpCode(200)
  @RequirePermissions('message.manage')
  cancel(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: messageParamsSchema }) params: z.infer<typeof messageParamsSchema>,
  ): Promise<MessageView> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const row = await trx
        .selectFrom('message_outbox')
        .select(['id', 'status'])
        .where('id', '=', params.messageId)
        .where('branch_id', '=', params.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!row) throw ApiError.notFound();
      // Cancelling twice is a no-op; anything in flight or final cannot be withdrawn.
      if (row.status !== 'queued' && row.status !== 'cancelled') throw ApiError.conflict();
      if (row.status === 'queued') {
        await trx
          .updateTable('message_outbox')
          .set({ status: 'cancelled' })
          .where('id', '=', row.id)
          .execute();
        await this.audit.record(trx, principal.tenantId, {
          action: 'message.cancelled',
          actorType: 'user',
          actorId: principal.userId,
          branchId: params.branchId,
          entityType: 'message',
          entityId: row.id,
        });
      }
      return view(await selectMessages(trx).where('o.id', '=', row.id).executeTakeFirstOrThrow());
    });
  }
}
