'use client';

import type { RoleView, StaffMemberView, StaffStatus } from '@fnb/contracts';
import {
  Ban,
  Building2,
  CircleCheck,
  KeyRound,
  Lock,
  Pencil,
  RotateCcw,
  Search,
  SearchX,
  Store,
  UserPen,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { resetStaffPasswordAction, updateStaffAction } from '@/app/actions/staff';
import { Dialog, DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Icon } from '@/components/icons';
import { useStepUp } from '@/components/step-up';
import { Badge, Button, Input, PageHeader, cx } from '@/components/ui';
import { roleLabel } from '@/lib/roles';
import { PasswordField } from './password-field';
import { StaffForm } from './staff-form';

type Branch = { readonly id: string; readonly name: string };
type Filter = 'all' | StaffStatus;
type Open =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit' | 'reset'; readonly member: StaffMemberView }
  | { readonly kind: 'status'; readonly member: StaffMemberView; readonly next: StaffStatus }
  | null;

const FILTERS: readonly Filter[] = ['all', 'active', 'disabled'];
const FILTER_ICONS = { all: Users, active: CircleCheck, disabled: Ban } as const;
const COLUMNS =
  'md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_9rem_minmax(10rem,auto)]';

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]![0], words.at(-1)![0]] : [name.trim()[0]];
  return letters.join('').toUpperCase();
}

