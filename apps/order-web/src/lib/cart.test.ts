import { describe, expect, it } from 'vitest';
import {
  addLine,
  addLines,
  changeLine,
  lineKey,
  MAX_LINES,
  MAX_QUANTITY,
  NOTE_MAX,
  parseCart,
  removeProducts,
  setQuantity,
  type Cart,
} from './cart';

const id = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const COFFEE = id(1);
const TEA = id(2);
const SIZE_M = id(10);
const SIZE_L = id(11);
const LESS_ICE = id(12);

const line = (productId: string, optionIds: string[] = [], quantity = 1, note = '') => ({
  productId,
  optionIds,
  quantity,
  note,
});

describe('addLine', () => {
  it('keeps one line per dish and set of options, whatever the pick order', () => {
    let cart = addLine({}, line(COFFEE, [SIZE_L, LESS_ICE]));
    cart = addLine(cart, line(COFFEE, [LESS_ICE, SIZE_L, LESS_ICE], 2));
    cart = addLine(cart, line(COFFEE, [SIZE_M]));
    expect(Object.keys(cart)).toEqual([
      lineKey(COFFEE, [SIZE_L, LESS_ICE]),
      lineKey(COFFEE, [SIZE_M]),
    ]);
    expect(cart[lineKey(COFFEE, [LESS_ICE, SIZE_L])]).toEqual({
      productId: COFFEE,
      optionIds: [SIZE_L, LESS_ICE].sort(),
      quantity: 3,
      note: '',
    });
    expect(lineKey(TEA, [])).toBe(TEA);
  });

  it('adds up quantities and notes within the limits', () => {
    let cart = addLine({}, line(TEA, [], 15, 'ít đá'));
    cart = addLine(cart, line(TEA, [], 10, ' ít đá '));
    cart = addLine(cart, line(TEA, [], 1, 'đá'));
    expect(cart[TEA]).toMatchObject({ quantity: MAX_QUANTITY, note: 'ít đá; đá' });

    cart = addLine(cart, line(TEA, [], 1, 'x'.repeat(NOTE_MAX)));
    expect(cart[TEA]?.note).toHaveLength(NOTE_MAX);
  });

  it('leaves the cart alone for invalid lines or a new line in a full cart', () => {
    const one = addLine({}, line(TEA));
    expect(addLine(one, line('not-a-uuid'))).toBe(one);
    expect(addLine(one, line(COFFEE, [], 0))).toBe(one);
    expect(addLine(one, line(COFFEE, [], 1.5))).toBe(one);
    expect(addLine(one, line(COFFEE, ['x']))).toBe(one);
    expect(
      addLine(
        one,
        line(
          COFFEE,
          Array.from({ length: 21 }, (_, i) => id(100 + i)),
        ),
      ),
    ).toBe(one);

    const full = addLines(
      {},
      Array.from({ length: MAX_LINES }, (_, i) => line(id(100 + i))),
    );
    expect(Object.keys(full)).toHaveLength(MAX_LINES);
    expect(addLine(full, line(COFFEE))).toBe(full);
    expect(addLine(full, line(id(100), [], 2))[id(100)]?.quantity).toBe(3);
  });
});

describe('parseCart', () => {
  it('reads carts saved before options existed', () => {
    const cart = parseCart(JSON.stringify({ [TEA]: { quantity: 2, note: 'nóng' } }));
    expect(cart).toEqual({ [TEA]: { productId: TEA, optionIds: [], quantity: 2, note: 'nóng' } });
  });

  it('re-derives keys and drops or caps tampered lines', () => {
    const cart = parseCart(
      JSON.stringify({
        anything: { productId: COFFEE, optionIds: [SIZE_L, SIZE_M], quantity: 99, note: 1 },
        other: { productId: COFFEE, optionIds: [SIZE_M, SIZE_L], quantity: 1 },
        bad: { productId: '../admin', quantity: 1 },
        frac: { productId: TEA, quantity: 0.5 },
        opts: { productId: TEA, optionIds: 'x', quantity: 1 },
        str: 'x',
      }),
    );
    expect(cart).toEqual({
      [lineKey(COFFEE, [SIZE_M, SIZE_L])]: {
        productId: COFFEE,
        optionIds: [SIZE_L, SIZE_M].sort(),
        quantity: MAX_QUANTITY,
        note: '',
      },
    });
    for (const raw of [null, '', '{', '[]', '42', 'null']) expect(parseCart(raw)).toEqual({});
  });
});

describe('changeLine', () => {
  const start = (): Cart => addLines({}, [line(TEA), line(COFFEE, [SIZE_M], 2), line(id(3))]);

  it('keeps the line in place under its new key', () => {
    const cart = changeLine(start(), lineKey(COFFEE, [SIZE_M]), [LESS_ICE, SIZE_L], 4);
    expect(Object.keys(cart)).toEqual([TEA, lineKey(COFFEE, [SIZE_L, LESS_ICE]), id(3)]);
    expect(cart[lineKey(COFFEE, [SIZE_L, LESS_ICE])]?.quantity).toBe(4);
  });

  it('joins the line that already has those options', () => {
    let cart = addLine(start(), line(COFFEE, [SIZE_L], 1, 'ít đá'));
    cart = changeLine(cart, lineKey(COFFEE, [SIZE_M]), [SIZE_L], 3);
    expect(Object.keys(cart)).toEqual([TEA, id(3), lineKey(COFFEE, [SIZE_L])]);
    expect(cart[lineKey(COFFEE, [SIZE_L])]).toMatchObject({ quantity: 4, note: 'ít đá' });
  });

  it('ignores unknown lines and invalid changes', () => {
    const cart = start();
    expect(changeLine(cart, 'missing', [SIZE_L], 1)).toBe(cart);
    expect(changeLine(cart, TEA, ['x'], 1)).toBe(cart);
    expect(changeLine(cart, TEA, [], 0)).toBe(cart);
  });
});

describe('setQuantity and removeProducts', () => {
  it('updates existing lines only and removes every line of a dish', () => {
    let cart = addLines({}, [line(COFFEE, [SIZE_M]), line(COFFEE, [SIZE_L]), line(TEA)]);
    expect(setQuantity(cart, 'missing', 3)).toBe(cart);
    cart = setQuantity(cart, TEA, 50);
    expect(cart[TEA]?.quantity).toBe(MAX_QUANTITY);
    expect(Object.keys(setQuantity(cart, TEA, 0))).not.toContain(TEA);
    expect(Object.keys(removeProducts(cart, [COFFEE]))).toEqual([TEA]);
  });
});
