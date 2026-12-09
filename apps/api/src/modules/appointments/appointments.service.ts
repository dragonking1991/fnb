import { Injectable } from '@nestjs/common';
import {
  type AppointmentList,
  type AppointmentListQuery,
  type AppointmentMove,
  type AppointmentRequest,
  type AppointmentStatusRequest,
  type AppointmentView,
  type AvailabilityRequest,
  type ResourceAvailability,
  type ResourceList,
  type ResourceRequest,
  type ResourceUpdate,
  type ResourceView,
  type RecurringAvailability,
  type RecurringAppointments,
} from '@fnb/contracts';
import type { Selectable } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import type { AppointmentsTable, ResourcesTable } from '../../infra/database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { expandRecurringAvailability } from './recurring-availability.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';

const resourceView = (row: Selectable<ResourcesTable>): ResourceView => ({
  id: row.id,
  branchId: row.branch_id,
  name: row.name,
  kind: row.kind,
  isActive: row.is_active,
  version: row.version,
});
const appointmentView = (row: Selectable<AppointmentsTable>): AppointmentView => ({
  id: row.id,
  branchId: row.branch_id,
  customerId: row.customer_id,
  resourceId: row.resource_id,
  startsAt: row.starts_at.toISOString(),
  endsAt: row.ends_at.toISOString(),
  status: row.status,
  source: row.source,
  treatmentPackageId: row.treatment_package_id,
  membershipId: row.membership_id,
  version: row.version,
});

function rethrowConflict(error: unknown): never {
  const code = (error as { code?: string }).code;
  if (code === 'FN409')
    throw ApiError.conflict(
      'conflict',
      error instanceof Error && error.message.includes('membership')
        ? 'membership_unavailable'
        : 'treatment_package_unavailable',
    );
  if (code === '23P01') throw ApiError.conflict('conflict', 'appointment_overlap');
  if (code === '23505') throw ApiError.conflict('conflict', 'resource_name_taken');
  throw error;
}

async function timezone(trx: Tx, branchId: string): Promise<string> {
  const row = await trx
    .selectFrom('branches')
    .select('timezone')
    .where('id', '=', branchId)
    .where('is_active', '=', true)
    .executeTakeFirst();
  if (!row) throw ApiError.notFound();
  return row.timezone;
}

async function lockResource(trx: Tx, branchId: string, resourceId: string) {
  const row = await trx
    .selectFrom('resources')
    .selectAll()
    .where('branch_id', '=', branchId)
    .where('id', '=', resourceId)
    .forUpdate()
    .executeTakeFirst();
  if (!row) throw ApiError.notFound();
  return row;
}

