import { Controller, Headers, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Inject } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { ApiError } from '../../common/http/api-error.js';
import { Public } from '../../common/security/access.js';
import { parseCassoV2, parseSepay } from './providers.js';
import { SettlementService } from './settlement.service.js';
import {
  verifyCassoV2,
  verifySepayApiKey,
  verifySepayHmac,
  type VerifyResult,
} from './webhook-auth.js';

const paramsSchema = z.strictObject({ provider: z.enum(['sepay', 'casso']), endpointId: z.uuid() });

/** Casso may retry for ~24 h with the original signature; replays are idempotent anyway. */
const CASSO_TOLERANCE_MS = 25 * 3_600_000;

/**
 * Bank-transfer notifications. Unauthenticated by design (providers call it),
 * so it trusts nothing: per-endpoint secret, signature over the raw body,
 * timestamp window, optional source-IP allowlist, idempotent ingestion.
 * Responds {"success": true} (SePay/Casso strict mode) once safely recorded.
 */
@Controller('v1/webhooks')
export class WebhooksController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly settlement: SettlementService,
  ) {}

  @Post(':provider/:endpointId')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  async receive(
    @Param({ schema: paramsSchema }) params: z.infer<typeof paramsSchema>,
    @Req() request: RawBodyRequest<FastifyRequest>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ): Promise<{ success: true }> {
    if (
      this.config.WEBHOOK_IP_ALLOWLIST.length > 0 &&
      !this.config.WEBHOOK_IP_ALLOWLIST.includes(request.ip)
    ) {
      throw ApiError.unauthenticated();
    }
    const raw = request.rawBody;
    if (!raw || raw.length === 0) throw new ApiError(400, 'validation_failed');

    const endpoint = await this.settlement.resolveEndpoint(params.endpointId, params.provider);
    if (!endpoint) throw ApiError.unauthenticated();

    let body: unknown;
    try {
      body = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new ApiError(400, 'validation_failed');
    }

    const verdict: VerifyResult =
      endpoint.authScheme === 'sepay_hmac'
        ? verifySepayHmac(
            raw,
            headers,
            endpoint.secret,
            Math.floor(Date.now() / 1000),
            this.config.SEPAY_SIGNATURE_TOLERANCE_SECONDS,
          )
        : endpoint.authScheme === 'sepay_apikey'
          ? verifySepayApiKey(headers, endpoint.secret)
          : verifyCassoV2(body, headers, endpoint.secret, Date.now(), CASSO_TOLERANCE_MS);
    if (!verdict.ok) throw ApiError.unauthenticated();

    const parsed = endpoint.provider === 'sepay' ? parseSepay(body) : parseCassoV2(body);
    if (!parsed.ok) throw new ApiError(400, 'validation_failed');
    for (const txn of parsed.transactions) await this.settlement.ingest(endpoint, txn, request.id);
    return { success: true };
  }
}
