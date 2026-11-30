import { z } from 'zod';
import { plainText, uuidSchema } from './common.js';
import type { TextOverrides } from './app-config.js';

export const branchParamsSchema = z.strictObject({ branchId: uuidSchema });

/** Client retry key (header `Idempotency-Key`), required on money/order writes. */
export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);

/** Line caps per order: staff, and the tighter ones for anonymous QR guests. */
export const ORDER_LIMITS = {
  itemsMax: 50,
  quantityMax: 99,
  qrItemsMax: 30,
  qrQuantityMax: 20,
  noteMax: 140,
} as const;

/**
 * Order lines carry NO price/total/status: the server prices every line from
 * the catalog. `strictObject` rejects any extra field (mass assignment).
 */
export const orderItemInputSchema = z.strictObject({
  productId: uuidSchema,
  quantity: z.int().min(1).max(ORDER_LIMITS.quantityMax),
  note: plainText(ORDER_LIMITS.noteMax, 0).optional(),
});

export const createOrderRequestSchema = z.strictObject({
  tableId: uuidSchema.optional(),
  items: z.array(orderItemInputSchema).min(1).max(ORDER_LIMITS.itemsMax),
});
export type CreateOrderRequest = z.infer<typeof createOrderRequestSchema>;

export const ORDER_STATUSES = [
  'open',
  'pending_confirmation',
  'awaiting_payment',
  'paid',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_SOURCES = ['pos', 'waiter', 'qr'] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

export const TABLE_STATUSES = ['available', 'occupied', 'awaiting_payment', 'reserved'] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

export const KITCHEN_STATUSES = ['pending', 'preparing', 'ready', 'served', 'voided'] as const;
export type KitchenStatus = (typeof KITCHEN_STATUSES)[number];

export interface OrderView {
  readonly id: string;
  readonly code: string;
  readonly status: OrderStatus;
  readonly tableId: string | null;
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly totalVnd: number;
  readonly version: number;
  readonly items: readonly {
    readonly id: string;
    readonly productId: string;
    readonly name: string;
    readonly unitPriceVnd: number;
    readonly quantity: number;
    readonly note: string | null;
    readonly kitchenStatus: KitchenStatus;
  }[];
}

export interface TableView {
  readonly id: string;
  readonly name: string;
  readonly areaId: string | null;
  readonly areaName: string | null;
  readonly seats: number;
  readonly status: TableStatus;
}

export interface MenuView {
  readonly categories: readonly {
    readonly id: string;
    readonly name: string;
    readonly products: readonly {
      readonly id: string;
      readonly name: string;
      readonly priceVnd: number;
      readonly available: boolean;
    }[];
  }[];
}

/** Customer QR ordering (public, anonymous). Tighter limits than staff. */
export const qrTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{22,64}$/);

export const publicOrderRequestSchema = z.strictObject({
  clientRequestId: uuidSchema,
  items: z
    .array(
      z.strictObject({
        productId: uuidSchema,
        quantity: z.int().min(1).max(ORDER_LIMITS.qrQuantityMax),
        note: plainText(ORDER_LIMITS.noteMax, 0).optional(),
      }),
    )
    .min(1)
    .max(ORDER_LIMITS.qrItemsMax),
});
export type PublicOrderRequest = z.infer<typeof publicOrderRequestSchema>;

export interface PublicMenuView extends MenuView {
  readonly branchName: string;
  readonly tableName: string;
  /** Only keys under GUEST_TEXT_PREFIXES. */
  readonly textOverrides: TextOverrides;
  /** Guests may dictate their order (`voice_ordering` with `guestVoice`). */
  readonly voiceOrdering: boolean;
}

export interface PublicOrderAccepted {
  readonly orderCode: string;
  readonly status: 'pending_confirmation' | 'open';
  readonly totalVnd: number;
}