function assertVersion(actual: number, expected: number): void {
  if (actual !== expected) throw ApiError.conflict('conflict', 'stale_version');
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  resources(principal: Principal, branchId: string): Promise<ResourceList> {
    return this.db.withTenant(contextOf(principal, branchId), async (trx) => ({
      resources: (
        await trx
          .selectFrom('resources')
          .selectAll()
          .where('branch_id', '=', branchId)
          .orderBy('name')
          .execute()
      ).map(resourceView),
      timezone: await timezone(trx, branchId),
    }));
  }

  async setRecurringAvailability(
    principal: Principal,
    branchId: string,
    resourceId: string,
    input: RecurringAvailability,
  ): Promise<ResourceAvailability> {
    const zone = await this.db.withTenant(contextOf(principal, branchId), (trx) =>
      timezone(trx, branchId),
    );
    let windows;
    try {
      windows = expandRecurringAvailability(input, zone);
    } catch (error) {
      if (error instanceof Error && error.message === 'ambiguous_or_missing_local_time')
        throw ApiError.conflict('conflict', 'ambiguous_or_missing_local_time');
      throw error;
    }
    return this.setAvailability(principal, branchId, resourceId, {
      version: input.version,
      windows,
    });
  }

  createResource(
    principal: Principal,
    branchId: string,
    input: ResourceRequest,
  ): Promise<ResourceView> {
    return this.db
      .withTenant(contextOf(principal, branchId), async (trx) => {
        await timezone(trx, branchId);
        const row = await trx
          .insertInto('resources')
          .values({
            tenant_id: principal.tenantId,
            branch_id: branchId,
            name: input.name,
            kind: input.kind,
            is_active: input.isActive,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        await this.record(trx, principal, branchId, 'resource.created', 'resource', row.id);
        return resourceView(row);
      })
      .catch(rethrowConflict);
  }

  updateResource(
    principal: Principal,
    branchId: string,
    resourceId: string,
    input: ResourceUpdate,
  ): Promise<ResourceView> {
    return this.db
      .withTenant(contextOf(principal, branchId), async (trx) => {
        const before = await lockResource(trx, branchId, resourceId);
        assertVersion(before.version, input.version);
        if (!input.isActive) {
          const active = await trx
            .selectFrom('appointments')
            .select('id')
            .where('resource_id', '=', resourceId)
            .where('status', 'in', ['booked', 'checked_in'])
            .executeTakeFirst();
          if (active) throw ApiError.conflict('conflict', 'resource_has_appointments');
        }
        const row = await trx
          .updateTable('resources')
          .set({
            name: input.name,
            kind: input.kind,
            is_active: input.isActive,
            version: before.version + 1,
          })
          .where('id', '=', resourceId)
          .where('branch_id', '=', branchId)
          .returningAll()
          .executeTakeFirstOrThrow();
        await this.record(trx, principal, branchId, 'resource.updated', 'resource', resourceId);
        return resourceView(row);
      })
      .catch(rethrowConflict);
  }

  availability(
    principal: Principal,
    branchId: string,
    resourceId: string,
  ): Promise<ResourceAvailability> {
    return this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      // Same lock as schedule replacement: resource version and windows form one snapshot.
      const resource = await lockResource(trx, branchId, resourceId);
      return this.loadAvailability(trx, branchId, resource);
    });
  }

  setAvailability(
    principal: Principal,
    branchId: string,
    resourceId: string,
    input: AvailabilityRequest,
  ): Promise<ResourceAvailability> {
    return this.db
      .withTenant(contextOf(principal, branchId), async (trx) => {
        const before = await lockResource(trx, branchId, resourceId);
        assertVersion(before.version, input.version);
        const active = await trx
          .selectFrom('appointments')
          .select(['starts_at', 'ends_at'])
          .where('resource_id', '=', resourceId)
          .where('status', 'in', ['booked', 'checked_in'])
          .execute();
        if (
          active.some(
            (appointment) =>
              !input.windows.some(
                (window) =>
                  Date.parse(window.startsAt) <= appointment.starts_at.getTime() &&
                  Date.parse(window.endsAt) >= appointment.ends_at.getTime(),
              ),
          )
        )
          throw ApiError.conflict('conflict', 'availability_has_appointments');
        await trx
          .deleteFrom('resource_availability')
          .where('resource_id', '=', resourceId)
          .where('branch_id', '=', branchId)
          .execute();
        if (input.windows.length > 0)
          await trx
            .insertInto('resource_availability')
            .values(
              input.windows.map((window) => ({
                tenant_id: principal.tenantId,
                branch_id: branchId,
                resource_id: resourceId,
                starts_at: window.startsAt,
                ends_at: window.endsAt,
              })),
            )
            .execute();
        const resource = await trx
          .updateTable('resources')
          .set({ version: before.version + 1 })
          .where('id', '=', resourceId)
          .where('branch_id', '=', branchId)
          .returningAll()
          .executeTakeFirstOrThrow();
        await this.record(
          trx,
          principal,
          branchId,
          'resource.availability_changed',
          'resource',
          resourceId,
        );
        return this.loadAvailability(trx, branchId, resource);
      })
      .catch(rethrowConflict);
  }

  list(
    principal: Principal,
    branchId: string,
    query: AppointmentListQuery,
  ): Promise<AppointmentList> {
    return this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      let select = trx
        .selectFrom('appointments')
        .selectAll()
        .where('branch_id', '=', branchId)
        .where('starts_at', '<', new Date(query.endsAt))
        .where('ends_at', '>', new Date(query.startsAt))
        .orderBy('id')
        .limit(query.limit + 1);
      if (query.resourceId) select = select.where('resource_id', '=', query.resourceId);
      if (query.after) select = select.where('id', '>', query.after);
      const rows = await select.execute();
      const page = rows.slice(0, query.limit);
      return {
        appointments: page.map(appointmentView),
        timezone: await timezone(trx, branchId),
        nextCursor: rows.length > query.limit ? page.at(-1)!.id : null,
      };
    });
  }

  create(
    principal: Principal,
    branchId: string,
    input: AppointmentRequest,
  ): Promise<AppointmentView> {
    return this.change(principal, branchId, (trx) =>
      this.createBooking(trx, principal, branchId, input),
    );
  }

  async createRecurring(
    principal: Principal,
    branchId: string,
    input: RecurringAppointments,
    key: string,
  ) {
    const result = await this.db
      .withTenant(contextOf(principal, branchId), async (trx) => {
        const scope = `appointments:${requestHash([branchId, principal.userId]).toString('hex')}`;
        const claim = await claimIdempotencyKey<{ appointments: AppointmentView[] }>(
          trx,
          principal.tenantId,
          scope,
          key,
          requestHash(input),
        );
        if (claim.replay) return claim.response;
        const resource = await lockResource(trx, branchId, input.resourceId);
        if (input.version !== undefined) assertVersion(resource.version, input.version);
        let windows;
        try {
          windows = expandRecurringAvailability(input, await timezone(trx, branchId));
        } catch (error) {
          if (error instanceof Error && error.message === 'ambiguous_or_missing_local_time')
            throw ApiError.conflict('conflict', 'ambiguous_or_missing_local_time');
          throw error;
        }
        if (windows.length === 0 || windows.length > 52)
          throw ApiError.validation([
            { path: 'weekdays', message: 'series_requires_1_to_52_occurrences' },
          ]);
        const appointments: AppointmentView[] = [];
        for (const window of windows)
          appointments.push(
            await this.createBooking(trx, principal, branchId, {
              ...window,
              customerId: input.customerId,
              resourceId: input.resourceId,
            }),
          );
        const response = { appointments };
        await storeIdempotentResponse(trx, scope, key, response);
        return response;
      })
      .catch(rethrowConflict);
    for (const appointment of result.appointments)
      this.realtime.emit(
        rooms.branchAppointments(principal.tenantId, branchId),
        'appointment.changed',
        { branchId, appointmentId: appointment.id, version: appointment.version },
      );
    return result;
  }
  private async createBooking(
    trx: Tx,
    principal: Principal,
    branchId: string,
    input: AppointmentRequest,
  ) {
    const resource = await lockResource(trx, branchId, input.resourceId);
    await this.validateBooking(trx, resource, input);
    const row = await trx
      .insertInto('appointments')
      .values({
        tenant_id: principal.tenantId,
        branch_id: branchId,
        customer_id: input.customerId,
        resource_id: input.resourceId,
        starts_at: input.startsAt,
        ends_at: input.endsAt,
        created_by: principal.userId,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    await this.record(trx, principal, branchId, 'appointment.created', 'appointment', row.id);
    return appointmentView(row);
  }

  move(
    principal: Principal,
    branchId: string,
    appointmentId: string,
    input: AppointmentMove,
  ): Promise<AppointmentView> {
    return this.change(principal, branchId, async (trx) => {
      const before = await this.lockAppointment(trx, branchId, appointmentId, input.version);
      if (before.status !== 'booked') throw ApiError.conflict('conflict', 'appointment_not_booked');
      // Global ordering avoids deadlocks when two bookings exchange resources.
      for (const id of [...new Set([before.resource_id, input.resourceId])].sort())
        await lockResource(trx, branchId, id);
      const resource = await lockResource(trx, branchId, input.resourceId);
      await this.validateBooking(trx, resource, input, appointmentId);
      const row = await trx
        .updateTable('appointments')
        .set({
          customer_id: input.customerId,
          resource_id: input.resourceId,
          starts_at: input.startsAt,
          ends_at: input.endsAt,
          version: before.version + 1,
        })
        .where('id', '=', appointmentId)
        .where('branch_id', '=', branchId)
        .returningAll()
        .executeTakeFirstOrThrow();
      await this.record(trx, principal, branchId, 'appointment.rescheduled', 'appointment', row.id);
      return appointmentView(row);
    });
  }

  status(
    principal: Principal,
    branchId: string,
    appointmentId: string,
    input: AppointmentStatusRequest,
  ): Promise<AppointmentView> {
    if (input.treatmentPackageId) {
      if (!principal.enabledModules.has('treatment_packages'))
        throw ApiError.forbidden('module_disabled');
      if (!principal.permissions.has('treatment_package.view')) throw ApiError.forbidden();
    }
    if (
      input.membershipId &&
      (!principal.enabledModules.has('memberships') ||
        !principal.permissions.has('membership.view'))
    )
      throw ApiError.forbidden();
    return this.change(principal, branchId, async (trx) => {
      const before = await this.lockAppointment(trx, branchId, appointmentId, input.version);
      const allowed =
        before.status === 'booked'
          ? ['checked_in', 'cancelled', 'no_show']
          : before.status === 'checked_in'
            ? ['completed', 'cancelled']
            : [];
      if (!allowed.includes(input.status))
        throw ApiError.conflict('conflict', 'invalid_appointment_transition');
      if (input.status === 'no_show' && before.starts_at.getTime() > Date.now())
        throw ApiError.conflict('conflict', 'appointment_not_started');
      const row = await trx
        .updateTable('appointments')
        .set({
          status: input.status,
          ...(input.treatmentPackageId ? { treatment_package_id: input.treatmentPackageId } : {}),
          ...(input.membershipId ? { membership_id: input.membershipId } : {}),
          version: before.version + 1,
        })
        .where('id', '=', appointmentId)
        .where('branch_id', '=', branchId)
        .returningAll()
        .executeTakeFirstOrThrow();
      await this.record(
        trx,
        principal,
        branchId,
        'appointment.status_changed',
        'appointment',
        row.id,
      );
      return appointmentView(row);
    });
  }

  private async validateBooking(
    trx: Tx,
    resource: Selectable<ResourcesTable>,
    input: AppointmentRequest,
    exceptId?: string,
  ): Promise<void> {
    if (!resource.is_active) throw ApiError.conflict('conflict', 'resource_inactive');
    const customer = await trx
      .selectFrom('customers')
      .select('id')
      .where('id', '=', input.customerId)
      .executeTakeFirst();
    if (!customer) throw ApiError.notFound();
    const window = await trx
      .selectFrom('resource_availability')
      .select('id')
      .where('resource_id', '=', resource.id)
      .where('branch_id', '=', resource.branch_id)
      .where('starts_at', '<=', new Date(input.startsAt))
      .where('ends_at', '>=', new Date(input.endsAt))
      .executeTakeFirst();
    if (!window) throw ApiError.conflict('conflict', 'outside_resource_availability');
    let overlapping = trx
      .selectFrom('appointments')
      .select('id')
      .where('resource_id', '=', resource.id)
      .where('branch_id', '=', resource.branch_id)
      .where('status', 'in', ['booked', 'checked_in', 'completed'])
      .where('starts_at', '<', new Date(input.endsAt))
      .where('ends_at', '>', new Date(input.startsAt));
    if (exceptId) overlapping = overlapping.where('id', '!=', exceptId);
    if (await overlapping.executeTakeFirst())
      throw ApiError.conflict('conflict', 'appointment_overlap');
  }

  private async lockAppointment(trx: Tx, branchId: string, id: string, version: number) {
    const row = await trx
      .selectFrom('appointments')
      .selectAll()
      .where('id', '=', id)
      .where('branch_id', '=', branchId)
      .forUpdate()
      .executeTakeFirst();
    if (!row) throw ApiError.notFound();
    assertVersion(row.version, version);
    return row;
  }

  private async loadAvailability(
    trx: Tx,
    branchId: string,
    resource: Selectable<ResourcesTable>,
  ): Promise<ResourceAvailability> {
    const windows = await trx
      .selectFrom('resource_availability')
      .select(['starts_at', 'ends_at'])
      .where('resource_id', '=', resource.id)
      .where('branch_id', '=', branchId)
      .orderBy('starts_at')
      .execute();
    return {
      resource: resourceView(resource),
      timezone: await timezone(trx, branchId),
      windows: windows.map((window) => ({
        startsAt: window.starts_at.toISOString(),
        endsAt: window.ends_at.toISOString(),
      })),
    };
  }

  private async record(
    trx: Tx,
    principal: Principal,
    branchId: string,
    action: string,
    entityType: string,
    entityId: string,
  ) {
    await this.audit.record(trx, principal.tenantId, {
      action,
      actorType: 'user',
      actorId: principal.userId,
      branchId,
      entityType,
      entityId,
    });
  }

  private async change(
    principal: Principal,
    branchId: string,
    work: (trx: Tx) => Promise<AppointmentView>,
  ): Promise<AppointmentView> {
    const result = await this.db
      .withTenant(contextOf(principal, branchId), work)
      .catch(rethrowConflict);
    this.realtime.emit(
      rooms.branchAppointments(principal.tenantId, branchId),
      'appointment.changed',
      {
        branchId,
        appointmentId: result.id,
        version: result.version,
      },
    );
    return result;
  }
}
