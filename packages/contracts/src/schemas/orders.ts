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

/** Newest first; the day is the branch's local day (today when omitted). */
export const orderListQuerySchema = z.strictObject({
  day: z.iso.date().optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  source: z.enum(ORDER_SOURCES).optional(),
});
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
export const ORDER_LIST_LIMIT = 200;

export interface OrderSummaryView {
  readonly id: string;
  readonly code: string;
  readonly source: OrderSource;
  readonly status: OrderStatus;
  readonly tableName: string | null;
  /** Lines that were not voided. */
  readonly itemCount: number;
  readonly totalVnd: number;
  readonly paidVnd: number;
  readonly createdByName: string | null;
  /** ISO 8601. */
  readonly createdAt: string;
  readonly closedAt: string | null;
}

export interface OrderListView {
  readonly day: string;
  readonly timezone: string;
  /** True when more than {@link ORDER_LIST_LIMIT} orders matched; only the newest are listed. */
  readonly truncated: boolean;
  readonly orders: readonly OrderSummaryView[];
}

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

export const PUBLIC_QR_SERVICE_REQUEST_TYPES = ['call_staff', 'request_bill'] as const;
export const QR_SERVICE_REQUEST_COOLDOWN_SECONDS = 60;

export const publicQrServiceRequestSchema = z.strictObject({
  requestType: z.enum(PUBLIC_QR_SERVICE_REQUEST_TYPES),
});
export type PublicQrServiceRequest = z.infer<typeof publicQrServiceRequestSchema>;

export interface PublicQrServiceRequestAccepted {
  readonly accepted: true;
}

export interface PublicMenuView extends MenuView {
  readonly branchName: string;
  readonly tableName: string;
  /** Only keys under GUEST_TEXT_PREFIXES. */
  readonly textOverrides: TextOverrides;
  /** Guests may dictate their order (`voice_ordering` with `guestVoice`). */
  readonly voiceOrdering: boolean;
  /** Changes whenever anything above changes; the live status reports the current one. */
  readonly menuStamp: string;
}

/**
 * Proof that this browser placed an order at this table: an order id with an
 * HMAC bound to the shop and the table. Guests only ever see their own orders.
 */
export const guestOrderTicketSchema = z.string().regex(/^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}$/);

export interface PublicOrderAccepted {
  readonly orderCode: string;
  readonly status: 'pending_confirmation' | 'open';
  readonly totalVnd: number;
  readonly ticket: string;
}

export const GUEST_LIVE_LIMITS = {
  /** Tickets one status request may carry (the newest orders of the visit). */
  ticketsMax: 10,
  /** Orders older than this drop off the guest's status list. */
  windowHours: 12,
} as const;

export const publicLiveRequestSchema = z.strictObject({
  tickets: z.array(guestOrderTicketSchema).max(GUEST_LIVE_LIMITS.ticketsMax),
});
export type PublicLiveRequest = z.infer<typeof publicLiveRequestSchema>;

/** A guest's own order as the table page shows it. No staff names, notes or payments. */
export interface PublicOrderLive {
  readonly ticket: string;
  readonly orderCode: string;
  readonly status: OrderStatus;
  readonly totalVnd: number;
  readonly createdAt: string;
  readonly items: readonly {
    readonly name: string;
    readonly quantity: number;
    readonly kitchenStatus: KitchenStatus;
  }[];
}

export interface PublicTableLive {
  readonly menuStamp: string;
  /** Newest first; unknown, foreign and expired tickets are left out. */
  readonly orders: readonly PublicOrderLive[];
}
