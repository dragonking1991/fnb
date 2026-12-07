import { z } from 'zod';
import { idList, plainText, uuidSchema } from './common.js';
import type { TextOverrides } from './app-config.js';
import type { MenuView } from './menu.js';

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
  /** Options picked on one line, all groups together. */
  optionsPerLine: 20,
} as const;

/** Options picked for a line, each once; the server checks they fit the product. */
const lineOptionIdsSchema = idList(ORDER_LIMITS.optionsPerLine, 0);

/**
 * Order lines carry NO price/total/status: the server prices every line from
 * the catalog. `strictObject` rejects any extra field (mass assignment).
 */
export const orderItemInputSchema = z.strictObject({
  productId: uuidSchema,
  quantity: z.int().min(1).max(ORDER_LIMITS.quantityMax),
  note: plainText(ORDER_LIMITS.noteMax, 0).optional(),
  optionIds: lineOptionIdsSchema.optional(),
});

export const createOrderRequestSchema = z.strictObject({
  tableId: uuidSchema.optional(),
  items: z.array(orderItemInputSchema).min(1).max(ORDER_LIMITS.itemsMax),
});
export type CreateOrderRequest = z.infer<typeof createOrderRequestSchema>;

export const confirmQrOrderRequestSchema = z.strictObject({
  version: z.int().min(1),
});

export interface PendingQrOrderView {
  readonly id: string;
  readonly code: string;
  readonly tableId: string | null;
  readonly tableName: string | null;
  readonly totalVnd: number;
  readonly version: number;
  readonly createdAt: string;
}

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

/** An option picked on a line: name and price as ordered. */
export interface OrderItemOptionView {
  readonly optionId: string;
  readonly name: string;
  /** Null on lines ordered before option groups existed. */
  readonly groupName: string | null;
  /** Added to the line's unit price. */
  readonly priceVnd: number;
}

export interface OrderView {
  readonly id: string;
  readonly code: string;
  readonly status: OrderStatus;
  readonly tableId: string | null;
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly totalVnd: number;
  readonly paidVnd: number;
  readonly version: number;
  /** ISO 8601. */
  readonly createdAt: string;
  readonly items: readonly {
    readonly id: string;
    readonly productId: string;
    readonly name: string;
    /** Product price; the line costs quantity × (unit price + option prices). */
    readonly unitPriceVnd: number;
    readonly quantity: number;
    readonly note: string | null;
    readonly kitchenStatus: KitchenStatus;
    /** Set on voided lines. */
    readonly voidReason: string | null;
    readonly options: readonly OrderItemOptionView[];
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
        optionIds: lineOptionIdsSchema.optional(),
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
