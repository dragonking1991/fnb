'use client';

import type { MenuOptionView, PublicMenuView, PublicOrderAccepted } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  Plus,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from 'lucide-react';
import { type RefObject, useEffect, useRef } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { QuantityStepper } from '@/components/quantity-stepper';
import { buttonStyles, cx } from '@/components/ui';
import { NOTE_MAX } from '@/lib/cart';

type Product = PublicMenuView['categories'][number]['products'][number];

export interface CartItem {
  /** The cart line (dish + options). */
  readonly key: string;
  readonly product: Product;
  readonly quantity: number;
  readonly note: string;
  readonly optionIds: readonly string[];
  /** The picked options still on the menu, in menu order (sold-out ones included). */
  readonly options: readonly MenuOptionView[];
  /** With the options; for display, the API prices the order. */
  readonly unitPrice: number;
  /** The options sold out or no longer fit the dish: choose again before sending. */
  readonly invalid: boolean;
}

/** The "change options" button of a line, to bring focus back to it. */
export const optionsButtonId = (key: string) => `options-${key}`;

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
  onOptions,
  onSubmit,
  returnFocusRef,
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
  onQuantity: (key: string, quantity: number) => void;
  onNote: (key: string, note: string) => void;
  onOptions: (key: string) => void;
  onSubmit: () => void;
  /** Gets focus on close when the button that opened the sheet is gone (cart sent or emptied). */
  returnFocusRef: RefObject<HTMLElement | null>;
}) {
  const { t, locale } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  useEffect(() => {
    if (accepted) successHeadingRef.current?.focus();
  }, [accepted]);

  const submit = () => {
    if (pending) return;
    // The notice explains it; focus goes to the first line to fix.
    const invalid = items.find((item) => item.invalid);
    if (invalid) document.getElementById(optionsButtonId(invalid.key))?.focus();
    onSubmit();
  };
  // Going below 1 removes the line with its focused button: move focus first to what stays,
  // the list, or Close when the last line goes.
  const changeQuantity = (key: string, next: number) => {
    if (next === 0) (items.length > 1 ? listRef : closeRef).current?.focus();
    onQuantity(key, next);
  };
  // The native close event, after the browser tried to give focus back to the opener.
  const handleClose = () => {
    onClose();
    const active = document.activeElement;
    if (!active || active === document.body || dialogRef.current?.contains(active)) {
      returnFocusRef.current?.focus();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={handleClose}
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
              ref={closeRef}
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
              <ul
                ref={listRef}
                tabIndex={-1}
                aria-labelledby="cart-title"
                className="divide-y divide-line focus:outline-none"
              >
                {items.map((item) => {
                  const { key, product, quantity, note, options } = item;
                  // Tells two lines of the same dish apart for screen readers.
                  const name =
                    options.length > 0
                      ? `${product.name} (${options.map((option) => option.name).join(', ')})`
                      : product.name;
                  return (
                    <li key={key} className="py-4">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-pretty">{product.name}</p>
                          <p className="text-sm text-fg-muted tabular-nums">
                            {formatVnd(locale, item.unitPrice * quantity)}
                          </p>
                        </div>
                        <QuantityStepper
                          name={name}
                          quantity={quantity}
                          onChange={(next) => changeQuantity(key, next)}
                        />
                      </div>
                      {product.optionGroupIds.length > 0 || item.optionIds.length > 0 ? (
                        <LineOptions item={item} onOptions={() => onOptions(key)} />
                      ) : null}
                      <input
                        type="text"
                        value={note}
                        maxLength={NOTE_MAX}
                        autoComplete="off"
                        enterKeyHint="done"
                        onChange={(event) => onNote(key, event.target.value)}
                        placeholder={t('qr.cart.notePlaceholder')}
                        aria-label={t('qr.noteLabel', { name })}
                        className="mt-3 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm placeholder:text-fg-muted/80 focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
                      />
                    </li>
                  );
                })}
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
              onClick={submit}
              disabled={items.length === 0}
              aria-disabled={pending}
              aria-busy={pending}
              className={cx(
                buttonStyles.primary,
                'w-full aria-disabled:cursor-wait aria-disabled:opacity-60',
              )}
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

/** The line's options as a button that reopens the picker; marked when they need choosing again. */
function LineOptions({ item, onOptions }: { item: CartItem; onOptions: () => void }) {
  const { t } = useI18n();
  const { key, product, options, invalid } = item;
  const problemId = `${optionsButtonId(key)}-problem`;
  return (
    <div
      className={cx(
        'mt-2 rounded-lg border',
        invalid ? 'border-warning bg-warning-soft text-on-warning-soft' : 'border-line',
      )}
    >
      <button
        type="button"
        id={optionsButtonId(key)}
        onClick={onOptions}
        aria-haspopup="dialog"
        aria-describedby={invalid ? problemId : undefined}
        className={cx(
          'flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition',
          !invalid && 'text-fg-muted hover:bg-surface-muted hover:text-fg',
        )}
      >
        <SlidersHorizontal aria-hidden className="size-4 shrink-0" />
        <span className="sr-only">{t('qr.options.change', { name: product.name })}: </span>
        <span className="min-w-0 flex-1 text-pretty">
          {options.length > 0
            ? options.map((option, index) => (
                <span key={option.id}>
                  {index > 0 ? ', ' : null}
                  <span className={option.available ? undefined : 'line-through'}>
                    {option.name}
                  </span>
                </span>
              ))
            : t('qr.options.noneChosen')}
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0" />
      </button>
      {invalid ? (
        <p id={problemId} className="flex gap-1.5 px-3 pb-2 text-xs font-medium text-pretty">
          <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          {t('qr.options.invalid')}
        </p>
      ) : null}
    </div>
  );
}
