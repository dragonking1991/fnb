'use client';

import {
  availabilityRequestSchema,
  resourceRequestSchema,
  type ResourceAvailability,
  type ResourceList,
  type ResourceView,
} from '@fnb/contracts';
import { LayoutGrid, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import {
  createResourceAction,
  resourceAvailabilityAction,
  saveAvailabilityAction,
  updateResourceAction,
} from '@/app/actions/shared-scheduling';
import { Dialog, DialogBody, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import {
  BranchFilter,
  InstantField,
  SchedulingError,
  SchedulingFooter,
} from '@/components/shared-scheduling';
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '@/components/ui';
import { IndustryForm } from '@/components/industry-form';
import { branchTime, explicitInstant, type SchedulingFailure } from '@/lib/shared-scheduling';

type Open =
  | { kind: 'resource'; resource: ResourceView | null }
  | { kind: 'availability'; resource: ResourceView }
  | null;
export function ResourcesManager({
  data,
  branchId,
  branches,
  canManage,
}: {
  data: ResourceList;
  branchId: string;
  branches: readonly { readonly id: string; readonly name: string }[];
  canManage: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [saved, setSaved] = useState(false);
  const reload = () => {
    setOpen(null);
    router.refresh();
  };
  const done = () => {
    setSaved(true);
    reload();
  };
  return (
    <>
      <PageHeader
        title={t('terms.resource')}
        description={t('sharedScheduling.resourcesHint')}
        icon={<LayoutGrid className="size-6" />}
        actions={
          canManage ? (
            <Button onClick={() => setOpen({ kind: 'resource', resource: null })}>
              <Plus className="size-4" />
              {t('sharedScheduling.addResource')}
            </Button>
          ) : undefined
        }
      />
      <BranchFilter branches={branches} branchId={branchId} />
      <p className="mb-4 text-sm text-fg-muted">
        {t('sharedScheduling.timezone', { timezone: data.timezone })}
      </p>
      {!canManage ? (
        <p className="mb-4 text-sm text-fg-muted">{t('sharedScheduling.readOnly')}</p>
      ) : null}
      {saved ? (
        <div className="mb-4">
          <Notice tone="success">{t('sharedScheduling.saved')}</Notice>
        </div>
      ) : null}
      <Card>
        {data.resources.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('sharedScheduling.noResources')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.resources.map((resource) => (
              <li
                key={resource.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <h2 className="font-semibold">{resource.name}</h2>
                  <p className="text-sm text-fg-muted">
                    {t(`sharedScheduling.kinds.${resource.kind}`)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={resource.isActive ? 'success' : 'neutral'}>
                    {t(resource.isActive ? 'sharedScheduling.active' : 'sharedScheduling.inactive')}
                  </Badge>
                  <Button
                    variant="secondary"
                    onClick={() => setOpen({ kind: 'availability', resource })}
                    aria-label={`${t('sharedScheduling.availability')}: ${resource.name}`}
                  >
                    {t('sharedScheduling.availability')}
                  </Button>
                  {canManage ? (
                    <Button
                      variant="secondary"
                      onClick={() => setOpen({ kind: 'resource', resource })}
                      aria-label={`${t('sharedScheduling.edit')}: ${resource.name}`}
                    >
                      {t('sharedScheduling.edit')}
                    </Button>
                  ) : null}
                </div>
                {canManage ? (
                  <details className="w-full">
                    <summary className="cursor-pointer text-sm font-medium">
                      {t('industry.recurring')}
                    </summary>
                    <p className="my-3 text-sm text-fg-muted">{t('industry.recurringHint')}</p>
                    <IndustryForm
                      key={`${resource.id}-${resource.version}`}
                      operation="availability"
                      branchId={branchId}
                      entityId={resource.id}
                      fields={[
                        {
                          name: 'version',
                          label: 'industry.version',
                          type: 'number',
                          value: resource.version,
                          min: resource.version,
                          max: resource.version,
                        },
                        { name: 'from', label: 'industry.from', type: 'date' },
                        { name: 'to', label: 'industry.to', type: 'date' },
                        { name: 'startTime', label: 'industry.startTime', type: 'time' },
                        { name: 'endTime', label: 'industry.endTime', type: 'time' },
                        {
                          name: 'weekdays',
                          label: 'industry.weekdays',
                          multiple: true,
                          options: Array.from({ length: 7 }, (_, day) => ({
                            value: String(day),
                            label: `industry.weekday${day}`,
                          })),
                        },
                      ]}
                    />
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        size={open?.kind === 'availability' ? 'lg' : 'md'}
        title={
          open?.kind === 'availability'
            ? `${t('sharedScheduling.availability')}: ${open.resource.name}`
            : t(open?.resource ? 'sharedScheduling.editResource' : 'sharedScheduling.addResource')
        }
      >
        {open?.kind === 'resource' ? (
          <ResourceForm
            resource={open.resource}
            branchId={branchId}
            onCancel={() => setOpen(null)}
            onDone={done}
            onReload={reload}
          />
        ) : null}
        {open?.kind === 'availability' ? (
          <AvailabilityEditor
            resource={open.resource}
            branchId={branchId}
            canManage={canManage}
            onCancel={() => setOpen(null)}
            onDone={done}
            onReload={reload}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function ResourceForm({
  resource,
  branchId,
  onCancel,
  onDone,
  onReload,
}: {
  resource: ResourceView | null;
  branchId: string;
  onCancel: () => void;
  onDone: () => void;
  onReload: () => void;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SchedulingFailure | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const body = resourceRequestSchema.safeParse({
      name: form.get('name'),
      kind: form.get('kind'),
      isActive: form.get('active') === 'on',
    });
    if (!body.success) {
      setError({ ok: false, code: 'validation_failed' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = resource
        ? await updateResourceAction(branchId, resource.id, {
            ...body.data,
            version: resource.version,
          })
        : await createResourceAction(branchId, body.data);
      if (!result.ok) setError(result);
      else onDone();
    } catch {
      setError({ ok: false, code: 'internal_error' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <SchedulingError error={error} onReload={onReload} />
        <fieldset disabled={busy} className="space-y-4">
          <Field label={t('sharedScheduling.name')} htmlFor="resource-name">
            <Input
              id="resource-name"
              name="name"
              defaultValue={resource?.name}
              required
              maxLength={120}
              data-autofocus
            />
          </Field>
          <Field label={t('sharedScheduling.kind')} htmlFor="resource-kind">
            <Select id="resource-kind" name="kind" defaultValue={resource?.kind ?? 'room'}>
              {['person', 'room', 'chair', 'equipment'].map((kind) => (
                <option key={kind} value={kind}>
                  {t(`sharedScheduling.kinds.${kind}`)}
                </option>
              ))}
            </Select>
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              name="active"
              type="checkbox"
              className="size-4"
              defaultChecked={resource?.isActive ?? true}
            />
            {t('sharedScheduling.active')}
          </label>
          <p className="text-xs text-fg-muted">{t('sharedScheduling.deactivateHint')}</p>
        </fieldset>
        {resource ? (
          <p className="text-xs text-fg-muted">
            {t('sharedScheduling.version', { version: resource.version })}
          </p>
        ) : null}
      </DialogBody>
      <SchedulingFooter busy={busy} onCancel={onCancel} />
    </form>
  );
}

type Window = { key: string; startsAt: string; endsAt: string };
function AvailabilityEditor({
  resource,
  branchId,
  canManage,
  onCancel,
  onDone,
  onReload,
}: {
  resource: ResourceView;
  branchId: string;
  canManage: boolean;
  onCancel: () => void;
  onDone: () => void;
  onReload: () => void;
}) {
  const { t, locale } = useI18n();
  const [data, setData] = useState<ResourceAvailability | null>(null);
  const [windows, setWindows] = useState<Window[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SchedulingFailure | null>(null);
  useEffect(() => {
    let active = true;
    resourceAvailabilityAction(branchId, resource.id)
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setError(result);
          return;
        }
        setData(result.data);
        setWindows(
          result.data.windows.map((window, index) => ({ ...window, key: `loaded-${index}` })),
        );
      })
      .catch(() => {
        if (active) setError({ ok: false, code: 'internal_error' });
      });
    return () => {
      active = false;
    };
  }, [branchId, resource.id]);
  function change(key: string, field: 'startsAt' | 'endsAt', value: string) {
    setWindows((rows) => rows.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !data || !canManage) return;
    const body = availabilityRequestSchema.safeParse({
      version: data.resource.version,
      windows: windows.map(({ startsAt, endsAt }) => ({ startsAt, endsAt })),
    });
    if (!body.success) {
      setError({ ok: false, code: 'validation_failed' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await saveAvailabilityAction(branchId, resource.id, body.data);
      if (!result.ok) setError(result);
      else onDone();
    } catch {
      setError({ ok: false, code: 'internal_error' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <SchedulingError error={error} onReload={onReload} />
        {!data && !error ? <p role="status">{t('sharedScheduling.loading')}</p> : null}
        {data ? (
          <>
            <p className="text-sm text-fg-muted">
              {t('sharedScheduling.timezone', { timezone: data.timezone })}
            </p>
            <p className="text-sm text-fg-muted">{t('sharedScheduling.windowsHint')}</p>
            {windows.length === 0 ? (
              <p className="text-sm">{t('sharedScheduling.noWindows')}</p>
            ) : null}
            <fieldset disabled={busy || !canManage} className="space-y-4">
              {windows.map((window, index) => (
                <div key={window.key} className="space-y-3 rounded-md border border-line p-3">
                  <p className="text-sm font-semibold">
                    {t('sharedScheduling.window', { number: index + 1 })}
                  </p>
                  <InstantField
                    id={`window-start-${window.key}`}
                    label={t('sharedScheduling.startsAt')}
                    value={window.startsAt}
                    onChange={(value) => change(window.key, 'startsAt', value)}
                  />
                  <InstantField
                    id={`window-end-${window.key}`}
                    label={t('sharedScheduling.endsAt')}
                    value={window.endsAt}
                    onChange={(value) => change(window.key, 'endsAt', value)}
                  />
                  {explicitInstant(window.startsAt) && explicitInstant(window.endsAt) ? (
                    <p className="text-xs text-fg-muted">
                      {branchTime(window.startsAt, data.timezone, locale)} –{' '}
                      {branchTime(window.endsAt, data.timezone, locale)}
                    </p>
                  ) : null}
                  {canManage ? (
                    <Button
                      type="button"
                      variant="danger-ghost"
                      onClick={() =>
                        setWindows((rows) => rows.filter((row) => row.key !== window.key))
                      }
                    >
                      <Trash2 className="size-4" />
                      {t('sharedScheduling.removeWindow')}
                    </Button>
                  ) : null}
                </div>
              ))}
            </fieldset>
            {canManage ? (
              <Button
                type="button"
                variant="secondary"
                disabled={busy || windows.length >= 100}
                onClick={() =>
                  setWindows((rows) => [
                    ...rows,
                    { key: crypto.randomUUID(), startsAt: '', endsAt: '' },
                  ])
                }
              >
                <Plus className="size-4" />
                {t('sharedScheduling.addWindow')}
              </Button>
            ) : null}
            <p className="text-xs text-fg-muted">
              {t('sharedScheduling.version', { version: data.resource.version })}
            </p>
          </>
        ) : null}
      </DialogBody>
      <SchedulingFooter busy={busy} onCancel={onCancel} readOnly={!canManage || !data} />
    </form>
  );
}
