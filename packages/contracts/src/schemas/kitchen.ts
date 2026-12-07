import { z } from 'zod';
import { uuidSchema } from './common.js';
import type { KitchenStatus, OrderSource } from './orders.js';

export const KITCHEN_LIMITS = {
  /** Open tickets returned to a kitchen screen (the newest, shown oldest first). */
  ticketsMax: 100,
  /**
   * Only orders this recent are tickets: shops that never use the kitchen
   * screen leave every line "pending", and last week's orders are not work.
   */
  ticketWindowHours: 24,
  itemsPerUpdate: 50,
} as const;

/** Statuses the kitchen sets. Voiding is a cashier/manager action with a reason. */
export const KITCHEN_SETTABLE_STATUSES = ['pending', 'preparing', 'ready', 'served'] as const;
export type KitchenSettableStatus = (typeof KITCHEN_SETTABLE_STATUSES)[number];

/**
 * Allowed moves. One step back (ready → preparing → pending) undoes a mis-tap;
 * `served` and `voided` are final.
 */
export const KITCHEN_TRANSITIONS: Readonly<Record<KitchenStatus, readonly KitchenStatus[]>> = {
  pending: ['preparing', 'ready'],
  preparing: ['pending', 'ready'],
  ready: ['preparing', 'served'],
  served: [],
  voided: [],
};

/** Same status = no-op (two screens tapping at once must not fail). */
export function canMoveKitchenItem(from: KitchenStatus, to: KitchenStatus): boolean {
  return from === to || KITCHEN_TRANSITIONS[from].includes(to);
}

export const updateKitchenItemsRequestSchema = z.strictObject({
  itemIds: z
    .array(uuidSchema)
    .min(1)
    .max(KITCHEN_LIMITS.itemsPerUpdate)
    .refine((ids) => new Set(ids).size === ids.length, 'duplicate_ids'),
  status: z.enum(KITCHEN_SETTABLE_STATUSES),
});
export type UpdateKitchenItemsRequest = z.infer<typeof updateKitchenItemsRequestSchema>;

export interface KitchenItemView {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
  readonly note: string | null;
  readonly kitchenStatus: KitchenStatus;
  /** Picked options in menu order ("Size: L", "Ít đá"). */
  readonly options: readonly {
    readonly name: string;
    readonly groupName: string | null;
  }[];
}

/** One order (a round) with the lines the kitchen still has to finish. */
export interface KitchenTicketView {
  readonly orderId: string;
  readonly code: string;
  readonly tableId: string | null;
  readonly tableName: string | null;
  readonly source: OrderSource;
  /** ISO 8601. */
  readonly createdAt: string;
  readonly items: readonly KitchenItemView[];
}

export interface KitchenItemsUpdated {
  readonly itemIds: readonly string[];
  readonly kitchenStatus: KitchenSettableStatus;
}

/** Realtime `kitchen.ticket` (kitchen screens): a new round to cook. */
export interface KitchenTicketEvent extends KitchenTicketView {
  readonly branchId: string;
}

/**
 * Realtime `kitchen.item_updated` (kitchen screens and staff): lines changed
 * status, were voided, or moved to another round or table (no status then).
 */
export interface KitchenItemsUpdatedEvent {
  readonly branchId: string;
  readonly orderIds: readonly string[];
  readonly itemIds: readonly string[];
  readonly kitchenStatus?: KitchenStatus;
}
