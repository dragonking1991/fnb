'use client';

import type { ReactNode } from 'react';
import { DialogFooter, Notice } from './dialog';
import { useI18n } from './i18n-provider';
import { Button, Field, Input, Select } from './ui';
import type { SchedulingFailure } from '@/lib/shared-scheduling';

export function SchedulingError({
  error,
  onReload,
}: {
  error: SchedulingFailure | null;
  onReload?: () => void;
}) {
  const { t } = useI18n();
  if (!error) return null;
  return (
    <div className="space-y-2">
      <Notice tone="danger">
        {error.reason ? t(`sharedScheduling.errors.${error.reason}`) : t(`errors.${error.code}`)}
      </Notice>
      {error.reason === 'stale_version' && onReload ? (
        <Button type="button" variant="secondary" onClick={onReload}>
          {t('sharedScheduling.reloadDiscard')}
        </Button>
      ) : null}
    </div>
  );
}

export function SchedulingFooter({
  busy,
  onCancel,
  readOnly = false,
}: {
  busy: boolean;
  onCancel: () => void;
  readOnly?: boolean;
}) {
  const { t } = useI18n();
  return (
    <DialogFooter>
      <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
        {t('common.actions.cancel')}
      </Button>
      {!readOnly ? (
        <Button type="submit" busy={busy}>
          {t('common.actions.save')}
        </Button>
      ) : null}
    </DialogFooter>
  );
}

export function InstantField({
  id,
  label,
  value,
  onChange,
  required = true,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Field htmlFor={id} label={label} hint={t('sharedScheduling.offsetHint')}>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        maxLength={40}
        placeholder="2027-01-15T09:00:00+07:00"
        autoComplete="off"
      />
    </Field>
  );
}

export function BranchFilter({
  branches,
  branchId,
  children,
}: {
  branches: readonly { readonly id: string; readonly name: string }[];
  branchId: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <form className="mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-52">
        <Field htmlFor="scheduling-branch" label={t('sharedScheduling.branch')}>
          <Select id="scheduling-branch" name="branch" defaultValue={branchId}>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {children}
      <Button type="submit" variant="secondary">
        {t('sharedScheduling.apply')}
      </Button>
    </form>
  );
}
