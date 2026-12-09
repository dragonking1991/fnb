'use client';

import type { DeviceEnrollmentCreated, DeviceKind, DeviceView } from '@fnb/contracts';
import { Ban, CircleCheck, Clock3, Plus, ShieldOff, Smartphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { createDeviceEnrollmentAction, revokeDeviceAction } from '@/app/actions/devices';
import { Dialog, DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '@/components/ui';
import type { ActionFailure } from '@/lib/action-result';

type Branch = { readonly id: string; readonly name: string };
type OpenDialog =
  { readonly kind: 'create' } | { readonly kind: 'revoke'; readonly device: DeviceView } | null;
const KINDS: readonly DeviceKind[] = ['pos', 'waiter', 'kds', 'owner'];
const isDeviceKind = (value: string): value is DeviceKind => KINDS.some((kind) => kind === value);

export function DevicesManager({
  devices,
  branches,
}: {
  devices: readonly DeviceView[];
  branches: readonly Branch[];
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [issued, setIssued] = useState<DeviceEnrollmentCreated | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [busy, startTransition] = useTransition();
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DeviceKind>('pos');

  const close = () => {
    if (!busy) {
      setDialog(null);
      setFailure(null);
    }
  };

  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(null);
    startTransition(async () => {
      const result = await createDeviceEnrollmentAction({ branchId, name, kind });
      if (!result.ok) {
        setFailure(result);
        return;
      }
      setIssued(result.data);
      setName('');
      setNotice(null);
      setDialog(null);
      router.refresh();
    });
  };

  const revoke = () => {
    if (dialog?.kind !== 'revoke') return;
    setFailure(null);
    startTransition(async () => {
      const result = await revokeDeviceAction(dialog.device.id);
      if (!result.ok) {
        setFailure(result);
        return;
      }
      setDialog(null);
      setNotice(t('devices.revoked'));
      router.refresh();
    });
  };

  return (
    <>
      <PageHeader
        title={t('devices.title')}
        description={t('devices.description')}
        icon={<Smartphone className="size-6" aria-hidden="true" />}
        actions={
          branches.length ? (
            <Button
              onClick={() => {
                setFailure(null);
                setDialog({ kind: 'create' });
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t('devices.add')}
            </Button>
          ) : undefined
        }
      />

      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{notice}</Notice>
        </div>
      ) : null}
      {issued ? (
        <Card className="mb-5 border-primary/40 bg-primary-soft/40">
          <div className="flex items-start gap-3">
            <Clock3 className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-semibold">{t('devices.code.title')}</h2>
              <p className="mt-1 text-sm text-fg-muted">{t('devices.code.hint')}</p>
              <code className="mt-3 inline-block rounded-md border border-line bg-surface px-4 py-2 text-2xl font-bold tracking-[0.3em] text-fg">
                {issued.code}
              </code>
              <p className="mt-2 text-sm text-fg-muted">
                {t('devices.code.expires', {
                  time: new Date(issued.expiresAt).toLocaleTimeString(locale, {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                })}
              </p>
              <Button variant="ghost" className="mt-2" onClick={() => setIssued(null)}>
                {t('devices.code.dismiss')}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {devices.length ? (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {devices.map((device) => (
            <li key={device.id}>
              <Card className="h-full">
                <div className="flex flex-col items-start gap-3">
                  <div className="flex w-full min-w-0 items-center gap-3">
                    <span className="rounded-lg bg-primary-soft p-2 text-on-primary-soft">
                      <Smartphone className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-semibold break-words">{device.name}</h2>
                      <p className="text-sm text-fg-muted">{device.branchName}</p>
                    </div>
                  </div>
                  <Badge
                    tone={
                      device.status === 'active'
                        ? 'success'
                        : device.status === 'pending'
                          ? 'warning'
                          : 'neutral'
                    }
                    icon={
                      device.status === 'active' ? (
                        <CircleCheck className="size-3" aria-hidden="true" />
                      ) : device.status === 'revoked' ? (
                        <Ban className="size-3" aria-hidden="true" />
                      ) : (
                        <Clock3 className="size-3" aria-hidden="true" />
                      )
                    }
                  >
                    {t(`devices.status.${device.status}`)}
                  </Badge>
                </div>
                <p className="mt-4 text-sm text-fg-muted">{t(`devices.kind.${device.kind}`)}</p>
                <p className="mt-1 text-xs text-fg-muted">
                  {device.enrolledAt
                    ? t('devices.enrolledAt', {
                        time: new Date(device.enrolledAt).toLocaleString(locale),
                      })
                    : t('devices.createdAt', {
                        time: new Date(device.createdAt).toLocaleString(locale),
                      })}
                </p>
                {device.status !== 'revoked' ? (
                  <Button
                    variant="danger-ghost"
                    className="mt-4 min-h-9 px-2"
                    onClick={() => {
                      setFailure(null);
                      setDialog({ kind: 'revoke', device });
                    }}
                  >
                    <ShieldOff className="size-4" aria-hidden="true" />
                    {t('devices.revoke')}
                  </Button>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card className="py-12 text-center">
          <Smartphone className="mx-auto size-8 text-fg-muted" aria-hidden="true" />
          <p className="mt-3 font-medium">{t('devices.empty')}</p>
        </Card>
      )}

      <Dialog
        open={dialog?.kind === 'create'}
        onClose={close}
        title={t('devices.create.title')}
        description={t('devices.create.description')}
        icon={<Plus className="size-5" aria-hidden="true" />}
      >
        <form onSubmit={create}>
          <DialogBody>
            {failure ? <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice> : null}
            <Field label={t('devices.branch')} htmlFor="device-branch">
              <Select
                id="device-branch"
                value={branchId}
                onChange={(event) => setBranchId(event.target.value)}
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('devices.name')} htmlFor="device-name">
              <Input
                id="device-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                required
                data-autofocus
              />
            </Field>
            <Field label={t('devices.kind.label')} htmlFor="device-kind">
              <Select
                id="device-kind"
                value={kind}
                onChange={(event) => {
                  if (isDeviceKind(event.target.value)) setKind(event.target.value);
                }}
              >
                {KINDS.map((value) => (
                  <option key={value} value={value}>
                    {t(`devices.kind.${value}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={close}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" busy={busy}>
              <Plus className="size-4" aria-hidden="true" />
              {t('devices.create.submit')}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      <Dialog
        open={dialog?.kind === 'revoke'}
        onClose={close}
        title={t('devices.revokeTitle')}
        description={
          dialog?.kind === 'revoke'
            ? t('devices.revokeDescription', { name: dialog.device.name })
            : undefined
        }
        icon={<ShieldOff className="size-5" aria-hidden="true" />}
        tone="danger"
      >
        <DialogBody>
          {failure ? <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={close}>
            {t('common.actions.cancel')}
          </Button>
          <Button variant="danger" busy={busy} onClick={revoke}>
            <ShieldOff className="size-4" aria-hidden="true" />
            {t('devices.revoke')}
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}
