import { Controller, Get } from '@nestjs/common';
import {
  INDUSTRY_CATALOG,
  MODULE_CATALOG,
  isEntitled,
  resolveIndustryModules,
  type InsightEdge,
  type InsightGraphView,
  type InsightMetric,
  type InsightMetricKey,
  type InsightNode,
  type InsightStatus,
  type ModuleKey,
  type PermissionKey,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { loadModuleState } from '../app-config/module-state.js';

interface BranchRow {
  id: string;
  name: string;
  timezone: string;
  isActive: boolean;
  day: string;
  receiptsTodayVnd: string | number;
  paidOrdersToday: number;
  openTables: number;
  appointmentsToday: number;
  checkedInToday: number;
  noShowToday: number;
  pendingCashbook: number;
  queuedMessages: number;
  failedMessages: number;
  activeMemberships: number;
  activePackages: number;
  overdueRecalls: number;
  openQuotes: number;
  acceptedQuotes: number;
  outstandingInstallmentsVnd: string | number;
  staff: number;
  activeDevices: number;
}

/** Metric → permission that already shows the same number elsewhere. */
const METRIC_PERMISSION: Readonly<Record<InsightMetricKey, PermissionKey>> = {
  receiptsTodayVnd: 'dashboard.view',
  paidOrdersToday: 'dashboard.view',
  openTables: 'table.view',
  appointmentsToday: 'appointment.view',
  checkedInToday: 'appointment.view',
  noShowToday: 'appointment.view',
  pendingCashbook: 'cashbook.view',
  queuedMessages: 'message.view',
  failedMessages: 'message.view',
  activeMemberships: 'membership.view',
  activePackages: 'treatment_package.view',
  overdueRecalls: 'recall.manage',
  openQuotes: 'quote.view',
  acceptedQuotes: 'quote.view',
  outstandingInstallmentsVnd: 'installment.view',
  staff: 'staff.manage',
  activeDevices: 'device.manage',
  customers: 'customer.view',
  transfersToReview: 'payment.confirm_manual_transfer',
  users: 'role.manage',
  permissions: 'role.manage',
};

/** Which module node summarises a metric (orders/tables metrics also need those modules). */
const METRIC_MODULE: Partial<Record<InsightMetricKey, ModuleKey>> = {
  paidOrdersToday: 'orders',
  openTables: 'tables',
  appointmentsToday: 'appointments',
  checkedInToday: 'appointments',
  noShowToday: 'appointments',
  pendingCashbook: 'cashbook',
  queuedMessages: 'reminders',
  failedMessages: 'reminders',
  activeMemberships: 'memberships',
  activePackages: 'treatment_packages',
  overdueRecalls: 'recall',
  openQuotes: 'quotes',
  acceptedQuotes: 'quotes',
  outstandingInstallmentsVnd: 'installment_billing',
  customers: 'customers',
  transfersToReview: 'vietqr',
};

const ATTENTION: Partial<Record<InsightMetricKey, 'attention' | 'critical'>> = {
  pendingCashbook: 'attention',
  failedMessages: 'critical',
  overdueRecalls: 'attention',
  noShowToday: 'attention',
  transfersToReview: 'attention',
};

const BRANCH_METRICS: readonly InsightMetricKey[] = [
  'receiptsTodayVnd',
  'paidOrdersToday',
  'openTables',
  'appointmentsToday',
  'checkedInToday',
  'noShowToday',
  'pendingCashbook',
  'queuedMessages',
  'failedMessages',
  'activeMemberships',
  'activePackages',
  'overdueRecalls',
  'openQuotes',
  'acceptedQuotes',
  'outstandingInstallmentsVnd',
  'staff',
  'activeDevices',
];

const VND: ReadonlySet<InsightMetricKey> = new Set([
  'receiptsTodayVnd',
  'outstandingInstallmentsVnd',
]);

function safe(value: string | number): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new Error('Insight metric exceeds safe integer range');
  return n;
}

const weightOf = (activity: number, base: number) =>
  Math.min(10, Math.max(1, Math.round(base + Math.log2(1 + Math.max(0, activity)))));

const worst = (a: InsightStatus, b: InsightStatus): InsightStatus =>
  a === 'critical' || b === 'critical'
    ? 'critical'
    : a === 'attention' || b === 'attention'
      ? 'attention'
      : a;

