'use client';

import type { OrderView } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/components/i18n-provider';
import { cx } from '@/components/ui';

/**
 * Browser printing for shops without a LAN printer or print hub: the slip is
 * rendered into a print-only node (see `.fnb-print` in globals.css) and the
 * system print dialog sends it to any printer the computer has, USB thermal
 * printers included.
 */
export function usePrintSlip() {
  const [doc, setDoc] = useState<ReactNode>(null);
  useEffect(() => {
    if (!doc) return;
    const done = () => setDoc(null);
    window.addEventListener('afterprint', done, { once: true });
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', done);
    };
  }, [doc]);
  const slip = doc ? createPortal(<div className="fnb-print">{doc}</div>, document.body) : null;
  return { slip, print: setDoc };
}

export interface SlipLine {
  readonly name: string;
  readonly quantity: number;
  readonly note?: string | null;
  readonly options?: readonly string[];
  readonly amountVnd?: number;
  readonly voided?: boolean;
}

function Rule() {
  return <div className="my-1 border-t border-dashed border-black" />;
}

function Row({ left, right, bold }: { left: ReactNode; right?: ReactNode; bold?: boolean }) {
  return (
    <div className={cx('flex justify-between gap-2', bold && 'font-bold')}>
      <span>{left}</span>
      {right !== undefined ? <span className="whitespace-nowrap">{right}</span> : null}
    </div>
  );
}

export function KitchenSlip({
  place,
  code,
  lines,
  staff,
}: {
  place: string;
  code?: string;
  lines: readonly SlipLine[];
  staff: string;
}) {
  const { t, locale } = useI18n();
  const [printedAt] = useState(() => new Date());
  return (
    <div>
      <div className="text-base font-bold">{t('printing.kind.kitchen_ticket').toUpperCase()}</div>
      <Row left={t('printing.doc.table', { table: place })} right={code} bold />
      <div>{t('printing.doc.time', { time: printedAt.toLocaleString(locale) })}</div>
      <div>{t('printing.doc.staff', { name: staff })}</div>
      <Rule />
      {lines.map((line, index) => (
        <div key={index} className="mb-1">
          <div className="text-sm font-bold">
            {line.quantity} × {line.name}
          </div>
          {line.options?.length ? <div>+ {line.options.join(', ')}</div> : null}
          {line.note ? <div>{t('printing.doc.note', { note: line.note })}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function BillSlip({
  kind,
  place,
  orders,
  totals,
  payment,
  staff,
}: {
  kind: 'bill' | 'receipt';
  place: string;
  orders: readonly OrderView[];
  totals: { subtotalVnd: number; discountVnd: number; totalVnd: number; paidVnd: number };
  payment?: { method: string; amountVnd: number; changeVnd: number };
  staff: string;
}) {
  const { t, locale } = useI18n();
  const [printedAt] = useState(() => new Date());
  const vnd = (amount: number) => formatVnd(locale, amount);
  return (
    <div>
      <div className="text-center text-base font-bold">
        {t(kind === 'bill' ? 'printing.doc.bill' : 'printing.doc.receipt')}
      </div>
      <div>{t('printing.doc.table', { table: place })}</div>
      <div>{t('printing.doc.time', { time: printedAt.toLocaleString(locale) })}</div>
      <div>{t('printing.doc.staff', { name: staff })}</div>
      <Rule />
      {orders.flatMap((order) =>
        order.items.map((item) => {
          const unit = item.unitPriceVnd + item.options.reduce((sum, o) => sum + o.priceVnd, 0);
          const voided = item.kitchenStatus === 'voided';
          return (
            <div key={item.id} className={cx('mb-0.5', voided && 'line-through')}>
              <Row
                left={`${item.quantity} × ${item.name}`}
                right={voided ? t('printing.doc.voided') : vnd(unit * item.quantity)}
              />
              {item.options.length ? (
                <div>+ {item.options.map((o) => o.name).join(', ')}</div>
              ) : null}
            </div>
          );
        }),
      )}
      <Rule />
      <Row left={t('orders.subtotal')} right={vnd(totals.subtotalVnd)} />
      {totals.discountVnd > 0 ? (
        <Row left={t('orders.discount')} right={`-${vnd(totals.discountVnd)}`} />
      ) : null}
      <Row left={t('printing.doc.total')} right={vnd(totals.totalVnd)} bold />
      {totals.paidVnd > 0 ? <Row left={t('bill.paid')} right={vnd(totals.paidVnd)} /> : null}
      {payment ? (
        <>
          <Row left={t(`printing.doc.method.${payment.method}`)} right={vnd(payment.amountVnd)} />
          {payment.changeVnd > 0 ? (
            <Row left={t('bill.pay.change')} right={vnd(payment.changeVnd)} />
          ) : null}
        </>
      ) : null}
      <Rule />
      <div className="text-center">
        {kind === 'bill' ? t('printing.doc.notReceipt') : t('printing.doc.thanks')}
      </div>
    </div>
  );
}
