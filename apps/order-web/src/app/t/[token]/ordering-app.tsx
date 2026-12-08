'use client';

import {
  checkOptionPicks,
  defaultOptionIds,
  optionGroupIndex,
  pickedOptions,
  unitPriceWithOptions,
  type MenuOptionGroupView,
  type PublicMenuView,
  type PublicOrderAccepted,
  type PublicQrServiceRequest,
} from '@fnb/contracts';
import { formatVnd, pluralKey, type ThemePreference, type Translate } from '@fnb/web-kit';
import {
  Check,
  LoaderCircle,
  Mic,
  PhoneCall,
  Plus,
  ReceiptText,
  ShoppingBag,
  SlidersHorizontal,
  UtensilsCrossed,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import {
  placeOrderAction,
  serviceRequestAction,
  type PlaceOrderResult,
  type ServiceRequestResult,
} from '@/app/actions';
import { useI18n } from '@/components/i18n-provider';
import { PreferenceBar } from '@/components/preference-bar';
import { QuantityStepper } from '@/components/quantity-stepper';
import { buttonStyles, cx } from '@/components/ui';
import {
  MAX_LINES,
  addLine,
  addLines,
  changeLine,
  createCartStore,
  dishCount,
  lineKey,
  newRequestId,
  removeLines,
  removeProducts,
  setNote,
  setQuantity,
  type Cart,
  type NewLine,
} from '@/lib/cart';
import { CartSheet, optionsButtonId, type CartItem } from './cart-sheet';
import { MyOrders, useTableLive } from './my-orders';
import { OptionSheet, type OptionTarget } from './option-sheet';
import { VoiceSheet } from './voice-sheet';

export type GuestMenu = Pick<
  PublicMenuView,
  'branchName' | 'tableName' | 'categories' | 'optionGroups' | 'voiceOrdering' | 'menuStamp'
>;
type Product = GuestMenu['categories'][number]['products'][number];
type Failure = Extract<PlaceOrderResult, { ok: false }>;
type ServiceRequestType = PublicQrServiceRequest['requestType'];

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
    case 'options_changed':
      return t('qr.failure.optionsChanged');
    case 'too_many_items':
      return t('qr.failure.tooManyItems', { count: failure.maxItems ?? MAX_LINES });
    default:
      return t('qr.error');
  }
}

