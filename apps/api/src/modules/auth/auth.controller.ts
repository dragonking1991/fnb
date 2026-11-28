import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  changePasswordRequestSchema,
  loginRequestSchema,
  refreshRequestSchema,
  type AuthTokens,
  type ChangePasswordRequest,
  type LoginRequest,
  type MeResponse,
  type RefreshRequest,
} from '@fnb/contracts';
import { Authenticated, Public } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { AuthService, type ClientMeta } from './auth.service.js';

@Controller('v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
