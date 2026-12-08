import { Injectable } from '@nestjs/common';
import {
  customerSearchKey,
  type CustomerExport,
  type CustomerList,
  type CustomerListQuery,
  type CustomerRequest,
  type CustomerUpdate,
  type CustomerView,
} from '@fnb/contracts';
import { sql, type Selectable } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import type { CustomersTable } from '../../infra/database/schema.js';
import { AuditService } from '../audit/audit.service.js';

function view(row: Selectable<CustomersTable>): CustomerView {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    tags: row.tags,
    notes: row.notes,
    messagingConsent: row.messaging_consent,
    consentUpdatedAt: row.consent_updated_at.toISOString(),
    version: row.version,
  };
}

function rethrowPhoneConflict(error: unknown): never {
  if ((error as { code?: string }).code === '23505')
    throw ApiError.conflict('conflict', 'customer_phone_taken');
  throw error;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  list(principal: Principal, query: CustomerListQuery): Promise<CustomerList> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      let select = trx
        .selectFrom('customers')
        .selectAll()
        .orderBy('id')
        .limit(query.limit + 1);
      if (query.after) select = select.where('id', '>', query.after);
      if (query.q) {
        // Literal substring matching: user '%' and '_' are not LIKE wildcards.
        select = select.where(sql<boolean>`strpos(search_key, ${customerSearchKey(query.q)}) > 0`);
      }
      const rows = await select.execute();
      const page = rows.slice(0, query.limit);
      return {
        customers: page.map(view),
        nextCursor: rows.length > query.limit ? page.at(-1)!.id : null,
      };
    });
  }

  get(principal: Principal, customerId: string): Promise<CustomerView> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const row = await trx
        .selectFrom('customers')
        .selectAll()
        .where('id', '=', customerId)
        .executeTakeFirst();
      if (!row) throw ApiError.notFound();
      return view(row);
    });
  }

  create(principal: Principal, input: CustomerRequest): Promise<CustomerView> {
    return this.db
      .withTenant(contextOf(principal), async (trx) => {
        const row = await trx
          .insertInto('customers')
          .values({
            tenant_id: principal.tenantId,
            name: input.name,
            phone: input.phone,
            search_key: customerSearchKey(`${input.name} ${input.phone}`),
            tags: input.tags,
            notes: input.notes,
            messaging_consent: input.messagingConsent,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        await this.audit.record(trx, principal.tenantId, {
          action: 'customer.created',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'customer',
          entityId: row.id,
          data: { messagingConsent: row.messaging_consent },
        });
        return view(row);
      })
      .catch(rethrowPhoneConflict);
  }

  update(principal: Principal, customerId: string, input: CustomerUpdate): Promise<CustomerView> {
    return this.db
      .withTenant(contextOf(principal), async (trx) => {
        const before = await trx
          .selectFrom('customers')
          .selectAll()
          .where('id', '=', customerId)
          .forUpdate()
          .executeTakeFirst();
        if (!before) throw ApiError.notFound();
        if (before.version !== input.version) throw ApiError.conflict('conflict', 'stale_version');
        const row = await trx
          .updateTable('customers')
          .set({
            name: input.name,
            phone: input.phone,
            tags: input.tags,
            notes: input.notes,
            search_key: customerSearchKey(`${input.name} ${input.phone}`),
            messaging_consent: input.messagingConsent,
            version: before.version + 1,
            ...(before.messaging_consent !== input.messagingConsent
              ? { consent_updated_at: new Date() }
              : {}),
          })
          .where('id', '=', customerId)
          .returningAll()
          .executeTakeFirstOrThrow();
        await this.audit.record(trx, principal.tenantId, {
          action: 'customer.updated',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'customer',
          entityId: row.id,
          data: { version: row.version, messagingConsent: row.messaging_consent },
        });
        return view(row);
      })
      .catch(rethrowPhoneConflict);
  }

  export(principal: Principal): Promise<CustomerExport> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const rows = await trx
        .selectFrom('customers')
        .selectAll()
        .orderBy('id')
        .limit(5001)
        .execute();
      if (rows.length > 5000) throw ApiError.conflict('conflict', 'export_limit_exceeded');
      await this.audit.record(trx, principal.tenantId, {
        action: 'customer.exported',
        actorType: 'user',
        actorId: principal.userId,
        entityType: 'customer',
        data: { count: rows.length },
      });
      return { customers: rows.map(view) };
    });
  }
}
