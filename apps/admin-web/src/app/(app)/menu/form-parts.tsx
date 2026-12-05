'use client';

import { X } from 'lucide-react';
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { DialogFooter } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Input, Switch, cx } from '@/components/ui';
import { amountText, parseVnd } from './menu-utils';

/**
 * Whole-đồng amount typed as text ("35000", "35.000"): grouped by thousands
 * once the field is left, so long prices are easy to check.
 */
export function PriceInput({
  value,
  onChange,
  max,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onChange: (next: string) => void;
  max: number;
}) {
  const { locale } = useI18n();
  return (
    <div className="relative">
      <Input
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          const amount = parseVnd(value, max);
          if (amount !== null) onChange(amountText(locale, amount));
        }}
        className={cx('pr-9 text-right tabular-nums', className)}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-fg-muted"
      >
        ₫
      </span>
    </div>
  );
}

/** On/off setting with its explanation beside the switch. */
export function SwitchField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const hintId = useId();
  return (
    <div className="flex items-start justify-between gap-4 rounded-md border border-line p-3">
      <div className="min-w-0">
        <p aria-hidden="true" className="text-sm font-medium text-fg">
          {label}
        </p>
        <p id={hintId} className="mt-0.5 text-xs text-fg-muted">
          {hint}
        </p>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} describedBy={hintId} />
    </div>
  );
}

/** Cancel and submit buttons of a dialog form. */
export function FormFooter({
  busy,
  onCancel,
  submitIcon,
  submitLabel,
}: {
  busy: boolean;
  onCancel: () => void;
  submitIcon: ReactNode;
  submitLabel: string;
}) {
  const { t } = useI18n();
  return (
    <DialogFooter>
      <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
        <X className="size-4" aria-hidden="true" />
        {t('common.actions.cancel')}
      </Button>
      <Button type="submit" disabled={busy}>
        {submitIcon}
        {busy ? t('common.states.saving') : submitLabel}
      </Button>
    </DialogFooter>
  );
}
