'use client';

import { FLOOR_LIMITS, type FloorTableView, type FloorView } from '@fnb/contracts';
import { pluralKey } from '@fnb/web-kit';
import {
  CircleAlert,
  ListOrdered,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  Square,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { createTablesAction, rotateQrAction, updateTableAction } from '@/app/actions/floor';
import { DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import type { useStepUp } from '@/components/step-up';
import { Button, Field, Input, Select, Switch, buttonClasses, cx } from '@/components/ui';
import type { FloorDone } from './area-forms';
import { seriesNames, suggestSeries, takenNames } from './floor-utils';

type Mode = 'single' | 'series';
type StepUpRun = ReturnType<typeof useStepUp>['run'];

const MAX_NUMBER = 999_999;
const parseCount = (value: string): number | null =>
  /^\d{1,6}$/.test(value.trim()) ? Number(value.trim()) : null;

/** "B1, B2, B3, …, B20" */
function previewNames(names: readonly string[]): string {
  return names.length <= 6
    ? names.join(', ')
    : [...names.slice(0, 3), '…', names.at(-1)!].join(', ');
}

export const printHref = (branchId: string, tableId?: string): string =>
  `/tables/print?branch=${branchId}${tableId ? `&table=${tableId}` : ''}`;

export function AddTablesForm({
  branchId,
  floor,
  initialAreaId,
  onCancel,
  onDone,
}: {
  branchId: string;
  floor: FloorView;
  initialAreaId: string | null;
  onCancel: () => void;
  onDone: FloorDone;
}) {
  const { t, locale } = useI18n();
  const [suggestion] = useState(() =>
    suggestSeries(floor.tables, initialAreaId, t('floor.addForm.defaultPrefix')),
  );
  const remaining = Math.max(0, FLOOR_LIMITS.tablesPerBranch - floor.tables.length);
  const batch = Math.min(FLOOR_LIMITS.tablesPerRequest, remaining);
  const [mode, setMode] = useState<Mode>('single');
  const [name, setName] = useState(`${suggestion.prefix}${suggestion.next}`);
  const [prefix, setPrefix] = useState(suggestion.prefix);
  const [from, setFrom] = useState(String(suggestion.next));
  const [to, setTo] = useState(String(suggestion.next + Math.max(0, Math.min(batch, 10) - 1)));
  const [areaId, setAreaId] = useState(initialAreaId ?? '');
  const [seats, setSeats] = useState('4');
  const [errors, setErrors] = useState<{ name?: string; seats?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const start = parseCount(from);
  const end = parseCount(to);
  const rangeError =
    start === null || end === null || start > end || end > MAX_NUMBER
      ? t('floor.addForm.rangeInvalid')
      : end - start + 1 > batch
        ? t('floor.addForm.tooMany', { max: batch })
        : null;
  const names =
    mode === 'single'
      ? name.trim()
        ? [name.trim()]
        : []
      : rangeError === null
        ? seriesNames(prefix.trimStart(), start!, end!)
        : [];
  const taken = takenNames(floor.tables, names);
  const count = names.length;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const seatCount = parseCount(seats);
    const next: typeof errors = {};
    if (mode === 'single' && !name.trim()) next.name = t('floor.addForm.nameRequired');
    if (seatCount === null || seatCount < 1 || seatCount > 100)
      next.seats = t('floor.addForm.seatsInvalid');
    setErrors(next);
    if (Object.keys(next).length > 0 || count === 0 || taken.length > 0) return;

    setBusy(true);
    const result = await createTablesAction(branchId, {
      areaId: areaId || null,
      names,
      seats: seatCount,
    });
    setBusy(false);
    if (result.ok) {
      onDone(result.data, t(pluralKey(locale, 'floor.addForm.created', count), { count }));
    } else if (result.code === 'table_name_taken') {
      setErrors({
        form: result.detail?.names
          ? t('floor.addForm.taken', { names: result.detail.names.join(', ') })
          : t('errors.table_name_taken'),
      });
    } else if (result.code === 'limit_reached') {
      setErrors({
        form: t('floor.addForm.limit', {
          limit: result.detail?.limit ?? FLOOR_LIMITS.tablesPerBranch,
        }),
      });
    } else {
      setErrors({ form: t(`errors.${result.code}`) });
    }
  };

  const modes: readonly { key: Mode; icon: typeof Square }[] = [
    { key: 'single', icon: Square },
    { key: 'series', icon: ListOrdered },
  ];

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        {remaining === 0 ? (
          <Notice tone="danger">
            {t('floor.addForm.limit', { limit: FLOOR_LIMITS.tablesPerBranch })}
          </Notice>
        ) : null}

        <div
          role="group"
          aria-label={t('floor.addForm.mode')}
          className="grid grid-cols-2 gap-1 rounded-md border border-line bg-surface-muted p-1"
        >
          {modes.map(({ key, icon: ModeIcon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
              className={cx(
                'inline-flex min-h-10 items-center justify-center gap-2 rounded px-3 text-sm font-medium transition',
                mode === key ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg',
              )}
            >
              <ModeIcon className="size-4" aria-hidden="true" />
              {t(`floor.addForm.${key}`)}
            </button>
          ))}
        </div>

        {mode === 'single' ? (
          <Field
            label={t('floor.addForm.name')}
            htmlFor="table-name"
            hint={t('floor.addForm.nameHint')}
            error={
              errors.name ??
              (taken.length > 0 ? t('floor.addForm.taken', { names: taken.join(', ') }) : undefined)
            }
          >
            <Input
              id="table-name"
              data-autofocus
              required
              maxLength={40}
              autoComplete="off"
              aria-invalid={errors.name || taken.length > 0 ? true : undefined}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-[minmax(0,1fr)_6rem_6rem] gap-3">
              <Field
                label={t('floor.addForm.prefix')}
                htmlFor="series-prefix"
                hint={t('floor.addForm.prefixHint')}
              >
                <Input
                  id="series-prefix"
                  data-autofocus
                  maxLength={30}
                  autoComplete="off"
                  value={prefix}
                  onChange={(event) => setPrefix(event.target.value)}
                />
              </Field>
              <Field label={t('floor.addForm.from')} htmlFor="series-from">
                <Input
                  id="series-from"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="off"
                  aria-invalid={rangeError ? true : undefined}
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </Field>
              <Field label={t('floor.addForm.to')} htmlFor="series-to">
                <Input
                  id="series-to"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="off"
                  aria-invalid={rangeError ? true : undefined}
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </Field>
            </div>
            <p
              aria-live="polite"
              className={cx(
                'flex items-start gap-2 rounded-md p-3 text-sm',
                rangeError || taken.length > 0
                  ? 'bg-danger-soft text-on-danger-soft'
                  : 'bg-surface-muted text-fg',
              )}
            >
              {rangeError || taken.length > 0 ? (
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              ) : (
                <ListOrdered className="mt-0.5 size-4 shrink-0 text-fg-muted" aria-hidden="true" />
              )}
              <span>
                {rangeError ??
                  (taken.length > 0
                    ? t('floor.addForm.taken', { names: previewNames(taken) })
                    : t(pluralKey(locale, 'floor.addForm.preview', count), {
                        count,
                        names: previewNames(names),
                      }))}
              </span>
            </p>
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_10rem]">
          {floor.areas.length > 0 ? (
            <Field label={t('floor.addForm.area')} htmlFor="table-area">
              <Select
                id="table-area"
                value={areaId}
                onChange={(event) => setAreaId(event.target.value)}
              >
                {floor.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
                <option value="">{t('floor.area.none')}</option>
              </Select>
            </Field>
          ) : null}
          <Field
            label={t('floor.addForm.seats')}
            htmlFor="table-seats"
            hint={t('floor.addForm.seatsHint')}
            error={errors.seats}
          >
            <Input
              id="table-seats"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              required
              aria-invalid={errors.seats ? true : undefined}
              value={seats}
              onChange={(event) => setSeats(event.target.value)}
            />
          </Field>
        </div>

        {remaining > 0 && remaining < FLOOR_LIMITS.tablesPerRequest ? (
          <p className="text-xs text-fg-muted">
            {t(pluralKey(locale, 'floor.addForm.remaining', remaining), {
              count: remaining,
              limit: FLOOR_LIMITS.tablesPerBranch,
            })}
          </p>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" disabled={busy || remaining === 0 || count === 0 || taken.length > 0}>
          <Plus className="size-4" aria-hidden="true" />
          {busy
            ? t('common.states.saving')
            : t(pluralKey(locale, 'floor.addForm.submit', Math.max(count, 1)), {
                count: Math.max(count, 1),
              })}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TableForm({
  branchId,
  floor,
  table,
  qrEnabled,
  onCancel,
  onDone,
  onRotate,
}: {
  branchId: string;
  floor: FloorView;
  table: FloorTableView;
  qrEnabled: boolean;
  onCancel: () => void;
  onDone: FloorDone;
  onRotate: (table: FloorTableView) => void;
}) {
  const { t, locale } = useI18n();
  const [name, setName] = useState(table.name);
  const [areaId, setAreaId] = useState(table.areaId ?? '');
  const [seats, setSeats] = useState(String(table.seats));
  const [isActive, setIsActive] = useState(table.isActive);
  const [errors, setErrors] = useState<{ name?: string; seats?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const nextName = name.trim();
  const taken =
    nextName && nextName !== table.name
      ? takenNames(
          floor.tables.filter((other) => other.id !== table.id),
          [nextName],
        )
      : [];
  const busyNow = table.isActive && table.status !== 'available';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const seatCount = parseCount(seats);
    const next: typeof errors = {};
    if (!nextName) next.name = t('floor.addForm.nameRequired');
    if (seatCount === null || seatCount < 1 || seatCount > 100)
      next.seats = t('floor.addForm.seatsInvalid');
    setErrors(next);
    if (Object.keys(next).length > 0 || taken.length > 0) return;

    const changes = {
      ...(nextName !== table.name ? { name: nextName } : {}),
      ...((areaId || null) !== table.areaId ? { areaId: areaId || null } : {}),
      ...(seatCount !== table.seats ? { seats: seatCount } : {}),
      ...(isActive !== table.isActive ? { isActive } : {}),
    };
    if (Object.keys(changes).length === 0) {
      onCancel();
      return;
    }
    setBusy(true);
    const result = await updateTableAction(branchId, table.id, changes);
    setBusy(false);
    if (result.ok) onDone(result.data, t('floor.tableForm.updated', { name: nextName }));
    else if (result.code === 'table_name_taken') setErrors({ name: t('errors.table_name_taken') });
    else setErrors({ form: t(`errors.${result.code}`) });
  };

  const qrDate = table.qrUpdatedAt
    ? new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(table.qrUpdatedAt))
    : null;

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <Field
            label={t('floor.addForm.name')}
            htmlFor="edit-table-name"
            error={
              errors.name ??
              (taken.length > 0 ? t('floor.addForm.taken', { names: taken.join(', ') }) : undefined)
            }
          >
            <Input
              id="edit-table-name"
              data-autofocus
              required
              maxLength={40}
              autoComplete="off"
              aria-invalid={errors.name || taken.length > 0 ? true : undefined}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label={t('floor.tableForm.seats')} htmlFor="edit-table-seats" error={errors.seats}>
            <Input
              id="edit-table-seats"
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              required
              aria-invalid={errors.seats ? true : undefined}
              value={seats}
              onChange={(event) => setSeats(event.target.value)}
            />
          </Field>
        </div>
        {floor.areas.length > 0 || table.areaId !== null ? (
          <Field label={t('floor.addForm.area')} htmlFor="edit-table-area">
            <Select
              id="edit-table-area"
              value={areaId}
              onChange={(event) => setAreaId(event.target.value)}
            >
              {floor.areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
              <option value="">{t('floor.area.none')}</option>
            </Select>
          </Field>
        ) : null}

        <div className="flex items-start justify-between gap-4 rounded-md border border-line p-3">
          <div>
            <p id="table-active-label" className="text-sm font-medium text-fg">
              {t('floor.tableForm.active')}
            </p>
            <p className="mt-0.5 text-xs text-fg-muted">
              {busyNow && isActive
                ? t('floor.tableForm.busyHint')
                : t('floor.tableForm.activeHint')}
            </p>
          </div>
          <Switch checked={isActive} onChange={setIsActive} label={t('floor.tableForm.active')} />
        </div>

        {qrEnabled ? (
          <section
            aria-labelledby="table-qr-title"
            className="space-y-3 rounded-md border border-line bg-surface-muted/50 p-3"
          >
            <h3
              id="table-qr-title"
              className="flex items-center gap-2 text-sm font-semibold text-fg"
            >
              <QrCode className="size-4 text-fg-muted" aria-hidden="true" />
              {t('floor.tableForm.qr.title')}
            </h3>
            {!table.isActive ? (
              <p className="text-sm text-fg-muted">{t('floor.tableForm.qr.inactive')}</p>
            ) : (
              <>
                <p
                  className={cx(
                    'text-sm',
                    table.qrPrintable ? 'text-fg-muted' : 'text-on-warning-soft',
                  )}
                >
                  {table.qrPrintable
                    ? qrDate
                      ? t('floor.tableForm.qr.updated', { date: qrDate })
                      : t('floor.tableForm.qr.ready')
                    : t('floor.tableForm.qr.missing')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {table.qrPrintable ? (
                    <Link
                      href={printHref(branchId, table.id)}
                      prefetch={false}
                      className={buttonClasses('secondary', 'min-h-9 px-3')}
                    >
                      <Printer className="size-4" aria-hidden="true" />
                      {t('floor.tableForm.qr.print')}
                    </Link>
                  ) : null}
                  <Button
                    type="button"
                    variant={table.qrPrintable ? 'ghost' : 'secondary'}
                    className="min-h-9 px-3"
                    onClick={() => onRotate(table)}
                    disabled={busy}
                  >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    {t('floor.tableForm.qr.rotate')}
                  </Button>
                </div>
              </>
            )}
          </section>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" disabled={busy || taken.length > 0}>
          <Save className="size-4" aria-hidden="true" />
          {busy ? t('common.states.saving') : t('common.actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function RotateQrForm({
  branchId,
  tables,
  runWithStepUp,
  onCancel,
  onDone,
}: {
  branchId: string;
  tables: readonly FloorTableView[];
  runWithStepUp: StepUpRun;
  onCancel: () => void;
  onDone: (rotated: number) => void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const tableIds = tables.map((table) => table.id);
    const result = await runWithStepUp((currentPassword) =>
      rotateQrAction(branchId, { tableIds, ...(currentPassword ? { currentPassword } : {}) }),
    );
    setBusy(false);
    if (result === null) return;
    if (result.ok) onDone(result.data.rotated);
    else setError(t(`errors.${result.code}`));
  };

  return (
    <form onSubmit={submit}>
      {error || tables.length > 1 ? (
        <DialogBody>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {tables.length > 1 ? (
            <ul aria-label={t('floor.rotate.list')} className="flex flex-wrap gap-1.5">
              {tables.slice(0, 24).map((table) => (
                <li
                  key={table.id}
                  className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-semibold text-fg"
                >
                  {table.name}
                </li>
              ))}
              {tables.length > 24 ? (
                <li className="px-1 py-0.5 text-xs text-fg-muted">+{tables.length - 24}</li>
              ) : null}
            </ul>
          ) : null}
        </DialogBody>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy} data-autofocus>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {busy ? t('common.states.saving') : t('floor.rotate.confirm')}
        </Button>
      </DialogFooter>
    </form>
  );
}
