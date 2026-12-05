import { ORDER_LIMITS } from '@fnb/contracts';

/**
 * Guest cart kept in sessionStorage (survives reloads, never shared between
 * tabs or tables). Stored data is client-controlled, so it is re-validated
 * on read; prices are never stored and the API prices every order anyway.
 */
export interface CartLine {
  readonly productId: string;
  /** Picked options, sorted: part of what makes the line. */
  readonly optionIds: readonly string[];
  readonly quantity: number;
  readonly note: string;
}
/** One line per dish and set of options (see {@link lineKey}), in the order they were added. */
export type Cart = Readonly<Record<string, CartLine>>;

export const MAX_QUANTITY = ORDER_LIMITS.qrQuantityMax;
export const MAX_LINES = ORDER_LIMITS.qrItemsMax;
export const NOTE_MAX = ORDER_LIMITS.noteMax;

const EMPTY: Cart = Object.freeze({});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The same dish with the same options is one line, whatever order the options were picked in. */
export function lineKey(productId: string, optionIds: readonly string[]): string {
  return [productId, ...[...optionIds].sort()].join('+');
}

/** Unique and sorted, or null when they cannot be sent. */
function normaliseOptions(optionIds: readonly unknown[]): string[] | null {
  const ids = [...new Set(optionIds)];
  if (ids.length > ORDER_LIMITS.optionsPerLine) return null;
  return ids.every((id): id is string => typeof id === 'string' && UUID.test(id))
    ? ids.sort()
    : null;
}

export function parseCart(raw: string | null): Cart {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return EMPTY;
    let cart = EMPTY;
    for (const [key, value] of Object.entries(data).slice(0, MAX_LINES)) {
      if (typeof value !== 'object' || value === null) continue;
      // Carts saved before options existed were keyed by product id alone.
      const { productId = key, optionIds = [], quantity, note } = value as Record<string, unknown>;
      if (typeof productId !== 'string' || !Array.isArray(optionIds)) continue;
      if (typeof quantity !== 'number') continue;
      cart = addLine(cart, {
        productId,
        optionIds,
        quantity,
        note: typeof note === 'string' ? note : '',
      });
    }
    return cart;
  } catch {
    return EMPTY;
  }
}

export interface NewLine {
  readonly productId: string;
  readonly optionIds: readonly string[];
  readonly quantity: number;
  readonly note: string;
}

const joinNotes = (current: string, note: string) => {
  const extra = note.trim();
  if (!extra || current.split('; ').includes(extra)) return current;
  return (current ? `${current}; ${extra}` : extra).slice(0, NOTE_MAX);
};

/**
 * Adds a dish. The same dish with the same options joins its line: quantities
 * add up (capped) and a new note is appended once with "; ". A line that is
 * invalid, or new when the cart is full, leaves the cart unchanged.
 */
export function addLine(cart: Cart, line: NewLine): Cart {
  const { productId, quantity } = line;
  const optionIds = normaliseOptions(line.optionIds);
  if (!UUID.test(productId) || !optionIds || !Number.isInteger(quantity) || quantity < 1) {
    return cart;
  }
  const key = lineKey(productId, optionIds);
  const current = cart[key];
  if (!current && Object.keys(cart).length >= MAX_LINES) return cart;
  return {
    ...cart,
    [key]: {
      productId,
      optionIds,
      quantity: Math.min((current?.quantity ?? 0) + quantity, MAX_QUANTITY),
      note: joinNotes(current?.note ?? '', line.note),
    },
  };
}

/** Adds reviewed voice lines on top of the cart; lines that no longer fit are skipped. */
export function addLines(cart: Cart, lines: readonly NewLine[]): Cart {
  return lines.reduce(addLine, cart);
}

/** New quantity for a line (capped); 0 or less removes it. */
export function setQuantity(cart: Cart, key: string, quantity: number): Cart {
  const line = cart[key];
  if (!line) return cart;
  if (quantity <= 0) return removeLines(cart, [key]);
  return { ...cart, [key]: { ...line, quantity: Math.min(quantity, MAX_QUANTITY) } };
}

/**
 * Other options (and quantity) for a line. It keeps its place, or joins the
 * line that already has the same dish with those options.
 */
export function changeLine(
  cart: Cart,
  key: string,
  optionIds: readonly string[],
  quantity: number,
): Cart {
  const line = cart[key];
  const options = normaliseOptions(optionIds);
  if (!line || !options || !Number.isInteger(quantity) || quantity < 1) return cart;
  const next = lineKey(line.productId, options);
  if (next !== key && cart[next]) {
    return addLine(removeLines(cart, [key]), { ...line, optionIds: options, quantity });
  }
  return Object.fromEntries(
    Object.entries(cart).map(([k, l]) =>
      k === key
        ? [next, { ...l, optionIds: options, quantity: Math.min(quantity, MAX_QUANTITY) }]
        : [k, l],
    ),
  );
}

export function setNote(cart: Cart, key: string, note: string): Cart {
  const line = cart[key];
  return line ? { ...cart, [key]: { ...line, note: note.slice(0, NOTE_MAX) } } : cart;
}

export function removeLines(cart: Cart, keys: readonly string[]): Cart {
  const remove = new Set(keys);
  return Object.fromEntries(Object.entries(cart).filter(([key]) => !remove.has(key)));
}

/** Drops every line of these dishes (sold out, or gone from the menu). */
export function removeProducts(cart: Cart, productIds: readonly string[]): Cart {
  const remove = new Set(productIds);
  return removeLines(
    cart,
    Object.entries(cart)
      .filter(([, line]) => remove.has(line.productId))
      .map(([key]) => key),
  );
}

/** Dishes in the cart (quantities added up). */
export const dishCount = (cart: Cart): number =>
  Object.values(cart).reduce((sum, line) => sum + line.quantity, 0);

export interface CartStore {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => Cart;
  readonly getServerSnapshot: () => Cart;
  readonly update: (change: (cart: Cart) => Cart) => void;
}

/** External store for `useSyncExternalStore` (hydration-safe: the server always sees an empty cart). */
export function createCartStore(storageKey: string): CartStore {
  let cart: Cart | null = null;
  const listeners = new Set<() => void>();
  const read = (): Cart => {
    if (cart === null) {
      try {
        cart = parseCart(sessionStorage.getItem(storageKey));
      } catch {
        cart = EMPTY;
      }
    }
    return cart;
  };
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: read,
    getServerSnapshot: () => EMPTY,
    update: (change) => {
      cart = change(read());
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(cart));
      } catch {
        // Private mode or quota: the cart keeps working in memory.
      }
      for (const listener of listeners) listener();
    },
  };
}

/** RFC 9562 v4 id from getRandomValues (randomUUID needs a secure context, LAN testing does not have one). */
export function newRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
