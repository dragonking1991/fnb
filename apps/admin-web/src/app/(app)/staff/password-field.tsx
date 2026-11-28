'use client';

import { Check, Copy, Eye, EyeOff, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input, cx } from '@/components/ui';

// No look-alikes (0/O, 1/l/I) so a password read aloud or copied by hand works first time.
const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 15 random characters in three groups (≈ 87 bits), e.g. `x7Kp2-Qm9aT-r4Wd8`. */
export function generatePassword(): string {
  // Rejection sampling keeps every character equally likely.
  const limit = 256 - (256 % ALPHABET.length);
  const chars: string[] = [];
  while (chars.length < 15) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      if (byte < limit && chars.length < 15) chars.push(ALPHABET[byte % ALPHABET.length]!);
    }
  }
  return [0, 5, 10].map((start) => chars.slice(start, start + 5).join('')).join('-');
}

export function PasswordField({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  focusFirst = false,
}: {
  id: string;
  label: string;
  hint: string;
  error?: string | undefined;
  value: string;
  onChange: (value: string) => void;
  /** Focus this field when its dialog opens. */
  focusFirst?: boolean;
}) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const generate = () => {
    onChange(generatePassword());
    setVisible(true);
    setCopied(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            id={id}
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            spellCheck={false}
            minLength={10}
            maxLength={128}
            required
            value={value}
            {...(focusFirst ? { 'data-autofocus': true } : {})}
            onChange={(event) => {
              onChange(event.target.value);
              setCopied(false);
            }}
            aria-invalid={Boolean(error)}
            className={cx('pr-11 font-mono', error && 'border-danger')}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={t(visible ? 'auth.login.hidePassword' : 'auth.login.showPassword')}
            aria-pressed={visible}
            className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded text-fg-muted hover:text-fg"
          >
            {visible ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={copy}
          disabled={!value}
          aria-label={t(copied ? 'staff.form.copied' : 'staff.form.copy')}
          title={t(copied ? 'staff.form.copied' : 'staff.form.copy')}
          className="px-3"
        >
          {copied ? (
            <Check className="size-4 text-success" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
        </Button>
      </div>
      <button
        type="button"
        onClick={generate}
        className="inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-medium text-primary hover:underline"
      >
        <Sparkles className="size-4" aria-hidden="true" />
        {t('staff.form.generate')}
      </button>
    </Field>
  );
}
