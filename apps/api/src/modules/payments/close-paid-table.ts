import type { Tx } from '../../infra/database/database.js';

/** A table is released only when every round is paid or cancelled. */
export async function closePaidTable(
  trx: Tx,
  order: { table_id: string | null },
  closedAt: Date,
): Promise<void> {
  if (!order.table_id) return;
  await trx
    .selectFrom('dining_tables')
    .select('id')
    .where('id', '=', order.table_id)
    .forUpdate()
    .executeTakeFirstOrThrow();
  const remaining = await trx
    .selectFrom('orders')
    .select('id')
    .where('table_id', '=', order.table_id)
    .where('status', 'in', ['open', 'awaiting_payment', 'pending_confirmation'])
    .limit(1)
    .executeTakeFirst();
  if (remaining) return;
  // A QR round can predate the staff session and have no session ID of its own.
  await trx
    .updateTable('table_sessions')
    .set({ status: 'closed', closed_at: closedAt })
    .where('table_id', '=', order.table_id)
    .where('status', '=', 'open')
    .execute();
  await trx
    .updateTable('dining_tables')
    .set({ status: 'available' })
    .where('id', '=', order.table_id)
    .execute();
}
