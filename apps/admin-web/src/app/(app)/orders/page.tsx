import {
  ORDER_LIST_LIMIT,
  ORDER_SOURCES,
  ORDER_STATUSES,
  orderListQuerySchema,
  uuidSchema,
  type OrderListView,
  type OrderStatus,
  type OrderView,
} from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  Ban,
  CircleCheck,
  CircleDot,
  Clock3,
  Hourglass,
  Receipt,
  ReceiptText,
  X,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Notice } from '@/components/dialog';
import { BranchFilter } from '@/components/shared-scheduling';
import { Badge, Card, Field, Input, PageHeader, Select, type Tone } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'Orders' };

const STATUS_LOOK: Record<OrderStatus, { tone: Tone; icon: ReactNode }> = {
  open: { tone: 'info', icon: <CircleDot className="size-3" aria-hidden="true" /> },
  pending_confirmation: {
    tone: 'warning',
    icon: <Hourglass className="size-3" aria-hidden="true" />,
  },
  awaiting_payment: { tone: 'primary', icon: <Clock3 className="size-3" aria-hidden="true" /> },
  paid: { tone: 'success', icon: <CircleCheck className="size-3" aria-hidden="true" /> },
  cancelled: { tone: 'neutral', icon: <Ban className="size-3" aria-hidden="true" /> },
};

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' && value !== '' ? value : undefined;

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (!config.permissions.includes('order.view') || !config.nav.some((n) => n.route === '/orders'))
    notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const branch = config.branches.find((b) => b.id === single(params.branch)) ?? config.branches[0];
  const query = orderListQuerySchema.safeParse({
    day: single(params.day),
    status: single(params.status),
    source: single(params.source),
  });
  const search = new URLSearchParams(
    Object.entries(query.success ? query.data : {}).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
  let data: OrderListView | null = null;
  let failed = !query.success;
  if (branch && query.success) {
    try {
      data = await apiFetch<OrderListView>(
        `/v1/branches/${branch.id}/orders${search.size ? `?${search}` : ''}`,
      );
    } catch {
      failed = true;
    }
  }
  const selectedId = single(params.order);
  let selected: OrderView | null = null;
  if (branch && selectedId && uuidSchema.safeParse(selectedId).success) {
    try {
      selected = await apiFetch<OrderView>(`/v1/branches/${branch.id}/orders/${selectedId}`);
    } catch {
      selected = null;
    }
  }
  const listHref = (order?: string) => {
    const next = new URLSearchParams(branch ? { branch: branch.id } : {});
    for (const [key, value] of search) next.set(key, value);
    if (order) next.set('order', order);
    return `/orders?${next}`;
  };
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      ...(data ? { timeZone: data.timezone } : {}),
    });
  const orders = data?.orders ?? [];

  return (
    <>
      <PageHeader
        title={t('ordersPage.title')}
        description={t('ordersPage.hint')}
        icon={<Receipt className="size-6" aria-hidden="true" />}
      />
      {branch ? (
        <BranchFilter branches={config.branches} branchId={branch.id}>
          <Field label={t('ordersPage.day')} htmlFor="orders-day">
            <Input
              id="orders-day"
              name="day"
              type="date"
              defaultValue={data?.day ?? single(params.day)}
            />
          </Field>
          <Field label={t('ordersPage.status')} htmlFor="orders-status">
            <Select id="orders-status" name="status" defaultValue={search.get('status') ?? ''}>
              <option value="">{t('ordersPage.all')}</option>
              {ORDER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`orders.status.${status}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('ordersPage.source')} htmlFor="orders-source">
            <Select id="orders-source" name="source" defaultValue={search.get('source') ?? ''}>
              <option value="">{t('ordersPage.all')}</option>
              {ORDER_SOURCES.map((source) => (
                <option key={source} value={source}>
                  {t(`ordersPage.sources.${source}`)}
                </option>
              ))}
            </Select>
          </Field>
        </BranchFilter>
      ) : null}

      {failed ? <Notice tone="danger">{t('ordersPage.loadFailed')}</Notice> : null}
      {data?.truncated ? (
        <p className="mb-4 rounded-lg border border-line bg-warning-soft px-4 py-2 text-sm text-on-warning-soft">
          {t('ordersPage.truncated', { limit: ORDER_LIST_LIMIT })}
        </p>
      ) : null}

      {selected ? (
        <Card className="mb-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <ReceiptText className="size-5 text-primary" aria-hidden="true" />
              {t('ordersPage.detail', { code: selected.code })}
            </h2>
            <div className="flex items-center gap-3">
              <Badge
                tone={STATUS_LOOK[selected.status].tone}
                icon={STATUS_LOOK[selected.status].icon}
              >
                {t(`orders.status.${selected.status}`)}
              </Badge>
              <Link
                href={listHref()}
                className="inline-flex min-h-11 items-center gap-1 rounded-md px-3 text-sm font-medium text-fg-muted hover:bg-surface-muted hover:text-fg"
              >
                <X className="size-4" aria-hidden="true" />
                {t('ordersPage.close')}
              </Link>
            </div>
          </div>
          <ul className="divide-y divide-line">
            {selected.items.map((item) => {
              const unit = item.unitPriceVnd + item.options.reduce((s, o) => s + o.priceVnd, 0);
              const voided = item.kitchenStatus === 'voided';
              return (
                <li key={item.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className={voided ? 'text-fg-muted line-through' : 'font-medium'}>
                      {item.quantity} × {item.name}
                    </p>
                    {item.options.length ? (
                      <p className="text-xs text-fg-muted">
                        {item.options.map((option) => option.name).join(', ')}
                      </p>
                    ) : null}
                    {item.note ? <p className="text-xs text-fg-muted">{item.note}</p> : null}
                    {voided && item.voidReason ? (
                      <p className="text-xs text-danger">
                        {t('ordersPage.voided', { reason: item.voidReason })}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 tabular-nums">
                    {formatVnd(locale, voided ? 0 : unit * item.quantity)}
                  </span>
                </li>
              );
            })}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            {selected.discountVnd > 0 ? (
              <div className="flex justify-between text-fg-muted">
                <dt>{t('orders.discount')}</dt>
                <dd className="tabular-nums">−{formatVnd(locale, selected.discountVnd)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between font-semibold">
              <dt>{t('orders.total')}</dt>
              <dd className="tabular-nums">{formatVnd(locale, selected.totalVnd)}</dd>
            </div>
            <div className="flex justify-between text-fg-muted">
              <dt>{t('ordersPage.columns.paid')}</dt>
              <dd className="tabular-nums">{formatVnd(locale, selected.paidVnd)}</dd>
            </div>
          </dl>
        </Card>
      ) : null}

      {data ? (
        <Card className="p-0">
          <p className="border-b border-line px-5 py-3 text-sm text-fg-muted">
            {t('ordersPage.summary', {
              count: orders.length.toLocaleString(locale),
              total: formatVnd(
                locale,
                orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.totalVnd, 0),
              ),
              paid: formatVnd(
                locale,
                orders.reduce((s, o) => s + o.paidVnd, 0),
              ),
            })}
          </p>
          {orders.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[46rem] text-left text-sm">
                <thead className="whitespace-nowrap text-xs uppercase tracking-wide text-fg-muted">
                  <tr>
                    <th className="px-5 py-2 font-medium">{t('ordersPage.columns.code')}</th>
                    <th className="px-3 py-2 font-medium">{t('ordersPage.columns.time')}</th>
                    <th className="px-3 py-2 font-medium">{t('ordersPage.columns.table')}</th>
                    <th className="px-3 py-2 font-medium">{t('ordersPage.source')}</th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('ordersPage.columns.items')}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('ordersPage.columns.total')}
                    </th>
                    <th className="px-3 py-2 font-medium">{t('ordersPage.status')}</th>
                    <th className="px-5 py-2 font-medium">{t('ordersPage.columns.by')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {orders.map((order) => (
                    <tr
                      key={order.id}
                      className={order.id === selected?.id ? 'bg-primary-soft/40' : undefined}
                    >
                      <td className="px-5 py-2">
                        <Link
                          href={listHref(order.id)}
                          className="inline-flex min-h-9 items-center font-semibold text-primary hover:underline"
                        >
                          {order.code}
                        </Link>
                      </td>
                      <td className="px-3 py-2 tabular-nums">{time(order.createdAt)}</td>
                      <td className="px-3 py-2">{order.tableName ?? t('ordersPage.noTable')}</td>
                      <td className="px-3 py-2">{t(`ordersPage.sources.${order.source}`)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{order.itemCount}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatVnd(locale, order.totalVnd)}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          tone={STATUS_LOOK[order.status].tone}
                          icon={STATUS_LOOK[order.status].icon}
                        >
                          {t(`orders.status.${order.status}`)}
                        </Badge>
                      </td>
                      <td className="px-5 py-2 text-fg-muted">{order.createdByName ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-fg-muted">{t('ordersPage.empty')}</p>
          )}
        </Card>
      ) : null}
    </>
  );
}
