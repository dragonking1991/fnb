'use client';

import {
  appointmentRequestSchema,
  appointmentStatusSchema,
  type AppointmentList,
  type AppointmentView,
  type CustomerView,
  type ResourceView,
  type TreatmentPackageList,
  type MembershipList,
} from '@fnb/contracts';
import { Clock, Globe, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  appointmentStatusAction,
  createAppointmentAction,
  findCustomersAction,
  moveAppointmentAction,
} from '@/app/actions/shared-scheduling';
import { listCustomerTreatmentPackagesAction } from '@/app/actions/treatment-packages';
import { customerMemberships } from '@/app/actions/industry-packs';
import { Dialog, DialogBody, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import {
  BranchFilter,
  InstantField,
  SchedulingError,
  SchedulingFooter,
} from '@/components/shared-scheduling';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
  buttonClasses,
} from '@/components/ui';
import {
  appointmentTransitions,
  branchTime,
  type SchedulingFailure,
} from '@/lib/shared-scheduling';

export type CustomerChoice = Pick<CustomerView, 'id' | 'name' | 'phone'>;
type Open =
  | { kind: 'booking'; appointment: AppointmentView | null }
  | { kind: 'status'; appointment: AppointmentView }
  | null;
type Props = {
  data: AppointmentList;
  resources: readonly ResourceView[];
  timezone: string;
  branchId: string;
  branches: readonly { readonly id: string; readonly name: string }[];
  startsAt: string;
  endsAt: string;
  resourceFilter: string;
  invalidRange: boolean;
  customers: Readonly<Record<string, CustomerChoice>>;
  choices: readonly CustomerChoice[];
  canEdit: boolean;
  canUsePackages: boolean;
  canUseMemberships: boolean;
  canBook: boolean;
};

