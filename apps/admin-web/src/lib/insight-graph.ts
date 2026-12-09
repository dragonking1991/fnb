import type { InsightEdge, InsightEdgeKind, InsightNodeKind } from '@fnb/contracts';

/**
 * Small deterministic force layout for the insight graph (≈50–150 nodes): pairwise
 * repulsion, collision, springs per edge kind and a weak pull to the centre. Pure so it
 * can be unit tested and stepped from requestAnimationFrame. See docs/vn/INSIGHTS_GRAPH.md.
 */
export interface LayoutNode {
  readonly id: string;
  readonly kind: InsightNodeKind;
  readonly r: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned: boolean;
}
export interface LayoutLink {
  readonly source: LayoutNode;
  readonly target: LayoutNode;
  readonly kind: InsightEdgeKind;
}
export interface Layout {
  readonly nodes: LayoutNode[];
  readonly links: LayoutLink[];
  readonly byId: ReadonlyMap<string, LayoutNode>;
}

const RING: Readonly<Record<InsightNodeKind, number>> = {
  tenant: 0,
  industry: 190,
  branch: 150,
  role: 240,
  module: 340,
};
const LENGTH: Readonly<Record<InsightEdgeKind, number>> = {
  uses: 170,
  depends: 80,
  preset: 130,
  operates: 120,
  staffs: 140,
};
const STRENGTH: Readonly<Record<InsightEdgeKind, number>> = {
  uses: 0.05,
  depends: 0.18,
  preset: 0.06,
  operates: 0.12,
  staffs: 0.08,
};

export const nodeRadius = (kind: InsightNodeKind, weight: number) =>
  kind === 'tenant' ? 30 : 9 + Math.min(10, Math.max(1, weight)) * 1.9;

/** Stable pseudo-random value in [0, 1) from an id, so layouts do not jump between renders. */
function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

export function createLayout(
  nodes: readonly { id: string; kind: InsightNodeKind; weight: number }[],
  edges: readonly InsightEdge[],
  previous?: Layout,
): Layout {
  const counts = new Map<InsightNodeKind, number>();
  const totals = new Map<InsightNodeKind, number>();
  for (const n of nodes) totals.set(n.kind, (totals.get(n.kind) ?? 0) + 1);
  const laid = nodes.map((n): LayoutNode => {
    const old = previous?.byId.get(n.id);
    const index = counts.get(n.kind) ?? 0;
    counts.set(n.kind, index + 1);
    const angle = ((index + hash(n.id) * 0.5) / (totals.get(n.kind) ?? 1)) * Math.PI * 2;
    const ring = RING[n.kind] * (0.85 + hash(`${n.id}:r`) * 0.3);
    return {
      id: n.id,
      kind: n.kind,
      r: nodeRadius(n.kind, n.weight),
      x: old?.x ?? (ring === 0 ? 0 : Math.cos(angle) * ring),
      y: old?.y ?? (ring === 0 ? 0 : Math.sin(angle) * ring),
      vx: 0,
      vy: 0,
      pinned: old?.pinned ?? n.kind === 'tenant',
    };
  });
  const byId = new Map(laid.map((n) => [n.id, n]));
  const links = edges.flatMap((e): LayoutLink[] => {
    const source = byId.get(e.source);
    const target = byId.get(e.target);
    return source && target ? [{ source, target, kind: e.kind }] : [];
  });
  return { nodes: laid, links, byId };
}

/** Advances the simulation once; returns the remaining kinetic energy. */
export function step(layout: Layout, alpha: number): number {
  const { nodes, links } = layout;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i]!;
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j]!;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d2 = dx * dx + dy * dy;
      if (d2 < 0.01) {
        dx = hash(a.id + b.id) - 0.5;
        dy = hash(b.id + a.id) - 0.5;
        d2 = dx * dx + dy * dy;
      }
      const d = Math.sqrt(d2);
      const min = a.r + b.r + 10;
      // Repulsion falls off with distance; overlap is resolved hard by the collision term.
      let force = (2600 * alpha) / Math.max(d2, 400);
      if (d < min) force += ((min - d) / d) * 0.5;
      const fx = (dx / d) * force * (d < min ? d : 1);
      const fy = (dy / d) * force * (d < min ? d : 1);
      a.vx -= fx;
      a.vy -= fy;
      b.vx += fx;
      b.vy += fy;
    }
  }
  for (const link of links) {
    const { source: a, target: b } = link;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const k = ((d - LENGTH[link.kind]) / d) * STRENGTH[link.kind] * alpha;
    a.vx += dx * k;
    a.vy += dy * k;
    b.vx -= dx * k;
    b.vy -= dy * k;
  }
  let energy = 0;
  for (const n of nodes) {
    if (n.pinned) {
      n.vx = 0;
      n.vy = 0;
      continue;
    }
    n.vx = (n.vx - n.x * 0.004 * alpha) * 0.82;
    n.vy = (n.vy - n.y * 0.004 * alpha) * 0.82;
    n.x += n.vx;
    n.y += n.vy;
    energy += n.vx * n.vx + n.vy * n.vy;
  }
  return energy;
}

/** Runs the simulation without animation (reduced motion, tests). */
export function settle(layout: Layout, iterations = 300): void {
  let alpha = 1;
  for (let i = 0; i < iterations; i++) {
    step(layout, alpha);
    alpha = Math.max(0.02, alpha * 0.985);
  }
}

export interface View {
  readonly k: number;
  readonly x: number;
  readonly y: number;
}
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3;
export const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

export function fit(
  nodes: readonly LayoutNode[],
  width: number,
  height: number,
  padding = 48,
): View {
  if (nodes.length === 0 || width <= 0 || height <= 0) return { k: 1, x: width / 2, y: height / 2 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x - n.r);
    minY = Math.min(minY, n.y - n.r);
    maxX = Math.max(maxX, n.x + n.r);
    maxY = Math.max(maxY, n.y + n.r + 18);
  }
  const k = clampZoom(
    Math.min(
      (width - padding * 2) / Math.max(1, maxX - minX),
      (height - padding * 2) / Math.max(1, maxY - minY),
      1.4,
    ),
  );
  return { k, x: width / 2 - ((minX + maxX) / 2) * k, y: height / 2 - ((minY + maxY) / 2) * k };
}

/** Zoom around a screen point, keeping that point fixed. */
export function zoomAt(view: View, factor: number, px: number, py: number): View {
  const k = clampZoom(view.k * factor);
  return { k, x: px - ((px - view.x) * k) / view.k, y: py - ((py - view.y) * k) / view.k };
}

export function neighbours(edges: readonly InsightEdge[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    let set = map.get(a);
    if (!set) map.set(a, (set = new Set()));
    set.add(b);
  };
  for (const e of edges) {
    add(e.source, e.target);
    add(e.target, e.source);
  }
  return map;
}

/** Accent-insensitive search ("dat lich" finds "Đặt lịch"). */
export const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('đ', 'd')
    .replaceAll('Đ', 'D')
    .toLowerCase()
    .trim();
