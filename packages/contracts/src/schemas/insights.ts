import type { IndustryKey } from '../industries/catalog.js';
import type { ModuleLayer } from '../modules/catalog.js';
import type { Locale, Plan } from '../surfaces.js';

/**
 * Tenant insight graph (admin `/insights`). Read-only snapshot of configuration and
 * operational status; design: docs/vn/INSIGHTS_GRAPH.md. Every metric is included only
 * when its module is enabled AND the viewer already holds the permission that shows the
 * same number elsewhere, so the graph never widens access.
 */
export const INSIGHT_NODE_KINDS = ['tenant', 'industry', 'module', 'branch', 'role'] as const;
export type InsightNodeKind = (typeof INSIGHT_NODE_KINDS)[number];

/** `off` = disabled/inactive/not selected; `locked` = outside the plan. */
export const INSIGHT_STATUSES = ['ok', 'attention', 'critical', 'off', 'locked'] as const;
export type InsightStatus = (typeof INSIGHT_STATUSES)[number];

export const INSIGHT_EDGE_KINDS = ['uses', 'depends', 'preset', 'operates', 'staffs'] as const;
export type InsightEdgeKind = (typeof INSIGHT_EDGE_KINDS)[number];

export type InsightMetricKey =
  | 'receiptsTodayVnd'
  | 'paidOrdersToday'
  | 'openTables'
  | 'appointmentsToday'
  | 'checkedInToday'
  | 'noShowToday'
  | 'pendingCashbook'
  | 'queuedMessages'
  | 'failedMessages'
  | 'activeMemberships'
  | 'activePackages'
  | 'overdueRecalls'
  | 'openQuotes'
  | 'acceptedQuotes'
  | 'outstandingInstallmentsVnd'
  | 'staff'
  | 'activeDevices'
  | 'customers'
  | 'transfersToReview'
  | 'users'
  | 'permissions';

export interface InsightMetric {
  readonly key: InsightMetricKey;
  readonly value: number;
  readonly unit: 'count' | 'vnd';
  /** Present when the value itself needs attention. */
  readonly tone?: 'attention' | 'critical';
}

/** Label: an i18n key, user-entered text, or a per-locale catalog name. */
export type InsightLabel =
  | { readonly key: string }
  | { readonly text: string }
  | { readonly localized: Readonly<Record<Locale, string>> };

export interface InsightNode {
  /** Stable within a tenant: `<kind>:<key or id>`. */
  readonly id: string;
  readonly kind: InsightNodeKind;
  readonly label: InsightLabel;
  readonly status: InsightStatus;
  /** 1–10 relative size (activity or importance). */
  readonly weight: number;
  readonly layer?: ModuleLayer;
  readonly icon?: string;
  /** Admin route to open from the detail panel, when the viewer can use it. */
  readonly route?: string;
  readonly metrics: readonly InsightMetric[];
  /** Short machine facts rendered by the client, e.g. `{ key: 'timezone', value: 'Asia/Ho_Chi_Minh' }`. */
  readonly facts: readonly { readonly key: string; readonly value: string }[];
}

export interface InsightEdge {
  readonly source: string;
  readonly target: string;
  readonly kind: InsightEdgeKind;
}

export interface InsightGraphView {
  readonly generatedAt: string;
  readonly tenant: {
    readonly name: string;
    readonly plan: Plan;
    readonly industryKey: IndustryKey;
    readonly configVersion: string;
  };
  readonly nodes: readonly InsightNode[];
  readonly edges: readonly InsightEdge[];
}
