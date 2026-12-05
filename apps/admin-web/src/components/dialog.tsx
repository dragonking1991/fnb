'use client';

import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useI18n } from './i18n-provider';
import { cx } from './ui';

/**
 * Modal dialog on the native <dialog>: focus trap, Escape and an inert page
 * behind it come from the browser. Content mounts only while open, so forms
 * always start fresh; mark the field to focus first with `data-autofocus`.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  size = 'md',
  icon,
  tone = 'primary',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  /** Lucide icon shown beside the title; `tone` colours it (danger for destructive steps). */
  icon?: ReactNode;
  tone?: 'primary' | 'danger' | 'warning';
  children: ReactNode;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      // The browser focuses the first control (the close button) unless told otherwise.
      element.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && element.open) {
      element.close();
      // Closing hands focus back to where this dialog was opened. On a dialog stacked over
      // another (step-up over a form) that is a busy, disabled button, so focus would drop to
      // <body>, outside the dialog that is still open: keep it in that dialog instead. With no
      // dialog left, the opener may have gone with what it acted on (a deleted row): fall back
      // to the page content.
      if (!document.activeElement || document.activeElement === document.body) {
        const stillOpen = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
        (stillOpen[stillOpen.length - 1] ?? document.getElementById('main'))?.focus();
      }
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      // Focusable only from script, as the fallback target above.
      tabIndex={-1}
      // Only browser-initiated closes (Escape) report back; closing via `open` is already known.
      onClose={() => {
        if (open) onClose();
      }}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={cx(
        'm-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-hidden rounded-xl border border-line bg-surface p-0 text-fg shadow-2xl outline-none',
        size === 'sm' ? 'max-w-md' : size === 'md' ? 'max-w-xl' : 'max-w-3xl',
      )}
    >
      {open ? (
        <div className="flex max-h-[90dvh] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            {icon ? (
              <span
                aria-hidden="true"
                className={cx(
                  'inline-flex shrink-0 rounded-lg p-2',
                  tone === 'danger'
                    ? 'bg-danger-soft text-on-danger-soft'
                    : tone === 'warning'
                      ? 'bg-warning-soft text-on-warning-soft'
                      : 'bg-primary-soft text-on-primary-soft',
                )}
              >
                {icon}
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-lg font-bold text-fg">
                {title}
              </h2>
              {description ? (
                <p id={descriptionId} className="mt-1 text-sm text-fg-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.actions.close')}
              className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </header>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

export function DialogBody({ children }: { children: ReactNode }) {
  return <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">{children}</div>;
}

export function DialogFooter({ children }: { children: ReactNode }) {
  return (
    <footer className="flex flex-col-reverse gap-2 border-t border-line bg-surface-muted/50 px-5 py-4 sm:flex-row sm:justify-end">
      {children}
    </footer>
  );
}

/** Form-level message inside dialogs and panels. */
export function Notice({ tone, children }: { tone: 'success' | 'danger'; children: ReactNode }) {
  return (
    <p
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cx(
        'flex items-start gap-2 rounded-md p-3 text-sm',
        tone === 'danger'
          ? 'bg-danger-soft text-on-danger-soft'
          : 'bg-success-soft text-on-success-soft',
      )}
    >
      {tone === 'danger' ? (
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      ) : (
        <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      )}
      <span>{children}</span>
    </p>
  );
}
