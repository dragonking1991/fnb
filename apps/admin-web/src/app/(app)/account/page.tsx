import { CircleUserRound, KeyRound, ShieldCheck, Store, UserRound } from 'lucide-react';
import type { Metadata } from 'next';
import { Badge, Card, PageHeader } from '@/components/ui';
import { roleLabel } from '@/lib/roles';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { ChangePasswordForm } from './change-password-form';

export const metadata: Metadata = { title: 'Account' };

export default async function AccountPage() {
  const config = await getAppConfig();
  const { t } = await getI18n();
  return (
    <>
      <PageHeader
        title={t('account.title')}
        description={t('account.description')}
        icon={<CircleUserRound className="size-6" strokeWidth={1.75} />}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <Card>
          <p className="flex items-center gap-2 text-lg font-semibold text-fg">
            <UserRound className="size-5 text-fg-muted" aria-hidden="true" />
            {config.user.displayName}
          </p>
          <p className="mt-1 flex items-center gap-2 text-sm text-fg-muted">
            <Store className="size-4" aria-hidden="true" />
            {config.tenant.name}
          </p>
          <h2 className="mt-5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-fg-muted uppercase">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            {t('account.roles')}
          </h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {config.user.roles.map((role) => (
              <Badge key={role.key} tone={role.isSystem ? 'neutral' : 'primary'}>
                {roleLabel(t, role)}
              </Badge>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-fg">
            <KeyRound className="size-5 text-fg-muted" aria-hidden="true" />
            {t('account.password.title')}
          </h2>
          <p className="mt-1 text-sm text-fg-muted">{t('account.password.description')}</p>
          <ChangePasswordForm />
        </Card>
      </div>
    </>
  );
}