function serviceFailureMessage(t: Translate, failure: ServiceRequestResult): string {
  if (failure.ok) return '';
  switch (failure.reason) {
    case 'invalid_link':
      return t('qr.invalidLink.title');
    case 'unavailable':
      return t('qr.unavailable.title');
    case 'table_not_open':
      return t('qr.service.tableNotOpen');
    case 'too_many':
      return t('qr.service.cooldown');
    case 'staff_offline':
      return t('qr.service.staffOffline');
    default:
      return t('qr.service.failed');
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
  const [picker, setPicker] = useState<OptionTarget | null>(null);
  // A changed line gets a new key: its options button is focused once the picker closes.
  const refocusRef = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<PublicOrderAccepted | null>(null);
  const [servicePending, setServicePending] = useState<ServiceRequestType | null>(null);
  const [serviceNotice, setServiceNotice] = useState<{ text: string; error: boolean } | null>(null);
  const serviceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending, startTransition] = useTransition();
  // Same payload → same clientRequestId, so a retried submit can never create a second order.
  const attemptRef = useRef<{ fingerprint: string; id: string } | null>(null);
  const live = useTableLive(token, menu.menuStamp);

  useEffect(
    () => () => {
      if (serviceTimerRef.current) clearTimeout(serviceTimerRef.current);
    },
    [],
  );

  const categories = useMemo(
    () => menu.categories.filter((category) => category.products.length > 0),
    [menu.categories],
  );
  const products = useMemo(
    () => new Map(categories.flatMap((c) => c.products.map((p) => [p.id, p] as const))),
    [categories],
  );
  const { optionGroups } = menu;
  const groups = useMemo(() => optionGroupIndex({ optionGroups }), [optionGroups]);
  // Lines whose product left the menu or sold out are neither shown nor sent.
  const items = useMemo<CartItem[]>(
    () =>
      Object.entries(cart).flatMap(([key, line]) => {
        const product = products.get(line.productId);
        if (!product?.available) return [];
        const { quantity, note, optionIds } = line;
        return [
          {
            key,
            product,
            quantity,
            note,
            optionIds,
            options: pickedOptions(product, groups, optionIds).map(({ option }) => option),
            unitPrice: unitPriceWithOptions(product, groups, optionIds),
            invalid: checkOptionPicks(product, groups, optionIds).length > 0,
          },
        ];
      }),
    [cart, products, groups],
  );
  // Dishes in the cart per product, all options together.
  const inCart = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { product, quantity } of items) {
      counts.set(product.id, (counts.get(product.id) ?? 0) + quantity);
    }
    return counts;
  }, [items]);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const countLabel = t(pluralKey(locale, 'qr.cart.items', count), { count });
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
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
      Object.entries(current)
        .filter(([, line]) => !products.get(line.productId)?.available)
        .map(([key]) => key),
    );
  const changeQuantity = (key: string, quantity: number) => {
    setNotice(null);
    store.update((current) => setQuantity(visibleOnly(current), key, quantity));
  };
  const addDish = (product: Product) => {
    setNotice(null);
    store.update((current) =>
      addLine(visibleOnly(current), {
        productId: product.id,
        optionIds: [],
        quantity: 1,
        note: '',
      }),
    );
  };
  const changeNote = (key: string, note: string) =>
    store.update((current) => setNote(current, key, note));

  const openPicker = (product: Product) =>
    setPicker({
      product,
      lineKey: null,
      optionIds: defaultOptionIds(product, groups) ?? [],
      quantity: 1,
    });
  const openLineOptions = (key: string) => {
    const item = items.find((candidate) => candidate.key === key);
    if (item) {
      const { product, optionIds, quantity } = item;
      setPicker({ product, lineKey: key, optionIds, quantity });
    }
  };
  /** False when the dish with these options would be a new line and the cart is full. */
  const saveOptions = (optionIds: readonly string[], quantity: number): boolean => {
    if (!picker) return false;
    const { product, lineKey: key } = picker;
    const before = visibleOnly(store.getSnapshot());
    const after =
      key === null
        ? addLine(before, { productId: product.id, optionIds, quantity, note: '' })
        : changeLine(before, key, optionIds, quantity);
    if (after === before) return false;
    store.update(() => after);
    setNotice(null);
    if (key !== null) refocusRef.current = lineKey(product.id, optionIds);
    return true;
  };
  const closePicker = () => {
    setPicker(null);
    const key = refocusRef.current;
    refocusRef.current = null;
    if (key) document.getElementById(optionsButtonId(key))?.focus();
  };

  /** Reviewed voice lines → cart, then the cart opens for the final check and send. */
  const addVoiceLines = (lines: readonly NewLine[]): number => {
    const before = visibleOnly(store.getSnapshot());
    const after = addLines(
      before,
      lines.filter((line) => products.get(line.productId)?.available),
    );
    const added = dishCount(after) - dishCount(before);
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
    if (items.some((item) => item.invalid)) {
      setNotice(t('qr.failure.optionsChanged'));
      return;
    }
    const payload = items.map(({ product, quantity, note, optionIds }) => {
      const trimmed = note.trim();
      return {
        productId: product.id,
        quantity,
        ...(trimmed ? { note: trimmed } : {}),
        ...(optionIds.length > 0 ? { optionIds } : {}),
      };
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
        live.track(result.order.ticket);
        return;
      }
      if (result.reason === 'sold_out') {
        store.update((current) => removeProducts(current, result.soldOut ?? []));
      }
      setNotice(failureMessage(t, result));
      // Fresh availability, or the invalid-link / paused screen.
      if (['sold_out', 'options_changed', 'invalid_link', 'unavailable'].includes(result.reason)) {
        router.refresh();
      }
    });
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setAccepted(null);
    setConfirmation(null);
  };

  const requestService = async (requestType: ServiceRequestType) => {
    if (servicePending) return;
    setServicePending(requestType);
    setServiceNotice(null);
    if (serviceTimerRef.current) clearTimeout(serviceTimerRef.current);
    let result: ServiceRequestResult;
    try {
      result = await serviceRequestAction(token, requestType);
    } catch {
      result = { ok: false, reason: 'failed' };
    }
    const text = result.ok
      ? t(requestType === 'call_staff' ? 'qr.service.staffSent' : 'qr.service.billSent')
      : serviceFailureMessage(t, result);
    setServiceNotice({ text, error: !result.ok });
    setServicePending(null);
    serviceTimerRef.current = setTimeout(() => setServiceNotice(null), 6000);
  };

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pt-3 pb-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-fg-muted">{menu.branchName}</p>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="truncate text-lg font-bold focus:outline-none"
            >
              {t('qr.table', { table: menu.tableName })}
            </h1>
          </div>
          <PreferenceBar theme={theme} />
        </div>
        <div className="mx-auto flex max-w-2xl gap-2 px-4 pb-3">
          <button
            type="button"
            disabled={servicePending !== null}
            onClick={() => void requestService('call_staff')}
            className={cx(buttonStyles.soft, 'min-h-11 flex-1 rounded-xl')}
          >
            {servicePending === 'call_staff' ? (
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
            ) : (
              <PhoneCall aria-hidden className="size-4" />
            )}
            {servicePending === 'call_staff' ? t('qr.service.sending') : t('qr.service.callStaff')}
          </button>
          <button
            type="button"
            disabled={servicePending !== null}
            onClick={() => void requestService('request_bill')}
            className={cx(buttonStyles.soft, 'min-h-11 flex-1 rounded-xl')}
          >
            {servicePending === 'request_bill' ? (
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
            ) : (
              <ReceiptText aria-hidden className="size-4" />
            )}
            {servicePending === 'request_bill'
              ? t('qr.service.sending')
              : t('qr.service.requestBill')}
          </button>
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

      {serviceNotice ? (
        <p
          role="status"
          aria-live="polite"
          className={cx(
            'mx-auto mt-3 max-w-2xl px-4 text-sm font-medium',
            serviceNotice.error ? 'text-danger' : 'text-success',
          )}
        >
          {serviceNotice.text}
        </p>
      ) : null}

      <main
        id="main"
        className={cx('mx-auto max-w-2xl px-4 pt-3', count > 0 || voice ? 'pb-32' : 'pb-12')}
      >
        <MyOrders orders={live.orders} />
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
                    groups={groups}
                    inCart={inCart.get(product.id) ?? 0}
                    quantity={cart[product.id]?.quantity ?? 0}
                    canAdd={items.length < MAX_LINES}
                    onAdd={() =>
                      product.optionGroupIds.length > 0 ? openPicker(product) : addDish(product)
                    }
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
                className={cx(buttonStyles.primary, 'flex min-w-0 flex-1')}
              >
                <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                  <ShoppingBag aria-hidden className="size-5" />
                  {countLabel}
                </span>
                {/* The total never gives way. The label shows whole or not at all: laid out
                    after the total, it wraps onto a clipped second line when it does not fit
                    (DOM order still reads label, then total). ml-auto, since cx does not merge
                    classes and the base justify-center would win over a justify-between. */}
                <span className="ml-auto flex h-6 min-w-0 flex-row-reverse flex-wrap gap-x-1 overflow-hidden">
                  <span className="whitespace-nowrap">{t('qr.viewCart')} ·</span>
                  <span className="order-first whitespace-nowrap tabular-nums">
                    {formatVnd(locale, subtotal)}
                  </span>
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
        groups={groups}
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
        onOptions={openLineOptions}
        onSubmit={submit}
        returnFocusRef={headingRef}
      />
      <OptionSheet target={picker} groups={groups} onSave={saveOptions} onClose={closePicker} />
    </>
  );
}

