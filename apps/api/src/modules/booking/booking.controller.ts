import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  bookingLinkRotateSchema,
  bookingLinkUpdateSchema,
  bookingTokenSchema,
  branchParamsSchema,
  publicBookingRequestSchema,
  publicSlotsQuerySchema,
  type BookingLinkRotate,
  type BookingLinkUpdate,
  type BookingLinkView,
  type PublicBookingAccepted,
  type PublicBookingRequest,
  type PublicBookingView,
  type PublicSlots,
  type PublicSlotsQuery,
} from '@fnb/contracts';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { Public, RequireModule, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { BookingService } from './booking.service.js';

@Controller('v1/public/booking/:token')
export class PublicBookingController {
  constructor(private readonly booking: BookingService) {}

  @Get()
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  info(
    @Param('token', { schema: bookingTokenSchema }) token: string,
    @Client() client: ClientMeta,
  ): Promise<PublicBookingView> {
    return this.booking.info(token, client.ip);
  }

  @Get('slots')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  slots(
    @Param('token', { schema: bookingTokenSchema }) token: string,
    @Query({ schema: publicSlotsQuerySchema }) query: PublicSlotsQuery,
    @Client() client: ClientMeta,
  ): Promise<PublicSlots> {
    return this.booking.slots(token, query, client.ip);
  }

  @Post('appointments')
  @Public()
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  book(
    @Param('token', { schema: bookingTokenSchema }) token: string,
    @Body({ schema: publicBookingRequestSchema }) body: PublicBookingRequest,
    @Client() client: ClientMeta,
  ): Promise<PublicBookingAccepted> {
    return this.booking.book(token, body, client.ip);
  }
}

@Controller('v1/branches/:branchId/booking-link')
@RequireModule('online_booking')
@RequirePermissions('booking.manage')
export class BookingLinkController {
  constructor(private readonly booking: BookingService) {}

  @Get()
  get(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ): Promise<BookingLinkView> {
    return this.booking.getLink(principal, params.branchId);
  }

  /** Issues the link, or replaces it: the old address stops working at once. */
  @Post('rotate')
  @HttpCode(200)
  rotate(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: bookingLinkRotateSchema }) body: BookingLinkRotate,
  ): Promise<BookingLinkView> {
    return this.booking.rotateLink(principal, params.branchId, body);
  }

  @Patch()
  update(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: bookingLinkUpdateSchema }) body: BookingLinkUpdate,
  ): Promise<BookingLinkView> {
    return this.booking.updateLink(principal, params.branchId, body);
  }
}
