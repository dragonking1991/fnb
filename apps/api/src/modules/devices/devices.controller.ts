import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  createDeviceEnrollmentRequestSchema,
  deviceEnrollmentRequestSchema,
  deviceIdParamsSchema,
  type CreateDeviceEnrollmentRequest,
  type DeviceEnrollmentCreated,
  type DeviceEnrollmentRequest,
  type DeviceEnrollmentResult,
  type DeviceView,
} from '@fnb/contracts';
import { Public, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { DevicesService } from './devices.service.js';

@Controller('v1/devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  @RequirePermissions('device.manage')
  list(@CurrentPrincipal() principal: Principal): Promise<DeviceView[]> {
    return this.devices.list(principal);
  }

  @Post('enrollments')
  @RequirePermissions('device.manage')
  createEnrollment(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createDeviceEnrollmentRequestSchema })
    body: CreateDeviceEnrollmentRequest,
    @Client() client: ClientMeta,
  ): Promise<DeviceEnrollmentCreated> {
    return this.devices.createEnrollment(principal, body, client);
  }

  @Post('enroll')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  enroll(
    @Body({ schema: deviceEnrollmentRequestSchema }) body: DeviceEnrollmentRequest,
    @Client() client: ClientMeta,
  ): Promise<DeviceEnrollmentResult> {
    return this.devices.enroll(body, client);
  }

  @Delete(':id')
  @RequirePermissions('device.manage')
  @HttpCode(204)
  revoke(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: deviceIdParamsSchema }) params: { id: string },
    @Client() client: ClientMeta,
  ): Promise<void> {
    return this.devices.revoke(principal, params.id, client);
  }
}