@Controller('v1/insights/graph')
export class InsightsController {
  constructor(private readonly db: Database) {}

  @Get()
  @RequirePermissions('insight.view')
  graph(@CurrentPrincipal() principal: Principal): Promise<InsightGraphView> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const can = (key: InsightMetricKey) => principal.permissions.has(METRIC_PERMISSION[key]);
      const state = await loadModuleState(trx, principal.plan);
      const enabled = state.enabled;
      const shows = (key: InsightMetricKey) => {
        const module = METRIC_MODULE[key];
        return can(key) && (!module || enabled.has(module));
      };
      const metric = (key: InsightMetricKey, value: number): InsightMetric => {
        const tone = value > 0 ? ATTENTION[key] : undefined;
        return { key, value, unit: VND.has(key) ? 'vnd' : 'count', ...(tone ? { tone } : {}) };
      };
      const tenant = await trx
        .selectFrom('tenants')
        .select(['name', 'industry_key', 'config_version'])
        .where('id', '=', principal.tenantId)
        .executeTakeFirstOrThrow();
      const industryKey = tenant.industry_key;
      const branchIds = [...principal.branchIds];

      // One statement: every branch figure comes from the same snapshot.
      const { rows } = await sql<BranchRow>`
        SELECT b.id, b.name, b.timezone, b.is_active AS "isActive", to_char(d.day, 'YYYY-MM-DD') AS day,
          COALESCE((SELECT sum(p.amount_vnd) FROM payments p WHERE p.branch_id = b.id
            AND p.created_at >= d.start AND p.created_at < d.stop), 0)::bigint AS "receiptsTodayVnd",
          (SELECT count(*) FROM orders o WHERE o.branch_id = b.id AND o.status = 'paid'
            AND o.closed_at >= d.start AND o.closed_at < d.stop)::int AS "paidOrdersToday",
          (SELECT count(*) FROM dining_tables t WHERE t.branch_id = b.id
            AND t.status IN ('occupied', 'awaiting_payment'))::int AS "openTables",
          (SELECT count(*) FROM appointments a WHERE a.branch_id = b.id AND a.status <> 'cancelled'
            AND a.starts_at >= d.start AND a.starts_at < d.stop)::int AS "appointmentsToday",
          (SELECT count(*) FROM appointments a WHERE a.branch_id = b.id AND a.status IN ('checked_in', 'completed')
            AND a.starts_at >= d.start AND a.starts_at < d.stop)::int AS "checkedInToday",
          (SELECT count(*) FROM appointments a WHERE a.branch_id = b.id AND a.status = 'no_show'
            AND a.starts_at >= d.start AND a.starts_at < d.stop)::int AS "noShowToday",
          (SELECT count(*) FROM cashbook_entries e WHERE e.branch_id = b.id AND e.status = 'pending')::int AS "pendingCashbook",
          (SELECT count(*) FROM message_outbox m WHERE m.branch_id = b.id
            AND m.status IN ('queued', 'sending'))::int AS "queuedMessages",
          (SELECT count(*) FROM message_outbox m WHERE m.branch_id = b.id AND m.status = 'failed')::int AS "failedMessages",
          (SELECT count(*) FROM memberships ms WHERE ms.branch_id = b.id AND d.day BETWEEN ms.starts_on AND ms.ends_on
            AND (ms.remaining IS NULL OR ms.remaining > 0))::int AS "activeMemberships",
          (SELECT count(*) FROM treatment_packages tp WHERE tp.branch_id = b.id AND tp.sessions_remaining > 0
            AND (tp.expires_on IS NULL OR tp.expires_on >= d.day))::int AS "activePackages",
          (SELECT count(*) FROM clinical_recalls r WHERE r.branch_id = b.id AND r.appointment_id IS NULL
            AND r.due_on < d.day)::int AS "overdueRecalls",
          (SELECT count(*) FROM quotes q WHERE q.branch_id = b.id AND q.accepted_version IS NULL
            AND q.offered_version IS NOT NULL AND q.expires_at > now())::int AS "openQuotes",
          (SELECT count(*) FROM quotes q WHERE q.branch_id = b.id AND q.accepted_version IS NOT NULL)::int AS "acceptedQuotes",
          COALESCE((SELECT sum(i.amount_vnd) FROM installments i WHERE i.branch_id = b.id), 0)::bigint
            - COALESCE((SELECT sum(r.amount_vnd) FROM installment_receipts r WHERE r.branch_id = b.id), 0)::bigint
            AS "outstandingInstallmentsVnd",
          (SELECT count(*) FROM users u WHERE u.status = 'active' AND (u.all_branches OR EXISTS (
            SELECT 1 FROM user_branches ub WHERE ub.user_id = u.id AND ub.branch_id = b.id)))::int AS staff,
          (SELECT count(*) FROM devices dv WHERE dv.branch_id = b.id AND dv.status = 'active')::int AS "activeDevices"
        FROM branches b
        CROSS JOIN LATERAL (SELECT (now() AT TIME ZONE b.timezone)::date AS day) local
        CROSS JOIN LATERAL (SELECT local.day, local.day::timestamp AT TIME ZONE b.timezone AS start,
          (local.day + 1)::timestamp AT TIME ZONE b.timezone AS stop) d
        WHERE b.id = ANY(${branchIds}::uuid[])
        ORDER BY b.name, b.id
      `.execute(trx);
      const tenantCounts = (
        await sql<{ customers: number; transfersToReview: number }>`
          SELECT (SELECT count(*) FROM customers)::int AS customers,
            (SELECT count(*) FROM bank_transactions WHERE match_status = 'needs_review'
              AND direction = 'in')::int AS "transfersToReview"
        `.execute(trx)
      ).rows[0]!;

