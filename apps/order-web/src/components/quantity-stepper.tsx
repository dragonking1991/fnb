'use client';

import { Minus, Plus } from 'lucide-react';
import { MAX_QUANTITY } from '@/lib/cart';
import { useI18n } from './i18n-provider';

/** −/+ control with 44px touch targets; going below 1 removes the item. */
export function QuantityStepper({
  name,
  quantity,
  onChange,
}: {
  name: string;
  quantity: number;
  onChange: (quantity: number) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="inline-flex shrink-0 items-center rounded-lg border border-line bg-surface">
      <button
        type="button"
        aria-label={`${t('qr.decrease')}: ${name}`}
        onClick={() => onChange(quantity - 1)}
        className="grid size-11 place-items-center rounded-l-lg text-fg-muted transition hover:bg-surface-muted hover:text-fg"
      >
        <Minus aria-hidden className="size-4" />
      </button>
      <span className="min-w-7 text-center font-semibold tabular-nums">{quantity}</span>
      <button
        type="button"
        aria-label={`${t('qr.increase')}: ${name}`}
        disabled={quantity >= MAX_QUANTITY}
        onClick={() => onChange(quantity + 1)}
        className="grid size-11 place-items-center rounded-r-lg text-primary transition hover:bg-surface-muted disabled:opacity-40"
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}
