/**
 * Guest cart kept in sessionStorage (survives reloads, never shared between
 * tabs or tables). Stored data is client-controlled, so it is re-validated
 * on read; prices are never stored and the API prices every order anyway.
 */
export interface CartLine {
  readonly quantity: number;
  readonly note: string;
}
export type Cart = Readonly<Record<string, CartLine>>;

export const MAX_QUANTITY = 20;
export const MAX_LINES = 30;
export const NOTE_MAX = 140;

const EMPTY: Cart = Object.freeze({});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseCart(raw: string | null): Cart {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return EMPTY;
    const cart: Record<string, CartLine> = {};
    for (const [id, line] of Object.entries(data).slice(0, MAX_LINES)) {
      if (!UUID.test(id) || typeof line !== 'object' || line === null) continue;
      const { quantity, note } = line as { quantity?: unknown; note?: unknown };
      if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) continue;
      cart[id] = {
        quantity: Math.min(quantity, MAX_QUANTITY),
        note: typeof note === 'string' ? note.slice(0, NOTE_MAX) : '',
      };
    }
    return cart;
  } catch {
    return EMPTY;
  }
}

export function setQuantity(cart: Cart, productId: string, quantity: number): Cart {
  if (quantity <= 0) return removeLines(cart, [productId]);
  if (!cart[productId] && Object.keys(cart).length >= MAX_LINES) return cart;
  return {
    ...cart,
    [productId]: { quantity: Math.min(quantity, MAX_QUANTITY), note: cart[productId]?.note ?? '' },
  };
}

export function setNote(cart: Cart, productId: string, note: string): Cart {
  const line = cart[productId];
  return line ? { ...cart, [productId]: { ...line, note: note.slice(0, NOTE_MAX) } } : cart;
}

export function removeLines(cart: Cart, productIds: readonly string[]): Cart {
  const remove = new Set(productIds);
  return Object.fromEntries(Object.entries(cart).filter(([id]) => !remove.has(id)));
}

export interface NewLine {
  readonly productId: string;
  readonly quantity: number;
  readonly note: string;
}

/**
 * Adds reviewed voice lines on top of the cart: quantities add up (capped),
 * a new note is appended once with "; ", and lines that no longer fit are skipped.
 */
export function addLines(cart: Cart, lines: readonly NewLine[]): Cart {
  let next = cart;
  for (const { productId, quantity, note } of lines) {
    if (!UUID.test(productId) || !Number.isInteger(quantity) || quantity < 1) continue;
    next = setQuantity(next, productId, (next[productId]?.quantity ?? 0) + quantity);
    const current = next[productId]?.note;
    const extra = note.trim();
    if (current === undefined || !extra || current.includes(extra)) continue;
    next = setNote(next, productId, current ? `${current}; ${extra}` : extra);
  }
  return next;
}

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