export function AppointmentsManager(props: Props) {
  const { t, locale } = useI18n();
  const {
    data,
    resources,
    timezone,
    branchId,
    branches,
    startsAt,
    endsAt,
    resourceFilter,
    customers,
    choices,
    canEdit,
    canBook,
  } = props;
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
  const next = new URLSearchParams({ branch: branchId, startsAt, endsAt });
  if (resourceFilter) next.set('resourceId', resourceFilter);
  const first = `/appointments?${next}`;
  if (data.nextCursor) next.set('after', data.nextCursor);
  return (
    <>
      <PageHeader
        title={t('terms.appointment')}
        description={t('sharedScheduling.appointmentsHint')}
        icon={<Clock className="size-6" />}
        actions={
          <>
            <Button variant="secondary" onClick={() => router.refresh()}>
              {t('sharedScheduling.refresh')}
            </Button>
            {canBook ? (
              <Button onClick={() => setOpen({ kind: 'booking', appointment: null })}>
                <Plus className="size-4" />
                {t('sharedScheduling.addAppointment')}
              </Button>
            ) : null}
          </>
        }
      />
      <BranchFilter branches={branches} branchId={branchId}>
        <div className="min-w-60">
          <Field htmlFor="range-start" label={t('sharedScheduling.startsAt')}>
            <Input
              id="range-start"
              name="startsAt"
              defaultValue={startsAt}
              required
              maxLength={40}
            />
          </Field>
        </div>
        <div className="min-w-60">
          <Field htmlFor="range-end" label={t('sharedScheduling.endsAt')}>
            <Input id="range-end" name="endsAt" defaultValue={endsAt} required maxLength={40} />
          </Field>
        </div>
        {resources.length > 0 ? (
          <div className="min-w-44">
            <Field htmlFor="range-resource" label={t('sharedScheduling.resource')}>
              <Select id="range-resource" name="resourceId" defaultValue={resourceFilter}>
                <option value="">{t('sharedScheduling.allResources')}</option>
                {resources.map((resource) => (
                  <option key={resource.id} value={resource.id}>
                    {resource.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : null}
      </BranchFilter>
      <p className="mb-2 text-sm text-fg-muted">{t('sharedScheduling.timezone', { timezone })}</p>
      <p className="mb-4 text-xs text-fg-muted">{t('sharedScheduling.rangeHint')}</p>
      {props.invalidRange ? (
        <div className="mb-4">
          <Notice tone="danger">{t('sharedScheduling.invalidRange')}</Notice>
        </div>
      ) : null}
      {canEdit && !canBook ? (
        <p className="mb-4 text-sm text-fg-muted">{t('sharedScheduling.bookingPermissions')}</p>
      ) : null}
      {!canEdit ? (
        <p className="mb-4 text-sm text-fg-muted">{t('sharedScheduling.readOnly')}</p>
      ) : null}
      {saved ? (
        <div className="mb-4">
          <Notice tone="success">{t('sharedScheduling.saved')}</Notice>
        </div>
      ) : null}
      <Card>
        {data.appointments.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('sharedScheduling.noAppointments')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.appointments.map((appointment) => (
              <li
                key={appointment.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0">
                  <h2 className="font-semibold">
                    {customers[appointment.customerId]?.name ?? appointment.customerId}
                  </h2>
                  <p className="text-sm">
                    {resources.find((resource) => resource.id === appointment.resourceId)?.name ??
                      appointment.resourceId}
                  </p>
                  <p className="text-sm text-fg-muted">
                    {branchTime(appointment.startsAt, timezone, locale)} –{' '}
                    {branchTime(appointment.endsAt, timezone, locale)}
                  </p>
                  <p className="mt-1 break-all text-xs text-fg-muted">
                    {appointment.startsAt} → {appointment.endsAt}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {t('sharedScheduling.version', { version: appointment.version })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      appointment.status === 'cancelled' || appointment.status === 'no_show'
                        ? 'neutral'
                        : 'primary'
                    }
                  >
                    {t(`sharedScheduling.statuses.${appointment.status}`)}
                  </Badge>
                  {appointment.source === 'online' ? (
                    <Badge icon={<Globe className="size-3.5" aria-hidden="true" />}>
                      {t('sharedScheduling.online')}
                    </Badge>
                  ) : null}
                  {props.canUsePackages && appointment.treatmentPackageId ? (
                    <Link
                      className={buttonClasses('ghost')}
                      href={`/treatment-packages?branch=${branchId}&appointmentId=${appointment.id}`}
                    >
                      {t('treatmentPackages.requestRefund')}
                    </Link>
                  ) : null}
                  {canBook && appointment.status === 'booked' ? (
                    <Button
                      variant="secondary"
                      onClick={() => setOpen({ kind: 'booking', appointment })}
                    >
                      {t('sharedScheduling.reschedule')}
                    </Button>
                  ) : null}
                  {canEdit && appointmentTransitions(appointment.status).length > 0 ? (
                    <Button
                      variant="secondary"
                      onClick={() => setOpen({ kind: 'status', appointment })}
                    >
                      {t('sharedScheduling.changeStatus')}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link className={buttonClasses('ghost')} href={first}>
            {t('sharedScheduling.firstPage')}
          </Link>
          {data.nextCursor ? (
            <Link className={buttonClasses('secondary')} href={`/appointments?${next}`}>
              {t('sharedScheduling.nextPage')}
            </Link>
          ) : null}
        </div>
      </Card>
      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        size="lg"
        title={t(
          open?.kind === 'status'
            ? 'sharedScheduling.changeStatus'
            : open?.appointment
              ? 'sharedScheduling.reschedule'
              : 'sharedScheduling.addAppointment',
        )}
      >
        {open?.kind === 'booking' ? (
          <BookingForm
            appointment={open.appointment}
            branchId={branchId}
            resources={resources}
            choices={choices}
            selectedCustomer={open.appointment ? customers[open.appointment.customerId] : undefined}
            timezone={timezone}
            onCancel={() => setOpen(null)}
            onDone={done}
            onReload={reload}
          />
        ) : null}
        {open?.kind === 'status' ? (
          <StatusForm
            canUsePackages={props.canUsePackages}
            canUseMemberships={props.canUseMemberships}
            appointment={open.appointment}
            branchId={branchId}
            customer={customers[open.appointment.customerId]?.name ?? open.appointment.customerId}
            timezone={timezone}
            onCancel={() => setOpen(null)}
            onDone={done}
            onReload={reload}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function BookingForm({
  appointment,
  branchId,
  resources,
  choices,
  selectedCustomer,
  timezone,
  onCancel,
  onDone,
  onReload,
}: {
  appointment: AppointmentView | null;
  branchId: string;
  resources: readonly ResourceView[];
  choices: readonly CustomerChoice[];
  selectedCustomer?: CustomerChoice;
  timezone: string;
  onCancel: () => void;
  onDone: () => void;
  onReload: () => void;
}) {
  const { t } = useI18n();
  const [customerId, setCustomerId] = useState(appointment?.customerId ?? '');
  const [resourceId, setResourceId] = useState(appointment?.resourceId ?? '');
  const [startsAt, setStartsAt] = useState(appointment?.startsAt ?? '');
  const [endsAt, setEndsAt] = useState(appointment?.endsAt ?? '');
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<readonly CustomerChoice[]>(choices);
  const [selected, setSelected] = useState<CustomerChoice | undefined>(selectedCustomer);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SchedulingFailure | null>(null);
  const options =
    selected && !results.some((row) => row.id === selected.id) ? [selected, ...results] : results;
  async function find() {
    if (searching) return;
    setSearching(true);
    setError(null);
    try {
      const result = await findCustomersAction({ q: search, limit: 20 });
      if (!result.ok) setError(result);
      else setResults(result.data.customers.map(({ id, name, phone }) => ({ id, name, phone })));
    } catch {
      setError({ ok: false, code: 'internal_error' });
    } finally {
      setSearching(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const body = appointmentRequestSchema.safeParse({ customerId, resourceId, startsAt, endsAt });
    if (!body.success) {
      setError({ ok: false, code: 'validation_failed' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = appointment
        ? await moveAppointmentAction(branchId, appointment.id, {
            ...body.data,
            version: appointment.version,
          })
        : await createAppointmentAction(branchId, body.data);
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
        <p className="text-sm text-fg-muted">{t('sharedScheduling.timezone', { timezone })}</p>
        <fieldset disabled={busy} className="space-y-4">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Field htmlFor="booking-customer-search" label={t('sharedScheduling.searchCustomer')}>
                <Input
                  id="booking-customer-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  maxLength={120}
                  data-autofocus
                />
              </Field>
            </div>
            <Button type="button" variant="secondary" busy={searching} onClick={find}>
              {t('sharedScheduling.search')}
            </Button>
          </div>
          <p className="text-xs text-fg-muted">{t('sharedScheduling.customerSearchHint')}</p>
          <Field htmlFor="booking-customer" label={t('sharedScheduling.customer')}>
            <Select
              id="booking-customer"
              required
              value={customerId}
              onChange={(event) => {
                setCustomerId(event.target.value);
                setSelected(options.find((row) => row.id === event.target.value));
              }}
            >
              <option value="">{t('sharedScheduling.selectCustomer')}</option>
              {options.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name} · {customer.phone}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor="booking-resource" label={t('sharedScheduling.resource')}>
            <Select
              id="booking-resource"
              required
              value={resourceId}
              onChange={(event) => setResourceId(event.target.value)}
            >
              <option value="">{t('sharedScheduling.selectResource')}</option>
              {resources.map((resource) => (
                <option key={resource.id} value={resource.id} disabled={!resource.isActive}>
                  {resource.name}
                  {!resource.isActive ? ` (${t('sharedScheduling.inactive')})` : ''}
                </option>
              ))}
            </Select>
          </Field>
          <p className="text-xs text-fg-muted">
            {t('sharedScheduling.checkWindows')}{' '}
            <Link
              className="text-primary underline"
              href={`/resources?branch=${branchId}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('terms.resource')}
            </Link>
          </p>
          <InstantField
            id="booking-start"
            label={t('sharedScheduling.startsAt')}
            value={startsAt}
            onChange={setStartsAt}
          />
          <InstantField
            id="booking-end"
            label={t('sharedScheduling.endsAt')}
            value={endsAt}
            onChange={setEndsAt}
          />
        </fieldset>
        {appointment ? (
          <p className="text-xs text-fg-muted">
            {t('sharedScheduling.version', { version: appointment.version })}
          </p>
        ) : null}
      </DialogBody>
      <SchedulingFooter busy={busy || searching} onCancel={onCancel} />
    </form>
  );
}

function StatusForm({
  canUsePackages,
  canUseMemberships,
  appointment,
  branchId,
  customer,
  timezone,
  onCancel,
  onDone,
  onReload,
}: {
  canUsePackages: boolean;
  canUseMemberships: boolean;
  appointment: AppointmentView;
  branchId: string;
  customer: string;
  timezone: string;
  onCancel: () => void;
  onDone: () => void;
  onReload: () => void;
}) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SchedulingFailure | null>(null);
  const allowed = appointmentTransitions(appointment.status);
  const [status, setStatus] = useState(allowed[0] ?? '');
  const [packages, setPackages] = useState<TreatmentPackageList | null>(null);
  const [packageId, setPackageId] = useState('');
  const [memberships, setMemberships] = useState<MembershipList | null>(null);
  const [membershipId, setMembershipId] = useState('');
  async function changeStatus(value: string) {
    setStatus(value);
    setPackages(null);
    setPackageId('');
    setMemberships(null);
    setMembershipId('');
    if (value === 'checked_in' && canUseMemberships) {
      const result = await customerMemberships(branchId, appointment.customerId);
      if (result.ok) setMemberships(result.data);
      else setError({ ok: false, code: result.code });
    }
    if (value !== 'checked_in' || !canUsePackages) return;
    const result = await listCustomerTreatmentPackagesAction(branchId, appointment.customerId);
    if (result.ok) setPackages(result.data);
    else setError({ ok: false, code: result.code });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = appointmentStatusSchema.safeParse({
      version: appointment.version,
      status,
      ...(status === 'checked_in' && packageId ? { treatmentPackageId: packageId } : {}),
      ...(status === 'checked_in' && membershipId ? { membershipId } : {}),
    });
    if (!body.success) {
      setError({ ok: false, code: 'validation_failed' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await appointmentStatusAction(branchId, appointment.id, body.data);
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
        <p className="font-semibold">{customer}</p>
        <p className="text-sm text-fg-muted">
          {branchTime(appointment.startsAt, timezone, locale)} · {timezone}
        </p>
        <p className="text-sm">
          {t('sharedScheduling.currentStatus')}:{' '}
          {t(`sharedScheduling.statuses.${appointment.status}`)}
        </p>
        <Field
          htmlFor="appointment-status"
          label={t('sharedScheduling.newStatus')}
          hint={t('sharedScheduling.statusHint')}
        >
          <Select
            id="appointment-status"
            name="status"
            disabled={busy}
            value={status}
            onChange={(event) => void changeStatus(event.target.value)}
            data-autofocus
          >
            {allowed.map((status) => (
              <option key={status} value={status}>
                {t(`sharedScheduling.statuses.${status}`)}
              </option>
            ))}
          </Select>
        </Field>
        {status === 'checked_in' && canUsePackages && packages === null ? (
          <Button type="button" variant="secondary" onClick={() => void changeStatus(status)}>
            {t('treatmentPackages.selectPackage')}
          </Button>
        ) : null}
        {status === 'checked_in' && packages?.packages.length ? (
          <Field
            htmlFor="appointment-treatment-package"
            label={t('treatmentPackages.selectPackage')}
          >
            <Select
              id="appointment-treatment-package"
              value={packageId}
              onChange={(event) => {
                setPackageId(event.target.value);
                setMembershipId('');
              }}
              disabled={busy}
            >
              <option value="">{t('treatmentPackages.noPackage')}</option>
              {packages.packages
                .filter((item) => item.status === 'active')
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.sessionsRemaining}/{item.sessions}
                  </option>
                ))}
            </Select>
          </Field>
        ) : null}
        {status === 'checked_in' && canUseMemberships ? (
          <>
            {memberships === null ? (
              <Button type="button" variant="secondary" onClick={() => void changeStatus(status)}>
                {t('nav.memberships')}
              </Button>
            ) : (
              <Field label={t('nav.memberships')} htmlFor="check-in-membership">
                <Select
                  id="check-in-membership"
                  value={membershipId}
                  disabled={busy}
                  onChange={(event) => {
                    setMembershipId(event.target.value);
                    setPackageId('');
                  }}
                >
                  <option value="">{t('treatmentPackages.noPackage')}</option>
                  {memberships.memberships
                    .filter((m) => m.status === 'active')
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} · {m.remaining ?? t('industry.unlimited')}
                      </option>
                    ))}
                </Select>
              </Field>
            )}
          </>
        ) : null}
        <p className="text-xs text-fg-muted">
          {t('sharedScheduling.version', { version: appointment.version })}
        </p>
      </DialogBody>
      <SchedulingFooter busy={busy} onCancel={onCancel} />
    </form>
  );
}
