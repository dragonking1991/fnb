'use server';

import {
  appointmentMoveSchema,
  appointmentRequestSchema,
  appointmentStatusSchema,
  availabilityRequestSchema,
  customerListQuerySchema,
  customerRequestSchema,
  customerUpdateSchema,
  resourceRequestSchema,
  resourceUpdateSchema,
  uuidSchema,
  type AppointmentView,
  type CustomerExport,
  type CustomerList,
  type CustomerView,
  type ModuleKey,
  type PermissionKey,
  type ResourceAvailability,
  type ResourceView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid } from '@/lib/action-result';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import {
  SCHEDULING_REASONS,
  schedulingApiQuery,
  type SchedulingFailure,
  type SchedulingReason,
  type SchedulingResult,
} from '@/lib/shared-scheduling';

async function permitted(module: ModuleKey, ...permissions: PermissionKey[]): Promise<boolean> {
  const config = await getAppConfig();
  return (
    config.modules.some((m) => m.key === module) &&
    permissions.every((permission) => config.permissions.includes(permission))
  );
}

function problem(error: unknown): SchedulingFailure {
  const result = failure(error);
  const detail = error instanceof ApiProblem ? error.problem.detail : undefined;
  return {
    ...result,
    ...(SCHEDULING_REASONS.includes(detail as SchedulingReason)
      ? { reason: detail as SchedulingReason }
      : {}),
  };
}

async function relay<T>(
  module: ModuleKey,
  permission: PermissionKey,
  path: string,
  route: string,
  method: 'POST' | 'PATCH' | 'PUT',
  body: unknown,
): Promise<SchedulingResult<T>> {
  try {
    if (!(await permitted(module, permission))) return { ok: false, code: 'forbidden' };
    const data = await apiFetch<T>(path, { method, body });
    revalidatePath(route);
    return { ok: true, data };
  } catch (error) {
    return problem(error);
  }
}

export async function createCustomerAction(
  input: unknown,
): Promise<SchedulingResult<CustomerView>> {
  const body = customerRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return relay('customers', 'customer.edit', '/v1/customers', '/customers', 'POST', body.data);
}

export async function updateCustomerAction(
  id: string,
  input: unknown,
): Promise<SchedulingResult<CustomerView>> {
  const customer = uuidSchema.safeParse(id);
  const body = customerUpdateSchema.safeParse(input);
  if (!customer.success || !body.success) return invalid();
  return relay(
    'customers',
    'customer.edit',
    `/v1/customers/${customer.data}`,
    '/customers',
    'PATCH',
    body.data,
  );
}

export async function findCustomersAction(input: unknown): Promise<SchedulingResult<CustomerList>> {
  const query = customerListQuerySchema.safeParse(input);
  if (!query.success) return invalid(query.error);
  try {
    if (!(await permitted('customers', 'customer.view'))) return { ok: false, code: 'forbidden' };
    const params = new URLSearchParams({ q: query.data.q, limit: String(query.data.limit) });
    if (query.data.after) params.set('after', query.data.after);
    return {
      ok: true,
      data: await apiFetch<CustomerList>(`/v1/customers?${schedulingApiQuery(params)}`),
    };
  } catch (error) {
    return problem(error);
  }
}

export async function exportCustomersAction(): Promise<SchedulingResult<CustomerExport>> {
  try {
    if (!(await permitted('customers', 'customer.view', 'customer.export')))
      return { ok: false, code: 'forbidden' };
    return { ok: true, data: await apiFetch<CustomerExport>('/v1/customers/export') };
  } catch (error) {
    return problem(error);
  }
}

export async function createResourceAction(
  branchId: string,
  input: unknown,
): Promise<SchedulingResult<ResourceView>> {
  const branch = uuidSchema.safeParse(branchId);
  const body = resourceRequestSchema.safeParse(input);
  if (!branch.success || !body.success) return invalid();
  return relay(
    'appointments',
    'resource.manage',
    `/v1/branches/${branch.data}/resources`,
    '/resources',
    'POST',
    body.data,
  );
}

export async function updateResourceAction(
  branchId: string,
  id: string,
  input: unknown,
): Promise<SchedulingResult<ResourceView>> {
  const branch = uuidSchema.safeParse(branchId);
  const resource = uuidSchema.safeParse(id);
  const body = resourceUpdateSchema.safeParse(input);
  if (!branch.success || !resource.success || !body.success) return invalid();
  return relay(
    'appointments',
    'resource.manage',
    `/v1/branches/${branch.data}/resources/${resource.data}`,
    '/resources',
    'PATCH',
    body.data,
  );
}

export async function resourceAvailabilityAction(
  branchId: string,
  id: string,
): Promise<SchedulingResult<ResourceAvailability>> {
  const branch = uuidSchema.safeParse(branchId);
  const resource = uuidSchema.safeParse(id);
  if (!branch.success || !resource.success) return invalid();
  try {
    if (!(await permitted('appointments', 'resource.view')))
      return { ok: false, code: 'forbidden' };
    return {
      ok: true,
      data: await apiFetch<ResourceAvailability>(
        `/v1/branches/${branch.data}/resources/${resource.data}/availability`,
      ),
    };
  } catch (error) {
    return problem(error);
  }
}

export async function saveAvailabilityAction(
  branchId: string,
  id: string,
  input: unknown,
): Promise<SchedulingResult<ResourceAvailability>> {
  const branch = uuidSchema.safeParse(branchId);
  const resource = uuidSchema.safeParse(id);
  const body = availabilityRequestSchema.safeParse(input);
  if (!branch.success || !resource.success || !body.success) return invalid();
  return relay(
    'appointments',
    'resource.manage',
    `/v1/branches/${branch.data}/resources/${resource.data}/availability`,
    '/resources',
    'PUT',
    body.data,
  );
}

export async function createAppointmentAction(
  branchId: string,
  input: unknown,
): Promise<SchedulingResult<AppointmentView>> {
  const branch = uuidSchema.safeParse(branchId);
  const body = appointmentRequestSchema.safeParse(input);
  if (!branch.success || !body.success) return invalid();
  return relay(
    'appointments',
    'appointment.edit',
    `/v1/branches/${branch.data}/appointments`,
    '/appointments',
    'POST',
    body.data,
  );
}

export async function moveAppointmentAction(
  branchId: string,
  id: string,
  input: unknown,
): Promise<SchedulingResult<AppointmentView>> {
  const branch = uuidSchema.safeParse(branchId);
  const appointment = uuidSchema.safeParse(id);
  const body = appointmentMoveSchema.safeParse(input);
  if (!branch.success || !appointment.success || !body.success) return invalid();
  return relay(
    'appointments',
    'appointment.edit',
    `/v1/branches/${branch.data}/appointments/${appointment.data}`,
    '/appointments',
    'PATCH',
    body.data,
  );
}

export async function appointmentStatusAction(
  branchId: string,
  id: string,
  input: unknown,
): Promise<SchedulingResult<AppointmentView>> {
  const branch = uuidSchema.safeParse(branchId);
  const appointment = uuidSchema.safeParse(id);
  const body = appointmentStatusSchema.safeParse(input);
  if (!branch.success || !appointment.success || !body.success) return invalid();
  return relay(
    'appointments',
    'appointment.edit',
    `/v1/branches/${branch.data}/appointments/${appointment.data}/status`,
    '/appointments',
    'POST',
    body.data,
  );
}
