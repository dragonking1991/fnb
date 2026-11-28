'use client';

import { KeyRound, ShieldAlert, X } from 'lucide-react';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Dialog, DialogBody, DialogFooter, Notice } from './dialog';
import { useI18n } from './i18n-provider';
import { Button, Field, Input } from './ui';

type Outcome = { readonly ok: boolean; readonly code?: string };

/**
 * Sensitive changes are answered with `reauth_required` until the user
 * re-enters their own password (the API then allows them for a few minutes).
 * `run` performs the action, asks for the password when needed and retries;
 * a wrong password asks again. Resolves to null when the user cancels.
 */
export function useStepUp(): {
  run: <R extends Outcome>(action: (currentPassword?: string) => Promise<R>) => Promise<R | null>;
  dialog: ReactNode;
} {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [password, setPassword] = useState('');
  const resolverRef = useRef<((password: string | null) => void) | null>(null);

  const ask = useCallback(
    (afterWrongPassword: boolean) =>
      new Promise<string | null>((resolve) => {
        resolverRef.current = resolve;
        setPassword('');
        setWrong(afterWrongPassword);
        setOpen(true);
      }),
    [],
  );

  const settle = (value: string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setOpen(false);
    resolve?.(value);
  };

  const run = useCallback(
    async <R extends Outcome>(action: (currentPassword?: string) => Promise<R>) => {
      let result = await action();
      let attempts = 0;
      while (!result.ok && result.code === 'reauth_required') {
        const entered = await ask(attempts > 0);
        if (entered === null) return null;
        result = await action(entered);
        attempts += 1;
      }
      return result;
    },
    [ask],
  );

  const dialog = (
    <Dialog
      open={open}
      onClose={() => settle(null)}
      title={t('auth.stepUp.title')}
      description={t('auth.stepUp.description')}
      size="sm"
      tone="warning"
      icon={<ShieldAlert className="size-5" aria-hidden="true" />}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (password) settle(password);
        }}
      >
        <DialogBody>
          {wrong ? <Notice tone="danger">{t('errors.reauth_required')}</Notice> : null}
          <Field label={t('auth.stepUp.password')} htmlFor="step-up-password">
            <Input
              id="step-up-password"
              type="password"
              autoComplete="current-password"
              data-autofocus
              required
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => settle(null)}>
            <X className="size-4" aria-hidden="true" />
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={!password}>
            <KeyRound className="size-4" aria-hidden="true" />
            {t('auth.stepUp.confirm')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );

  return { run, dialog };
}
