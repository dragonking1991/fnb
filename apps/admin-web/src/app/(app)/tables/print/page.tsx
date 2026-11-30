import { uuidSchema, type Locale, type QrCodeSheet } from '@fnb/contracts';
import { buildMessages, createTranslator, pluralKey } from '@fnb/web-kit';
import { ArrowLeft, CircleAlert, KeyRound, QrCode, TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/icons';
import { PageHeader, buttonClasses, cx } from '@/components/ui';
import { ApiProblem, apiFetch } from '@/lib/api';
import { orderWebOrigin, tableOrderUrl } from '@/lib/order-web';
import { qrSvgPath } from '@/lib/qr-svg';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { PrintButton } from './print-button';

export const metadata: Metadata = { title: 'QR codes' };

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

// The table name is what staff match the card to, so it is never cut off.
// Long names step down in size so the QR keeps most of the fixed-height card.
const tableNameSize = (name: string) =>
  name.length <= 14 ? 'text-3xl' : name.length <= 24 ? 'text-2xl' : 'text-xl';

/**
 * Printable table cards. Each QR code holds the table's ordering capability:
 * the page is rendered on demand (never prefetched or cached), every visit is
 * audited by the API, and tokens appear only inside the codes, never as text.
 */
export default async function PrintQrCodesPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string | string[]; table?: string | string[] }>;
}) {
  const config = await getAppConfig();
  if (
    !config.nav.some((n) => n.route === '/tables') ||
    !config.modules.some((m) => m.key === 'qr_ordering')
  )
    notFound();
  const params = await searchParams;
  const branch = config.branches.find((b) => b.id === single(params.branch));
  const tableId = single(params.table);
  if (!branch || (tableId !== undefined && !uuidSchema.safeParse(tableId).success)) notFound();

  const { t, locale } = await getI18n();
  const origin = orderWebOrigin();
  let sheet: QrCodeSheet | null = null;
  if (origin) {
    try {
      sheet = await apiFetch<QrCodeSheet>(
        `/v1/branches/${branch.id}/qr-codes${tableId ? `?tableId=${tableId}` : ''}`,
      );
    } catch (err) {
      if (err instanceof ApiProblem && (err.status === 403 || err.status === 404)) notFound();
      throw err;
    }
  }
  // Cards speak the admin's language first and the other one below it.
  const otherLocale: Locale = locale === 'vi' ? 'en' : 'vi';
  const tOther = createTranslator(
    buildMessages(otherLocale, config.textOverrides[otherLocale] ?? {}),
  );
  const back = `/tables?branch=${branch.id}`;
  const plural = (key: string, count: number, params: Record<string, string | number> = {}) =>
    t(pluralKey(locale, key, count), { count, ...params });

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('qrPrint.title')}
          description={t('qrPrint.description')}
          icon={<Icon name="qr-code" className="size-6" />}
          actions={
            <>
              <Link href={back} className={buttonClasses('secondary')}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                {t('qrPrint.back')}
              </Link>
              {sheet && sheet.codes.length > 0 ? <PrintButton label={t('qrPrint.print')} /> : null}
            </>
          }
        />

        {!origin ? (
          <p
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-md bg-danger-soft p-3 text-sm text-on-danger-soft"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('qrPrint.notConfigured')}
          </p>
        ) : null}
        {sheet ? (
          <div className="mb-4 space-y-3">
            <p className="flex items-center gap-2 text-sm font-medium text-fg">
              <QrCode className="size-4 text-fg-muted" aria-hidden="true" />
              {plural('qrPrint.count', sheet.codes.length, { branch: sheet.branchName })}
            </p>
            <p className="flex items-start gap-2 rounded-md bg-info-soft p-3 text-sm text-on-info-soft">
              <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('qrPrint.secret')}
            </p>
            {sheet.missing.length > 0 ? (
              <p className="flex items-start gap-2 rounded-md bg-warning-soft p-3 text-sm text-on-warning-soft">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  {plural('qrPrint.missing', sheet.missing.length, {
                    names: sheet.missing.map((m) => m.tableName).join(', '),
                  })}{' '}
                  <Link href={back} className="font-semibold underline underline-offset-2">
                    {t('qrPrint.back')}
                  </Link>
                </span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {sheet && origin && sheet.codes.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 print:gap-0">
          {sheet.codes.map((code) => {
            const qr = qrSvgPath(tableOrderUrl(origin, code.token));
            return (
              <li key={code.tableId} className="break-inside-avoid">
                <article className="flex h-full flex-col items-center rounded-xl border border-neutral-300 bg-white px-5 py-6 text-center text-black shadow-sm print:h-[92mm] print:justify-center print:rounded-none print:border-dashed print:border-neutral-400 print:py-[6mm] print:shadow-none">
                  {/* shrink-0: in the fixed-height print card only the QR may give way;
                      cut-off lines (overflow hidden) would otherwise be squeezed and lose
                      diacritics. */}
                  <p className="max-w-full shrink-0 truncate text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                    {sheet.branchName}
                  </p>
                  <h2
                    className={cx(
                      'mt-1 max-w-full font-extrabold tracking-tight text-balance wrap-break-word',
                      tableNameSize(code.tableName),
                    )}
                  >
                    {code.tableName}
                  </h2>
                  {code.areaName ? (
                    <p className="max-w-full shrink-0 truncate text-sm text-neutral-600">
                      {code.areaName}
                    </p>
                  ) : null}
                  <svg
                    viewBox={`0 0 ${qr.size} ${qr.size}`}
                    role="img"
                    aria-label={t('qrPrint.qrLabel', { table: code.tableName })}
                    shapeRendering="crispEdges"
                    className="my-3 size-44 print:my-[3mm] print:size-[50mm]"
                  >
                    <rect width={qr.size} height={qr.size} fill="#fff" />
                    <path d={qr.path} fill="#000" />
                  </svg>
                  <p className="line-clamp-2 shrink-0 text-sm font-semibold">{t('qr.card.scan')}</p>
                  <p className="line-clamp-2 shrink-0 text-xs text-neutral-600">
                    {tOther('qr.card.scan')}
                  </p>
                </article>
              </li>
            );
          })}
        </ul>
      ) : sheet ? (
        <p className="rounded-lg border border-dashed border-line-strong/50 bg-surface p-8 text-center text-sm text-fg-muted">
          {t('qrPrint.empty')}
        </p>
      ) : null}
    </>
  );
}
