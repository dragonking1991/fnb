'use client';

import type { PublicMenuView, PublicOrderAccepted } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  Check,
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  Plus,
  Send,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { QuantityStepper } from '@/components/quantity-stepper';
import { buttonStyles, cx } from '@/components/ui';
import { NOTE_MAX } from '@/lib/cart';

type Product = PublicMenuView['categories'][number]['products'][number];

export interface CartItem {
  readonly product: Product;
  readonly quantity: number;
  readonly note: string;
}

/**
 * Bottom sheet (centred dialog on wide screens) built on the native modal
 * <dialog>: focus trapping, Escape and inert background come for free.
 */
export function CartSheet({
  open,
  items,
  subtotal,
  notice,
  confirmation,
  pending,
  accepted,
  onClose,
  onQuantity,
  onNote,
  onSubmit,
}: {
  open: boolean;
  items: readonly CartItem[];
  subtotal: number;
  notice: string | null;
  /** Shown above the lines, e.g. after voice lines were added. */
  confirmation: string | null;
  pending: boolean;
  accepted: PublicOrderAccepted | null;
  onClose: () => void;
  onQuantity: (productId: string, quantity: number) => void;
  onNote: (productId: string, note: string) => void;
  onSubmit: () => void;
}) {
  const { t, locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  useEffect(() => {
    if (accepted) successHeadingRef.current?.focus();
  }, [accepted]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="cart-title"
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-2xl rounded-t-2xl border border-line bg-surface p-0 text-fg shadow-2xl sm:mb-auto sm:rounded-2xl"
    >
      {accepted ? (
        <div className="flex flex-col items-center gap-3 px-6 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          <div className="grid size-16 place-items-center rounded-full bg-success-soft text-on-success-soft">
            <Check aria-hidden className="size-8" />
          </div>
          <h2
            id="cart-title"
            ref={successHeadingRef}
            tabIndex={-1}
            className="text-xl font-bold focus:outline-none"
          >
            {t('qr.submitted.title')}
          </h2>
          <p className="text-fg-muted text-pretty">
            {accepted.status === 'open' ? t('qr.submitted.confirmed') : t('qr.submitted.pending')}
          </p>
          <p className="rounded-lg bg-surface-muted px-4 py-2 text-lg font-semibold tracking-wide tabular-nums">
            {t('qr.submitted.code', { code: accepted.orderCode })}
          </p>
          <p className="text-sm text-fg-muted">
            {t('qr.cart.total')}:{' '}
            <span className="font-semibold text-fg tabular-nums">
              {formatVnd(locale, accepted.totalVnd)}
            </span>
          </p>
          <button
            type="button"
            onClick={onClose}
            className={cx(buttonStyles.primary, 'mt-2 w-full')}
          >
            <Plus aria-hidden className="size-5" />
            {t('qr.submitted.orderMore')}
          </button>
        </div>
      ) : (
        <div className="flex max-h-[88dvh] flex-col">
          <div className="flex items-center justify-between border-b border-line py-2 pr-2 pl-5">
            <h2 id="cart-title" className="flex items-center gap-2 text-lg font-bold">
              <ShoppingBag aria-hidden className="size-5 text-primary" />
              {t('qr.cart.title')}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.actions.close')}
              className="grid size-11 place-items-center rounded-lg text-fg-muted transition hover:bg-surface-muted hover:text-fg"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-5">
            {confirmation ? (
              <p className="mt-4 flex gap-2 rounded-lg bg-success-soft px-3 py-2.5 text-sm font-medium text-on-success-soft">
                <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
                {confirmation}
              </p>
            ) : null}
            {items.length === 0 ? (
              <p className="py-12 text-center text-fg-muted">{t('qr.cart.empty')}</p>
            ) : (
              <ul className="divide-y divide-line">
                {items.map(({ product, quantity, note }) => (
                  <li key={product.id} className="py-4">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-pretty">{product.name}</p>
                        <p className="text-sm text-fg-muted tabular-nums">
                          {formatVnd(locale, product.priceVnd * quantity)}
                        </p>
                      </div>
                      <QuantityStepper
                        name={product.name}
                        quantity={quantity}
                        onChange={(next) => onQuantity(product.id, next)}
                      />
                    </div>
                    <input
                      type="text"
                      value={note}
                      maxLength={NOTE_MAX}
                      autoComplete="off"
                      enterKeyHint="done"
                      onChange={(event) => onNote(product.id, event.target.value)}
                      placeholder={t('qr.cart.notePlaceholder')}
                      aria-label={t('qr.noteLabel', { name: product.name })}
                      className="mt-3 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm placeholder:text-fg-muted/80 focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3 border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {notice ? (
              <p
                role="alert"
                className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-on-danger-soft"
              >
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                {notice}
              </p>
            ) : null}
            <div className="flex items-baseline justify-between">
              <span className="text-fg-muted">{t('qr.cart.total')}</span>
              <span className="text-xl font-bold tabular-nums">{formatVnd(locale, subtotal)}</span>
            </div>
            <p className="flex gap-2 text-xs text-fg-muted">
              <Info aria-hidden className="mt-px size-3.5 shrink-0" />
              {t('qr.priceNote')}
            </p>
            <button
              type="button"
              onClick={onSubmit}
              disabled={pending || items.length === 0}
              aria-busy={pending}
              className={cx(buttonStyles.primary, 'w-full')}
            >
              {pending ? (
                <>
                  <LoaderCircle aria-hidden className="size-5 animate-spin" />
                  {t('qr.submitting')}
                </>
              ) : (
                <>
                  <Send aria-hidden className="size-5" />
                  {t('qr.submit')}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
