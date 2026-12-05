'use client';

import {
  checkOptionPicks,
  pickedOptions,
  unitPriceWithOptions,
  type MenuOptionGroupView,
  type MenuOptionView,
  type PublicMenuView,
} from '@fnb/contracts';
import { formatVnd, type Translate } from '@fnb/web-kit';
import { Check, CircleAlert, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { QuantityStepper } from '@/components/quantity-stepper';
import { buttonStyles, cx } from '@/components/ui';
import { MAX_LINES } from '@/lib/cart';

type Product = PublicMenuView['categories'][number]['products'][number];
type GroupLookup = ReadonlyMap<string, MenuOptionGroupView>;

/** What the picker is open for: a dish to add, or a cart line to change. */
export interface OptionTarget {
  readonly product: Product;
  /** The cart line being changed; null when adding the dish. */
  readonly lineKey: string | null;
  readonly optionIds: readonly string[];
  readonly quantity: number;
}

/** How many options a group asks for, in words ("Required · pick 1"). */
function ruleText(
  t: Translate,
  group: Pick<MenuOptionGroupView, 'minSelect' | 'maxSelect'>,
): string {
  const { minSelect: min, maxSelect: max } = group;
  if (min === 0) {
    return max === 1 ? t('qr.options.rule.optionalOne') : t('qr.options.rule.optional', { max });
  }
  return min === max
    ? t('qr.options.rule.exactly', { min })
    : t('qr.options.rule.range', { min, max });
}

/** Groups whose picks are too few or too many. */
function groupsToFix(problems: readonly string[]): Set<string> {
  return new Set(
    problems.flatMap((problem) => {
      const [kind, groupId] = problem.split(':');
      return kind === 'option_unavailable' || !groupId ? [] : [groupId];
    }),
  );
}

/**
 * Options of one dish (size, toppings…) in a sheet like the cart's, built on
 * the native modal <dialog>. It stays mounted; the form inside starts afresh
 * for every dish or line it opens for.
 */
export function OptionSheet({
  target,
  groups,
  onSave,
  onClose,
}: {
  target: OptionTarget | null;
  groups: GroupLookup;
  /** False when the cart has no room for the line. */
  onSave: (optionIds: readonly string[], quantity: number) => boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (target && !element.open) element.showModal();
    if (!target && element.open) element.close();
  }, [target]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="options-title"
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-lg rounded-t-2xl border border-line bg-surface p-0 text-fg shadow-2xl sm:mb-auto sm:rounded-2xl"
    >
      {target ? (
        <OptionForm
          key={target.lineKey ?? target.product.id}
          target={target}
          groups={groups}
          onSave={onSave}
          onDone={() => dialogRef.current?.close()}
        />
      ) : null}
    </dialog>
  );
}

function OptionForm({
  target,
  groups,
  onSave,
  onDone,
}: {
  target: OptionTarget;
  groups: GroupLookup;
  onSave: (optionIds: readonly string[], quantity: number) => boolean;
  onDone: () => void;
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const { product } = target;
  const editing = target.lineKey !== null;
  const productGroups = product.optionGroupIds.flatMap((groupId) => {
    const group = groups.get(groupId);
    return group ? [group] : [];
  });
  // Sold-out picks are dropped, and no group starts above its maximum.
  const [picked, setPicked] = useState<readonly string[]>(() => {
    const counts = new Map<string, number>();
    return pickedOptions(product, groups, target.optionIds).flatMap(({ group, option }) => {
      const count = counts.get(group.id) ?? 0;
      if (!option.available || count >= group.maxSelect) return [];
      counts.set(group.id, count + 1);
      return [option.id];
    });
  });
  const [quantity, setQuantity] = useState(target.quantity);
  const [attempted, setAttempted] = useState(false);
  const [noRoom, setNoRoom] = useState(false);

  const problems = checkOptionPicks(product, groups, picked);
  // A line opened because its options changed shows what to fix straight away.
  const showProblems =
    attempted || (editing && checkOptionPicks(product, groups, target.optionIds).length > 0);
  const toFix = showProblems ? groupsToFix(problems) : new Set<string>();
  const total = unitPriceWithOptions(product, groups, picked) * quantity;

  const choose = (group: MenuOptionGroupView, optionId: string | null) => {
    const inGroup = new Set(group.options.map((option) => option.id));
    setPicked((current) => [
      ...current.filter((other) => !inGroup.has(other)),
      ...(optionId ? [optionId] : []),
    ]);
  };
  const toggle = (group: MenuOptionGroupView, optionId: string, on: boolean) =>
    setPicked((current) => {
      if (!on) return current.filter((other) => other !== optionId);
      const inGroup = group.options.filter((option) => current.includes(option.id)).length;
      return inGroup < group.maxSelect ? [...current, optionId] : current;
    });

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    if (problems.length > 0) {
      const first = productGroups.find((group) => groupsToFix(problems).has(group.id));
      if (first) {
        formRef.current
          ?.querySelector<HTMLInputElement>(`input[data-group="${first.id}"]:enabled`)
          ?.focus();
      }
      return;
    }
    if (onSave(picked, quantity)) onDone();
    else setNoRoom(true);
  };

  return (
    <form ref={formRef} onSubmit={save} noValidate className="flex max-h-[88dvh] flex-col">
      <div className="flex items-start gap-3 border-b border-line py-2 pr-2 pl-5">
        <div className="min-w-0 flex-1 py-1.5">
          <h2 id="options-title" className="flex items-start gap-2 text-lg font-bold">
            <SlidersHorizontal aria-hidden className="mt-1 size-5 shrink-0 text-primary" />
            <span className="min-w-0 text-pretty">{product.name}</span>
          </h2>
          <p className="pl-7 text-sm text-fg-muted tabular-nums">
            {formatVnd(locale, product.priceVnd)}
          </p>
        </div>
        <button
          type="button"
          onClick={onDone}
          aria-label={t('common.actions.close')}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-fg-muted transition hover:bg-surface-muted hover:text-fg"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>

      <div className="flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-5">
        {productGroups.length === 0 ? (
          <p className="py-10 text-center text-fg-muted">{t('qr.options.empty')}</p>
        ) : (
          productGroups.map((group) => (
            <OptionGroup
              key={group.id}
              id={`${id}-${group.id}`}
              group={group}
              picked={picked}
              invalid={toFix.has(group.id)}
              onChoose={(optionId) => choose(group, optionId)}
              onToggle={(optionId, on) => toggle(group, optionId, on)}
            />
          ))
        )}
      </div>

      <div className="space-y-3 border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {noRoom ? (
          <p
            role="alert"
            className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-on-danger-soft"
          >
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t('qr.failure.tooManyItems', { count: MAX_LINES })}
          </p>
        ) : null}
        <div
          role="group"
          aria-labelledby={`${id}-quantity`}
          className="flex items-center justify-between gap-3"
        >
          <span id={`${id}-quantity`} className="font-medium">
            {t('qr.options.quantity')}
          </span>
          <QuantityStepper name={product.name} quantity={quantity} min={1} onChange={setQuantity} />
        </div>
        {/* Full width so the total never gets cut off; the label may truncate, the price may not. */}
        <button type="submit" className={cx(buttonStyles.primary, 'w-full')}>
          {editing ? (
            <Check aria-hidden className="size-5 shrink-0" />
          ) : (
            <Plus aria-hidden className="size-5 shrink-0" />
          )}
          <span className="min-w-0 truncate">
            {t(editing ? 'qr.options.update' : 'qr.options.add')}
          </span>
          <span aria-hidden>·</span>
          <span className="shrink-0 tabular-nums">{formatVnd(locale, total)}</span>
        </button>
      </div>
    </form>
  );
}

