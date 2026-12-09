import { Body, Controller, Get, Headers, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  appointmentListQuerySchema,
  appointmentMoveSchema,
  appointmentParamsSchema,
  appointmentRequestSchema,
  appointmentStatusSchema,
  availabilityRequestSchema,
  branchParamsSchema,
  resourceParamsSchema,
  resourceRequestSchema,
  resourceUpdateSchema,
  recurringAvailabilitySchema,
  recurringAppointmentsSchema,
  idempotencyKeySchema,
  type RecurringAppointments,
  type RecurringAvailability,
  type AppointmentListQuery,
  type AppointmentMove,
  type AppointmentRequest,
  type AppointmentStatusRequest,
  type AvailabilityRequest,
  type ResourceRequest,
  type ResourceUpdate,
} from '@fnb/contracts';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import { ApiError } from '../../common/http/api-error.js';
import { AppointmentsService } from './appointments.service.js';

@Controller('v1/branches/:branchId')
@RequireModule('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get('resources')
  @RequirePermissions('resource.view')
  resources(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ) {
    return this.appointments.resources(principal, params.branchId);
  }

  @Post('resources')
  @RequirePermissions('resource.manage')
  createResource(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: resourceRequestSchema }) body: ResourceRequest,
  ) {
    return this.appointments.createResource(principal, params.branchId, body);
  }

  @Patch('resources/:resourceId')
  @RequirePermissions('resource.manage')
  updateResource(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: resourceParamsSchema }) params: { branchId: string; resourceId: string },
    @Body({ schema: resourceUpdateSchema }) body: ResourceUpdate,
  ) {
    return this.appointments.updateResource(principal, params.branchId, params.resourceId, body);
  }

  @Get('resources/:resourceId/availability')
  @RequirePermissions('resource.view')
  availability(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: resourceParamsSchema }) params: { branchId: string; resourceId: string },
  ) {
    return this.appointments.availability(principal, params.branchId, params.resourceId);
  }

  @Put('resources/:resourceId/availability')
  @RequirePermissions('resource.manage')
  setAvailability(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: resourceParamsSchema }) params: { branchId: string; resourceId: string },
    @Body({ schema: availabilityRequestSchema }) body: AvailabilityRequest,
  ) {
    return this.appointments.setAvailability(principal, params.branchId, params.resourceId, body);
  }

  @Get('appointments')
  @RequirePermissions('appointment.view')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: appointmentListQuerySchema }) query: AppointmentListQuery,
  ) {
    return this.appointments.list(principal, params.branchId, query);
  }

  @Put('resources/:resourceId/recurring-availability')
  @RequirePermissions('resource.manage')
  recurring(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: resourceParamsSchema }) params: { branchId: string; resourceId: string },
    @Body({ schema: recurringAvailabilitySchema }) body: RecurringAvailability,
  ) {
    return this.appointments.setRecurringAvailability(
      principal,
      params.branchId,
      params.resourceId,
      body,
    );
  }
  @Post('appointments/recurring')
  @RequirePermissions('appointment.edit')
  recurringBookings(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: recurringAppointmentsSchema }) body: RecurringAppointments,
    @Headers('idempotency-key') header: string | undefined,
  ) {
    const key = idempotencyKeySchema.safeParse(header);
    if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
    return this.appointments.createRecurring(principal, params.branchId, body, key.data);
  }

  @Post('appointments')
  @RequirePermissions('appointment.edit')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: appointmentRequestSchema }) body: AppointmentRequest,
  ) {
    return this.appointments.create(principal, params.branchId, body);
  }

  @Patch('appointments/:appointmentId')
  @RequirePermissions('appointment.edit')
  move(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: appointmentParamsSchema }) params: { branchId: string; appointmentId: string },
    @Body({ schema: appointmentMoveSchema }) body: AppointmentMove,
  ) {
    return this.appointments.move(principal, params.branchId, params.appointmentId, body);
  }

  @Post('appointments/:appointmentId/status')
  @RequirePermissions('appointment.edit')
  status(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: appointmentParamsSchema }) params: { branchId: string; appointmentId: string },
    @Body({ schema: appointmentStatusSchema }) body: AppointmentStatusRequest,
  ) {
    return this.appointments.status(principal, params.branchId, params.appointmentId, body);
  }
}
