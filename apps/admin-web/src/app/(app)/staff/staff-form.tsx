'use client';

import {
  PERMISSION_KEYS,
  type RoleView,
  type StaffMemberView,
  type UpdateStaffRequest,
} from '@fnb/contracts';
import {
  Ban,
  KeyRound,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Store,
  TriangleAlert,
  UserPlus,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createStaffAction, updateStaffAction } from '@/app/actions/staff';
import { DialogBody, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Field, Input, cx } from '@/components/ui';
import { isSensitivePermission, roleLabel } from '@/lib/roles';
import { PasswordField } from './password-field';

type Branch = { readonly id: string; readonly name: string };
type StepUpRun = <R extends { ok: boolean; code?: string }>(
  action: (currentPassword?: string) => Promise<R>,
) => Promise<R | null>;
type Errors = Partial<
  Record<'displayName' | 'username' | 'password' | 'roles' | 'branches' | 'form', string>
>;

const USERNAME = /^[a-z0-9._-]{3,40}$/;
const sameSet = (a: ReadonlySet<string>, b: readonly string[]) =>
  a.size === b.length && b.every((id) => a.has(id));

/** Create or edit a staff account; the API enforces the same rules again. */
export function StaffForm({
  member,
  roles,
  branches,
  canGrantAllBranches,
  runWithStepUp,
  onCancel,
  onDone,
  onAccountAction,
}: {
  member: StaffMemberView | null;
  roles: readonly RoleView[];
  branches: readonly Branch[];
  canGrantAllBranches: boolean;
  runWithStepUp: StepUpRun;
  onCancel: () => void;
  onDone: (message: string) => void;
  /** Rarer, more drastic account actions live here rather than on every list row. */
  onAccountAction: (member: StaffMemberView, action: 'reset' | 'status') => void;
}) {
  const { t } = useI18n();
  const editing = member !== null;
  const [displayName, setDisplayName] = useState(member?.displayName ?? '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [roleIds, setRoleIds] = useState<ReadonlySet<string>>(
    () => new Set(member?.roles.map((r) => r.id) ?? []),
  );
  const [allBranches, setAllBranches] = useState(member?.allBranches ?? false);
  const [branchIds, setBranchIds] = useState<ReadonlySet<string>>(
    () => new Set(member?.branchIds ?? (branches.length === 1 ? [branches[0]!.id] : [])),
  );
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const toggle = (set: ReadonlySet<string>, id: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  };

  const validate = (): Errors => {
    const found: Errors = {};
    if (!displayName.trim()) found.displayName = t('staff.form.displayNameRequired');
    if (!editing && !USERNAME.test(username.trim().toLowerCase()))
      found.username = t('staff.form.usernameInvalid');
    if (!editing && password.length < 10) found.password = t('staff.form.passwordTooShort');
    if (roleIds.size === 0) found.roles = t('staff.form.rolesRequired');
    if (!allBranches && branchIds.size === 0) found.branches = t('staff.form.branchesRequired');
    return found;
  };

  const changes = (): UpdateStaffRequest | null => {
    if (!member) return null;
    const patch: { -readonly [K in keyof UpdateStaffRequest]: UpdateStaffRequest[K] } = {};
    if (displayName.trim() !== member.displayName) patch.displayName = displayName;
    if (
      !sameSet(
        roleIds,
        member.roles.map((r) => r.id),
      )
    )
      patch.roleIds = [...roleIds];
    if (allBranches !== member.allBranches || !sameSet(branchIds, member.branchIds)) {
      patch.allBranches = allBranches;
      patch.branchIds = allBranches ? [] : [...branchIds];
    }
    return Object.keys(patch).length > 0 ? patch : null;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const name = displayName.trim();
    const patch = changes();
    if (editing && patch === null) {
      onCancel();
      return;
    }
    setBusy(true);
    const withPassword = (currentPassword?: string) => (currentPassword ? { currentPassword } : {});
    const result = await runWithStepUp((currentPassword) =>
      member
        ? updateStaffAction(member.id, { ...patch, ...withPassword(currentPassword) })
        : createStaffAction({
            username: username.trim().toLowerCase(),
            displayName,
            password,
            roleIds: [...roleIds],
            allBranches,
            branchIds: allBranches ? [] : [...branchIds],
            ...withPassword(currentPassword),
          }),
    );
    setBusy(false);
    if (result === null) return;
    if (result.ok) {
      onDone(t(editing ? 'staff.form.updated' : 'staff.form.created', { name }));
      return;
    }
    const message = t(`errors.${result.code}`);
    setErrors(
      result.code === 'username_taken'
        ? { username: message }
        : result.code === 'role_not_assignable'
          ? { roles: message }
          : result.code === 'branch_forbidden'
            ? { branches: message }
            : { form: message },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label={t('staff.form.displayName')}
            htmlFor="staff-display-name"
            hint={t('staff.form.displayNameHint')}
            error={errors.displayName}
          >
            <Input
              id="staff-display-name"
              value={displayName}
              maxLength={80}
              required
              data-autofocus
              autoComplete="off"
              onChange={(e) => setDisplayName(e.target.value)}
              aria-invalid={Boolean(errors.displayName)}
            />
          </Field>
          <Field
            label={t('staff.form.username')}
            htmlFor="staff-username"
            hint={editing ? undefined : t('staff.form.usernameHint')}
            error={errors.username}
          >
            <Input
              id="staff-username"
              value={editing ? member.username : username}
              disabled={editing}
              maxLength={40}
              required
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setUsername(e.target.value)}
              aria-invalid={Boolean(errors.username)}
              className="font-mono"
            />
          </Field>
        </div>

        {editing ? null : (
          <PasswordField
            id="staff-password"
            label={t('staff.form.password')}
            hint={t('staff.form.passwordHint')}
            error={errors.password}
            value={password}
            onChange={setPassword}
          />
        )}

        <fieldset aria-describedby="staff-roles-hint">
          <legend className="flex items-center gap-1.5 text-sm font-medium text-fg">
            <ShieldCheck className="size-4 text-fg-muted" aria-hidden="true" />
            {t('staff.form.roles')}
          </legend>
          <p id="staff-roles-hint" className="mt-0.5 text-xs text-fg-muted">
            {t('staff.form.rolesHint')}
          </p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {roles.map((role) => {
              const checked = roleIds.has(role.id);
              const locked = !role.assignable && !checked;
              const sensitive = role.permissions.some(isSensitivePermission);
              return (
                <li key={role.id}>
                  <label
                    className={cx(
                      'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 transition',
                      checked ? 'border-primary bg-primary-soft/40' : 'border-line',
                      locked && 'cursor-not-allowed opacity-60',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-primary"
                      checked={checked}
                      disabled={locked}
                      onChange={(e) => setRoleIds((s) => toggle(s, role.id, e.target.checked))}
                    />
                    <span className="min-w-0 flex-1 text-sm font-semibold text-fg">
                      {roleLabel(t, role)}
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-normal text-fg-muted">
                        {t('roleEditor.permissionCount', {
                          count: role.permissions.length,
                          total: PERMISSION_KEYS.length,
                        })}
                        {sensitive ? (
                          <Badge
                            tone="warning"
                            icon={<TriangleAlert className="size-3" aria-hidden="true" />}
                          >
                            {t('staff.form.sensitiveRole')}
                          </Badge>
                        ) : null}
                        {locked ? (
                          <Badge
                            tone="neutral"
                            icon={<Lock className="size-3" aria-hidden="true" />}
                          >
                            {t('staff.form.roleLocked')}
                          </Badge>
                        ) : null}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {errors.roles ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              {errors.roles}
            </p>
          ) : null}
        </fieldset>

        <fieldset>
          <legend className="flex items-center gap-1.5 text-sm font-medium text-fg">
            <Store className="size-4 text-fg-muted" aria-hidden="true" />
            {t('staff.form.branches')}
          </legend>
          {canGrantAllBranches ? (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {[true, false].map((all) => (
                <label
                  key={String(all)}
                  className={cx(
                    'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3',
                    allBranches === all ? 'border-primary bg-primary-soft/40' : 'border-line',
                  )}
                >
                  <input
                    type="radio"
                    name="branch-scope"
                    className="mt-0.5 size-4 accent-primary"
                    checked={allBranches === all}
                    onChange={() => setAllBranches(all)}
                  />
                  <span className="text-sm">
                    <span className="block font-semibold text-fg">
                      {t(all ? 'staff.form.allBranches' : 'staff.form.someBranches')}
                    </span>
                    {all ? (
                      <span className="text-xs text-fg-muted">
                        {t('staff.form.allBranchesHint')}
                      </span>
                    ) : null}
                  </span>
                </label>
              ))}
            </div>
          ) : null}
          {allBranches ? null : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {branches.map((branch) => {
                const checked = branchIds.has(branch.id);
                return (
                  <li key={branch.id}>
                    <label
                      className={cx(
                        'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm',
                        checked ? 'border-primary bg-primary-soft/40 font-semibold' : 'border-line',
                      )}
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={checked}
                        onChange={(e) =>
                          setBranchIds((s) => toggle(s, branch.id, e.target.checked))
                        }
                      />
                      {branch.name}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {errors.branches ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              {errors.branches}
            </p>
          ) : null}
        </fieldset>
      </DialogBody>
      <footer className="flex flex-col gap-3 border-t border-line bg-surface-muted/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        {member ? (
          <div className="flex flex-wrap gap-1" role="group" aria-label={t('staff.form.account')}>
            <Button
              type="button"
              variant="ghost"
              className="min-h-10 px-3"
              disabled={busy}
              onClick={() => onAccountAction(member, 'reset')}
            >
              <KeyRound className="size-4" aria-hidden="true" />
              {t('staff.actions.resetPassword')}
            </Button>
            <Button
              type="button"
              variant={member.status === 'active' ? 'danger-ghost' : 'ghost'}
              className="min-h-10 px-3"
              disabled={busy}
              onClick={() => onAccountAction(member, 'status')}
            >
              {member.status === 'active' ? (
                <Ban className="size-4" aria-hidden="true" />
              ) : (
                <RotateCcw className="size-4" aria-hidden="true" />
              )}
              {t(member.status === 'active' ? 'staff.actions.disable' : 'staff.actions.enable')}
            </Button>
          </div>
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            <X className="size-4" aria-hidden="true" />
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={busy}>
            {editing ? (
              <Save className="size-4" aria-hidden="true" />
            ) : (
              <UserPlus className="size-4" aria-hidden="true" />
            )}
            {busy
              ? t('common.states.saving')
              : t(editing ? 'staff.form.save' : 'staff.form.create')}
          </Button>
        </div>
      </footer>
    </form>
  );
}
