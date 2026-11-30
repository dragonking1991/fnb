'use client';

import {
  FLOOR_LIMITS,
  type FloorAreaView,
  type FloorTableView,
  type FloorView,
} from '@fnb/contracts';
import { pluralKey } from '@fnb/web-kit';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createAreaAction, deleteAreaAction, renameAreaAction } from '@/app/actions/floor';
import { DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input } from '@/components/ui';

export type FloorDone = (floor: FloorView, message: string) => void;

export function AreaForm({
  branchId,
  area,
  onCancel,
  onDone,
}: {
  branchId: string;
  /** null: new area. */
  area: FloorAreaView | null;
  onCancel: () => void;
  onDone: FloorDone;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(area?.name ?? '');
  const [errors, setErrors] = useState<{ name?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (!next) {
      setErrors({ name: t('floor.areaForm.nameRequired') });
      return;
    }
    if (area && next === area.name) {
      onCancel();
      return;
    }
    setBusy(true);
    setErrors({});
    const result = area
      ? await renameAreaAction(branchId, area.id, { name: next })
      : await createAreaAction(branchId, { name: next });
    setBusy(false);
    if (result.ok) {
      onDone(
        result.data,
        t(area ? 'floor.areaForm.renamed' : 'floor.areaForm.created', { name: next }),
      );
    } else if (result.code === 'area_name_taken') {
      setErrors({ name: t('errors.area_name_taken') });
    } else if (result.code === 'limit_reached') {
      setErrors({
        form: t('floor.areaForm.limit', {
          limit: result.detail?.limit ?? FLOOR_LIMITS.areasPerBranch,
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
          label={t('floor.areaForm.name')}
          htmlFor="area-name"
          hint={t('floor.areaForm.nameHint')}
          error={errors.name}
        >
          <Input
            id="area-name"
            data-autofocus
            required
            maxLength={60}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {area ? (
            <Save className="size-4" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          {busy
            ? t('common.states.saving')
            : t(area ? 'common.actions.save' : 'floor.areaForm.create')}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DeleteAreaForm({
  branchId,
  area,
  tables,
  onCancel,
  onDone,
}: {
  branchId: string;
  area: FloorAreaView;
  /** Tables of this area, hidden ones included. */
  tables: readonly FloorTableView[];
  onCancel: () => void;
  onDone: FloorDone;
}) {
  const { t, locale } = useI18n();
  const inUse = tables.filter((table) => table.isActive).length;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = (count: number) =>
    t(pluralKey(locale, 'floor.deleteArea.blocked', count), { count });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await deleteAreaAction(branchId, area.id);
    setBusy(false);
    if (result.ok) onDone(result.data, t('floor.deleteArea.done', { name: area.name }));
    else if (result.code === 'area_not_empty') setError(blocked(result.detail?.tables ?? inUse));
    else setError(t(`errors.${result.code}`));
  };

  return (
    <form onSubmit={submit}>
      {error || inUse > 0 ? (
        <DialogBody>
          <Notice tone="danger">{error ?? blocked(inUse)}</Notice>
        </DialogBody>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy} data-autofocus>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" variant="danger" disabled={busy || inUse > 0}>
          <Trash2 className="size-4" aria-hidden="true" />
          {busy ? t('common.states.saving') : t('floor.deleteArea.confirm')}
        </Button>
      </DialogFooter>
    </form>
  );
}
