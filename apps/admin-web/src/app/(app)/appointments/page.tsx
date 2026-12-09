import {
  appointmentListQuerySchema,
  type AppointmentList,
  type CustomerList,
  type CustomerView,
  type ResourceList,
} from '@fnb/contracts';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { schedulingApiQuery } from '@/lib/shared-scheduling';
import { AppointmentsManager, type CustomerChoice } from './appointments-manager';
import { IndustryForm } from '@/components/industry-form';
import { Card } from '@/components/ui';

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    branch?: string;
    startsAt?: string;
    endsAt?: string;
    resourceId?: string;
    after?: string;
  }>;
}) {
  const config = await getAppConfig();
  const { t } = await getI18n();
  if (
    !config.modules.some((m) => m.key === 'appointments') ||
    !config.permissions.includes('appointment.view')
  )
    notFound();
  const params = await searchParams;
  const current = config.branches.find((item) => item.id === params.branch) ?? config.branches[0];
  if (!current) {
    const { t } = await getI18n();
    return <p>{t('sharedScheduling.noBranch')}</p>;
  }
  const today = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
  const tomorrow = new Date(Date.parse(today) + 86400_000).toISOString();
  const startsAt = typeof params.startsAt === 'string' ? params.startsAt.slice(0, 40) : today;
  const endsAt = typeof params.endsAt === 'string' ? params.endsAt.slice(0, 40) : tomorrow;
  const query = appointmentListQuerySchema.safeParse({
    startsAt,
    endsAt,
    resourceId: params.resourceId || undefined,
    after: params.after,
    limit: 25,
  });
  const canReadResources = config.permissions.includes('resource.view');
  const canReadCustomers = config.permissions.includes('customer.view');
  let data: AppointmentList = { appointments: [], timezone: 'UTC', nextCursor: null };
  let resources: ResourceList = { resources: [], timezone: 'UTC' };
  let choices: CustomerChoice[] = [];
  const customers: Record<string, CustomerChoice> = {};
  try {
    const search = new URLSearchParams({ startsAt, endsAt, limit: '25' });
    if (query.success && query.data.resourceId) search.set('resourceId', query.data.resourceId);
    if (query.success && query.data.after) search.set('after', query.data.after);
    [data, resources] = await Promise.all([
      query.success
        ? apiFetch<AppointmentList>(
            `/v1/branches/${current.id}/appointments?${schedulingApiQuery(search)}`,
          )
        : Promise.resolve(data),
      canReadResources
        ? apiFetch<ResourceList>(`/v1/branches/${current.id}/resources`)
        : Promise.resolve(resources),
    ]);
    if (canReadCustomers) {
      const initial = await apiFetch<CustomerList>('/v1/customers?limit=20');
      choices = initial.customers.map(({ id, name, phone }) => ({ id, name, phone }));
      for (const customer of choices) customers[customer.id] = customer;
      const missing = [
        ...new Set(data.appointments.map((appointment) => appointment.customerId)),
      ].filter((id) => !customers[id]);
      await Promise.all(
        missing.map(async (id) => {
          const row = await apiFetch<CustomerView>(`/v1/customers/${id}`);
          customers[id] = { id: row.id, name: row.name, phone: row.phone };
        }),
      );
    }
  } catch (error) {
    if (error instanceof ApiProblem && (error.status === 403 || error.status === 404)) notFound();
    throw error;
  }
  return (
    <>
      <AppointmentsManager
        key={`${current.id}:${startsAt}:${endsAt}:${params.after ?? ''}:${params.resourceId ?? ''}`}
        data={data}
        resources={resources.resources}
        timezone={query.success ? data.timezone : resources.timezone}
        branchId={current.id}
        branches={config.branches}
        startsAt={startsAt}
        endsAt={endsAt}
        resourceFilter={query.success ? (query.data.resourceId ?? '') : ''}
        invalidRange={!query.success}
        customers={customers}
        choices={choices}
        canEdit={config.permissions.includes('appointment.edit')}
        canUsePackages={config.permissions.includes('treatment_package.view')}
        canUseMemberships={config.permissions.includes('membership.view')}
        canBook={
          config.permissions.includes('appointment.edit') && canReadCustomers && canReadResources
        }
      />
      {config.permissions.includes('appointment.edit') && canReadCustomers && canReadResources ? (
        <Card>
          <p>{t('industry.seriesHint')}</p>
          <IndustryForm
            operation="appointments"
            branchId={current.id}
            customer
            fields={[
              {
                name: 'resourceId',
                label: 'terms.resource',
                options: resources.resources
                  .filter((r) => r.isActive)
                  .map((r) => ({ value: r.id, label: r.name, literal: true })),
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
            button="industry.bookSeries"
          />
        </Card>
      ) : null}
    </>
  );
}
