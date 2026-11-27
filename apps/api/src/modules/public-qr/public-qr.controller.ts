import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  publicOrderRequestSchema,
  qrTokenSchema,
  type PublicMenuView,
  type PublicOrderAccepted,
  type PublicOrderRequest,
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
}
