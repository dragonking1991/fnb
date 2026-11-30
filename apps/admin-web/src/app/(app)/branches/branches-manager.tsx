'use client';

import { FLOOR_LIMITS, type BranchAdminView, type BranchesOverview } from '@fnb/contracts';
import {
  CircleCheck,
  LayoutGrid,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RotateCcw,
  Save,
  Store,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { createBranchAction, updateBranchAction } from '@/app/actions/floor';
import { Dialog, DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Icon } from '@/components/icons';
import { useStepUp } from '@/components/step-up';
import { Badge, Button, Field, Input, PageHeader, buttonClasses, cx } from '@/components/ui';

type Open =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly branch: BranchAdminView }
  | { readonly kind: 'status'; readonly branch: BranchAdminView; readonly next: boolean }
  | null;

type StepUpRun = ReturnType<typeof useStepUp>['run'];

export function BranchesManager({
  overview,
  floorPlanLinks,
}: {
  overview: BranchesOverview;
  /** The user may open the floor plan (tables module on, `table.manage`). */
  floorPlanLinks: boolean;
}) {
  const { t } = useI18n();
  const stepUp = useStepUp();
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { branches, canManage } = overview;
  const activeCount = branches.filter((b) => b.isActive).length;
  const atLimit = branches.length >= FLOOR_LIMITS.branchesPerTenant;

  const show = (next: Open) => {
    setNotice(null);
    setOpen(next);
  };
  const close = () => setOpen(null);
  const done = (message: string) => {
    setOpen(null);
    setNotice(message);
  };

  return (
    <>
      <PageHeader
        title={t('branches.title')}
        description={t('branches.description')}
        icon={<Icon name="store" className="size-6" />}
        actions={
          canManage ? (
            <Button onClick={() => show({ kind: 'create' })} disabled={atLimit}>
              <Plus className="size-4" aria-hidden="true" />
              {t('branches.add')}
            </Button>
          ) : undefined
        }
      />

      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{notice}</Notice>
        </div>
      ) : null}
      {!canManage ? (
        <p className="mb-4 flex items-start gap-2 rounded-md bg-info-soft p-3 text-sm text-on-info-soft">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('branches.readOnly')}
        </p>
      ) : atLimit ? (
        <p className="mb-4 flex items-start gap-2 rounded-md bg-warning-soft p-3 text-sm text-on-warning-soft">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('branches.form.limit', { limit: FLOOR_LIMITS.branchesPerTenant })}
        </p>
      ) : null}

      <p className="mb-3 text-xs text-fg-muted">
        {t('branches.summary', { active: activeCount, total: branches.length })}
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {branches.map((b) => (
          <li key={b.id}>
            <article
              aria-label={b.name}
              className={cx(
                'flex h-full flex-col rounded-lg border bg-surface p-5 shadow-sm',
                b.isActive ? 'border-line' : 'border-dashed border-line-strong/50',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  aria-hidden="true"
                  className={cx(
                    'inline-flex shrink-0 rounded-lg p-2.5',
                    b.isActive
                      ? 'bg-primary-soft text-on-primary-soft'
                      : 'bg-surface-muted text-fg-muted opacity-70',
                  )}
                >
                  <Store className="size-5" />
                </span>
                {b.isActive ? (
                  <Badge
                    tone="success"
                    icon={<CircleCheck className="size-3" aria-hidden="true" />}
                  >
                    {t('branches.status.active')}
                  </Badge>
                ) : (
                  <Badge tone="neutral" icon={<PowerOff className="size-3" aria-hidden="true" />}>
                    {t('branches.status.inactive')}
                  </Badge>
                )}
              </div>
              <div className={cx('mt-3', !b.isActive && 'opacity-70')}>
                <h2 className="text-base font-semibold wrap-break-word text-fg">{b.name}</h2>
                <p className="mt-0.5 flex items-start gap-1.5 text-sm text-fg-muted">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span className="line-clamp-2 min-w-0 wrap-break-word">
                    {b.address ?? t('branches.noAddress')}
                  </span>
                </p>
              </div>

              <dl className="mt-4 grid flex-1 grid-cols-2 content-start gap-3">
                <div className="rounded-md bg-surface-muted px-3 py-2">
                  <dt className="flex items-center gap-1.5 text-xs text-fg-muted">
                    <LayoutGrid className="size-3.5" aria-hidden="true" />
                    {t('branches.stats.tables')}
                  </dt>
                  <dd className="text-lg font-semibold text-fg tabular-nums">{b.tableCount}</dd>
                </div>
                <div className="rounded-md bg-surface-muted px-3 py-2">
                  <dt
                    className="flex items-center gap-1.5 text-xs text-fg-muted"
                    title={t('branches.stats.staffHint')}
                  >
                    <Users className="size-3.5" aria-hidden="true" />
                    {t('branches.stats.staff')}
                  </dt>
                  <dd className="text-lg font-semibold text-fg tabular-nums">{b.staffCount}</dd>
                </div>
              </dl>

              {(floorPlanLinks && b.isActive) || canManage ? (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                  {floorPlanLinks && b.isActive ? (
                    <Link
                      href={`/tables?branch=${b.id}`}
                      className={buttonClasses('secondary', 'min-h-9 px-3')}
                      aria-label={`${t('branches.openFloor')}: ${b.name}`}
                    >
                      <LayoutGrid className="size-4" aria-hidden="true" />
                      {t('branches.openFloor')}
                    </Link>
                  ) : null}
                  {canManage ? (
                    <>
                      <Button
                        variant="secondary"
                        className="min-h-9 px-3"
                        aria-label={`${t('branches.actions.edit')}: ${b.name}`}
                        onClick={() => show({ kind: 'edit', branch: b })}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                        {t('branches.actions.edit')}
                      </Button>
                      {b.isActive ? (
                        <Button
                          variant="danger-ghost"
                          className="min-h-9 px-3"
                          aria-label={`${t('branches.actions.close')}: ${b.name}`}
                          onClick={() => show({ kind: 'status', branch: b, next: false })}
                        >
                          <Power className="size-4" aria-hidden="true" />
                          {t('branches.actions.close')}
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          className="min-h-9 px-3"
                          aria-label={`${t('branches.actions.reopen')}: ${b.name}`}
                          onClick={() => show({ kind: 'status', branch: b, next: true })}
                        >
                          <RotateCcw className="size-4" aria-hidden="true" />
                          {t('branches.actions.reopen')}
                        </Button>
                      )}
                    </>
                  ) : null}
                </div>
              ) : null}
            </article>
          </li>
        ))}
      </ul>

      <Dialog
        open={open?.kind === 'create' || open?.kind === 'edit'}
        onClose={close}
        icon={
          open?.kind === 'edit' ? (
            <Pencil className="size-5" aria-hidden="true" />
          ) : (
            <Store className="size-5" aria-hidden="true" />
          )
        }
        title={
          open?.kind === 'edit'
            ? t('branches.form.editTitle', { name: open.branch.name })
            : t('branches.form.createTitle')
        }
      >
        <BranchForm
          branch={open?.kind === 'edit' ? open.branch : null}
          onCancel={close}
          onDone={done}
        />
      </Dialog>

      <Dialog
        open={open?.kind === 'status'}
        onClose={close}
        size="sm"
        tone={open?.kind === 'status' && !open.next ? 'danger' : 'primary'}
        icon={
          open?.kind === 'status' && open.next ? (
            <RotateCcw className="size-5" aria-hidden="true" />
          ) : (
            <Power className="size-5" aria-hidden="true" />
          )
        }
        title={
          open?.kind === 'status'
            ? t(open.next ? 'branches.reopen.title' : 'branches.close.title', {
                name: open.branch.name,
              })
            : ''
        }
        description={
          open?.kind === 'status'
            ? t(open.next ? 'branches.reopen.description' : 'branches.close.description')
            : undefined
        }
      >
        {open?.kind === 'status' ? (
          <BranchStatusForm
            branch={open.branch}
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

function BranchForm({
  branch,
  onCancel,
  onDone,
}: {
  branch: BranchAdminView | null;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(branch?.name ?? '');
  const [address, setAddress] = useState(branch?.address ?? '');
  const [errors, setErrors] = useState<{ name?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const nextName = name.trim();
    const nextAddress = address.trim();
    if (!nextName) {
      setErrors({ name: t('branches.form.nameRequired') });
      return;
    }
    const changes = branch
      ? {
          ...(nextName !== branch.name ? { name: nextName } : {}),
          ...(nextAddress !== (branch.address ?? '') ? { address: nextAddress } : {}),
        }
      : { name: nextName, address: nextAddress };
    if (Object.keys(changes).length === 0) {
      onCancel();
      return;
    }
    setBusy(true);
    setErrors({});
    const result = branch
      ? await updateBranchAction(branch.id, changes)
      : await createBranchAction(changes);
    setBusy(false);
    if (result.ok) {
      onDone(t(branch ? 'branches.form.updated' : 'branches.form.created', { name: nextName }));
    } else if (result.code === 'branch_name_taken') {
      setErrors({ name: t('errors.branch_name_taken') });
    } else if (result.code === 'limit_reached') {
      setErrors({
        form: t('branches.form.limit', {
          limit: result.detail?.limit ?? FLOOR_LIMITS.branchesPerTenant,
        }),
      });
    } else {
      setErrors({ form: t(`errors.${result.code}`) });
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        <Field
          label={t('branches.form.name')}
          htmlFor="branch-name"
          hint={t('branches.form.nameHint')}
          error={errors.name}
        >
          <Input
            id="branch-name"
            data-autofocus
            required
            maxLength={120}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field
          label={t('branches.form.address')}
          htmlFor="branch-address"
          hint={t('branches.form.addressHint')}
        >
          <Input
            id="branch-address"
            maxLength={300}
            autoComplete="street-address"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {branch ? (
            <Save className="size-4" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          {busy
            ? t('common.states.saving')
            : t(branch ? 'branches.form.save' : 'branches.form.create')}
        </Button>
      </DialogFooter>
    </form>
  );
}

function BranchStatusForm({
  branch,
  next,
  runWithStepUp,
  onCancel,
  onDone,
}: {
  branch: BranchAdminView;
  next: boolean;
  runWithStepUp: StepUpRun;
  onCancel: () => void;
  onDone: (message: string) => void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await runWithStepUp((currentPassword) =>
      updateBranchAction(branch.id, {
        isActive: next,
        ...(currentPassword ? { currentPassword } : {}),
      }),
    );
    setBusy(false);
    if (result === null) return;
    if (result.ok)
      onDone(t(next ? 'branches.reopen.done' : 'branches.close.done', { name: branch.name }));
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
        <Button type="submit" variant={next ? 'primary' : 'danger'} disabled={busy}>
          {next ? (
            <RotateCcw className="size-4" aria-hidden="true" />
          ) : (
            <Power className="size-4" aria-hidden="true" />
          )}
          {busy
            ? t('common.states.saving')
            : t(next ? 'branches.reopen.confirm' : 'branches.close.confirm')}
        </Button>
      </DialogFooter>
    </form>
  );
}
