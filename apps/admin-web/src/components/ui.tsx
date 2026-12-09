import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  SyntheticEvent,
} from 'react';

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:brightness-110 shadow-sm',
  secondary: 'bg-surface text-fg border border-line hover:bg-surface-muted',
  ghost: 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  danger: 'bg-danger text-on-danger hover:brightness-110',
  /** Destructive but secondary actions (disable account, delete role): red text, no fill. */
  'danger-ghost': 'text-danger hover:bg-danger-soft hover:text-on-danger-soft',
};

/** Button look for links (e.g. `<Link className={buttonClasses('secondary')}>`). */
export function buttonClasses(variant: Variant = 'primary', className?: string): string {
  return cx(
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    className,
  );
}

/** Click handler of a busy button: drops the click, including the form submit it would start. */
const ignoreClick = (event: SyntheticEvent) => event.preventDefault();

export function Button({
  variant = 'primary',
  busy = false,
  className,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  /**
   * Still working on its last click: ignores clicks as `disabled` does, but keeps the keyboard
   * focus, which a button loses to <body> as soon as it is disabled.
   */
  busy?: boolean;
}) {
  return (
    <button
      className={buttonClasses(variant, cx(busy && 'cursor-progress opacity-50', className))}
      aria-disabled={busy || undefined}
      onClick={busy ? ignoreClick : onClick}
      {...props}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cx('rounded-lg border border-line bg-surface p-5 shadow-sm', className)}>
      {children}
    </section>
  );
}

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'reserved';
const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-muted text-fg-muted',
  primary: 'bg-primary-soft text-on-primary-soft',
  success: 'bg-success-soft text-on-success-soft',
  warning: 'bg-warning-soft text-on-warning-soft',
  danger: 'bg-danger-soft text-on-danger-soft',
  info: 'bg-info-soft text-on-info-soft',
  reserved: 'bg-reserved-soft text-on-reserved-soft',
};

export function Badge({
  tone = 'neutral',
  children,
  icon,
}: {
  tone?: Tone;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        TONES[tone],
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cx(
        'min-h-11 w-full rounded-md border border-line-strong/40 bg-surface px-3 text-sm text-fg',
        'placeholder:text-fg-muted/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30',
        'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-fg-muted',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cx(
        'min-h-11 w-full rounded-md border border-line-strong/40 bg-surface pr-9 pl-3 text-sm text-fg',
        'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30',
        'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-fg-muted',
        className,
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-fg">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-fg-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/** Accessible switch (role="switch"); the label is always visible next to it. */
export function Switch({
  checked,
  disabled,
  onChange,
  label,
  describedBy,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
  /** Id of the text explaining the setting. */
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition',
        checked ? 'border-primary bg-primary' : 'border-line-strong/60 bg-surface-muted',
        'disabled:cursor-not-allowed disabled:opacity-50',
      )}
    >
      <span
        className={cx(
          'inline-block size-5 rounded-full bg-surface shadow transition-transform',
          checked ? 'translate-x-6' : 'translate-x-1',
        )}
      />
    </button>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  icon,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Same icon as the page's navigation entry, so pages are recognisable at a glance. */
  icon?: ReactNode;
}) {
  return (
    // Actions keep their width and move below the title as a group when space runs out.
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="flex items-start gap-3 sm:grow sm:basis-80">
        {icon ? (
          <span
            aria-hidden="true"
            className="mt-0.5 hidden shrink-0 rounded-lg bg-primary-soft p-2.5 text-on-primary-soft sm:inline-flex"
          >
            {icon}
          </span>
        ) : null}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">{title}</h1>
          {description ? (
            <p className="mt-1 max-w-3xl text-sm text-fg-muted">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap gap-2 sm:shrink-0">{actions}</div> : null}
    </div>
  );
}

export { cx };