function OptionGroup({
  id,
  group,
  picked,
  invalid,
  onChoose,
  onToggle,
}: {
  id: string;
  group: MenuOptionGroupView;
  picked: readonly string[];
  /** Too few or too many picks (after a save attempt). */
  invalid: boolean;
  onChoose: (optionId: string | null) => void;
  onToggle: (optionId: string, on: boolean) => void;
}) {
  const { t } = useI18n();
  const single = group.maxSelect === 1;
  const chosen = group.options.filter((option) => picked.includes(option.id)).length;
  const atMax = chosen >= group.maxSelect;
  return (
    <div
      role={single ? 'radiogroup' : 'group'}
      aria-labelledby={id}
      aria-describedby={`${id}-rule`}
      aria-invalid={single && invalid ? true : undefined}
      className="py-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={id} className="font-semibold text-pretty">
          {group.name}
        </h3>
        <p
          id={`${id}-rule`}
          className={cx(
            'flex items-center gap-1 text-xs',
            invalid ? 'font-semibold text-danger' : 'text-fg-muted',
          )}
        >
          {invalid ? <CircleAlert aria-hidden className="size-3.5 shrink-0" /> : null}
          {ruleText(t, group)}
        </p>
      </div>
      <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
        {single && group.minSelect === 0 ? (
          <OptionRow
            type="radio"
            name={id}
            groupId={group.id}
            label={t('qr.options.none')}
            checked={chosen === 0}
            onChange={() => onChoose(null)}
          />
        ) : null}
        {group.options.map((option) => {
          const checked = picked.includes(option.id);
          return (
            <OptionRow
              key={option.id}
              type={single ? 'radio' : 'checkbox'}
              name={single ? id : undefined}
              groupId={group.id}
              label={option.name}
              option={option}
              checked={checked}
              blocked={!checked && !single && atMax}
              invalid={!single && invalid}
              onChange={(on) => (single ? onChoose(option.id) : onToggle(option.id, on))}
            />
          );
        })}
      </ul>
    </div>
  );
}

function OptionRow({
  type,
  name,
  groupId,
  label,
  option,
  checked,
  blocked = false,
  invalid = false,
  onChange,
}: {
  type: 'radio' | 'checkbox';
  name?: string;
  groupId: string;
  label: string;
  /** Absent for the "None" choice. */
  option?: MenuOptionView;
  checked: boolean;
  /** The group already has its maximum. */
  blocked?: boolean;
  /** Checkbox groups carry the error per box (`role="group"` cannot). */
  invalid?: boolean;
  onChange: (on: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const soldOut = option ? !option.available : false;
  const disabled = (soldOut && !checked) || blocked;
  return (
    <li>
      <label
        className={cx(
          'flex min-h-12 items-center gap-3 px-3 py-2',
          disabled ? 'cursor-not-allowed text-fg-muted' : 'cursor-pointer',
        )}
      >
        <input
          type={type}
          name={name}
          data-group={groupId}
          checked={checked}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.checked)}
          className="size-5 shrink-0 accent-primary"
        />
        <span className={cx('min-w-0 flex-1 text-pretty', soldOut && 'line-through')}>{label}</span>
        {soldOut ? (
          <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold text-fg-muted">
            {t('qr.options.soldOut')}
          </span>
        ) : option && option.priceVnd > 0 ? (
          <span className="shrink-0 text-sm text-fg-muted tabular-nums">
            +{formatVnd(locale, option.priceVnd)}
          </span>
        ) : null}
      </label>
    </li>
  );
}
