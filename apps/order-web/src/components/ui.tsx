import type { ReactNode } from 'react';

export const cx = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(' ');

/** Full-page message (invalid link, paused ordering, errors) with an optional action. */
export function StateScreen({
  icon,
  title,
  description,
  action,
  footer,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <div className="grid size-16 place-items-center rounded-2xl bg-primary-soft text-on-primary-soft">
        {icon}
      </div>
      <h1 className="text-xl font-bold text-balance">{title}</h1>
      {description ? <p className="text-fg-muted text-pretty">{description}</p> : null}
      {action}
      {footer ? <div className="mt-6">{footer}</div> : null}
    </main>
  );
}

export const buttonStyles = {
  primary:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-semibold text-on-primary shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60',
  soft: 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary-soft px-4 text-sm font-semibold text-on-primary-soft transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60',
  ghost:
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium text-fg-muted transition hover:bg-surface-muted hover:text-fg',
} as const;
