import { customerListQuerySchema, type CustomerList } from '@fnb/contracts';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import { schedulingApiQuery } from '@/lib/shared-scheduling';
import { CustomersManager } from './customers-manager';

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; after?: string }>;
}) {
  const config = await getAppConfig();
  if (
    !config.modules.some((m) => m.key === 'customers') ||
    !config.permissions.includes('customer.view')
  )
    notFound();
  const params = await searchParams;
  const query = customerListQuerySchema.safeParse({ q: params.q, after: params.after, limit: 25 });
  if (!query.success) notFound();
  const search = new URLSearchParams({ q: query.data.q, limit: '25' });
  if (query.data.after) search.set('after', query.data.after);
  let data: CustomerList;
  try {
    data = await apiFetch<CustomerList>(`/v1/customers?${schedulingApiQuery(search)}`);
  } catch (error) {
    if (error instanceof ApiProblem && (error.status === 403 || error.status === 404)) notFound();
    throw error;
  }
  return (
    <CustomersManager
      key={search.toString()}
      data={data}
      query={query.data.q}
      canEdit={config.permissions.includes('customer.edit')}
      canExport={config.permissions.includes('customer.export')}
    />
  );
}
