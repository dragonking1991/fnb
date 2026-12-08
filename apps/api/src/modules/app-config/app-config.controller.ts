import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  appConfigQuerySchema,
  changeIndustryRequestSchema,
  previewIndustryRequestSchema,
  listTextsQuerySchema,
  moduleKeySchema,
  updateModuleRequestSchema,
  updateTextsRequestSchema,
  type AppConfig,
  type ChangeIndustryRequest,
  type IndustryChangePreview,
  type IndustrySettingsView,
  type PreviewIndustryRequest,
  type ModuleAdminView,
  type ModuleKey,
  type Surface,
  type TextEntryView,
  type UpdateModuleRequest,
  type UpdateTextsRequest,
} from '@fnb/contracts';
import { z } from 'zod';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { Authenticated, RequirePermissions } from '../../common/security/access.js';
import type { Principal } from '../../common/security/principal.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { TenantConfigService } from './tenant-config.service.js';

@Controller('v1')
export class AppConfigController {
  constructor(private readonly config: TenantConfigService) {}

  @Get('settings/industries')
  @RequirePermissions('settings.manage')
  listIndustries(@CurrentPrincipal() principal: Principal): Promise<IndustrySettingsView> {
    return this.config.listIndustries(principal);
  }

  @Post('settings/industry/preview')
  @RequirePermissions('settings.manage')
  previewIndustry(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: previewIndustryRequestSchema }) body: PreviewIndustryRequest,
  ): Promise<IndustryChangePreview> {
    return this.config.previewIndustry(principal, body.industryKey);
  }

  @Put('settings/industry')
  @RequirePermissions('settings.manage')
  changeIndustry(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: changeIndustryRequestSchema }) body: ChangeIndustryRequest,
    @Client() client: ClientMeta,
  ): Promise<IndustryChangePreview> {
    return this.config.changeIndustry(principal, body, client);
  }

  /** Navigation, permissions, enabled modules and text overrides for one surface. */
  @Get('app-config')
  @Authenticated()
  appConfig(
    @CurrentPrincipal() principal: Principal,
    @Query({ schema: appConfigQuerySchema }) query: { surface: Surface },
  ): Promise<AppConfig> {
    return this.config.appConfig(principal, query.surface);
  }

  @Get('settings/modules')
  @RequirePermissions('module.configure')
  listModules(@CurrentPrincipal() principal: Principal): Promise<ModuleAdminView[]> {
    return this.config.listModules(principal);
  }

  @Patch('settings/modules/:key')
  @RequirePermissions('module.configure')
  updateModule(
    @CurrentPrincipal() principal: Principal,
    @Param('key', { schema: moduleKeySchema }) key: ModuleKey,
    @Body({ schema: updateModuleRequestSchema }) body: UpdateModuleRequest,
    @Client() client: ClientMeta,
  ): Promise<ModuleAdminView[]> {
    return this.config.updateModule(principal, key, body, client);
  }

  @Get('settings/texts')
  @RequirePermissions('text.customize')
  listTexts(
    @CurrentPrincipal() principal: Principal,
    @Query({ schema: listTextsQuerySchema }) query: z.infer<typeof listTextsQuerySchema>,
  ): Promise<TextEntryView[]> {
    return this.config.listTexts(principal, query.locale, query.q);
  }

  @Put('settings/texts')
  @RequirePermissions('text.customize')
  updateTexts(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: updateTextsRequestSchema }) body: UpdateTextsRequest,
    @Client() client: ClientMeta,
  ): Promise<{ updated: number }> {
    return this.config.updateTexts(principal, body, client);
  }
}
