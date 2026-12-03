'use client';

import type { PublicMenuView, PublicOrderAccepted } from '@fnb/contracts';
import { formatVnd, pluralKey, type ThemePreference, type Translate } from '@fnb/web-kit';
import { Mic, Plus, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { placeOrderAction, type PlaceOrderResult } from '@/app/actions';
import { useI18n } from '@/components/i18n-provider';
import { PreferenceBar } from '@/components/preference-bar';
import { QuantityStepper } from '@/components/quantity-stepper';
import { buttonStyles, cx } from '@/components/ui';
import {
  MAX_LINES,
  addLines,
  createCartStore,
  newRequestId,
  removeLines,
  setNote,
  setQuantity,
  type Cart,
  type NewLine,
} from '@/lib/cart';
import { CartSheet, type CartItem } from './cart-sheet';
import { VoiceSheet } from './voice-sheet';

export type GuestMenu = Pick<
  PublicMenuView,
  'branchName' | 'tableName' | 'categories' | 'voiceOrdering'
>;
type Product = GuestMenu['categories'][number]['products'][number];
type Failure = Extract<PlaceOrderResult, { ok: false }>;

function failureMessage(t: Translate, failure: Failure): string {
  switch (failure.reason) {
    case 'invalid_link':
      return t('qr.invalidLink.title');
    case 'unavailable':
      return t('qr.unavailable.title');
    case 'table_not_open':
      return t('qr.failure.tableNotOpen');
    case 'too_many':
      return t('qr.failure.tooMany');
    case 'sold_out':
      return t('qr.failure.soldOut');
    case 'too_many_items':
      return t('qr.failure.tooManyItems', { count: failure.maxItems ?? MAX_LINES });
    default:
      return t('qr.error');
  }
}

export function OrderingApp({
  token,
  menu,
  theme,
}: {
  token: string;
  menu: GuestMenu;
  theme: ThemePreference;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [store] = useState(() => createCartStore(`fnb.cart:${token}`));
  const cart = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<PublicOrderAccepted | null>(null);
  const [pending, startTransition] = useTransition();
  // Same payload → same clientRequestId, so a retried submit can never create a second order.
  const attemptRef = useRef<{ fingerprint: string; id: string } | null>(null);

  const categories = useMemo(
    () => menu.categories.filter((category) => category.products.length > 0),
    [menu.categories],
  );
  const products = useMemo(
    () => new Map(categories.flatMap((c) => c.products.map((p) => [p.id, p] as const))),
    [categories],
  );
  // Lines whose product left the menu or sold out are neither shown nor sent.
  const items = useMemo<CartItem[]>(
    () =>
      Object.entries(cart).flatMap(([id, line]) => {
        const product = products.get(id);
        return product?.available ? [{ product, ...line }] : [];
      }),
    [cart, products],
  );
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const countLabel = t(pluralKey(locale, 'qr.cart.items', count), { count });
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.product.priceVnd, 0);
  const voice = menu.voiceOrdering && categories.length > 0;
  // "2 Phở bò, 1 Trà đá": real dishes, preferably from two categories.
  const example = useMemo(() => {
    const available = categories.map((c) => c.products.filter((p) => p.available));
    const firsts = available.flatMap((list) => list.slice(0, 1));
    const picks = (firsts.length >= 2 ? firsts : available.flat()).slice(0, 2);
    return picks.length > 0
      ? picks.map((product, i) => `${i === 0 ? 2 : 1} ${product.name}`).join(', ')
      : null;
  }, [categories]);

  const visibleOnly = (current: Cart) =>
    removeLines(
      current,
      Object.keys(current).filter((id) => !products.get(id)?.available),
    );
  const changeQuantity = (productId: string, quantity: number) => {
    setNotice(null);
    store.update((current) => setQuantity(visibleOnly(current), productId, quantity));
  };
  const changeNote = (productId: string, note: string) =>
    store.update((current) => setNote(current, productId, note));

  /** Reviewed voice lines → cart, then the cart opens for the final check and send. */
  const addVoiceLines = (lines: readonly NewLine[]): number => {
    const before = visibleOnly(store.getSnapshot());
    const after = addLines(
      before,
      lines.filter((line) => products.get(line.productId)?.available),
    );
    const added = [...new Set(lines.map((line) => line.productId))].reduce(
      (sum, id) => sum + (after[id]?.quantity ?? 0) - (before[id]?.quantity ?? 0),
      0,
    );
    if (added === 0) return 0;
    store.update(() => after);
    setNotice(null);
    setAccepted(null);
    setConfirmation(t(pluralKey(locale, 'qr.voice.added', added), { count: added }));
    setVoiceOpen(false);
    setSheetOpen(true);
    return added;
  };

  const submit = () => {
    if (items.length === 0 || pending) return;
    const payload = items.map(({ product, quantity, note }) => {
      const trimmed = note.trim();
      return trimmed
        ? { productId: product.id, quantity, note: trimmed }
        : { productId: product.id, quantity };
    });
    const fingerprint = JSON.stringify(payload);
    if (attemptRef.current?.fingerprint !== fingerprint) {
      attemptRef.current = { fingerprint, id: newRequestId() };
    }
    const clientRequestId = attemptRef.current.id;
    setNotice(null);
    startTransition(async () => {
      const result = await placeOrderAction(token, { clientRequestId, items: payload });
      if (result.ok) {
        attemptRef.current = null;
        store.update(() => ({}));
        setAccepted(result.order);
        return;
      }
      if (result.reason === 'sold_out') {
        store.update((current) => removeLines(current, result.soldOut ?? []));
      }
      setNotice(failureMessage(t, result));
      // Fresh availability, or the invalid-link / paused screen.
      if (['sold_out', 'invalid_link', 'unavailable'].includes(result.reason)) router.refresh();
    });
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setAccepted(null);
    setConfirmation(null);
  };

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pt-3 pb-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-fg-muted">{menu.branchName}</p>
            <h1 className="truncate text-lg font-bold">
              {t('qr.table', { table: menu.tableName })}
            </h1>
          </div>
          <PreferenceBar theme={theme} />
        </div>
        {categories.length > 1 ? (
          <nav
            aria-label={t('qr.categories')}
            className="mx-auto max-w-2xl overflow-x-auto px-4 pb-3"
          >
            <ul className="flex w-max gap-2">
              {categories.map((category) => (
                <li key={category.id}>
                  <a
                    href={`#c-${category.id}`}
                    className="inline-flex min-h-9 items-center rounded-full border border-line px-3.5 text-sm font-medium whitespace-nowrap text-fg-muted transition hover:border-primary hover:text-fg"
                  >
                    {category.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>

      <main
        id="main"
        className={cx('mx-auto max-w-2xl px-4 pt-3', count > 0 || voice ? 'pb-32' : 'pb-12')}
      >
        {categories.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-24 text-center text-fg-muted">
            <UtensilsCrossed aria-hidden className="size-10" />
            <p>{t('qr.emptyMenu')}</p>
          </div>
        ) : (
          categories.map((category) => (
            <section
              key={category.id}
              id={`c-${category.id}`}
              aria-labelledby={`h-${category.id}`}
              className="scroll-mt-32 py-3"
            >
              <h2
                id={`h-${category.id}`}
                className="flex items-center gap-1.5 px-1 text-xs font-semibold tracking-wide text-fg-muted uppercase"
              >
                <UtensilsCrossed aria-hidden className="size-3.5" />
                {category.name}
              </h2>
              <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface px-4 shadow-sm">
                {category.products.map((product) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    quantity={cart[product.id]?.quantity ?? 0}
                    canAdd={items.length < MAX_LINES}
                    onChange={(quantity) => changeQuantity(product.id, quantity)}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </main>

      {count > 0 || voice ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto flex max-w-2xl gap-2">
            {voice ? (
              <button
                type="button"
                onClick={() => setVoiceOpen(true)}
                aria-label={count > 0 ? t('qr.voice.open') : undefined}
                title={count > 0 ? t('qr.voice.open') : undefined}
                className={cx(
                  buttonStyles.soft,
                  'min-h-12 rounded-xl',
                  count > 0 ? 'w-12 shrink-0 px-0' : 'flex-1 text-base',
                )}
              >
                <Mic aria-hidden className="size-5" />
                {count > 0 ? null : t('qr.voice.open')}
              </button>
            ) : null}
            {count > 0 ? (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className={cx(buttonStyles.primary, 'flex min-w-0 flex-1 justify-between')}
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingBag aria-hidden className="size-5" />
                  {countLabel}
                </span>
                <span className="truncate tabular-nums">
                  {t('qr.viewCart')} · {formatVnd(locale, subtotal)}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <p aria-live="polite" className="sr-only">
        {count > 0 ? countLabel : ''}
      </p>

      {/* Kept mounted so it closes cleanly if voice ordering is switched off meanwhile. */}
      <VoiceSheet
        open={voice && voiceOpen}
        token={token}
        products={products}
        example={example}
        onClose={() => setVoiceOpen(false)}
        onAdd={addVoiceLines}
      />
      <CartSheet
        open={sheetOpen}
        items={items}
        subtotal={subtotal}
        notice={notice}
        confirmation={confirmation}
        pending={pending}
        accepted={accepted}
        onClose={closeSheet}
        onQuantity={changeQuantity}
        onNote={changeNote}
        onSubmit={submit}
      />
    </>
  );
}

function ProductRow({
  product,
  quantity,
  canAdd,
  onChange,
}: {
  product: Product;
  quantity: number;
  canAdd: boolean;
  onChange: (quantity: number) => void;
}) {
  const { t, locale } = useI18n();
  return (
    <li className="flex min-h-16 items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className={cx('font-medium text-pretty', !product.available && 'text-fg-muted')}>
          {product.name}
        </p>
        <p className="text-sm text-fg-muted tabular-nums">{formatVnd(locale, product.priceVnd)}</p>
      </div>
      {!product.available ? (
        <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold text-fg-muted">
          {t('qr.soldOut')}
        </span>
      ) : quantity > 0 ? (
        <QuantityStepper name={product.name} quantity={quantity} onChange={onChange} />
      ) : (
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => onChange(1)}
          aria-label={`${t('qr.add')}: ${product.name}`}
          className={cx(buttonStyles.soft, 'shrink-0')}
        >
          <Plus aria-hidden className="size-4" />
          {t('qr.add')}
        </button>
      )}
    </li>
  );
}
