import { describe, expect, it } from 'vitest';
import {
  checkOptionPicks,
  createOptionGroupRequestSchema,
  defaultOptionIds,
  optionGroupIndex,
  unitPriceWithOptions,
  type MenuOptionGroupView,
} from './menu.js';
import { orderItemInputSchema } from './orders.js';

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const size: MenuOptionGroupView = {
  id: id(1),
  name: 'Size',
  minSelect: 1,
  maxSelect: 1,
  options: [
    { id: id(11), name: 'M', priceVnd: 0, available: false },
    { id: id(12), name: 'L', priceVnd: 6000, available: true },
  ],
};
const topping: MenuOptionGroupView = {
  id: id(2),
  name: 'Topping',
  minSelect: 0,
  maxSelect: 2,
  options: [
    { id: id(21), name: 'Trân châu', priceVnd: 8000, available: true },
    { id: id(22), name: 'Thạch', priceVnd: 8000, available: true },
    { id: id(23), name: 'Kem cheese', priceVnd: 10000, available: true },
  ],
};
const other: MenuOptionGroupView = {
  id: id(3),
  name: 'Đá',
  minSelect: 0,
  maxSelect: 1,
  options: [{ id: id(31), name: 'Ít đá', priceVnd: 0, available: true }],
};
const groups = optionGroupIndex({ optionGroups: [size, topping, other] });
const milkTea = { priceVnd: 30000, optionGroupIds: [size.id, topping.id] };

describe('checkOptionPicks', () => {
  it('accepts picks within every group rule', () => {
    expect(checkOptionPicks(milkTea, groups, [id(12), id(21), id(22)])).toEqual([]);
  });

  it('rejects sold-out options and options of groups the product does not offer', () => {
    expect(checkOptionPicks(milkTea, groups, [id(11), id(31)])).toEqual([
      `option_unavailable:${id(11)}`,
      `option_unavailable:${id(31)}`,
      `option_required:${size.id}`,
    ]);
  });

  it('enforces the minimum and maximum of each group', () => {
    expect(checkOptionPicks(milkTea, groups, [])).toEqual([`option_required:${size.id}`]);
    expect(checkOptionPicks(milkTea, groups, [id(12), id(21), id(22), id(23)])).toEqual([
      `option_too_many:${topping.id}`,
    ]);
  });
});

describe('defaultOptionIds', () => {
  it('fills required groups with their first available options only', () => {
    expect(defaultOptionIds(milkTea, groups)).toEqual([id(12)]);
    expect(unitPriceWithOptions(milkTea, groups, [id(12), id(23)])).toBe(46000);
  });

  it('returns null when a required group has too few options left', () => {
    const soldOut = optionGroupIndex({
      optionGroups: [{ ...size, options: [{ ...size.options[1]!, available: false }] }, topping],
    });
    expect(defaultOptionIds(milkTea, soldOut)).toBeNull();
  });
});

describe('option rules in requests', () => {
  const group = (patch: object) =>
    createOptionGroupRequestSchema.safeParse({
      name: 'Size',
      minSelect: 1,
      maxSelect: 1,
      options: [
        { name: 'M', priceVnd: 0 },
        { name: 'L', priceVnd: 6000 },
      ],
      ...patch,
    }).success;

  it('rejects impossible group rules and duplicate option names', () => {
    expect(group({})).toBe(true);
    expect(group({ minSelect: 2, maxSelect: 1 })).toBe(false);
    expect(group({ minSelect: 3, maxSelect: 3 })).toBe(false);
    expect(
      group({
        options: [
          { name: 'Ít đá', priceVnd: 0 },
          { name: 'ÍT ĐÁ', priceVnd: 0 },
        ],
      }),
    ).toBe(false);
  });

  it('rejects an option picked twice on one order line', () => {
    const line = (optionIds: string[]) =>
      orderItemInputSchema.safeParse({ productId: id(9), quantity: 1, optionIds }).success;
    expect(line([id(12), id(21)])).toBe(true);
    expect(line([id(12), id(12)])).toBe(false);
  });
});
