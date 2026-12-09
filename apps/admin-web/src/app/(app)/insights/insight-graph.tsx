'use client';

import {
  getIndustry,
  type IconName,
  type IndustryKey,
  type InsightEdge,
  type InsightEdgeKind,
  type InsightGraphView,
  type InsightMetric,
  type InsightNode,
  type InsightNodeKind,
  type InsightStatus,
  type ModuleLayer,
} from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  Activity,
  Building2,
  CircleCheck,
  ExternalLink,
  Layers,
  Lock,
  type LucideIcon,
  type LucideProps,
  OctagonAlert,
  Pause,
  Play,
  PowerOff,
  Puzzle,
  RefreshCw,
  Scan,
  Search,
  ShieldCheck,
  Store,
  TriangleAlert,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
  createElement,
  useCallback,
  useMemo,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { ICONS } from '@/components/icons';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Card, Input, Switch, buttonClasses, cx, type Tone } from '@/components/ui';
import {
  createLayout,
  fit,
  fold,
  neighbours,
  nodeRadius,
  settle,
  step,
  zoomAt,
  type Layout,
  type View,
} from '@/lib/insight-graph';

/** Colour per object; status is always also shown by icon + text (see docs/vn/INSIGHTS_GRAPH.md). */
const KIND_COLOR: Readonly<Record<Exclude<InsightNodeKind, 'module'>, string>> = {
  tenant: '#14B8A6',
  industry: '#8B5CF6',
  branch: '#10B981',
  role: '#EC4899',
};
const LAYER_COLOR: Readonly<Record<ModuleLayer, string>> = {
  core: '#3B82F6',
  shared: '#06B6D4',
  vertical: '#F97316',
};
const EDGE_COLOR: Readonly<Record<InsightEdgeKind, string>> = {
  uses: 'var(--fnb-line-strong)',
  depends: '#3B82F6',
  preset: '#8B5CF6',
  operates: '#10B981',
  staffs: '#EC4899',
};
const KIND_ICON: Readonly<Record<Exclude<InsightNodeKind, 'module'>, LucideIcon>> = {
  tenant: Building2,
  industry: Layers,
  branch: Store,
  role: ShieldCheck,
};
const STATUS: Readonly<Record<InsightStatus, { icon: LucideIcon; tone: Tone; stroke: string }>> = {
  ok: { icon: CircleCheck, tone: 'success', stroke: 'var(--fnb-surface)' },
  attention: { icon: TriangleAlert, tone: 'warning', stroke: 'var(--fnb-warning)' },
  critical: { icon: OctagonAlert, tone: 'danger', stroke: 'var(--fnb-danger)' },
  off: { icon: PowerOff, tone: 'neutral', stroke: 'var(--fnb-line-strong)' },
  locked: { icon: Lock, tone: 'reserved', stroke: 'var(--fnb-reserved)' },
};
const KINDS: readonly InsightNodeKind[] = ['tenant', 'industry', 'branch', 'module', 'role'];
const REFRESH_MS = 60_000;

const colorOf = (n: InsightNode) =>
  n.kind === 'module' ? LAYER_COLOR[n.layer ?? 'core'] : KIND_COLOR[n.kind];
const iconOf = (n: InsightNode): LucideIcon =>
  n.kind === 'module' ? (ICONS[n.icon as IconName] ?? Puzzle) : KIND_ICON[n.kind];
const inactive = (s: InsightStatus) => s === 'off' || s === 'locked';
const edgeKey = (e: { kind: string }, source: string, target: string) =>
  `${source}>${target}:${e.kind}`;

const MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const subscribeMotion = (onChange: () => void) => {
  const query = window.matchMedia(MOTION_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};
const useReducedMotion = () =>
  useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(MOTION_QUERY).matches,
    () => false,
  );

/** Lucide glyph of a node, rendered without creating components during render. */
const glyph = (node: InsightNode, props: LucideProps) => createElement(iconOf(node), props);

