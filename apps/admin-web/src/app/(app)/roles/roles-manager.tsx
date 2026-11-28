'use client';

import {
  MODULE_CATALOG,
  PERMISSIONS,
  PERMISSION_KEYS,
  type ModuleKey,
  type PermissionKey,
  type RoleView,
} from '@fnb/contracts';
import {
  Check,
  Copy,
  Lock,
  Minus,
  Plus,
  Save,
  ShieldCheck,
  ShieldPlus,
  Trash2,
  TriangleAlert,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createRoleAction, deleteRoleAction, updateRoleAction } from '@/app/actions/staff';
import { Dialog, DialogFooter, Notice } from '@/components/dialog';
import { Icon } from '@/components/icons';
import { useI18n } from '@/components/i18n-provider';
import { useStepUp } from '@/components/step-up';
import { Badge, Button, Card, Field, Input, PageHeader, cx } from '@/components/ui';
import { isSensitivePermission, roleLabel } from '@/lib/roles';

type Selection = { readonly kind: 'role'; readonly id: string } | NewRole;
type NewRole = {
  readonly kind: 'new';
  readonly seq: number;
  readonly name: string;
  readonly permissions: readonly PermissionKey[];
};

/** Permissions grouped by the feature module that owns them, in catalog order. */
const GROUPS = MODULE_CATALOG.map((m) => ({
  module: m,
  permissions: PERMISSION_KEYS.filter((p) => PERMISSIONS[p].module === m.key),
})).filter((g) => g.permissions.length > 0);

export function RolesManager({
  roles,
  grantable,
  enabledModules,
}: {
  roles: readonly RoleView[];
  grantable: readonly PermissionKey[];
  enabledModules: readonly ModuleKey[];
}) {
  const { t } = useI18n();
  const stepUp = useStepUp();
  const [selection, setSelection] = useState<Selection | null>(
    roles[0] ? { kind: 'role', id: roles[0].id } : null,
  );
  const [dirty, setDirty] = useState(false);
  const [pendingSelection, setPendingSelection] = useState<Selection | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const grantableSet = useMemo(() => new Set(grantable), [grantable]);

  const select = (next: Selection) => {
    if (dirty) setPendingSelection(next);
    else {
      setNotice(null);
      setSelection(next);
    }
  };
  const startNew = (name: string, permissions: readonly PermissionKey[]) =>
    select({
      kind: 'new',
      seq: Date.now(),
      name,
      permissions: permissions.filter((p) => grantableSet.has(p)),
    });

  const selectedRole =
    selection?.kind === 'role' ? roles.find((r) => r.id === selection.id) : undefined;
  const system = roles.filter((r) => r.isSystem);
  const custom = roles.filter((r) => !r.isSystem);

  const listItem = (role: RoleView) => {
    const current = selection?.kind === 'role' && selection.id === role.id;
    return (
      <li key={role.id}>
        <button
          type="button"
          aria-current={current ? 'true' : undefined}
          onClick={() => select({ kind: 'role', id: role.id })}
          className={cx(
            'flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm transition',
            current
              ? 'bg-primary-soft font-semibold text-on-primary-soft'
              : 'text-fg hover:bg-surface-muted',
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {role.isSystem ? (
              <Lock className="size-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
            ) : (
              <ShieldCheck className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            )}
            <span className="truncate">{roleLabel(t, role)}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-fg-muted">
            <Users className="size-3.5" aria-hidden="true" />
            <span className="sr-only">{t('roleEditor.members', { count: role.memberCount })}</span>
            <span aria-hidden="true">{role.memberCount}</span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title={t('roleEditor.title')}
        icon={<Icon name="shield" className="size-6" />}
        description={t('roleEditor.description')}
        actions={
          <Button onClick={() => startNew('', [])}>
            <Plus className="size-4" aria-hidden="true" />
            {t('roleEditor.create')}
          </Button>
        }
      />
      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{notice}</Notice>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <nav aria-label={t('roleEditor.listLabel')} className="space-y-4">
          <Card className="p-3">
            <h2 className="flex items-center gap-1.5 px-3 pb-1 text-xs font-semibold tracking-wide text-fg-muted uppercase">
              <Lock className="size-3.5" aria-hidden="true" />
              {t('roleEditor.system')}
            </h2>
            <ul className="space-y-0.5">{system.map(listItem)}</ul>
          </Card>
          <Card className="p-3">
            <h2 className="flex items-center gap-1.5 px-3 pb-1 text-xs font-semibold tracking-wide text-fg-muted uppercase">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {t('roleEditor.custom')}
            </h2>
            {custom.length === 0 && selection?.kind !== 'new' ? (
              <p className="flex items-center gap-2 px-3 py-2 text-sm text-fg-muted">
                <ShieldPlus className="size-4" aria-hidden="true" />
                {t('common.states.empty')}
              </p>
            ) : null}
            <ul className="space-y-0.5">
              {custom.map(listItem)}
              {selection?.kind === 'new' ? (
                <li>
                  <span
                    aria-current="true"
                    className="flex min-h-11 items-center gap-2 rounded-md bg-primary-soft px-3 text-sm font-semibold text-on-primary-soft"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    {selection.name || t('roleEditor.newRole')}
                  </span>
                </li>
              ) : null}
            </ul>
          </Card>
        </nav>

        {selection?.kind === 'new' ? (
          <RoleEditor
            key={`new-${selection.seq}`}
            roleView={null}
            initialName={selection.name}
            initialPermissions={selection.permissions}
            grantable={grantableSet}
            enabledModules={enabledModules}
            runWithStepUp={stepUp.run}
            onDirtyChange={setDirty}
            onDuplicate={startNew}
            onSaved={(message, id) => {
              setDirty(false);
              setNotice(message);
              setSelection(id ? { kind: 'role', id } : null);
            }}
            onCancel={() => {
              setDirty(false);
              setSelection(roles[0] ? { kind: 'role', id: roles[0].id } : null);
            }}
          />
        ) : selectedRole ? (
          <RoleEditor
            key={selectedRole.id}
            roleView={selectedRole}
            initialName={selectedRole.name}
            initialPermissions={selectedRole.permissions}
            grantable={grantableSet}
            enabledModules={enabledModules}
            runWithStepUp={stepUp.run}
            onDirtyChange={setDirty}
            onDuplicate={startNew}
            onSaved={(message, id) => {
              setDirty(false);
              setNotice(message);
              setSelection(
                id ? { kind: 'role', id } : roles[0] ? { kind: 'role', id: roles[0].id } : null,
              );
            }}
            onCancel={() => setDirty(false)}
          />
        ) : (
          <Card>
            <p className="text-sm text-fg-muted">{t('common.states.loading')}</p>
          </Card>
        )}
      </div>

      <Dialog
        open={pendingSelection !== null}
        onClose={() => setPendingSelection(null)}
        size="sm"
        tone="warning"
        icon={<TriangleAlert className="size-5" aria-hidden="true" />}
        title={t('roleEditor.discardTitle')}
        description={t('roleEditor.discardDescription')}
      >
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setPendingSelection(null)}
            data-autofocus
          >
            <X className="size-4" aria-hidden="true" />
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              setDirty(false);
              setNotice(null);
              setSelection(pendingSelection);
              setPendingSelection(null);
            }}
          >
            <Undo2 className="size-4" aria-hidden="true" />
            {t('roleEditor.discard')}
          </Button>
        </DialogFooter>
      </Dialog>

      {stepUp.dialog}
    </>
  );
}

