import type { AppConfig } from '@fnb/contracts';
import type { ThemePreference, Translate } from '@fnb/web-kit';
import { CircleUserRound, LogOut } from 'lucide-react';
import Link from 'next/link';
import { logoutAction } from '@/app/actions/session';
import { roleLabel } from '@/lib/roles';
import { CommandPalette } from './command-palette';
import { PreferenceControls } from './preference-controls';

export function Topbar({
  t,
  theme,
  displayName,
  roles,
  nav,
}: {
  t: Translate;
  theme: ThemePreference;
  displayName: string;
  roles: AppConfig['user']['roles'];
  nav: AppConfig['nav'];
}) {
  const roleNames = roles.map((r) => roleLabel(t, r)).join(', ');
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-1 border-b border-line bg-surface/90 pr-3 pl-16 backdrop-blur sm:gap-2 lg:px-6 print:hidden">
      <div className="min-w-11 flex-1">
        <CommandPalette nav={nav} />
      </div>
      <PreferenceControls theme={theme} compact />
      <div className="mx-1 hidden h-6 w-px shrink-0 bg-line sm:block" aria-hidden="true" />
      <Link
        href="/account"
        aria-label={`${t('account.open')}: ${displayName}${roleNames ? ` · ${roleNames}` : ''}`}
        title={`${displayName}${roleNames ? ` · ${roleNames}` : ''}`}
        className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-md px-2 hover:bg-surface-muted"
      >
        <CircleUserRound className="size-5 shrink-0 text-fg-muted" aria-hidden="true" />
        <span className="hidden max-w-40 text-left xl:block" aria-hidden="true">
          <span className="block truncate text-sm font-semibold text-fg">{displayName}</span>
          <span className="block truncate text-xs text-fg-muted">{roleNames}</span>
        </span>
      </Link>
      <form action={logoutAction} className="shrink-0">
        <button
          type="submit"
          aria-label={t('common.actions.signOut')}
          title={t('common.actions.signOut')}
          className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-md border border-line px-3 text-sm font-medium whitespace-nowrap text-fg-muted hover:bg-surface-muted hover:text-fg"
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          <span className="hidden max-w-28 truncate xl:block">{t('common.actions.signOut')}</span>
        </button>
      </form>
    </header>
  );
}
