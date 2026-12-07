import { Body, Controller, Get, Headers, HttpCode, Inject, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { timingSafeEqual } from 'node:crypto';
import {
  changePasswordRequestSchema,
  loginRequestSchema,
  refreshRequestSchema,
  webLoginRequestSchema,
  type AuthTokens,
  type ChangePasswordRequest,
  type LoginRequest,
  type MeResponse,
  type RefreshRequest,
  type WebLoginRequest,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { Authenticated, Public } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { AuthService, type ClientMeta } from './auth.service.js';

@Controller('v1/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  login(
    @Body({ schema: loginRequestSchema }) body: LoginRequest,
    @Client() client: ClientMeta,
  ): Promise<AuthTokens> {
    return this.auth.login(body, client);
  }

  @Post('web-login')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  webLogin(
    @Headers('x-fnb-web-login') proof: string | undefined,
    @Body({ schema: webLoginRequestSchema }) body: WebLoginRequest,
    @Client() client: ClientMeta,
  ): Promise<AuthTokens> {
    const supplied = Buffer.from(proof ?? '');
    const expected = Buffer.from(this.config.WEB_BFF_LOGIN_SECRET);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
      throw ApiError.unauthenticated('invalid_credentials');
    return this.auth.login(body, client);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  refresh(
    @Body({ schema: refreshRequestSchema }) body: RefreshRequest,
    @Client() client: ClientMeta,
  ): Promise<AuthTokens> {
    return this.auth.refresh(body.refreshToken, client);
  }

  @Post('logout')
  @Authenticated()
  @HttpCode(204)
  async logout(
    @CurrentPrincipal() principal: Principal,
    @Client() client: ClientMeta,
  ): Promise<void> {
    await this.auth.logout(principal, client);
  }

  @Post('password')
  @Authenticated()
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  changePassword(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: changePasswordRequestSchema }) body: ChangePasswordRequest,
    @Client() client: ClientMeta,
  ): Promise<void> {
    return this.auth.changePassword(principal, body, client);
  }

  @Get('me')
  @Authenticated()
  me(@CurrentPrincipal() principal: Principal): MeResponse {
    return this.auth.me(principal);
  }
}
