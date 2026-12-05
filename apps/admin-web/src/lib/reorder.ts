/**
 * Swaps an item with its nearest shown neighbour in `step` direction; items
 * that are not shown (hidden ones) keep their place. Null at either end.
 */
export function swapWithNeighbour<T extends { readonly id: string }>(
  items: readonly T[],
  id: string,
  step: -1 | 1,
  shown: (item: T) => boolean = () => true,
): T[] | null {
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return null;
  let target = index + step;
  while (target >= 0 && target < items.length && !shown(items[target]!)) target += step;
  if (target < 0 || target >= items.length) return null;
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

export const sameOrder = (a: readonly { id: string }[], b: readonly { id: string }[]): boolean =>
  a.length === b.length && a.every((item, i) => item.id === b[i]!.id);