export function StaffManager({
  staff,
  roles,
  branches,
}: {
  staff: readonly StaffMemberView[];
  roles: readonly RoleView[];
  branches: readonly Branch[];
}) {
  const { t, locale } = useI18n();
  const stepUp = useStepUp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canGrantAllBranches = staff.find((s) => s.isSelf)?.allBranches ?? false;
  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);
  const counts = useMemo(
    () => ({
      all: staff.length,
      active: staff.filter((s) => s.status === 'active').length,
      disabled: staff.filter((s) => s.status === 'disabled').length,
    }),
    [staff],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale);
    return staff.filter(
      (s) =>
        (filter === 'all' || s.status === filter) &&
        (!needle ||
          s.displayName.toLocaleLowerCase(locale).includes(needle) ||
          s.username.includes(needle)),
    );
  }, [staff, query, filter, locale]);

  const close = () => setOpen(null);
  const done = (message: string) => {
    setOpen(null);
    setNotice(message);
  };

  return (
    <>
      <PageHeader
        title={t('staff.title')}
        description={t('staff.description')}
        icon={<Icon name="users" className="size-6" />}
        actions={
          <Button
            onClick={() => {
              setNotice(null);
              setOpen({ kind: 'create' });
            }}
          >
            <UserPlus className="size-4" aria-hidden="true" />
            {t('staff.add')}
          </Button>
        }
      />

      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{notice}</Notice>
        </div>
      ) : null}

      <div className="mb-3 flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-3 left-3 size-5 text-fg-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('staff.searchPlaceholder')}
            aria-label={t('common.actions.search')}
            className="pl-10"
          />
        </div>
        <div
          role="group"
          aria-label={t('staff.filter.label')}
          className="inline-flex self-start rounded-md border border-line bg-surface p-1 md:self-auto"
        >
          {FILTERS.map((f) => {
            const FilterIcon = FILTER_ICONS[f];
            return (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={cx(
                  'inline-flex min-h-9 items-center gap-1.5 rounded px-3 text-sm font-medium',
                  filter === f ? 'bg-primary text-on-primary' : 'text-fg-muted hover:text-fg',
                )}
              >
                <FilterIcon className="size-4" aria-hidden="true" />
                {t(`staff.filter.${f}`)}
                <span className="text-xs opacity-80">{counts[f]}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="mb-2 text-xs text-fg-muted" aria-live="polite">
        {t('staff.total', { shown: visible.length, total: staff.length })}
      </p>

      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <div
          className={cx(
            'hidden gap-4 border-b border-line bg-surface-muted px-4 py-2 text-xs font-semibold tracking-wide text-fg-muted uppercase md:grid',
            COLUMNS,
          )}
        >
          <span>{t('staff.columns.member')}</span>
          <span>{t('staff.columns.roles')}</span>
          <span>{t('staff.columns.branches')}</span>
          <span>{t('staff.columns.status')}</span>
          <span className="text-right">{t('staff.columns.actions')}</span>
        </div>
        {visible.length === 0 ? (
          <p className="flex flex-col items-center gap-2 p-8 text-center text-sm text-fg-muted">
            <SearchX className="size-8" aria-hidden="true" />
            {t('staff.empty')}
          </p>
        ) : null}
        <ul className="divide-y divide-line">
          {visible.map((m) => {
            const active = m.status === 'active';
            return (
              <li
                key={m.id}
                className={cx('grid gap-3 px-4 py-4 md:items-center md:gap-4', COLUMNS)}
              >
                <div className={cx('flex min-w-0 items-center gap-3', !active && 'opacity-60')}>
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-on-primary-soft"
                  >
                    {initials(m.displayName)}
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-fg">
                      <span className="truncate">{m.displayName}</span>
                      {m.isSelf ? <Badge tone="info">{t('staff.you')}</Badge> : null}
                    </p>
                    <p className="truncate font-mono text-xs text-fg-muted">@{m.username}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {m.roles.map((r) => (
                    <Badge key={r.id} tone={r.isSystem ? 'neutral' : 'primary'}>
                      {roleLabel(t, r)}
                    </Badge>
                  ))}
                </div>
                <div className="text-sm text-fg">
                  {m.allBranches ? (
                    <Badge tone="info" icon={<Building2 className="size-3" aria-hidden="true" />}>
                      {t('staff.form.allBranches')}
                    </Badge>
                  ) : (
                    <span className="inline-flex items-start gap-1.5">
                      <Store
                        className="mt-0.5 size-3.5 shrink-0 text-fg-muted"
                        aria-hidden="true"
                      />
                      {m.branchIds
                        .map((id) => branchName.get(id) ?? t('staff.unknownBranch'))
                        .join(', ')}
                    </span>
                  )}
                </div>
                <div>
                  {active ? (
                    <Badge
                      tone="success"
                      icon={<CircleCheck className="size-3" aria-hidden="true" />}
                    >
                      {t('staff.status.active')}
                    </Badge>
                  ) : (
                    <Badge tone="neutral" icon={<Ban className="size-3" aria-hidden="true" />}>
                      {t('staff.status.disabled')}
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-1 md:justify-end">
                  {m.manageable ? (
                    <>
                      <Button
                        variant="secondary"
                        className="min-h-9 px-3"
                        aria-label={`${t('staff.actions.edit')}: ${m.displayName}`}
                        onClick={() => {
                          setNotice(null);
                          setOpen({ kind: 'edit', member: m });
                        }}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                        {t('staff.actions.edit')}
                      </Button>
                      {active ? null : (
                        <Button
                          variant="ghost"
                          className="min-h-9 px-3"
                          aria-label={`${t('staff.actions.enable')}: ${m.displayName}`}
                          onClick={() => {
                            setNotice(null);
                            setOpen({ kind: 'status', member: m, next: 'active' });
                          }}
                        >
                          <RotateCcw className="size-4" aria-hidden="true" />
                          {t('staff.actions.enable')}
                        </Button>
                      )}
                    </>
                  ) : (
                    <p
                      className="flex items-center gap-1.5 text-xs text-fg-muted"
                      title={t(m.isSelf ? 'staff.locked.self' : 'staff.locked.stronger')}
                    >
                      <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                      <span aria-hidden="true">
                        {t(m.isSelf ? 'staff.locked.selfShort' : 'staff.locked.strongerShort')}
                      </span>
                      <span className="sr-only">
                        {t(m.isSelf ? 'staff.locked.self' : 'staff.locked.stronger')}
                      </span>
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <Dialog
        open={open?.kind === 'create' || open?.kind === 'edit'}
        onClose={close}
        size="lg"
        icon={
          open?.kind === 'edit' ? (
            <UserPen className="size-5" aria-hidden="true" />
          ) : (
            <UserPlus className="size-5" aria-hidden="true" />
          )
        }
        title={
          open?.kind === 'edit'
            ? t('staff.form.editTitle', { name: open.member.displayName })
            : t('staff.form.createTitle')
        }
      >
        <StaffForm
          member={open?.kind === 'edit' ? open.member : null}
          roles={roles}
          branches={branches}
          canGrantAllBranches={canGrantAllBranches}
          runWithStepUp={stepUp.run}
          onCancel={close}
          onDone={done}
          onAccountAction={(member, action) =>
            setOpen(
              action === 'reset'
                ? { kind: 'reset', member }
                : {
                    kind: 'status',
                    member,
                    next: member.status === 'active' ? 'disabled' : 'active',
                  },
            )
          }
        />
      </Dialog>

      <Dialog
        open={open?.kind === 'reset'}
        onClose={close}
        icon={<KeyRound className="size-5" aria-hidden="true" />}
        title={
          open?.kind === 'reset' ? t('staff.reset.title', { name: open.member.displayName }) : ''
        }
        description={
          open?.kind === 'reset'
            ? t('staff.reset.description', { name: open.member.displayName })
            : undefined
        }
      >
        {open?.kind === 'reset' ? (
          <ResetPasswordForm
            member={open.member}
            runWithStepUp={stepUp.run}
            onCancel={close}
            onDone={done}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={open?.kind === 'status'}
        onClose={close}
        size="sm"
        tone={open?.kind === 'status' && open.next === 'disabled' ? 'danger' : 'primary'}
        icon={
          open?.kind === 'status' && open.next === 'active' ? (
            <RotateCcw className="size-5" aria-hidden="true" />
          ) : (
            <Ban className="size-5" aria-hidden="true" />
          )
        }
        title={
          open?.kind === 'status'
            ? t(open.next === 'disabled' ? 'staff.disable.title' : 'staff.enable.title', {
                name: open.member.displayName,
              })
            : ''
        }
        description={
          open?.kind === 'status'
            ? t(
                open.next === 'disabled' ? 'staff.disable.description' : 'staff.enable.description',
                { name: open.member.displayName },
              )
            : undefined
        }
      >
        {open?.kind === 'status' ? (
          <StatusForm
            member={open.member}
            next={open.next}
            runWithStepUp={stepUp.run}
            onCancel={close}
            onDone={done}
          />
        ) : null}
      </Dialog>

      {stepUp.dialog}
    </>
  );
}

type StepUpRun = ReturnType<typeof useStepUp>['run'];

function ResetPasswordForm({
  member,
  runWithStepUp,
  onCancel,
  onDone,
}: {
  member: StaffMemberView;
  runWithStepUp: StepUpRun;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 10) {
      setError(t('staff.form.passwordTooShort'));
      return;
    }
    setBusy(true);
    const result = await runWithStepUp((currentPassword) =>
      resetStaffPasswordAction(member.id, {
        password,
        ...(currentPassword ? { currentPassword } : {}),
      }),
    );
    setBusy(false);
    if (result === null) return;
    if (result.ok) onDone(t('staff.reset.done', { name: member.displayName }));
    else setError(t(`errors.${result.code}`));
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        <PasswordField
          id="reset-password"
          label={t('staff.reset.password')}
          hint={t('staff.form.passwordHint')}
          error={error ?? undefined}
          value={password}
          onChange={setPassword}
          focusFirst
        />
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          <KeyRound className="size-4" aria-hidden="true" />
          {busy ? t('common.states.saving') : t('staff.reset.confirm')}
        </Button>
      </DialogFooter>
    </form>
  );
}

function StatusForm({
  member,
  next,
  runWithStepUp,
  onCancel,
  onDone,
}: {
  member: StaffMemberView;
  next: StaffStatus;
  runWithStepUp: StepUpRun;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const disabling = next === 'disabled';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const result = await runWithStepUp((currentPassword) =>
      updateStaffAction(member.id, {
        status: next,
        ...(currentPassword ? { currentPassword } : {}),
      }),
    );
    setBusy(false);
    if (result === null) return;
    if (result.ok)
      onDone(
        t(disabling ? 'staff.disable.done' : 'staff.enable.done', { name: member.displayName }),
      );
    else setError(t(`errors.${result.code}`));
  };

  return (
    <form onSubmit={submit}>
      {error ? (
        <DialogBody>
          <Notice tone="danger">{error}</Notice>
        </DialogBody>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy} data-autofocus>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" variant={disabling ? 'danger' : 'primary'} disabled={busy}>
          {disabling ? (
            <Ban className="size-4" aria-hidden="true" />
          ) : (
            <RotateCcw className="size-4" aria-hidden="true" />
          )}
          {busy
            ? t('common.states.saving')
            : t(disabling ? 'staff.disable.confirm' : 'staff.enable.confirm')}
        </Button>
      </DialogFooter>
    </form>
  );
}