      const nodes: InsightNode[] = [];
      const edges: InsightEdge[] = [];
      const totals = new Map<InsightMetricKey, number>();
      const tenantId = 'tenant:self';

      for (const row of rows) {
        const metrics = BRANCH_METRICS.filter(shows).map((key) => {
          const value = safe(row[key as keyof BranchRow] as number | string);
          totals.set(key, (totals.get(key) ?? 0) + value);
          return metric(key, value);
        });
        const status: InsightStatus = !row.isActive
          ? 'off'
          : metrics.reduce<InsightStatus>((s, m) => (m.tone ? worst(s, m.tone) : s), 'ok');
        const activity = metrics
          .filter((m) => ['paidOrdersToday', 'appointmentsToday', 'openTables'].includes(m.key))
          .reduce((sum, m) => sum + m.value, 0);
        const id = `branch:${row.id}`;
        nodes.push({
          id,
          kind: 'branch',
          label: { text: row.name },
          status,
          weight: weightOf(activity, 4),
          icon: 'store',
          ...(principal.permissions.has('branch.manage') ? { route: '/branches' } : {}),
          metrics,
          facts: [
            { key: 'timezone', value: row.timezone },
            { key: 'localDay', value: row.day },
            { key: 'active', value: String(row.isActive) },
          ],
        });
        edges.push({ source: tenantId, target: id, kind: 'operates' });
      }
      for (const key of ['customers', 'transfersToReview'] as const)
        if (shows(key)) totals.set(key, safe(tenantCounts[key]));

      for (const module of MODULE_CATALOG) {
        const entitled = isEntitled(principal.plan, module.key);
        const on = enabled.has(module.key);
        const toggledOn =
          !module.canDisable || (state.toggles.get(module.key) ?? module.defaultEnabled);
        const metrics = on
          ? [...totals.entries()]
              .filter(([key]) => METRIC_MODULE[key] === module.key)
              .map(([key, value]) => metric(key, value))
          : [];
        let status: InsightStatus = !entitled ? 'locked' : on ? 'ok' : 'off';
        // Switched on but a dependency is off: the module silently does nothing.
        if (entitled && !on && toggledOn) status = 'attention';
        for (const m of metrics) if (m.tone) status = worst(status, m.tone);
        const nav = module.nav.find(
          (n) => n.surface === 'admin' && (!n.requires || principal.permissions.has(n.requires)),
        );
        const id = `module:${module.key}`;
        nodes.push({
          id,
          kind: 'module',
          label: { key: module.labelKey },
          status,
          weight: on ? (module.layer === 'vertical' ? 5 : 4) : 2,
          layer: module.layer,
          icon: module.icon,
          ...(on && nav ? { route: nav.route } : {}),
          metrics,
          facts: [
            { key: 'tier', value: module.tier },
            { key: 'layer', value: module.layer },
            { key: 'canDisable', value: String(module.canDisable) },
            ...(module.dependsOn.length
              ? [{ key: 'dependsOn', value: module.dependsOn.join(', ') }]
              : []),
            ...(status === 'attention' && !on ? [{ key: 'missingDependency', value: 'true' }] : []),
          ],
        });
        if (on) edges.push({ source: tenantId, target: id, kind: 'uses' });
        for (const dep of module.dependsOn)
          edges.push({ source: id, target: `module:${dep}`, kind: 'depends' });
      }

