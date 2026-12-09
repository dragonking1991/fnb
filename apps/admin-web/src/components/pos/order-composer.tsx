'use client';

import { ORDER_LIMITS, type MenuProductView, type MenuView, type OrderView } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import { ChefHat, Minus, Plus, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { createOrderAction } from '@/app/actions/pos';
import { Dialog, DialogBody, DialogFooter } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Input, cx } from '@/components/ui';
import { classify } from '@/lib/pos-outbox';
import { KitchenSlip } from './print-slip';
import { newKey, type FlashTone } from './pos-shared';
import { attempt, type PosSync } from './use-pos-sync';

/** Square icon-only button; `!` beats the base button padding and height. */
const ICON_BUTTON = 'size-9 min-h-9! px-0!';

interface CartLine {
  readonly uid: string;
  readonly productId: string;
  readonly name: string;
  /** Product price plus picked options (estimate; the server prices the order). */
  readonly unitVnd: number;
  readonly quantity: number;
  readonly note: string;
  readonly optionIds: readonly string[];
  readonly optionNames: readonly string[];
}

export function OrderComposer({
  branchId,
  menu,
  place,
  tableId,
  staffName,
  sync,
  print,
  flash,
  onSent,
}: {
  branchId: string;
  menu: MenuView;
  place: string;
  tableId: string | null;
  staffName: string;
  sync: PosSync;
  print: (doc: ReactNode) => void;
  flash: (tone: FlashTone, text: string) => void;
  /** The created round, or null when it was queued on this device. */
  onSent: (order: OrderView | null) => void;
}) {
  const { t, locale } = useI18n();
  const [category, setCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [lines, setLines] = useState<readonly CartLine[]>([]);
  const [picking, setPicking] = useState<MenuProductView | null>(null);
  const [printAfter, setPrintAfter] = useState(true);
  const [busy, setBusy] = useState(false);
  const vnd = (amount: number) => formatVnd(locale, amount);

  const products = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale);
    return menu.categories
      .filter((c) => category === 'all' || c.id === category)
      .flatMap((c) => c.products)
      .filter((p) => !needle || p.name.toLocaleLowerCase(locale).includes(needle));
  }, [category, locale, menu.categories, query]);

  const add = (product: MenuProductView, optionIds: readonly string[] = [], quantity = 1) => {
    const options = menu.optionGroups
      .flatMap((g) => g.options)
      .filter((o) => optionIds.includes(o.id));
    const unitVnd = product.priceVnd + options.reduce((sum, o) => sum + o.priceVnd, 0);
    setLines((current) => {
      const same = current.find(
        (l) =>
          l.productId === product.id &&
          l.note === '' &&
          l.optionIds.length === optionIds.length &&
          l.optionIds.every((id) => optionIds.includes(id)),
      );
      if (same)
        return current.map((l) =>
          l === same
            ? { ...l, quantity: Math.min(ORDER_LIMITS.quantityMax, l.quantity + quantity) }
            : l,
        );
      if (current.length >= ORDER_LIMITS.itemsMax) {
        flash('danger', t('orders.linesMax', { count: ORDER_LIMITS.itemsMax }));
        return current;
      }
      return [
        ...current,
        {
          uid: newKey(),
          productId: product.id,
          name: product.name,
          unitVnd,
          quantity,
          note: '',
          optionIds,
          optionNames: options.map((o) => o.name),
        },
      ];
    });
  };

  const change = (uid: string, patch: Partial<CartLine>) =>
    setLines((current) =>
      current.map((l) => (l.uid === uid ? { ...l, ...patch } : l)).filter((l) => l.quantity > 0),
    );

  const total = lines.reduce((sum, l) => sum + l.unitVnd * l.quantity, 0);
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);

  const send = async () => {
    if (lines.length === 0 || busy) return;
    const body = {
      ...(tableId ? { tableId } : {}),
      items: lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        ...(l.note.trim() ? { note: l.note.trim() } : {}),
        ...(l.optionIds.length ? { optionIds: [...l.optionIds] } : {}),
      })),
    };
    const key = newKey();
    setBusy(true);
    const { outcome, result } = await attempt(() => createOrderAction(branchId, key, body));
    setBusy(false);
    sync.report(outcome);
    const verdict = classify(outcome);
    if (verdict === 'failed') {
      flash('danger', t(result && !result.ok ? `errors.${result.code}` : 'orders.sendFailed'));
      return;
    }
    let created: OrderView | null = null;
    if (verdict === 'retry') {
      // Same key: if the first try did reach the server, the resend returns that order.
      if (!sync.enqueue('order.create', branchId, body, `${place} · ${count}`, key)) {
        flash('danger', t('webPos.queueFull'));
        return;
      }
      flash('info', t('webPos.queuedOrder'));
    } else if (result?.ok) {
      created = result.data;
      flash('success', t('orders.sent', { code: created.code }));
    }
    if (printAfter)
      print(
        <KitchenSlip
          place={place}
          code={created?.code}
          staff={staffName}
          lines={lines.map((l) => ({
            name: l.name,
            quantity: l.quantity,
            note: l.note.trim() || null,
            options: l.optionNames,
          }))}
        />,
      );
    setLines([]);
    onSent(created);
  };

  return (
    <div className="@container">
      <div className="grid gap-4 @2xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-3">
          <label className="relative block">
            <span className="sr-only">{t('orders.searchMenu')}</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('orders.searchMenu')}
              className="pl-9"
            />
          </label>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('orders.allCategories')}>
            {[{ id: 'all', name: t('orders.allCategories') }, ...menu.categories].map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => setCategory(c.id)}
                className={cx(
                  'min-h-9 rounded-full border px-3 text-sm font-medium',
                  category === c.id
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-line bg-surface text-fg hover:bg-surface-muted',
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
          {products.length === 0 ? (
            <p className="text-sm text-fg-muted">
              {query ? t('orders.noResults', { query }) : t('orders.emptyMenu')}
            </p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
              {products.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    data-product
                    disabled={!p.available}
                    onClick={() => (p.optionGroupIds.length ? setPicking(p) : add(p))}
                    className="flex h-full min-h-20 w-full flex-col items-start justify-between gap-1 rounded-lg border border-line bg-surface p-3 text-left hover:border-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="font-medium">{p.name}</span>
                    <span className="flex w-full items-center justify-between gap-2 text-sm text-fg-muted">
                      {vnd(p.priceVnd)}
                      {!p.available ? (
                        <Badge tone="neutral">{t('orders.soldOut')}</Badge>
                      ) : p.optionGroupIds.length ? (
                        <SlidersHorizontal
                          className="size-4"
                          aria-label={t('orders.options.label')}
                        />
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="space-y-3 rounded-lg border border-line bg-surface-muted/40 p-3 @2xl:sticky @2xl:top-4 @2xl:self-start">
          <h3 className="font-semibold">{t('orders.composer', { table: place })}</h3>
          {lines.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('orders.empty')}</p>
          ) : (
            <ul className="space-y-3">
              {lines.map((l) => (
                <li key={l.uid} className="space-y-1.5 rounded-md bg-surface p-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{l.name}</p>
                      {l.optionNames.length ? (
                        <p className="text-xs text-fg-muted">{l.optionNames.join(', ')}</p>
                      ) : null}
                    </div>
                    <span className="text-sm whitespace-nowrap">{vnd(l.unitVnd * l.quantity)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      className={ICON_BUTTON}
                      aria-label={t('orders.decrease', { name: l.name })}
                      onClick={() => change(l.uid, { quantity: l.quantity - 1 })}
                    >
                      <Minus className="size-4" aria-hidden="true" />
                    </Button>
                    <span className="w-8 text-center font-semibold" aria-live="polite">
                      {l.quantity}
                    </span>
                    <Button
                      variant="secondary"
                      className={ICON_BUTTON}
                      aria-label={t('orders.increase', { name: l.name })}
                      onClick={() =>
                        change(l.uid, {
                          quantity: Math.min(ORDER_LIMITS.quantityMax, l.quantity + 1),
                        })
                      }
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      className={`ml-auto ${ICON_BUTTON}`}
                      aria-label={t('orders.removeLine', { name: l.name })}
                      onClick={() => change(l.uid, { quantity: 0 })}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  <Input
                    value={l.note}
                    maxLength={ORDER_LIMITS.noteMax}
                    onChange={(e) => change(l.uid, { note: e.target.value })}
                    placeholder={t('orders.notePlaceholder')}
                    aria-label={t('orders.noteFor', { name: l.name })}
                    className="min-h-9 text-sm"
                  />
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center justify-between border-t border-line pt-2 font-semibold">
            <span>{t('orders.itemCount.other', { count })}</span>
            <span>{vnd(total)}</span>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={printAfter}
              onChange={(e) => setPrintAfter(e.target.checked)}
              className="size-4"
            />
            {t('webPos.printKitchenAfterSend')}
          </label>
          <Button
            className="w-full"
            disabled={lines.length === 0}
            busy={busy}
            onClick={() => void send()}
            data-send-order
          >
            <ChefHat className="size-4" aria-hidden="true" />
            {t('orders.sendToKitchen')}
          </Button>
        </aside>

        {picking ? (
          <OptionsDialog
            menu={menu}
            product={picking}
            onClose={() => setPicking(null)}
            onAdd={(optionIds, quantity) => {
              add(picking, optionIds, quantity);
              setPicking(null);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

function OptionsDialog({
  menu,
  product,
  onClose,
  onAdd,
}: {
  menu: MenuView;
  product: MenuProductView;
  onClose: () => void;
  onAdd: (optionIds: readonly string[], quantity: number) => void;
}) {
  const { t, locale } = useI18n();
  const groups = product.optionGroupIds
    .map((id) => menu.optionGroups.find((g) => g.id === id))
    .filter((g) => g !== undefined);
  const [picked, setPicked] = useState<Record<string, readonly string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const valid = groups.every((g) => {
    const n = picked[g.id]?.length ?? 0;
    return n >= g.minSelect && n <= g.maxSelect;
  });
  const toggle = (groupId: string, optionId: string, single: boolean) =>
    setPicked((current) => {
      const now = current[groupId] ?? [];
      if (single) return { ...current, [groupId]: now.includes(optionId) ? [] : [optionId] };
      return {
        ...current,
        [groupId]: now.includes(optionId)
          ? now.filter((id) => id !== optionId)
          : [...now, optionId],
      };
    });

  return (
    <Dialog
      open
      onClose={onClose}
      title={product.name}
      icon={<SlidersHorizontal className="size-5" />}
    >
      <DialogBody>
        {groups.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('orders.options.empty')}</p>
        ) : null}
        {groups.map((g) => {
          const single = g.maxSelect === 1;
          return (
            <fieldset key={g.id} className="space-y-2">
              <legend className="font-semibold">
                {g.name}{' '}
                <span className="text-xs font-normal text-fg-muted">
                  ({g.minSelect}–{g.maxSelect})
                </span>
              </legend>
              {g.options.map((o) => (
                <label
                  key={o.id}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-line px-3"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type={single ? 'radio' : 'checkbox'}
                      name={g.id}
                      disabled={!o.available}
                      checked={(picked[g.id] ?? []).includes(o.id)}
                      onChange={() => toggle(g.id, o.id, single)}
                      onClick={() => {
                        // A second click on a picked radio clears an optional group.
                        if (single && g.minSelect === 0 && (picked[g.id] ?? []).includes(o.id))
                          toggle(g.id, o.id, true);
                      }}
                      className="size-4"
                    />
                    {o.name}
                    {!o.available ? (
                      <Badge tone="neutral">{t('orders.options.soldOut')}</Badge>
                    ) : null}
                  </span>
                  {o.priceVnd ? (
                    <span className="text-sm text-fg-muted">+{formatVnd(locale, o.priceVnd)}</span>
                  ) : null}
                </label>
              ))}
            </fieldset>
          );
        })}
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{t('orders.options.quantity')}</span>
          <Button
            variant="secondary"
            className={ICON_BUTTON}
            aria-label={t('orders.decrease', { name: product.name })}
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
          >
            <Minus className="size-4" aria-hidden="true" />
          </Button>
          <span className="w-8 text-center font-semibold">{quantity}</span>
          <Button
            variant="secondary"
            className={ICON_BUTTON}
            aria-label={t('orders.increase', { name: product.name })}
            onClick={() => setQuantity((q) => Math.min(ORDER_LIMITS.quantityMax, q + 1))}
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('common.actions.cancel')}
        </Button>
        <Button disabled={!valid} onClick={() => onAdd(Object.values(picked).flat(), quantity)}>
          <Plus className="size-4" aria-hidden="true" />
          {t('orders.options.add')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
