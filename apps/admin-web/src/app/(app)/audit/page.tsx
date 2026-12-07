import {
  AUDIT_DOMAINS,
  auditQuerySchema,
  type AuditEntryView,
  type AuditPageView,
} from '@fnb/contracts';
import {
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  KeyRound,
  Landmark,
  LayoutGrid,
  type LucideIcon,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  Smartphone,
  Store,
  Table2,
  UserRound,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Notice } from '@/components/dialog';
import { Badge, Button, Card, Field, PageHeader, Select, buttonClasses } from '@/components/ui';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'Activity log' };

const DOMAIN_ICONS: Readonly<Record<string, LucideIcon>> = {
  auth: KeyRound,
  staff: Users,
  role: ShieldCheck,
  device: Smartphone,
  branch: Store,
  area: LayoutGrid,
  table: Table2,
  menu: UtensilsCrossed,
  order: Receipt,
  payment: Wallet,
  payout_account: Landmark,
  shift: Clock,
  report: ChartColumn,
  settings: Settings,
};

/** Facts are small and flat; anything nested is shown as short JSON. */
function describeValue(value: unknown): string {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
    return String(value);
  }
  const json = JSON.stringify(value);
  return json.length > 120 ? `${json.slice(0, 117)}…` : json;
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (!config.permissions.includes('audit.view')) notFound();
  const { t, locale, messages } = await getI18n();
  const raw = await searchParams;
  const pick = (key: string) => {
    const value = raw[key];
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const query = auditQuerySchema.safeParse({
    branchId: pick('branchId'),
    domain: pick('domain'),
    actorId: pick('actorId'),
    before: pick('before'),
  });

  let page: AuditPageView | null = null;
  if (query.success) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query.data)) if (value) params.set(key, value);
    try {
      page = await apiFetch<AuditPageView>(`/v1/audit?${params.toString()}`);
    } catch (err) {
      if (!(err instanceof ApiProblem) || err.status >= 500) throw err;
    }
  }
  const filters: Partial<Record<'branchId' | 'domain' | 'actorId' | 'before', string>> =
    query.success ? query.data : {};
  const linkWith = (changes: Partial<Record<keyof typeof filters, string | undefined>>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, ...changes }))
      if (value) params.set(key, value);
    const qs = params.toString();
    return qs ? `/audit?${qs}` : '/audit';
  };
  const time = new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-GB', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const label = (key: string, fallback: string) =>
    Object.hasOwn(messages, key) ? t(key) : fallback;
  const actorOf = (entry: AuditEntryView) =>
    entry.actorType === 'user'
      ? (entry.actorName ?? t('auditLog.actors.unknown'))
      : t(`auditLog.actors.${entry.actorType}`);
  const filtered = Boolean(filters.branchId ?? filters.domain ?? filters.actorId ?? filters.before);

  return (
    <>
      <PageHeader
        title={t('auditLog.title')}
        description={t('auditLog.description')}
        icon={<ScrollText className="size-6" aria-hidden="true" />}
      />
      <Card className="mb-5">
        <form className="flex flex-wrap items-end gap-3">
          <Field label={t('common.labels.branch')} htmlFor="audit-branch">
            <Select id="audit-branch" name="branchId" defaultValue={filters.branchId ?? ''}>
              <option value="">{t('common.labels.allBranches')}</option>
              {config.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('auditLog.domain')} htmlFor="audit-domain">
            <Select id="audit-domain" name="domain" defaultValue={filters.domain ?? ''}>
              <option value="">{t('auditLog.allDomains')}</option>
              {AUDIT_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {t(`auditLog.domains.${d}`)}
                </option>
              ))}
            </Select>
          </Field>
          {filters.actorId ? <input type="hidden" name="actorId" value={filters.actorId} /> : null}
          <Button type="submit">
            <Filter className="size-4" aria-hidden="true" />
            {t('auditLog.apply')}
          </Button>
          {filtered ? (
            <Link href="/audit" className={buttonClasses('ghost')}>
              <X className="size-4" aria-hidden="true" />
              {t('auditLog.reset')}
            </Link>
          ) : null}
        </form>
      </Card>

      {!page ? (
        <Notice tone="danger">{t('auditLog.loadFailed')}</Notice>
      ) : page.entries.length === 0 ? (
        <Card>
          <p className="text-fg-muted">{t('auditLog.empty')}</p>
        </Card>
      ) : (
        <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
          {page.entries.map((entry) => {
            const domain = entry.action.split('.')[0] ?? '';
            const DomainIcon = DOMAIN_ICONS[domain] ?? ScrollText;
            const facts = Object.entries(entry.data);
            return (
              <li key={entry.id} className="flex gap-3 px-4 py-3">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft">
                  <DomainIcon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="font-medium text-fg">
                      {label(`auditLog.actions.${entry.action}`, entry.action)}
                    </p>
                    <Badge tone="neutral">{entry.branchName ?? t('auditLog.storeWide')}</Badge>
                    <time
                      dateTime={entry.createdAt}
                      className="ml-auto text-xs whitespace-nowrap text-fg-muted"
                    >
                      {time.format(new Date(entry.createdAt))}
                    </time>
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-fg-muted">
                    <span className="inline-flex items-center gap-1">
                      <UserRound className="size-3.5" aria-hidden="true" />
                      {entry.actorId && entry.actorType === 'user' ? (
                        <Link
                          href={linkWith({ actorId: entry.actorId, before: undefined })}
                          className="underline-offset-2 hover:underline"
                        >
                          {actorOf(entry)}
                        </Link>
                      ) : (
                        actorOf(entry)
                      )}
                    </span>
                    {entry.entityType ? (
                      <span>
                        {t('auditLog.target')}: {entry.entityType}
                        {entry.entityId ? (
                          <code className="ml-1 text-xs">{entry.entityId.slice(0, 8)}</code>
                        ) : null}
                      </span>
                    ) : null}
                    {entry.ip ? (
                      <span>
                        {t('auditLog.ip')}: <code className="text-xs">{entry.ip}</code>
                      </span>
                    ) : null}
                  </p>
                  {facts.length > 0 ? (
                    <dl className="mt-1 flex flex-wrap gap-1.5 text-xs">
                      {facts.map(([key, value]) => (
                        <div
                          key={key}
                          className="inline-flex gap-1 rounded bg-surface-muted px-1.5 py-0.5"
                        >
                          <dt className="text-fg-muted">{key}</dt>
                          <dd className="font-mono break-all text-fg">{describeValue(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {page && (filters.before || page.nextBefore) ? (
        <nav className="mt-4 flex justify-between gap-3" aria-label={t('auditLog.title')}>
          {filters.before ? (
            <Link href={linkWith({ before: undefined })} className={buttonClasses('secondary')}>
              <ChevronLeft className="size-4" aria-hidden="true" />
              {t('auditLog.newest')}
            </Link>
          ) : (
            <span />
          )}
          {page.nextBefore ? (
            <Link
              href={linkWith({ before: page.nextBefore })}
              className={buttonClasses('secondary')}
            >
              {t('auditLog.older')}
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
