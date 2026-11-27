import { Injectable } from '@nestjs/common';
import type { Tx } from '../../infra/database/database.js';

export interface AuditEntry {
  readonly action: string;
  readonly actorType: 'user' | 'system' | 'webhook' | 'guest' | 'platform';
  readonly actorId?: string | null;
  readonly branchId?: string | null;
  readonly entityType?: string;
  readonly entityId?: string;
  /** Identifiers and small facts only — never secrets, tokens or passwords. */
  readonly data?: Record<string, unknown>;
  readonly ip?: string | null;
  readonly requestId?: string | null;
}

/** Writes to the append-only audit_log inside the caller's transaction. */
@Injectable()
export class AuditService {
  async record(trx: Tx, tenantId: string, entry: AuditEntry): Promise<void> {
    await trx
      .insertInto('audit_log')
      .values({
        tenant_id: tenantId,
        branch_id: entry.branchId ?? null,
        actor_type: entry.actorType,
        actor_id: entry.actorId ?? null,
        action: entry.action,
        entity_type: entry.entityType ?? null,
        entity_id: entry.entityId ?? null,
        data: JSON.stringify(entry.data ?? {}),
        ip: entry.ip ?? null,
        request_id: entry.requestId ?? null,
      })
      .execute();
  }
}