/**
 * A dish on the menu. Dishes with options always offer "Add" (each choice of
 * options is its own cart line, changed in the cart); the others get a stepper.
 */
function ProductRow({
  product,
  groups,
  inCart,
  quantity,
  canAdd,
  onAdd,
  onChange,
}: {
  product: Product;
  groups: ReadonlyMap<string, MenuOptionGroupView>;
  /** Dishes of this product in the cart, all options together. */
  inCart: number;
  /** Quantity of its line without options. */
  quantity: number;
  canAdd: boolean;
  onAdd: () => void;
  onChange: (quantity: number) => void;
}) {
  const { t, locale } = useI18n();
  const controlRef = useRef<HTMLDivElement>(null);
  // Set by this row's "Add" and its "−" to 0: the pressed button is swapped out, focus follows.
  const swappedRef = useRef(false);
  const groupNames = product.optionGroupIds.flatMap((id) => groups.get(id)?.name ?? []);
  const hasOptions = product.optionGroupIds.length > 0;
  const showStepper = !hasOptions && quantity > 0;
  useEffect(() => {
    if (!swappedRef.current) return;
    swappedRef.current = false;
    // The last button: "+" of the new stepper, or "Add" again.
    const buttons = controlRef.current?.querySelectorAll('button') ?? [];
    buttons[buttons.length - 1]?.focus();
  }, [showStepper]);
  return (
    <li className="flex min-h-16 items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className={cx('font-medium text-pretty', !product.available && 'text-fg-muted')}>
          {product.name}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted tabular-nums">
          {formatVnd(locale, product.priceVnd)}
          {hasOptions && inCart > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-on-primary-soft">
              <Check aria-hidden className="size-3" />
              {t('qr.inOrder', { count: inCart })}
            </span>
          ) : null}
        </p>
        {groupNames.length > 0 ? (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-fg-muted">
            <SlidersHorizontal aria-hidden className="size-3.5 shrink-0" />
            <span className="sr-only">{t('qr.options.label')}: </span>
            <span className="truncate">{groupNames.join(' · ')}</span>
          </p>
        ) : null}
      </div>
      <div ref={controlRef} className="flex shrink-0">
        {!product.available ? (
          <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold text-fg-muted">
            {t('qr.soldOut')}
          </span>
        ) : showStepper ? (
          <QuantityStepper
            name={product.name}
            quantity={quantity}
            onChange={(next) => {
              swappedRef.current = next === 0;
              onChange(next);
            }}
          />
        ) : (
          <button
            type="button"
            disabled={!hasOptions && !canAdd}
            onClick={() => {
              swappedRef.current = !hasOptions;
              onAdd();
            }}
            aria-haspopup={hasOptions ? 'dialog' : undefined}
            aria-label={`${t('qr.add')}: ${product.name}`}
            className={buttonStyles.soft}
          >
            <Plus aria-hidden className="size-4" />
            {t('qr.add')}
          </button>
        )}
      </div>
    </li>
  );
}
