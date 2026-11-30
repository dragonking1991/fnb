'use client';

import {
  FLOOR_LIMITS,
  type FloorAreaView,
  type FloorTableView,
  type FloorView,
  type TableStatus,
} from '@fnb/contracts';
import { TABLE_STATUS_TONES } from '@fnb/design-tokens';
import { pluralKey } from '@fnb/web-kit';
import {
  Armchair,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  EyeOff,
  Grid2x2Plus,
  Layers,
  type LucideIcon,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Store,
  TriangleAlert,
  Trash2,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { reorderFloorAction } from '@/app/actions/floor';
import { Dialog, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Icon } from '@/components/icons';
import { useStepUp } from '@/components/step-up';
import { Badge, Button, PageHeader, Select, Switch, buttonClasses, cx } from '@/components/ui';
import { AreaForm, DeleteAreaForm, type FloorDone } from './area-forms';
import { groupFloor, sameOrder, swapWithNeighbour, withGroups } from './floor-utils';
import { AddTablesForm, RotateQrForm, TableForm, printHref } from './table-forms';

type Branch = { readonly id: string; readonly name: string };
type Step = -1 | 1;
type Open =
  | { readonly kind: 'area-create' }
  | { readonly kind: 'area-rename' | 'area-delete'; readonly area: FloorAreaView }
  | { readonly kind: 'tables-create'; readonly areaId: string | null }
  | { readonly kind: 'table-edit'; readonly table: FloorTableView }
  | { readonly kind: 'rotate'; readonly tables: readonly FloorTableView[] }
  | null;
type Message = { readonly text: string; readonly print?: string };

const STATUS_ICONS: Record<TableStatus, LucideIcon> = {
  available: CircleCheck,
  occupied: UtensilsCrossed,
  awaiting_payment: Wallet,
  reserved: Armchair,
};

/** Moved items change place in the DOM and lose focus; put it back on the same arrow. */
function refocusMove(key: string, step: Step) {
  requestAnimationFrame(() => {
    const find = (s: Step) =>
      document.querySelector<HTMLButtonElement>(`[data-move="${CSS.escape(`${key}:${s}`)}"]`);
    const same = find(step);
    (same && !same.disabled ? same : find(step === 1 ? -1 : 1))?.focus();
  });
}

export function FloorManager({
  branches,
  branchId,
  floor: serverFloor,
  qrEnabled,
}: {
  branches: readonly Branch[];
  branchId: string;
  floor: FloorView;
  /** QR ordering module on: codes can be printed and renewed. */
  qrEnabled: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const stepUp = useStepUp();
  // Changes answer with the new floor at once; a later server render takes over again.
  const [floor, setFloor] = useState(serverFloor);
  const [renderedFloor, setRenderedFloor] = useState(serverFloor);
  if (serverFloor !== renderedFloor) {
    setRenderedFloor(serverFloor);
    setFloor(serverFloor);
  }
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<Message | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  /** Unsaved display order while rearranging. */
  const [draft, setDraft] = useState<FloorView | null>(null);
  const [saving, setSaving] = useState(false);

  const view = draft ?? floor;
  const groups = groupFloor(view);
  const shown = (table: FloorTableView) => showHidden || table.isActive;
  // Floor order (area by area), as on screen: the API sorts tables across areas.
  const active = groupFloor(floor).flatMap((group) => group.tables.filter((t) => t.isActive));
  const hiddenCount = floor.tables.length - active.length;
  const seats = active.reduce((sum, table) => sum + table.seats, 0);
  const unprintable = qrEnabled ? active.filter((table) => !table.qrPrintable) : [];
  const printable = active.length - unprintable.length;
  const tablesFull = floor.tables.length >= FLOOR_LIMITS.tablesPerBranch;
  const areasFull = floor.areas.length >= FLOOR_LIMITS.areasPerBranch;
  const arranging = draft !== null;
  const plural = (key: string, count: number) => t(pluralKey(locale, key, count), { count });

  const show = (next: Open) => {
    setNotice(null);
    setError(null);
    setOpen(next);
  };
  const close = () => setOpen(null);
  const applied: FloorDone = (next, text) => {
    setFloor(next);
    setOpen(null);
    setNotice({ text });
  };

  const startArranging = () => {
    setNotice(null);
    setError(null);
    setDraft(floor);
  };
  const moveArea = (areaId: string, step: Step) => {
    if (!draft) return;
    const areas = swapWithNeighbour(draft.areas, areaId, step);
    if (!areas) return;
    setDraft({ ...draft, areas });
    refocusMove(`area-${areaId}`, step);
  };
  const moveTable = (tableId: string, step: Step) => {
    if (!draft) return;
    const next = groupFloor(draft).map((group) => {
      if (!group.tables.some((table) => table.id === tableId)) return group;
      const tables = swapWithNeighbour(group.tables, tableId, step, shown);
      return tables ? { ...group, tables } : group;
    });
    setDraft(withGroups(draft, next));
    refocusMove(`table-${tableId}`, step);
  };
  const saveOrder = async () => {
    if (!draft) return;
    const before = withGroups(floor, groupFloor(floor));
    const after = withGroups(draft, groupFloor(draft));
    if (sameOrder(before.areas, after.areas) && sameOrder(before.tables, after.tables)) {
      setDraft(null);
      return;
    }
    setSaving(true);
    setError(null);
    // The whole order is sent, so the sales screens list tables area by area as shown here.
    const result = await reorderFloorAction(branchId, {
      ...(after.areas.length > 0 ? { areaIds: after.areas.map((area) => area.id) } : {}),
      ...(after.tables.length > 0 ? { tableIds: after.tables.map((table) => table.id) } : {}),
    });
    setSaving(false);
    if (result.ok) {
      setFloor(result.data);
      setDraft(null);
      setNotice({ text: t('floor.arrange.saved') });
    } else {
      setError(t(`errors.${result.code}`));
    }
  };

  const branchName = branches.find((b) => b.id === branchId)?.name ?? '';
  const empty = floor.areas.length === 0 && floor.tables.length === 0;

  return (
    <>
      <PageHeader
        title={t('floor.title')}
        description={t('floor.description')}
        icon={<Icon name="layout-grid" className="size-6" />}
        actions={
          arranging ? undefined : (
            <>
              {qrEnabled && printable > 0 ? (
                <Link
                  href={printHref(branchId)}
                  prefetch={false}
                  className={buttonClasses('secondary')}
                >
                  <Printer className="size-4" aria-hidden="true" />
                  {t('floor.printAll')}
                </Link>
              ) : null}
              <Button
                variant="secondary"
                onClick={() => show({ kind: 'area-create' })}
                disabled={areasFull}
              >
                <Layers className="size-4" aria-hidden="true" />
                {t('floor.addArea')}
              </Button>
              <Button
                onClick={() => show({ kind: 'tables-create', areaId: floor.areas[0]?.id ?? null })}
                disabled={tablesFull}
              >
                <Grid2x2Plus className="size-4" aria-hidden="true" />
                {t('floor.addTables')}
              </Button>
            </>
          )
        }
      />

      <div className="mb-4 flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {branches.length > 1 ? (
            <div className="flex items-center gap-2">
              <Store className="size-5 shrink-0 text-fg-muted" aria-hidden="true" />
              <Select
                aria-label={t('common.labels.branch')}
                value={branchId}
                disabled={arranging}
                onChange={(event) => router.push(`/tables?branch=${event.target.value}`)}
                className="min-w-52 font-semibold"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <p className="flex items-center gap-2 font-semibold text-fg">
              <Store className="size-5 shrink-0 text-fg-muted" aria-hidden="true" />
              {branchName}
            </p>
          )}
          <ul className="flex flex-wrap gap-2 text-xs font-medium text-fg-muted">
            <li className="rounded-full bg-surface-muted px-2.5 py-1">
              {plural('floor.stats.tables', active.length)}
            </li>
            <li className="rounded-full bg-surface-muted px-2.5 py-1">
              {plural('floor.stats.seats', seats)}
            </li>
            <li className="rounded-full bg-surface-muted px-2.5 py-1">
              {plural('floor.stats.areas', floor.areas.length)}
            </li>
          </ul>
        </div>
        {!empty ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {hiddenCount > 0 ? (
              <div className="flex items-center gap-2 text-sm text-fg">
                <Switch
                  checked={showHidden}
                  onChange={setShowHidden}
                  label={plural('floor.showHidden', hiddenCount)}
                />
                <span aria-hidden="true">{plural('floor.showHidden', hiddenCount)}</span>
              </div>
            ) : null}
            {!arranging ? (
              <Button
                variant="secondary"
                className="min-h-9 px-3"
                onClick={startArranging}
                disabled={floor.areas.length < 2 && floor.tables.length < 2}
              >
                <ArrowUpDown className="size-4" aria-hidden="true" />
                {t('floor.arrange.start')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {arranging ? (
        <div className="sticky top-16 z-10 mb-4 flex flex-col gap-3 rounded-lg border border-primary/40 bg-primary-soft p-3 text-on-primary-soft shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm">
            <ArrowUpDown className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('floor.arrange.hint')}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="secondary"
              className="min-h-9 px-3"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              disabled={saving}
            >
              <X className="size-4" aria-hidden="true" />
              {t('common.actions.cancel')}
            </Button>
            <Button className="min-h-9 px-3" onClick={saveOrder} disabled={saving}>
              <Check className="size-4" aria-hidden="true" />
              {saving ? t('common.states.saving') : t('floor.arrange.save')}
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <div className="mb-4">
          <Notice tone="success">
            {notice.text}
            {notice.print ? (
              <>
                {' '}
                <Link
                  href={notice.print}
                  prefetch={false}
                  className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                >
                  <Printer className="size-3.5" aria-hidden="true" />
                  {t('floor.rotate.print')}
                </Link>
              </>
            ) : null}
          </Notice>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      ) : null}
      {tablesFull && !arranging ? (
        <p className="mb-4 flex items-start gap-2 rounded-md bg-warning-soft p-3 text-sm text-on-warning-soft">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('floor.addForm.limit', { limit: FLOOR_LIMITS.tablesPerBranch })}
        </p>
      ) : null}
      {unprintable.length > 0 && !arranging ? (
        <div className="mb-4 flex flex-col gap-3 rounded-md bg-warning-soft p-3 text-sm text-on-warning-soft sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2">
            <QrCode className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {plural('floor.unprintable.text', unprintable.length)}
          </p>
          <Button
            variant="secondary"
            className="min-h-9 shrink-0 px-3"
            onClick={() => show({ kind: 'rotate', tables: unprintable })}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {t('floor.unprintable.action')}
          </Button>
        </div>
      ) : null}

      {empty ? (
        <section className="flex flex-col items-center rounded-lg border border-dashed border-line-strong/50 bg-surface px-6 py-12 text-center">
          <span className="mb-4 inline-flex rounded-full bg-primary-soft p-4 text-on-primary-soft">
            <Icon name="layout-grid" className="size-8" />
          </span>
          <h2 className="text-lg font-bold text-fg">{t('floor.empty.title')}</h2>
          <p className="mt-1 max-w-lg text-sm text-fg-muted">{t('floor.empty.description')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button variant="secondary" onClick={() => show({ kind: 'area-create' })}>
              <Layers className="size-4" aria-hidden="true" />
              {t('floor.addArea')}
            </Button>
            <Button onClick={() => show({ kind: 'tables-create', areaId: null })}>
              <Grid2x2Plus className="size-4" aria-hidden="true" />
              {t('floor.addTables')}
            </Button>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const { area } = group;
            const visible = group.tables.filter(shown);
            if (!area && view.areas.length > 0 && visible.length === 0) return null;
            const areaIndex = area ? view.areas.findIndex((a) => a.id === area.id) : -1;
            const title =
              area?.name ?? t(view.areas.length > 0 ? 'floor.area.none' : 'floor.area.all');
            const headingId = `area-${area?.id ?? 'none'}`;
            const inUse = group.tables.filter((table) => table.isActive).length;
            return (
              <section
                key={area?.id ?? 'none'}
                aria-labelledby={headingId}
                className={cx(
                  'rounded-lg border bg-surface shadow-sm',
                  area ? 'border-line' : 'border-dashed border-line-strong/50',
                )}
              >
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Layers className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                    <h2 id={headingId} className="min-w-0 font-semibold wrap-break-word text-fg">
                      {title}
                    </h2>
                    <Badge tone="neutral">{plural('floor.area.count', inUse)}</Badge>
                  </div>
                  {arranging ? (
                    area ? (
                      <div className="flex gap-1">
                        <MoveButton
                          moveKey={`area-${area.id}`}
                          step={-1}
                          icon={ChevronUp}
                          label={t('floor.area.moveUp', { name: area.name })}
                          disabled={areaIndex <= 0}
                          onMove={() => moveArea(area.id, -1)}
                        />
                        <MoveButton
                          moveKey={`area-${area.id}`}
                          step={1}
                          icon={ChevronDown}
                          label={t('floor.area.moveDown', { name: area.name })}
                          disabled={areaIndex >= view.areas.length - 1}
                          onMove={() => moveArea(area.id, 1)}
                        />
                      </div>
                    ) : null
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        variant="ghost"
                        className="min-h-9 px-3"
                        disabled={tablesFull}
                        aria-label={t('floor.area.addTo', { name: title })}
                        onClick={() => show({ kind: 'tables-create', areaId: area?.id ?? null })}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                        {t('floor.area.add')}
                      </Button>
                      {area ? (
                        <>
                          <Button
                            variant="ghost"
                            className="min-h-9 px-2.5"
                            aria-label={t('floor.area.rename', { name: area.name })}
                            title={t('floor.area.rename', { name: area.name })}
                            onClick={() => show({ kind: 'area-rename', area })}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="danger-ghost"
                            className="min-h-9 px-2.5"
                            aria-label={t('floor.area.delete', { name: area.name })}
                            title={t('floor.area.delete', { name: area.name })}
                            onClick={() => show({ kind: 'area-delete', area })}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  )}
                </header>
                {visible.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-fg-muted">
                    {t('floor.area.empty')}
                  </p>
                ) : (
                  <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                    {visible.map((table, index) => (
                      <li key={table.id}>
                        <TableTile
                          table={table}
                          qrEnabled={qrEnabled}
                          arranging={arranging}
                          first={index === 0}
                          last={index === visible.length - 1}
                          onEdit={() => show({ kind: 'table-edit', table })}
                          onMove={(step) => moveTable(table.id, step)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Dialog
        open={open?.kind === 'area-create' || open?.kind === 'area-rename'}
        onClose={close}
        size="sm"
        icon={<Layers className="size-5" aria-hidden="true" />}
        title={
          open?.kind === 'area-rename'
            ? t('floor.areaForm.renameTitle', { name: open.area.name })
            : t('floor.areaForm.createTitle')
        }
      >
        <AreaForm
          branchId={branchId}
          area={open?.kind === 'area-rename' ? open.area : null}
          onCancel={close}
          onDone={applied}
        />
      </Dialog>

      <Dialog
        open={open?.kind === 'area-delete'}
        onClose={close}
        size="sm"
        tone="danger"
        icon={<Trash2 className="size-5" aria-hidden="true" />}
        title={
          open?.kind === 'area-delete' ? t('floor.deleteArea.title', { name: open.area.name }) : ''
        }
        description={t('floor.deleteArea.description')}
      >
        {open?.kind === 'area-delete' ? (
          <DeleteAreaForm
            branchId={branchId}
            area={open.area}
            tables={floor.tables.filter((table) => table.areaId === open.area.id)}
            onCancel={close}
            onDone={applied}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={open?.kind === 'tables-create'}
        onClose={close}
        icon={<Grid2x2Plus className="size-5" aria-hidden="true" />}
        title={t('floor.addForm.title')}
        description={t('floor.addForm.description', { branch: branchName })}
      >
        {open?.kind === 'tables-create' ? (
          <AddTablesForm
            branchId={branchId}
            floor={floor}
            initialAreaId={open.areaId}
            onCancel={close}
            onDone={applied}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={open?.kind === 'table-edit'}
        onClose={close}
        icon={<Pencil className="size-5" aria-hidden="true" />}
        title={
          open?.kind === 'table-edit' ? t('floor.tableForm.title', { name: open.table.name }) : ''
        }
      >
        {open?.kind === 'table-edit' ? (
          <TableForm
            branchId={branchId}
            floor={floor}
            table={open.table}
            qrEnabled={qrEnabled}
            onCancel={close}
            onDone={applied}
            onRotate={(table) => setOpen({ kind: 'rotate', tables: [table] })}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={open?.kind === 'rotate'}
        onClose={close}
        size="sm"
        tone="warning"
        icon={<RefreshCw className="size-5" aria-hidden="true" />}
        title={
          open?.kind === 'rotate'
            ? open.tables.length === 1
              ? t('floor.rotate.titleOne', { name: open.tables[0]!.name })
              : t('floor.rotate.titleMany', { count: open.tables.length })
            : ''
        }
        description={t('floor.rotate.description')}
      >
        {open?.kind === 'rotate' ? (
          <RotateQrForm
            branchId={branchId}
            tables={open.tables}
            runWithStepUp={stepUp.run}
            onCancel={close}
            onDone={(rotated) => {
              const only = open.tables.length === 1 ? open.tables[0]!.id : undefined;
              setOpen(null);
              setNotice({
                text: plural('floor.rotate.done', rotated),
                print: printHref(branchId, only),
              });
            }}
          />
        ) : null}
      </Dialog>

      {stepUp.dialog}
    </>
  );
}

function MoveButton({
  moveKey,
  step,
  icon: MoveIcon,
  label,
  disabled,
  onMove,
}: {
  moveKey: string;
  step: Step;
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onMove: () => void;
}) {
  return (
    <Button
      variant="secondary"
      className="min-h-9 px-2"
      data-move={`${moveKey}:${step}`}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onMove}
    >
      <MoveIcon className="size-4" aria-hidden="true" />
    </Button>
  );
}

function TableTile({
  table,
  qrEnabled,
  arranging,
  first,
  last,
  onEdit,
  onMove,
}: {
  table: FloorTableView;
  qrEnabled: boolean;
  arranging: boolean;
  first: boolean;
  last: boolean;
  onEdit: () => void;
  onMove: (step: Step) => void;
}) {
  const { t, locale } = useI18n();
  const StatusIcon = STATUS_ICONS[table.status];
  const noQr = qrEnabled && table.isActive && !table.qrPrintable;
  const body = (
    <>
      <span className="flex w-full items-start justify-between gap-2">
        <span className="min-w-0 text-lg font-bold wrap-break-word text-fg">{table.name}</span>
        {noQr ? (
          <span title={t('floor.table.noQr')} className="shrink-0 text-warning">
            <TriangleAlert className="size-4" aria-hidden="true" />
            <span className="sr-only">{t('floor.table.noQr')}</span>
          </span>
        ) : null}
      </span>
      <span className="flex items-center gap-1.5 text-xs text-fg-muted">
        <Users className="size-3.5" aria-hidden="true" />
        {t(pluralKey(locale, 'tables.seats', table.seats), { count: table.seats })}
      </span>
      {!table.isActive ? (
        <Badge tone="neutral" icon={<EyeOff className="size-3" aria-hidden="true" />}>
          {t('floor.table.hidden')}
        </Badge>
      ) : table.status !== 'available' ? (
        <Badge
          tone={TABLE_STATUS_TONES[table.status]}
          icon={<StatusIcon className="size-3" aria-hidden="true" />}
        >
          {t(`tables.status.${table.status}`)}
        </Badge>
      ) : null}
    </>
  );
  const frame = cx(
    'flex h-full min-h-24 w-full flex-col items-start gap-1.5 rounded-lg border p-3 text-left',
    table.isActive
      ? 'border-line bg-surface'
      : 'border-dashed border-line-strong/50 bg-surface-muted/60',
  );

  if (arranging) {
    return (
      <div className={frame}>
        {body}
        <span className="mt-auto flex w-full justify-between gap-2 pt-1">
          <MoveButton
            moveKey={`table-${table.id}`}
            step={-1}
            icon={ChevronLeft}
            label={t('floor.table.moveEarlier', { name: table.name })}
            disabled={first}
            onMove={() => onMove(-1)}
          />
          <MoveButton
            moveKey={`table-${table.id}`}
            step={1}
            icon={ChevronRight}
            label={t('floor.table.moveLater', { name: table.name })}
            disabled={last}
            onMove={() => onMove(1)}
          />
        </span>
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      title={t('floor.table.edit', { name: table.name })}
      onClick={onEdit}
      className={cx(
        frame,
        'transition hover:border-primary/60 hover:shadow-sm',
        !table.isActive && 'opacity-80',
      )}
    >
      {body}
    </button>
  );
}
