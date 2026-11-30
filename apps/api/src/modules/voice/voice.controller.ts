import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ORDER_LIMITS,
  branchParamsSchema,
  voiceDraftRequestSchema,
  type VoiceDraftRequest,
  type VoiceDraftView,
} from '@fnb/contracts';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { readMenu } from '../catalog/catalog.queries.js';
import { parseVoiceOrder } from './voice-parser.js';

/**
 * Staff voice ordering: the phone recognises speech, this turns the text into
 * a draft for review. No side effects and the transcript is neither stored nor
 * logged; the reviewed draft goes through `POST .../orders` like any order.
 */
@Controller('v1/branches/:branchId/voice-drafts')
export class VoiceController {
  constructor(private readonly db: Database) {}

  @Post()
  @HttpCode(200)
  @RequirePermissions('order.create')
  @RequireModule('voice_ordering')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  draft(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: voiceDraftRequestSchema }) body: VoiceDraftRequest,
  ): Promise<VoiceDraftView> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) =>
      parseVoiceOrder(body.transcript, await readMenu(trx, { onlyAvailable: false }), {
        maxQuantity: ORDER_LIMITS.quantityMax,
        maxLines: ORDER_LIMITS.itemsMax,
      }),
    );
  }
}
