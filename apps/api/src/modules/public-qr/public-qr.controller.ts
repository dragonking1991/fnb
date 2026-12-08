import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  publicLiveRequestSchema,
  publicOrderRequestSchema,
  publicQrServiceRequestSchema,
  qrTokenSchema,
  voiceDraftRequestSchema,
  type PublicMenuView,
  type PublicOrderAccepted,
  type PublicLiveRequest,
  type PublicOrderRequest,
  type PublicQrServiceRequest,
  type PublicQrServiceRequestAccepted,
  type PublicTableLive,
  type VoiceDraftRequest,
  type VoiceDraftView,
} from '@fnb/contracts';
import { Client } from '../../common/http/request.decorators.js';
import { Public } from '../../common/security/access.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { PublicQrService } from './public-qr.service.js';

@Controller('v1/public/qr/:token')
export class PublicQrController {
  constructor(private readonly qr: PublicQrService) {}

  @Get('menu')
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  menu(
    @Param('token', { schema: qrTokenSchema }) token: string,
    @Client() client: ClientMeta,
  ): Promise<PublicMenuView> {
    return this.qr.menu(token, client.ip);
  }

  @Post('orders')
  @Public()
  @HttpCode(202)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  order(
    @Param('token', { schema: qrTokenSchema }) token: string,
    @Body({ schema: publicOrderRequestSchema }) body: PublicOrderRequest,
    @Client() client: ClientMeta,
  ): Promise<PublicOrderAccepted> {
    return this.qr.placeOrder(token, body, client.ip, client.requestId);
  }

  @Post('service-requests')
  @Public()
  @HttpCode(202)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  serviceRequest(
    @Param('token', { schema: qrTokenSchema }) token: string,
    @Body({ schema: publicQrServiceRequestSchema }) body: PublicQrServiceRequest,
    @Client() client: ClientMeta,
  ): Promise<PublicQrServiceRequestAccepted> {
    return this.qr.requestService(token, body, client.ip);
  }

  /** Polled by the table page; POST keeps the order tickets out of URLs and access logs. */
  @Post('live')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  live(
    @Param('token', { schema: qrTokenSchema }) token: string,
    @Body({ schema: publicLiveRequestSchema }) body: PublicLiveRequest,
    @Client() client: ClientMeta,
  ): Promise<PublicTableLive> {
    return this.qr.live(token, body.tickets, client.ip);
  }

  @Post('voice-drafts')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  voiceDraft(
    @Param('token', { schema: qrTokenSchema }) token: string,
    @Body({ schema: voiceDraftRequestSchema }) body: VoiceDraftRequest,
    @Client() client: ClientMeta,
  ): Promise<VoiceDraftView> {
    return this.qr.voiceDraft(token, body.transcript, client.ip);
  }
}
