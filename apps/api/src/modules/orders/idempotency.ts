import { createHash } from 'node:crypto';
import { ApiError } from '../../common/http/api-error.js';
import type { Tx } from '../../infra/database/database.js';

/** Stable hash of a request body (key order independent). */
export function requestHash(value: unknown): Buffer {
  const canonical = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canonical);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, canonical((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return createHash('sha256')
    .update(JSON.stringify(canonical(value)))
    .digest();
}

export type IdempotencyClaim<T> =
  { readonly replay: true; readonly response: T } | { readonly replay: false };

/**
 * Claims an idempotency key inside the business transaction. A retried
 * request returns the stored response; the same key with a different body is
 * rejected, so a replayed/forged retry can never create a second order.
 */
export async function claimIdempotencyKey<T>(
  trx: Tx,
  tenantId: string,
  scope: string,
  key: string,
  hash: Buffer,
): Promise<IdempotencyClaim<T>> {
  const inserted = await trx
    .insertInto('idempotency_keys')
    .values({ tenant_id: tenantId, scope, key, request_hash: hash, response: null })
    .onConflict((oc) => oc.doNothing())
    .returning('key')
    .executeTakeFirst();
  if (inserted) return { replay: false };
  const existing = await trx
    .selectFrom('idempotency_keys')
    .select(['request_hash', 'response'])
    .where('scope', '=', scope)
    .where('key', '=', key)
    .forUpdate()
    .executeTakeFirstOrThrow();
  if (!existing.request_hash.equals(hash)) throw ApiError.validation([], 'idempotency_conflict');
  if (existing.response === null)
    throw ApiError.conflict('idempotency_conflict', 'request still in progress');
  return { replay: true, response: existing.response as T };
}

export async function storeIdempotentResponse(
  trx: Tx,
  scope: string,
  key: string,
  response: unknown,
): Promise<void> {
  await trx
    .updateTable('idempotency_keys')
    .set({ response: JSON.stringify(response) })
    .where('scope', '=', scope)
    .where('key', '=', key)
    .execute();
}
