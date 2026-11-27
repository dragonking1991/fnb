import { LogOut } from 'lucide-react';
import { logoutAction } from '@/app/actions/session';
import type { Translate } from '@/lib/i18n';
import type { ThemePreference } from '@/lib/server-context';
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
  roles: readonly string[];
}) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-end gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:px-8">
      <PreferenceControls theme={theme} />
      <div className="hidden h-8 w-px bg-line sm:block" aria-hidden="true" />
      <div className="hidden text-right sm:block">
        <p className="text-sm font-semibold text-fg">{displayName}</p>
        <p className="text-xs text-fg-muted">{roles.map((r) => t(`roles.${r}`)).join(', ')}</p>
      </div>
      <form action={logoutAction}>
        <button
          type="submit"
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium text-fg-muted hover:bg-surface-muted hover:text-fg"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span className="hidden md:inline">{t('common.actions.signOut')}</span>
        </button>
      </form>
    </header>
  );
}
