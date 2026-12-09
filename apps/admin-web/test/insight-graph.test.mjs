import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createLayout, fit, fold, neighbours, settle, zoomAt } from '../src/lib/insight-graph.ts';

const nodes = [
  { id: 'tenant:self', kind: 'tenant', weight: 10 },
  ...Array.from({ length: 5 }, (_, i) => ({ id: `industry:${i}`, kind: 'industry', weight: 3 })),
  ...Array.from({ length: 3 }, (_, i) => ({ id: `branch:${i}`, kind: 'branch', weight: 6 })),
  ...Array.from({ length: 30 }, (_, i) => ({ id: `module:${i}`, kind: 'module', weight: 4 })),
];
const edges = [
  ...nodes.slice(1).map((n) => ({ source: 'tenant:self', target: n.id, kind: 'uses' })),
  { source: 'module:1', target: 'module:0', kind: 'depends' },
];

describe('insight graph layout', () => {
  it('is deterministic and keeps the tenant pinned at the centre', () => {
    const a = createLayout(nodes, edges);
    const b = createLayout(nodes, edges);
    assert.deepEqual(
      a.nodes.map((n) => [n.x, n.y]),
      b.nodes.map((n) => [n.x, n.y]),
    );
    settle(a);
    assert.deepEqual([a.byId.get('tenant:self').x, a.byId.get('tenant:self').y], [0, 0]);
  });

  it('settles without overlapping nodes and keeps previous positions on refresh', () => {
    const layout = createLayout(nodes, edges);
    settle(layout);
    for (let i = 0; i < layout.nodes.length; i++)
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 1, `${a.id} overlaps ${b.id}`);
      }
    const moved = layout.byId.get('module:3');
    const next = createLayout(nodes, edges, layout);
    assert.deepEqual(
      [next.byId.get('module:3').x, next.byId.get('module:3').y],
      [moved.x, moved.y],
    );
  });

  it('fits every node inside the viewport and zooms around the pointer', () => {
    const layout = createLayout(nodes, edges);
    settle(layout);
    const view = fit(layout.nodes, 800, 600);
    for (const n of layout.nodes) {
      const x = n.x * view.k + view.x;
      const y = n.y * view.k + view.y;
      assert.ok(Math.min(x, y) >= 0, n.id);
      assert.ok(x <= 800, n.id);
      assert.ok(y <= 600, n.id);
    }
    const zoomed = zoomAt({ k: 1, x: 0, y: 0 }, 2, 100, 50);
    assert.deepEqual(zoomed, { k: 2, x: -100, y: -50 });
    assert.equal(zoomAt({ k: 1, x: 0, y: 0 }, 100, 0, 0).k, 3);
  });

  it('indexes neighbours both ways and searches without accents', () => {
    const map = neighbours(edges);
    assert.ok(map.get('module:0').has('module:1'));
    assert.ok(map.get('module:1').has('module:0'));
    assert.equal(fold('  Đặt Lịch Hẹn '), 'dat lich hen');
  });
});