      for (const industry of INDUSTRY_CATALOG) {
        const current = industry.key === industryKey;
        const id = `industry:${industry.key}`;
        const preset =
          industry.availability === 'available'
            ? [...resolveIndustryModules(industry.key, principal.plan)].filter(
                (key) => MODULE_CATALOG.find((m) => m.key === key)?.layer === 'vertical',
              )
            : [];
        nodes.push({
          id,
          kind: 'industry',
          label: { localized: industry.name },
          status: current ? 'ok' : 'off',
          weight: current ? 8 : 3,
          ...(current && principal.permissions.has('settings.manage')
            ? { route: '/settings/modules' }
            : {}),
          metrics: [],
          facts: [
            { key: 'availability', value: industry.availability },
            { key: 'current', value: String(current) },
            { key: 'presetModules', value: String(preset.length) },
          ],
        });
        for (const key of preset)
          edges.push({ source: id, target: `module:${key}`, kind: 'preset' });
        if (current) edges.push({ source: tenantId, target: id, kind: 'uses' });
      }

      if (principal.permissions.has('role.manage')) {
        const roles = (
          await sql<{
            id: string;
            key: string;
            name: string;
            isSystem: boolean;
            users: number;
            permissions: number;
          }>`
            SELECT r.id, r.key, r.name, r.is_system AS "isSystem",
              (SELECT count(*) FROM user_roles ur JOIN users u ON u.tenant_id = ur.tenant_id AND u.id = ur.user_id
                WHERE ur.role_id = r.id AND u.status = 'active')::int AS users,
              (SELECT count(*) FROM role_permissions rp WHERE rp.role_id = r.id)::int AS permissions
            FROM roles r ORDER BY r.is_system DESC, r.name
          `.execute(trx)
        ).rows;
        for (const role of roles) {
          const id = `role:${role.id}`;
          nodes.push({
            id,
            kind: 'role',
            label: { text: role.name },
            status: role.users > 0 ? 'ok' : 'off',
            weight: weightOf(role.users, 2),
            icon: 'shield',
            route: '/roles',
            metrics: [metric('users', role.users), metric('permissions', role.permissions)],
            facts: [{ key: 'system', value: String(role.isSystem) }],
          });
          edges.push({ source: tenantId, target: id, kind: 'staffs' });
        }
      }

      const tenantMetrics = (['customers', 'transfersToReview'] as const)
        .filter((key) => totals.has(key))
        .map((key) => metric(key, totals.get(key)!));
      const branchStatuses = nodes.filter((n) => n.kind === 'branch').map((n) => n.status);
      nodes.unshift({
        id: tenantId,
        kind: 'tenant',
        label: { text: tenant.name },
        status: [
          ...branchStatuses,
          ...tenantMetrics.flatMap((m) => (m.tone ? [m.tone] : [])),
        ].reduce<InsightStatus>(
          (s, b) => (b === 'off' || b === 'locked' || b === 'ok' ? s : worst(s, b)),
          'ok',
        ),
        weight: 10,
        icon: 'store',
        metrics: tenantMetrics,
        facts: [
          { key: 'plan', value: principal.plan },
          { key: 'industry', value: industryKey },
          { key: 'branches', value: String(rows.length) },
          { key: 'modulesOn', value: String(enabled.size) },
        ],
      });
      return {
        generatedAt: new Date().toISOString(),
        tenant: {
          name: tenant.name,
          plan: principal.plan,
          industryKey,
          configVersion: String(tenant.config_version),
        },
        nodes,
        edges,
      };
    });
  }
}