export function InsightGraph({ view }: { view: InsightGraphView }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const reduced = useReducedMotion();
  const [selected, setSelected] = useState<string | null>('tenant:self');
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [hiddenKinds, setHiddenKinds] = useState<ReadonlySet<InsightNodeKind>>(() => new Set());
  const [showInactive, setShowInactive] = useState(true);
  const [paused, setPaused] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  const label = useCallback(
    (n: InsightNode) =>
      'key' in n.label
        ? t(n.label.key)
        : 'text' in n.label
          ? n.label.text
          : n.label.localized[locale],
    [t, locale],
  );

  const visibleNodes = useMemo(
    () =>
      view.nodes.filter(
        (n) =>
          n.kind === 'tenant' ||
          (!hiddenKinds.has(n.kind) && (showInactive || !inactive(n.status))),
      ),
    [view.nodes, hiddenKinds, showInactive],
  );
  const visibleEdges = useMemo(() => {
    const ids = new Set(visibleNodes.map((n) => n.id));
    return view.edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  }, [view.edges, visibleNodes]);
  const byId = useMemo(() => new Map(view.nodes.map((n) => [n.id, n])), [view.nodes]);
  const adjacency = useMemo(() => neighbours(visibleEdges), [visibleEdges]);
  const matches = useMemo(() => {
    const q = fold(query);
    if (!q) return null;
    return new Set(visibleNodes.filter((n) => fold(label(n)).includes(q)).map((n) => n.id));
  }, [query, visibleNodes, label]);
  const focus = hovered ?? selected;
  const active = useMemo(() => {
    if (!focus || !byId.has(focus)) return null;
    return new Set([focus, ...(adjacency.get(focus) ?? [])]);
  }, [focus, adjacency, byId]);

  // Imperative rendering of positions keeps 60 fps without React re-renders per frame.
  const svgRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<SVGGElement>(null);
  const viewRef = useRef<View>({ k: 1, x: 0, y: 0 });
  const sizeRef = useRef({ width: 0, height: 0 });
  const layoutRef = useRef<Layout | null>(null);
  const nodeElsRef = useRef(new Map<string, SVGGElement>());
  const edgeElsRef = useRef(new Map<string, SVGLineElement>());
  const alphaRef = useRef(1);
  const frameRef = useRef(0);
  const tweenRef = useRef(0);
  const pausedRef = useRef(paused);
  const reducedRef = useRef(reduced);
  const fittedRef = useRef(false);
  /** Auto-fit follows resizes and the settling layout until the user pans, zooms or drags. */
  const userMovedRef = useRef(false);
  const dragRef = useRef<{
    id: string | null;
    pointer: number;
    startX: number;
    startY: number;
    origin: View;
    moved: boolean;
  } | null>(null);

  const applyView = (next: View) => {
    viewRef.current = next;
    viewportRef.current?.setAttribute(
      'transform',
      `translate(${next.x.toFixed(2)} ${next.y.toFixed(2)}) scale(${next.k.toFixed(4)})`,
    );
    svgRef.current?.setAttribute(
      'data-zoom',
      next.k < 0.65 ? 'far' : next.k > 1.3 ? 'close' : 'near',
    );
  };
  const paint = () => {
    const layout = layoutRef.current;
    if (!layout) return;
    for (const n of layout.nodes)
      nodeElsRef.current
        .get(n.id)
        ?.setAttribute('transform', `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`);
    for (const l of layout.links) {
      const el = edgeElsRef.current.get(edgeKey(l, l.source.id, l.target.id));
      if (!el) continue;
      el.setAttribute('x1', l.source.x.toFixed(1));
      el.setAttribute('y1', l.source.y.toFixed(1));
      el.setAttribute('x2', l.target.x.toFixed(1));
      el.setAttribute('y2', l.target.y.toFixed(1));
    }
  };
  const kick = (alpha: number) => {
    const layout = layoutRef.current;
    if (!layout) return;
    if (reducedRef.current || pausedRef.current) {
      paint();
      return;
    }
    alphaRef.current = Math.max(alphaRef.current, alpha);
    cancelAnimationFrame(frameRef.current);
    const tick = () => {
      if (pausedRef.current) return;
      step(layout, alphaRef.current);
      alphaRef.current *= 0.975;
      paint();
      if (alphaRef.current > 0.008) frameRef.current = requestAnimationFrame(tick);
      else if (!userMovedRef.current) fitAll();
    };
    frameRef.current = requestAnimationFrame(tick);
  };
  const animateView = (target: View) => {
    cancelAnimationFrame(tweenRef.current);
    if (reducedRef.current) {
      applyView(target);
      return;
    }
    const from = viewRef.current;
    let start: number | undefined;
    const frame = (now: number) => {
      start ??= now;
      const p = Math.min(1, (now - start) / 380);
      const e = 1 - (1 - p) ** 3;
      applyView({
        k: from.k + (target.k - from.k) * e,
        x: from.x + (target.x - from.x) * e,
        y: from.y + (target.y - from.y) * e,
      });
      if (p < 1) tweenRef.current = requestAnimationFrame(frame);
    };
    tweenRef.current = requestAnimationFrame(frame);
  };
  const fitAll = () => {
    userMovedRef.current = false;
    const layout = layoutRef.current;
    if (layout) animateView(fit(layout.nodes, sizeRef.current.width, sizeRef.current.height));
  };
  const centerOn = (id: string) => {
    const n = layoutRef.current?.byId.get(id);
    if (!n) return;
    const k = Math.max(viewRef.current.k, 1);
    animateView({
      k,
      x: sizeRef.current.width / 2 - n.x * k,
      y: sizeRef.current.height / 2 - n.y * k,
    });
  };
  const select = (id: string | null, center = false) => {
    setSelected(id);
    if (id && center) {
      userMovedRef.current = true;
      centerOn(id);
    }
  };

  useEffect(() => {
    pausedRef.current = paused;
    reducedRef.current = reduced;
    if (!paused) kick(0.2);
    // eslint-disable-next-line react-hooks/exhaustive-deps, @eslint-react/exhaustive-deps -- imperative helpers are stable in effect
  }, [paused, reduced]);

  // Rebuild the simulation when the visible graph changes, keeping known positions.
  useLayoutEffect(() => {
    const first = !layoutRef.current;
    const layout = createLayout(visibleNodes, visibleEdges, layoutRef.current ?? undefined);
    layoutRef.current = layout;
    settle(layout, reducedRef.current ? 320 : first ? 80 : 0);
    paint();
    if (!fittedRef.current && sizeRef.current.width > 0) {
      fittedRef.current = true;
      applyView(fit(layout.nodes, sizeRef.current.width, sizeRef.current.height));
    }
    kick(first ? 0.5 : 0.35);
    // eslint-disable-next-line react-hooks/exhaustive-deps, @eslint-react/exhaustive-deps -- imperative helpers are stable in effect
  }, [visibleNodes, visibleEdges]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      sizeRef.current = { width: entry.contentRect.width, height: entry.contentRect.height };
      if ((!fittedRef.current || !userMovedRef.current) && layoutRef.current) {
        fittedRef.current = true;
        applyView(fit(layoutRef.current.nodes, sizeRef.current.width, sizeRef.current.height));
      }
    });
    observer.observe(svg);
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      userMovedRef.current = true;
      const rect = svg.getBoundingClientRect();
      cancelAnimationFrame(tweenRef.current);
      applyView(
        zoomAt(
          viewRef.current,
          Math.exp(-event.deltaY * 0.0015),
          event.clientX - rect.left,
          event.clientY - rect.top,
        ),
      );
    };
    svg.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener('wheel', wheel);
      cancelAnimationFrame(frameRef.current);
      cancelAnimationFrame(tweenRef.current);
    };
  }, []);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) startRefresh(() => router.refresh());
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [paused, router]);

  const pointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const id = (event.target as Element).closest('[data-node]')?.getAttribute('data-node') ?? null;
    event.currentTarget.setPointerCapture(event.pointerId);
    cancelAnimationFrame(tweenRef.current);
    dragRef.current = {
      id,
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: viewRef.current,
      moved: false,
    };
  };
  const pointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    userMovedRef.current = true;
    if (!drag.id) {
      applyView({ ...drag.origin, x: drag.origin.x + dx, y: drag.origin.y + dy });
      return;
    }
    const n = layoutRef.current?.byId.get(drag.id);
    if (!n) return;
    const rect = event.currentTarget.getBoundingClientRect();
    n.x = (event.clientX - rect.left - viewRef.current.x) / viewRef.current.k;
    n.y = (event.clientY - rect.top - viewRef.current.y) / viewRef.current.k;
    n.pinned = true;
    kick(0.25);
    paint();
  };
  const pointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.pointer !== event.pointerId || drag.moved) return;
    select(drag.id);
  };
  const keyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const { width, height } = sizeRef.current;
    if (event.key !== '0') userMovedRef.current = true;
    if (event.key === '+' || event.key === '=')
      animateView(zoomAt(viewRef.current, 1.3, width / 2, height / 2));
    else if (event.key === '-')
      animateView(zoomAt(viewRef.current, 1 / 1.3, width / 2, height / 2));
    else if (event.key === '0') fitAll();
    else if (event.key === 'Escape') select(null);
    else return;
    event.preventDefault();
  };
  const unpin = (id: string) => {
    const n = layoutRef.current?.byId.get(id);
    if (n && n.kind !== 'tenant') {
      n.pinned = false;
      kick(0.4);
    }
  };

  const counts = useMemo(() => {
    const kinds = new Map<InsightNodeKind, number>();
    for (const n of view.nodes) kinds.set(n.kind, (kinds.get(n.kind) ?? 0) + 1);
    return kinds;
  }, [view.nodes]);
  const issues = view.nodes.filter((n) => n.status === 'attention' || n.status === 'critical');
  const modules = view.nodes.filter((n) => n.kind === 'module');
  const selectedNode = selected ? byId.get(selected) : undefined;
  const generated = new Date(view.generatedAt);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          icon={Store}
          color={KIND_COLOR.branch}
          label={t('insights.summary.branches')}
          value={String(counts.get('branch') ?? 0)}
        />
        <Stat
          icon={Puzzle}
          color={LAYER_COLOR.vertical}
          label={t('insights.summary.modules')}
          value={`${modules.filter((n) => !inactive(n.status)).length}/${modules.length}`}
        />
        <Stat
          icon={TriangleAlert}
          color="var(--fnb-warning)"
          label={t('insights.summary.issues')}
          value={String(issues.length)}
        />
        <Stat
          icon={Activity}
          color={KIND_COLOR.tenant}
          label={t('insights.summary.updated')}
          value={generated.toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-US')}
          live={!paused}
        />
      </div>

      {issues.length ? (
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label={t('insights.summary.issues')}
        >
          {issues.map((n) => {
            const Status = STATUS[n.status].icon;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => select(n.id, true)}
                className={cx(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition hover:brightness-95',
                  n.status === 'critical'
                    ? 'bg-danger-soft text-on-danger-soft'
                    : 'bg-warning-soft text-on-warning-soft',
                )}
              >
                <Status className="size-3.5" aria-hidden="true" />
                {label(n)}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="relative min-w-0 overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
            <div className="relative min-w-0 grow basis-48 sm:max-w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
                aria-hidden="true"
              />
              <Input
                aria-label={t('insights.search')}
                placeholder={t('insights.search')}
                className="pl-9"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  const first = matches?.values().next().value;
                  if (e.key === 'Enter' && first) select(first, true);
                }}
              />
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('insights.filter')}>
              {KINDS.filter((k) => k !== 'tenant').map((kind) => {
                const on = !hiddenKinds.has(kind);
                const color = kind === 'module' ? LAYER_COLOR.vertical : KIND_COLOR[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setHiddenKinds((prev) => {
                        const next = new Set(prev);
                        if (on) next.add(kind);
                        else next.delete(kind);
                        return next;
                      })
                    }
                    className={cx(
                      'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition',
                      on
                        ? 'border-line bg-surface text-fg'
                        : 'border-dashed border-line text-fg-muted opacity-60',
                    )}
                  >
                    <span className="size-2.5 rounded-full" style={{ background: color }} />
                    {t(`insights.kinds.${kind}`)}
                    <span className="text-fg-muted">{counts.get(kind) ?? 0}</span>
                  </button>
                );
              })}
            </div>
            <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-fg-muted">
              <Switch
                checked={showInactive}
                onChange={setShowInactive}
                label={t('insights.showInactive')}
              />
              {t('insights.showInactive')}
            </label>
          </div>

          <div className="relative">
            <svg
              ref={svgRef}
              role="application"
              aria-label={t('insights.graphLabel')}
              aria-describedby="insight-help"
              tabIndex={0}
              data-paused={paused || undefined}
              className="block h-[62vh] min-h-[420px] w-full cursor-grab touch-none bg-canvas select-none active:cursor-grabbing lg:h-[calc(100vh-19rem)]"
              onPointerDown={pointerDown}
              onPointerMove={pointerMove}
              onPointerUp={pointerUp}
              onPointerCancel={() => (dragRef.current = null)}
              onKeyDown={keyDown}
            >
              <defs>
                <pattern id="insight-dots" width="24" height="24" patternUnits="userSpaceOnUse">
                  <circle cx="1" cy="1" r="1" fill="var(--fnb-line)" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#insight-dots)" />
              <g ref={viewportRef}>
                <g>
                  {visibleEdges.map((e: InsightEdge) => {
                    const key = edgeKey(e, e.source, e.target);
                    const lit = active
                      ? active.has(e.source) &&
                        active.has(e.target) &&
                        (e.source === focus || e.target === focus)
                      : false;
                    const dim =
                      (active && !lit) ||
                      (matches && !(matches.has(e.source) && matches.has(e.target)));
                    return (
                      <line
                        key={key}
                        ref={(el) => {
                          if (el) edgeElsRef.current.set(key, el);
                          else edgeElsRef.current.delete(key);
                        }}
                        stroke={EDGE_COLOR[e.kind]}
                        strokeOpacity={dim ? 0.06 : lit ? 0.95 : 0.32}
                        strokeWidth={lit ? 2.2 : 1.1}
                        strokeDasharray={e.kind === 'preset' ? '3 5' : undefined}
                        className={cx(
                          'transition-[stroke-opacity,stroke-width] duration-300',
                          lit && e.kind !== 'preset' && 'insight-flow',
                        )}
                      />
                    );
                  })}
                </g>
                <g>
                  {visibleNodes.map((n, index) => {
                    const r = nodeRadius(n.kind, n.weight);
                    const color = colorOf(n);
                    const off = inactive(n.status);
                    const dim = (active && !active.has(n.id)) || (matches && !matches.has(n.id));
                    const name = label(n);
                    const alert = n.status === 'attention' || n.status === 'critical';
                    const iconSize = Math.round(r * 0.95);
                    return (
                      <g
                        key={n.id}
                        data-node={n.id}
                        ref={(el) => {
                          if (el) nodeElsRef.current.set(n.id, el);
                          else nodeElsRef.current.delete(n.id);
                        }}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected === n.id}
                        aria-label={`${name} · ${t(`insights.kinds.${n.kind}`)} · ${t(`insights.status.${n.status}`)}`}
                        onPointerEnter={() => setHovered(n.id)}
                        onPointerLeave={() => setHovered(null)}
                        onFocus={() => setHovered(n.id)}
                        onBlur={() => setHovered(null)}
                        onDoubleClick={() => unpin(n.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            select(n.id, true);
                          }
                        }}
                        className={cx(
                          'cursor-pointer outline-none transition-opacity duration-300 focus-visible:[&_.insight-ring]:stroke-[var(--fnb-ring)]',
                          dim && 'opacity-15',
                        )}
                      >
                        <g
                          className={reduced ? undefined : 'insight-pop'}
                          style={{ animationDelay: `${Math.min(index * 16, 700)}ms` }}
                        >
                          {alert ? (
                            <circle
                              r={r}
                              fill="none"
                              stroke={STATUS[n.status].stroke}
                              strokeWidth={3}
                              className="insight-pulse"
                            />
                          ) : null}
                          <circle
                            r={r + 5}
                            fill="none"
                            strokeWidth={2.5}
                            stroke={selected === n.id ? 'var(--fnb-ring)' : 'transparent'}
                            className="insight-ring transition-[stroke] duration-300"
                          />
                          <circle
                            r={r}
                            fill={color}
                            fillOpacity={off ? 0.16 : 0.92}
                            stroke={off ? color : STATUS[n.status].stroke}
                            strokeWidth={alert ? 3 : 1.5}
                            strokeDasharray={off ? '4 3' : undefined}
                            className="transition-[fill-opacity,stroke] duration-500"
                          />
                          {glyph(n, {
                            x: -iconSize / 2,
                            y: -iconSize / 2,
                            width: iconSize,
                            height: iconSize,
                            color: off ? color : '#FFFFFF',
                            strokeWidth: 2,
                            'aria-hidden': true,
                          })}
                          {alert || n.status === 'locked' ? (
                            <g transform={`translate(${r * 0.72} ${-r * 0.72})`}>
                              <circle r={7} fill={STATUS[n.status].stroke} />
                              <text
                                textAnchor="middle"
                                dominantBaseline="central"
                                className="fill-white text-[9px] font-bold"
                              >
                                {n.status === 'locked' ? '∙' : '!'}
                              </text>
                            </g>
                          ) : null}
                          <text
                            y={r + 15}
                            textAnchor="middle"
                            paintOrder="stroke"
                            stroke="var(--fnb-canvas)"
                            strokeWidth={3}
                            className={cx(
                              'pointer-events-none fill-fg text-[11px] font-medium',
                              'transition-opacity',
                              n.kind === 'module' && 'insight-minor-label',
                              off && hovered !== n.id && selected !== n.id && 'insight-quiet-label',
                            )}
                          >
                            {name.length > 24 ? `${name.slice(0, 23)}…` : name}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </g>
              </g>
            </svg>

            <div className="absolute right-3 bottom-3 flex flex-col gap-1.5 rounded-lg border border-line bg-surface/90 p-1.5 shadow-sm backdrop-blur">
              <IconButton
                label={t('insights.zoomIn')}
                icon={ZoomIn}
                onClick={() => {
                  userMovedRef.current = true;
                  animateView(
                    zoomAt(
                      viewRef.current,
                      1.3,
                      sizeRef.current.width / 2,
                      sizeRef.current.height / 2,
                    ),
                  );
                }}
              />
              <IconButton
                label={t('insights.zoomOut')}
                icon={ZoomOut}
                onClick={() => {
                  userMovedRef.current = true;
                  animateView(
                    zoomAt(
                      viewRef.current,
                      1 / 1.3,
                      sizeRef.current.width / 2,
                      sizeRef.current.height / 2,
                    ),
                  );
                }}
              />
              <IconButton label={t('insights.fit')} icon={Scan} onClick={fitAll} />
              <IconButton
                label={t(paused ? 'insights.resume' : 'insights.pause')}
                icon={paused ? Play : Pause}
                onClick={() => setPaused(!paused)}
              />
              <IconButton
                label={t('insights.refresh')}
                icon={RefreshCw}
                spinning={refreshing}
                onClick={() => startRefresh(() => router.refresh())}
              />
            </div>
            <Legend t={t} />
          </div>
          <p id="insight-help" className="border-t border-line px-3 py-2 text-xs text-fg-muted">
            {t('insights.help')}
          </p>
        </section>

        <aside aria-live="polite" className="min-w-0 lg:sticky lg:top-4 lg:self-start">
          {selectedNode ? (
            <Details
              node={selectedNode}
              label={label}
              connections={[...(neighbours(view.edges).get(selectedNode.id) ?? [])]
                .map((id) => byId.get(id))
                .filter((n): n is InsightNode => !!n)}
              onSelect={(id) => select(id, true)}
              onClose={() => select(null)}
            />
          ) : (
            <Card>
              <p className="text-sm text-fg-muted">{t('insights.pickNode')}</p>
            </Card>
          )}
        </aside>
      </div>

      <details className="rounded-lg border border-line bg-surface p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          {t('insights.tableView')}
        </summary>
        <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {KINDS.map((kind) => (
            <section key={kind}>
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-fg-muted uppercase">
                {t(`insights.kinds.${kind}`)}
              </h3>
              <ul className="space-y-1">
                {view.nodes
                  .filter((n) => n.kind === kind)
                  .map((n) => {
                    const Status = STATUS[n.status].icon;
                    return (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => select(n.id, true)}
                          className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-surface-muted"
                        >
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ background: colorOf(n) }}
                          />
                          <span className="grow truncate">{label(n)}</span>
                          <Status className="size-4 shrink-0" aria-hidden="true" />
                          <span className="sr-only">{t(`insights.status.${n.status}`)}</span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
        </div>
      </details>
    </div>
  );
}

function Stat({
  icon: Icon,
  color,
  label,
  value,
  live,
}: {
  icon: LucideIcon;
  color: string;
  label: string;
  value: string;
  live?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3 shadow-sm">
      <span
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg"
        style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-fg-muted">{label}</p>
        <p className="flex items-center gap-2 text-lg font-bold tabular-nums">
          {value}
          {live ? (
            <span className="relative inline-flex size-2" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-success" />
            </span>
          ) : null}
        </p>
      </div>
    </div>
  );
}

function IconButton({
  label,
  icon: Icon,
  onClick,
  spinning,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  spinning?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="inline-flex size-9 items-center justify-center rounded-md text-fg-muted transition hover:bg-surface-muted hover:text-fg"
    >
      <Icon className={cx('size-4', spinning && 'animate-spin')} aria-hidden="true" />
    </button>
  );
}

function Legend({ t }: { t: (key: string) => string }) {
  const rows: [string, string][] = [
    [t('insights.kinds.tenant'), KIND_COLOR.tenant],
    [t('insights.kinds.industry'), KIND_COLOR.industry],
    [t('insights.kinds.branch'), KIND_COLOR.branch],
    [t('insights.kinds.role'), KIND_COLOR.role],
    [t('insights.layers.core'), LAYER_COLOR.core],
    [t('insights.layers.shared'), LAYER_COLOR.shared],
    [t('insights.layers.vertical'), LAYER_COLOR.vertical],
  ];
  return (
    <details className="absolute top-3 left-3 max-w-60 rounded-lg border border-line bg-surface/90 p-2 text-xs shadow-sm backdrop-blur">
      <summary className="cursor-pointer font-semibold">{t('insights.legend')}</summary>
      <ul className="mt-2 space-y-1">
        {rows.map(([name, color]) => (
          <li key={name} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: color }} />
            {name}
          </li>
        ))}
      </ul>
      <ul className="mt-2 space-y-1 border-t border-line pt-2">
        {(Object.keys(STATUS) as InsightStatus[]).map((status) => {
          const Icon = STATUS[status].icon;
          return (
            <li key={status} className="flex items-center gap-2">
              <Icon
                className="size-3.5"
                style={{ color: STATUS[status].stroke }}
                aria-hidden="true"
              />
              {t(`insights.status.${status}`)}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Details({
  node,
  label,
  connections,
  onSelect,
  onClose,
}: {
  node: InsightNode;
  label: (n: InsightNode) => string;
  connections: readonly InsightNode[];
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const color = colorOf(node);
  const status = STATUS[node.status];
  const StatusIcon = status.icon;
  const description =
    node.kind === 'module' && 'key' in node.label
      ? t(node.label.key.replace(/\.name$/, '.description'))
      : null;
  const formatMetric = (m: InsightMetric) =>
    m.unit === 'vnd'
      ? formatVnd(locale, m.value)
      : m.value.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');
  const factValue = (key: string, value: string) => {
    if (key === 'dependsOn')
      return value
        .split(', ')
        .map((k) => t(`modules.${k}.name`))
        .join(', ');
    if (key === 'industry') return getIndustry(value as IndustryKey).name[locale];
    if (key === 'tier' || key === 'plan') return t(`insights.plans.${value}`);
    if (['true', 'false'].includes(value) || ['layer', 'availability'].includes(key))
      return t(`insights.values.${value}`);
    return value;
  };
  return (
    <Card className="insight-panel space-y-4" key={node.id}>
      <div className="flex items-start gap-3">
        <span
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
          style={{ background: color }}
        >
          {glyph(node, { className: 'size-5', 'aria-hidden': true })}
        </span>
        <div className="min-w-0 grow">
          <h2 className="truncate text-lg font-bold">{label(node)}</h2>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge>{t(`insights.kinds.${node.kind}`)}</Badge>
            {node.layer ? <Badge tone="info">{t(`insights.layers.${node.layer}`)}</Badge> : null}
            <Badge tone={status.tone} icon={<StatusIcon className="size-3.5" aria-hidden="true" />}>
              {t(`insights.status.${node.status}`)}
            </Badge>
          </div>
        </div>
        <Button
          variant="ghost"
          className="min-h-9 px-2"
          aria-label={t('insights.close')}
          onClick={onClose}
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {description ? <p className="text-sm text-fg-muted">{description}</p> : null}
      {node.metrics.length ? (
        <dl className="grid grid-cols-2 gap-2">
          {node.metrics.map((m) => (
            <div
              key={m.key}
              className={cx(
                'rounded-md border p-2.5',
                m.tone === 'critical'
                  ? 'border-danger bg-danger-soft text-on-danger-soft'
                  : m.tone === 'attention'
                    ? 'border-warning bg-warning-soft text-on-warning-soft'
                    : 'border-line bg-surface-muted',
              )}
            >
              <dt className="flex items-center gap-1 text-xs opacity-80">
                {m.tone ? <TriangleAlert className="size-3" aria-hidden="true" /> : null}
                {t(`insights.metrics.${m.key}`)}
              </dt>
              <dd className="mt-0.5 text-base font-bold tabular-nums">{formatMetric(m)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-xs text-fg-muted">{t('insights.noMetrics')}</p>
      )}
      {node.facts.length ? (
        <dl className="space-y-1 text-sm">
          {node.facts.map((f) => (
            <div key={f.key} className="flex justify-between gap-3">
              <dt className="text-fg-muted">{t(`insights.facts.${f.key}`)}</dt>
              <dd className="text-right font-medium">{factValue(f.key, f.value)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {node.route ? (
        <Link href={node.route} className={buttonClasses('secondary', 'w-full')}>
          <ExternalLink className="size-4" aria-hidden="true" />
          {t('insights.open')}
        </Link>
      ) : null}
      {connections.length ? (
        <div>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-fg-muted uppercase">
            {t('insights.connections', { count: connections.length })}
          </h3>
          <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
            {connections.map((n) => {
              const StatusIcon = STATUS[n.status].icon;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(n.id)}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm transition hover:bg-surface-muted"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ background: colorOf(n) }}
                    />
                    <span className="grow truncate">{label(n)}</span>
                    <StatusIcon className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                    <span className="sr-only">{t(`insights.status.${n.status}`)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}