type StepUpRun = ReturnType<typeof useStepUp>['run'];

function RoleEditor({
  roleView: role,
  initialName,
  initialPermissions,
  grantable,
  enabledModules,
  runWithStepUp,
  onDirtyChange,
  onDuplicate,
  onSaved,
  onCancel,
}: {
  roleView: RoleView | null;
  initialName: string;
  initialPermissions: readonly PermissionKey[];
  grantable: ReadonlySet<PermissionKey>;
  enabledModules: readonly ModuleKey[];
  runWithStepUp: StepUpRun;
  onDirtyChange: (dirty: boolean) => void;
  onDuplicate: (name: string, permissions: readonly PermissionKey[]) => void;
  onSaved: (message: string, selectId: string | null) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const creating = role === null;
  const editable = creating || role.editable;
  const [name, setName] = useState(initialName);
  const [permissions, setPermissions] = useState<ReadonlySet<PermissionKey>>(
    () => new Set(initialPermissions),
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const permissionsChanged =
    permissions.size !== initialPermissions.length ||
    initialPermissions.some((p) => !permissions.has(p));
  const dirty = editable && (creating || name.trim() !== initialName || permissionsChanged);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const set = (keys: readonly PermissionKey[], on: boolean) =>
    setPermissions((current) => {
      const next = new Set(current);
      for (const key of keys) {
        if (!grantable.has(key)) continue;
        if (on) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  const reset = () => {
    setName(initialName);
    setPermissions(new Set(initialPermissions));
    setNameError(null);
    setFormError(null);
    onCancel();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(t('roleEditor.nameRequired'));
      return;
    }
    setNameError(null);
    setBusy(true);
    const ordered = PERMISSION_KEYS.filter((p) => permissions.has(p));
    const withPassword = (currentPassword?: string) => (currentPassword ? { currentPassword } : {});
    const result = await runWithStepUp(async (currentPassword) => {
      if (role)
        return updateRoleAction(role.id, {
          ...(trimmed !== initialName ? { name: trimmed } : {}),
          ...(permissionsChanged ? { permissions: ordered } : {}),
          ...withPassword(currentPassword),
        });
      const created = await createRoleAction({
        name: trimmed,
        permissions: ordered,
        ...withPassword(currentPassword),
      });
      return created.ok ? { ok: true as const, id: created.data.id } : created;
    });
    setBusy(false);
    if (result === null) return;
    if (result.ok) {
      onSaved(
        t(creating ? 'roleEditor.created' : 'roleEditor.saved', { name: trimmed }),
        'id' in result ? result.id : (role?.id ?? null),
      );
      return;
    }
    if (result.code === 'role_name_taken') setNameError(t('errors.role_name_taken'));
    else setFormError(t(`errors.${result.code}`));
  };

  const remove = async () => {
    if (!role) return;
    setBusy(true);
    const result = await deleteRoleAction(role.id);
    setBusy(false);
    setConfirmDelete(false);
    if (result.ok) onSaved(t('roleEditor.deleted', { name: role.name }), null);
    else setFormError(t(`errors.${result.code}`));
  };

  const title = role ? roleLabel(t, role) : name.trim() || t('roleEditor.newRole');

  return (
    <form onSubmit={submit} noValidate className="min-w-0">
      <Card className="p-0">
        <header className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-fg">{title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={role?.isSystem ? 'neutral' : 'primary'}>
                {t(role?.isSystem ? 'roleEditor.system' : 'roleEditor.custom')}
              </Badge>
              <Badge tone="neutral" icon={<Users className="size-3" aria-hidden="true" />}>
                {t('roleEditor.members', { count: role?.memberCount ?? 0 })}
              </Badge>
              <span className="text-xs text-fg-muted">
                {t('roleEditor.permissionCount', {
                  count: permissions.size,
                  total: PERMISSION_KEYS.length,
                })}
              </span>
            </div>
          </div>
          {role ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                onDuplicate(
                  t('roleEditor.duplicateName', { name: roleLabel(t, role) }),
                  role.permissions,
                )
              }
            >
              <Copy className="size-4" aria-hidden="true" />
              {t('roleEditor.duplicate')}
            </Button>
          ) : null}
        </header>

        <div className="space-y-5 p-5">
          {!editable ? (
            <p className="flex items-start gap-2 rounded-md bg-info-soft p-3 text-sm text-on-info-soft">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t(
                role?.isSystem
                  ? 'roleEditor.readOnly'
                  : role?.assignable && !role.holdersInReach
                    ? 'roleEditor.holdersOutOfReach'
                    : 'roleEditor.notEditable',
              )}
            </p>
          ) : (
            <Field
              label={t('roleEditor.name')}
              htmlFor="role-name"
              hint={t('roleEditor.nameHint')}
              error={nameError ?? undefined}
            >
              <Input
                id="role-name"
                value={name}
                maxLength={60}
                required
                autoComplete="off"
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(nameError)}
              />
            </Field>
          )}
          {formError ? <Notice tone="danger">{formError}</Notice> : null}
          {editable ? (
            <p className="flex items-start gap-2 text-xs text-fg-muted">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden="true" />
              {t('roleEditor.sensitiveHint')}
            </p>
          ) : null}

          <div className="space-y-4">
            {GROUPS.map(({ module, permissions: keys }) => {
              const selectable = keys.filter((k) => grantable.has(k));
              const all = selectable.length > 0 && selectable.every((k) => permissions.has(k));
              const groupId = `group-${module.key}`;
              return (
                <fieldset key={module.key} className="rounded-lg border border-line">
                  <legend className="sr-only">{t(module.labelKey)}</legend>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-muted/60 px-4 py-2">
                    <h3
                      id={groupId}
                      className="flex items-center gap-2 text-sm font-semibold text-fg"
                    >
                      <Icon name={module.icon} className="size-4 text-fg-muted" />
                      {t(module.labelKey)}
                      {enabledModules.includes(module.key) ? null : (
                        <Badge tone="neutral">{t('roleEditor.moduleOff')}</Badge>
                      )}
                    </h3>
                    {editable && selectable.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => set(selectable, !all)}
                        className="min-h-9 rounded px-2 text-xs font-medium text-primary hover:underline"
                      >
                        {t(all ? 'roleEditor.clearGroup' : 'roleEditor.selectGroup')}
                      </button>
                    ) : null}
                  </div>
                  <ul className="grid gap-x-4 sm:grid-cols-2">
                    {keys.map((key) => {
                      const allowed = grantable.has(key);
                      const granted = permissions.has(key);
                      const sensitiveBadge = isSensitivePermission(key) ? (
                        <Badge
                          tone="warning"
                          icon={<TriangleAlert className="size-3" aria-hidden="true" />}
                        >
                          {t('roleEditor.sensitive')}
                        </Badge>
                      ) : null;
                      if (!editable) {
                        // Read-only: an unmistakable ✓ / — instead of greyed-out checkboxes.
                        return (
                          <li
                            key={key}
                            className="flex min-h-11 items-center gap-3 px-4 py-2 text-sm"
                          >
                            {granted ? (
                              <Check className="size-4 shrink-0 text-success" aria-hidden="true" />
                            ) : (
                              <Minus
                                className="size-4 shrink-0 text-fg-muted/50"
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className={cx(
                                'min-w-0 flex-1',
                                granted ? 'text-fg' : 'text-fg-muted',
                              )}
                            >
                              {t(`permissions.${key}`)}
                              <span className="sr-only">
                                {` — ${t(granted ? 'roleEditor.granted' : 'roleEditor.notGranted')}`}
                              </span>
                            </span>
                            {sensitiveBadge}
                          </li>
                        );
                      }
                      return (
                        <li key={key}>
                          <label
                            className={cx(
                              'flex min-h-11 items-center gap-3 px-4 py-2 text-sm',
                              allowed ? 'cursor-pointer' : 'cursor-default opacity-60',
                            )}
                            title={allowed ? undefined : t('roleEditor.notYours')}
                          >
                            <input
                              type="checkbox"
                              className="size-4 accent-primary"
                              checked={granted}
                              disabled={!allowed}
                              onChange={(e) => set([key], e.target.checked)}
                            />
                            <span className="min-w-0 flex-1 text-fg">
                              {t(`permissions.${key}`)}
                            </span>
                            {sensitiveBadge}
                            {allowed ? null : (
                              <Lock
                                className="size-3.5 text-fg-muted"
                                aria-label={t('roleEditor.notYours')}
                              />
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              );
            })}
          </div>
        </div>

        {editable ? (
          <footer className="sticky bottom-0 flex flex-col gap-3 rounded-b-lg border-t border-line bg-surface/95 p-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {role ? (
                <Button
                  type="button"
                  variant="danger-ghost"
                  disabled={busy || role.memberCount > 0}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  {t('roleEditor.delete')}
                </Button>
              ) : null}
              {role && role.memberCount > 0 ? (
                <span className="text-xs text-fg-muted">
                  {t('roleEditor.inUse', { count: role.memberCount })}
                </span>
              ) : null}
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
              {dirty && !creating ? (
                <span className="text-xs font-medium text-warning">{t('roleEditor.unsaved')}</span>
              ) : null}
              {dirty || creating ? (
                <Button type="button" variant="secondary" onClick={reset} disabled={busy}>
                  {creating ? (
                    <X className="size-4" aria-hidden="true" />
                  ) : (
                    <Undo2 className="size-4" aria-hidden="true" />
                  )}
                  {creating ? t('common.actions.cancel') : t('roleEditor.discard')}
                </Button>
              ) : null}
              <Button type="submit" disabled={busy || !dirty}>
                {creating ? (
                  <Plus className="size-4" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                {busy
                  ? t('common.states.saving')
                  : creating
                    ? t('roleEditor.create')
                    : t('common.actions.save')}
              </Button>
            </div>
          </footer>
        ) : null}
      </Card>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        size="sm"
        tone="danger"
        icon={<Trash2 className="size-5" aria-hidden="true" />}
        title={t('roleEditor.deleteTitle', { name: role?.name ?? '' })}
        description={t('roleEditor.deleteDescription')}
      >
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmDelete(false)}
            disabled={busy}
            data-autofocus
          >
            <X className="size-4" aria-hidden="true" />
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" variant="danger" onClick={remove} disabled={busy}>
            <Trash2 className="size-4" aria-hidden="true" />
            {t('roleEditor.delete')}
          </Button>
        </DialogFooter>
      </Dialog>
    </form>
  );
}
