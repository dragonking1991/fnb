import type { AppConfig } from '@fnb/contracts';
import type { ThemePreference, Translate } from '@fnb/web-kit';
import { CircleUserRound, LogOut } from 'lucide-react';
import Link from 'next/link';
import { logoutAction } from '@/app/actions/session';
import { roleLabel } from '@/lib/roles';
import { PreferenceControls } from './preference-controls';

export function Topbar({
  t,
  theme,
  displayName,
  roles,
}: {
  t: Translate;
  theme: ThemePreference;
  displayName: string;
  roles: AppConfig['user']['roles'];
}) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-end gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:px-8 print:hidden">
      <PreferenceControls theme={theme} />
      <div className="hidden h-8 w-px bg-line sm:block" aria-hidden="true" />
      <Link
        href="/account"
        className="flex min-h-10 items-center gap-2 rounded-md px-2 hover:bg-surface-muted"
      >
        <span className="sr-only">{t('account.open')}: </span>
        <span className="hidden text-right sm:block">
          <span className="block text-sm font-semibold text-fg">{displayName}</span>
          <span className="block text-xs text-fg-muted">
            {roles.map((r) => roleLabel(t, r)).join(', ')}
          </span>
        </span>
        <CircleUserRound className="size-6 text-fg-muted sm:hidden" aria-hidden="true" />
      </Link>
      <form action={logoutAction}>
        <button
          type="submit"
          aria-label={t('common.actions.signOut')}
          title={t('common.actions.signOut')}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium text-fg-muted hover:bg-surface-muted hover:text-fg"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span className="hidden md:inline">{t('common.actions.signOut')}</span>
        </button>
      </form>
    </header>
  );
}
