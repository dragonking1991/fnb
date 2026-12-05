'use client';

import { Minus, Plus } from 'lucide-react';
import { MAX_QUANTITY } from '@/lib/cart';
import { useI18n } from './i18n-provider';

/**
 * −/+ control with 44px touch targets. With the default `min` of 0, going
 * below 1 removes the item. Limits use `aria-disabled` so the pressed button
 * keeps focus when it reaches one.
 */
export function QuantityStepper({
  name,
  quantity,
  onChange,
  min = 0,
}: {
  name: string;
  quantity: number;
  onChange: (quantity: number) => void;
  min?: number;
}) {
  const { t } = useI18n();
  const canDecrease = quantity > min;
  const canIncrease = quantity < MAX_QUANTITY;
  return (
    <div className="inline-flex shrink-0 items-center rounded-lg border border-line bg-surface">
      <button
        type="button"
        aria-label={`${t('qr.decrease')}: ${name}`}
        aria-disabled={!canDecrease}
        onClick={() => {
          if (canDecrease) onChange(quantity - 1);
        }}
        className="grid size-11 place-items-center rounded-l-lg text-fg-muted transition hover:bg-surface-muted hover:text-fg aria-disabled:cursor-not-allowed aria-disabled:opacity-40"
      >
        <Minus aria-hidden className="size-4" />
      </button>
      <span className="min-w-7 text-center font-semibold tabular-nums">{quantity}</span>
      <button
        type="button"
        aria-label={`${t('qr.increase')}: ${name}`}
        aria-disabled={!canIncrease}
        onClick={() => {
          if (canIncrease) onChange(quantity + 1);
        }}
        className="grid size-11 place-items-center rounded-r-lg text-primary transition hover:bg-surface-muted aria-disabled:cursor-not-allowed aria-disabled:opacity-40"
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}
