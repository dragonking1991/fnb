'use client';

import { KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { changePasswordAction } from '@/app/actions/account';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input } from '@/components/ui';

type Errors = Partial<Record<'current' | 'next' | 'confirm' | 'form', string>>;

export function ChangePasswordForm() {
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setDone(false);
    const found: Errors = {};
    if (!current) found.current = t('errors.reauth_required');
    if (next.length < 10) found.next = t('staff.form.passwordTooShort');
    else if (next === current) found.next = t('account.password.unchanged');
    if (confirm !== next) found.confirm = t('account.password.mismatch');
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const result = await changePasswordAction({ currentPassword: current, newPassword: next });
    setBusy(false);
    if (result.ok) {
      setCurrent('');
      setNext('');
      setConfirm('');
      setDone(true);
      return;
    }
    setErrors(
      result.code === 'reauth_required'
        ? { current: t('errors.reauth_required') }
        : { form: t(`errors.${result.code}`) },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="mt-5 max-w-md space-y-4">
      {done ? <Notice tone="success">{t('account.password.done')}</Notice> : null}
      {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
      <Field
        label={t('account.password.current')}
        htmlFor="current-password"
        error={errors.current}
      >
        <Input
          id="current-password"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          aria-invalid={Boolean(errors.current)}
        />
      </Field>
      <Field
        label={t('account.password.new')}
        htmlFor="new-password"
        hint={t('account.password.newHint')}
        error={errors.next}
      >
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          required
          value={next}
          onChange={(e) => setNext(e.target.value)}
          aria-invalid={Boolean(errors.next)}
        />
      </Field>
      <Field
        label={t('account.password.confirm')}
        htmlFor="confirm-password"
        error={errors.confirm}
      >
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          maxLength={128}
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={Boolean(errors.confirm)}
        />
      </Field>
      <Button type="submit" disabled={busy}>
        <KeyRound className="size-4" aria-hidden="true" />
        {busy ? t('common.states.saving') : t('account.password.submit')}
      </Button>
    </form>
  );
}
