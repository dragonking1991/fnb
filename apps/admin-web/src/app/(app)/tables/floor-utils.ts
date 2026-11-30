import { nameKey, type FloorAreaView, type FloorTableView, type FloorView } from '@fnb/contracts';

export interface FloorGroup {
  /** null: tables without an area (always listed last). */
  readonly area: FloorAreaView | null;
  readonly tables: readonly FloorTableView[];
}

/** Areas in display order, then the tables without an area; table order is kept. */
export function groupFloor(floor: FloorView): FloorGroup[] {
  const byArea = new Map<string | null, FloorTableView[]>([[null, []]]);
  for (const area of floor.areas) byArea.set(area.id, []);
  for (const table of floor.tables) {
    const key = table.areaId !== null && byArea.has(table.areaId) ? table.areaId : null;
    byArea.get(key)!.push(table);
  }
  return [
    ...floor.areas.map((area) => ({ area, tables: byArea.get(area.id)! })),
    { area: null, tables: byArea.get(null)! },
  ];
}

/** The floor with its tables in grouped order (what the screen shows). */
export function withGroups(floor: FloorView, groups: readonly FloorGroup[]): FloorView {
  return {
    ...floor,
    areas: groups.flatMap((g) => (g.area ? [g.area] : [])),
    tables: groups.flatMap((g) => g.tables),
  };
}

/**
 * Swaps an item with its nearest shown neighbour in `step` direction; items
 * that are not shown (hidden tables) keep their place. Null at either end.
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

const NUMBERED = /^(.*?)(\d{1,6})$/u;

export interface SeriesSuggestion {
  readonly prefix: string;
  readonly next: number;
}

/**
 * Continues the most used numbering ("B1, B2 …" → prefix "B", next 3),
 * preferring the series of the target area. Numbers are counted across the
 * whole branch so suggestions never collide with hidden tables either.
 */
export function suggestSeries(
  tables: readonly FloorTableView[],
  areaId: string | null,
  fallbackPrefix: string,
): SeriesSuggestion {
  const parse = (name: string) => {
    const match = NUMBERED.exec(name);
    return match ? { prefix: match[1]!, number: Number(match[2]) } : null;
  };
  const pickPrefix = (candidates: readonly FloorTableView[]): string | null => {
    const counts = new Map<string, { prefix: string; count: number }>();
    for (const table of candidates) {
      const parsed = parse(table.name);
      if (!parsed) continue;
      const key = nameKey(parsed.prefix);
      const entry = counts.get(key) ?? { prefix: parsed.prefix, count: 0 };
      // Later tables win ties and lend their spelling ("Bàn " over "bàn ").
      counts.set(key, { prefix: parsed.prefix, count: entry.count + 1 });
    }
    let best: { prefix: string; count: number } | null = null;
    for (const entry of counts.values()) if (!best || entry.count >= best.count) best = entry;
    return best?.prefix ?? null;
  };

  const prefix =
    pickPrefix(tables.filter((t) => t.areaId === areaId)) ?? pickPrefix(tables) ?? fallbackPrefix;
  const key = nameKey(prefix);
  let max = 0;
  for (const table of tables) {
    const parsed = parse(table.name);
    if (parsed && nameKey(parsed.prefix) === key) max = Math.max(max, parsed.number);
  }
  return { prefix, next: max + 1 };
}

export const seriesNames = (prefix: string, from: number, to: number): string[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => `${prefix}${from + i}`);

/** Names (as typed) that already exist in the branch, hidden tables included. */
export function takenNames(tables: readonly FloorTableView[], names: readonly string[]): string[] {
  const existing = new Set(tables.map((t) => nameKey(t.name)));
  return names.filter((name) => existing.has(nameKey(name)));
}
