'use server';

import {
  clinicalConsentSchema,
  clinicalNoteSchema,
  recallRequestSchema,
  recallCompleteSchema,
  membershipRequestSchema,
  membershipFreezeSchema,
  quoteRequestSchema,
  quoteRevisionSchema,
  quotePublishSchema,
  milestoneRequestSchema,
  milestoneDecisionSchema,
  installmentPlanSchema,
  installmentReconcileSchema,
  recurringAvailabilitySchema,
  uuidSchema,
  idempotencyKeySchema,
  recurringAppointmentsSchema,
  type MembershipList,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';

export type IndustryOperation =
  | 'sell'
  | 'freeze'
  | 'consent'
  | 'note'
  | 'recall'
  | 'recallSchedule'
  | 'quote'
  | 'revise'
  | 'publish'
  | 'milestone'
  | 'complete'
  | 'plan'
  | 'reconcile'
  | 'availability'
  | 'appointments';

export async function customerMemberships(
  branchId: string,
  customerId: string,
): Promise<ActionResult<MembershipList>> {
  if (!uuidSchema.safeParse(branchId).success || !uuidSchema.safeParse(customerId).success)
    return invalid();
  try {
    return {
      ok: true,
      data: await apiFetch<MembershipList>(
        `/v1/branches/${branchId}/memberships?customerId=${customerId}&limit=50`,
      ),
    };
  } catch (error) {
    return failure(error);
  }
}

export async function industryAction(
  branchId: string,
  operation: IndustryOperation,
  entityId: string | null,
  subId: string | null,
  key: string,
  form: FormData,
): Promise<ActionResult<unknown>> {
  if (
    !uuidSchema.safeParse(branchId).success ||
    !idempotencyKeySchema.safeParse(key).success ||
    (entityId !== null && !uuidSchema.safeParse(entityId).success) ||
    (subId !== null && !uuidSchema.safeParse(subId).success)
  )
    return invalid();
  const text = (name: string) => form.get(name);
  const number = (name: string) => Number(text(name));
  const items = form.getAll('itemName').map((name, index) => ({
    name,
    quantity: Number(form.getAll('quantity')[index]),
    unitPriceVnd: Number(form.getAll('unitPriceVnd')[index]),
  }));
  const quote = { customerId: text('customerId'), title: text('title'), items };
  const base = `/v1/branches/${branchId}`;
  const quoteBase = `${base}/quotes/${entityId}`;
  const specs = {
    sell: {
      module: 'memberships',
      permission: 'membership.sell',
      method: 'POST',
      path: `${base}/memberships`,
      parsed: membershipRequestSchema.safeParse({
        customerId: text('customerId'),
        name: text('name'),
        kind: text('kind'),
        sessions: text('kind') === 'time' ? null : number('sessions'),
        startsOn: text('startsOn'),
        endsOn: text('endsOn'),
        priceVnd: number('priceVnd'),
      }),
    },
    freeze: {
      module: 'memberships',
      permission: 'membership.freeze',
      method: 'POST',
      path: `${base}/memberships/${entityId}/freezes`,
      parsed: membershipFreezeSchema.safeParse({
        version: number('version'),
        startsOn: text('startsOn'),
        endsOn: text('endsOn'),
        reason: text('reason'),
      }),
    },
    consent: {
      module: 'patient_records',
      permission: 'patient_record.consent',
      method: 'POST',
      path: `${base}/patients/${entityId}/consent`,
      parsed: clinicalConsentSchema.safeParse({
        version: number('version'),
        granted:
          text('granted') === 'true' ? true : text('granted') === 'false' ? false : text('granted'),
        method: text('method'),
        evidence: text('evidence'),
      }),
    },
    note: {
      module: 'patient_records',
      permission: 'patient_record.edit',
      method: 'POST',
      path: `${base}/patients/${entityId}/notes`,
      parsed: clinicalNoteSchema.safeParse({ text: text('text') }),
    },
    recall: {
      module: 'recall',
      permission: 'recall.manage',
      method: 'POST',
      path: `${base}/recalls`,
      parsed: recallRequestSchema.safeParse({
        customerId: text('customerId'),
        dueOn: text('dueOn'),
      }),
    },
    recallSchedule: {
      module: 'recall',
      permission: 'recall.manage',
      method: 'POST',
      path: `${base}/recalls/${entityId}/appointment`,
      parsed: recallCompleteSchema.safeParse({ appointmentId: text('appointmentId') }),
    },
    quote: {
      module: 'quotes',
      permission: 'quote.manage',
      method: 'POST',
      path: `${base}/quotes`,
      parsed: quoteRequestSchema.safeParse(quote),
    },
    revise: {
      module: 'quotes',
      permission: 'quote.manage',
      method: 'PATCH',
      path: quoteBase,
      parsed: quoteRevisionSchema.safeParse({ ...quote, version: number('version') }),
    },
    publish: {
      module: 'quotes',
      permission: 'quote.manage',
      method: 'POST',
      path: `${quoteBase}/link`,
      parsed: quotePublishSchema.safeParse({
        version: number('version'),
        validDays: number('validDays'),
      }),
    },
    milestone: {
      module: 'project_milestones',
      permission: 'project.manage',
      method: 'POST',
      path: `${quoteBase}/milestones`,
      parsed: milestoneRequestSchema.safeParse({ name: text('name'), dueOn: text('dueOn') }),
    },
    complete: {
      module: 'project_milestones',
      permission: 'project.manage',
      method: 'POST',
      path: `${quoteBase}/milestones/${subId}/complete`,
      parsed: milestoneDecisionSchema.safeParse({ version: number('version') }),
    },
    plan: {
      module: 'installment_billing',
      permission: 'installment.reconcile',
      method: 'POST',
      path: `${quoteBase}/installments`,
      parsed: installmentPlanSchema.safeParse({
        installments: form.getAll('itemName').map((name, index) => ({
          name,
          amountVnd: Number(form.getAll('amountVnd')[index]),
          dueOn: form.getAll('dueOn')[index],
        })),
      }),
    },
    reconcile: {
      module: 'installment_billing',
      permission: 'installment.reconcile',
      method: 'POST',
      path: `${quoteBase}/installments/${subId}/receipts`,
      parsed: installmentReconcileSchema.safeParse({
        bankTransactionId: text('bankTransactionId'),
        reason: text('reason'),
      }),
    },
    availability: {
      module: 'appointments',
      permission: 'resource.manage',
      method: 'PUT',
      path: `${base}/resources/${entityId}/recurring-availability`,
      parsed: recurringAvailabilitySchema.safeParse({
        version: number('version'),
        from: text('from'),
        to: text('to'),
        weekdays: form.getAll('weekdays').map(Number),
        startTime: text('startTime'),
        endTime: text('endTime'),
      }),
    },
    appointments: {
      module: 'appointments',
      permission: 'appointment.edit',
      method: 'POST',
      path: `${base}/appointments/recurring`,
      parsed: recurringAppointmentsSchema.safeParse({
        customerId: text('customerId'),
        resourceId: text('resourceId'),
        from: text('from'),
        to: text('to'),
        weekdays: form.getAll('weekdays').map(Number),
        startTime: text('startTime'),
        endTime: text('endTime'),
      }),
    },
  } as const;
  const spec = specs[operation];
  if (!spec) return invalid();
  if (!spec.parsed.success) return invalid(spec.parsed.error);
  if (!['sell', 'quote', 'recall', 'appointments'].includes(operation) && entityId === null)
    return invalid();
  if (['complete', 'reconcile'].includes(operation) && subId === null) return invalid();
  try {
    const config = await getAppConfig();
    if (
      !config.modules.some((m) => m.key === spec.module) ||
      !config.permissions.includes(spec.permission)
    )
      return { ok: false, code: 'forbidden' };
    const data = await apiFetch<unknown>(spec.path, {
      method: spec.method,
      body: spec.parsed.data,
      headers: { 'Idempotency-Key': key },
    });
    for (const path of [
      '/memberships',
      '/patient-records',
      '/recall',
      '/quotes',
      '/projects',
      '/installments',
      '/resources',
      '/trainer-shifts',
      '/appointments',
    ])
      revalidatePath(path);
    return { ok: true, data };
  } catch (error) {
    return failure(error);
  }
}
