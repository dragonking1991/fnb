'use client';

import { CircleAlert, Store } from 'lucide-react';
import { useActionState, useState } from 'react';
import { loginAction, type LoginState } from '@/app/actions/session';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input } from '@/components/ui';

export function LoginForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [showPassword, setShowPassword] = useState(false);
  const error =
    state.error === 'rate_limited'
      ? t('auth.login.rateLimited')
      : state.error === 'unavailable'
        ? t('errors.internal_error')
        : state.error
          ? t('auth.login.invalid')
          : null;

  return (
    <form action={action} className="space-y-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md bg-danger-soft p-3 text-sm text-on-danger-soft"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}
      <Field
        label={t('auth.login.tenantCode')}
        htmlFor="tenantCode"
        hint={t('auth.login.tenantCodeHint')}
      >
        <div className="relative">
          <Store
            className="pointer-events-none absolute top-3 left-3 size-5 text-fg-muted"
            aria-hidden="true"
          />
          <Input
            id="tenantCode"
            name="tenantCode"
            className="pl-10"
            autoComplete="organization"
            autoCapitalize="none"
            spellCheck={false}
            required
            defaultValue={state.tenantCode}
          />
        </div>
      </Field>
      <Field label={t('auth.login.username')} htmlFor="username">
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={state.username}
        />
      </Field>
      <Field label={t('auth.login.password')} htmlFor="password">
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            className="pr-24"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute top-1.5 right-1.5 min-h-8 rounded px-2 text-xs font-medium text-primary hover:bg-primary-soft"
          >
            {showPassword ? t('auth.login.hidePassword') : t('auth.login.showPassword')}
          </button>
        </div>
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? t('common.states.loading') : t('auth.login.submit')}
      </Button>
    </form>
  );
}
