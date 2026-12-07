import { Injectable } from '@nestjs/common';
import {
  MODULE_CATALOG,
  buildNavigation,
  checkModuleToggle,
  getModule,
  isEntitled,
  parseModuleSettings,
  type AppConfig,
  type DeviceKind,
  type Locale,
  type ModuleAdminView,
  type ModuleKey,
  type Surface,
  type TextEntryView,
  type UpdateModuleRequest,
  type UpdateTextsRequest,
} from '@fnb/contracts';
import { FLAT_MESSAGES, isGuestFacingKey, isLockedKey, validateOverride } from '@fnb/i18n';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { loadModuleState, type ModuleState } from './module-state.js';
import { loadTextOverrides } from './text-overrides.js';

const TOGGLE_ERRORS = {
  not_entitled: 'plan_upgrade_required',
  cannot_disable: 'module_cannot_disable',
  missing_dependencies: 'module_missing_dependencies',
  has_dependents: 'module_has_dependents',
} as const;

@Injectable()
export class TenantConfigService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  /** Everything a client needs to render its surface for this user. */
  appConfig(principal: Principal, surface: Surface): Promise<AppConfig> {
    const surfaceByDevice: Record<DeviceKind, Surface | null> = {
      pos: 'pos',
      waiter: 'waiter',
      kds: 'kds',
      owner: 'owner',
      hub: null,
    };
    if (principal.deviceKind && surfaceByDevice[principal.deviceKind] !== surface)
      throw ApiError.forbidden('device_surface_forbidden');
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const modules = await loadModuleState(trx, principal.plan);
      const branches = await trx
        .selectFrom('branches')
        .select(['id', 'name'])
        .where('is_active', '=', true)
        .orderBy('name')
        .execute();
      const roles =
        principal.roles.length === 0
          ? []
          : await trx
              .selectFrom('roles')
              .select(['key', 'name', 'is_system'])
              .where('key', 'in', principal.roles)
              .orderBy('is_system', 'desc')
              .orderBy('name')
              .execute();
      const nav = buildNavigation(
        surface,
        modules.enabled,
        principal.permissions,
        modules.sortOrders,
      );
      return {
        tenant: {
          id: principal.tenantId,
          code: principal.tenantCode,
          name: principal.tenantName,
          plan: principal.plan,
        },
        user: {
          id: principal.userId,
          displayName: principal.displayName,
          roles: roles.map((r) => ({ key: r.key, name: r.name, isSystem: r.is_system })),
        },
        surface,
        permissions: [...principal.permissions].sort(),
        branches,
        modules: [...modules.enabled].map((key) => ({
          key,
          settings: modules.settings.get(key) ?? {},
        })),
        nav: nav.map(({ moduleKey, route, labelKey, icon, order }) => ({
          moduleKey,
          route,
          labelKey,
          icon,
          order,
        })),
        textOverrides: await loadTextOverrides(trx),
        configVersion: String(principal.configVersion),
      };
    });
  }

  listModules(principal: Principal): Promise<ModuleAdminView[]> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const state = await loadModuleState(trx, principal.plan);
      return MODULE_CATALOG.map((m) => ({
        key: m.key,
        enabled: state.enabled.has(m.key),
        entitled: isEntitled(principal.plan, m.key),
        canDisable: m.canDisable,
        dependsOn: m.dependsOn,
        dependents: MODULE_CATALOG.filter((d) => d.dependsOn.includes(m.key)).map((d) => d.key),
        tier: m.tier,
        icon: m.icon,
        labelKey: m.labelKey,
        descriptionKey: m.descriptionKey,
        sortOrder: state.sortOrders.get(m.key) ?? null,
        settings: state.settings.get(m.key) ?? {},
      }));
    });
  }

  updateModule(
    principal: Principal,
    key: ModuleKey,
    input: UpdateModuleRequest,
    meta: ClientMeta,
  ): Promise<ModuleAdminView[]> {
    return this.db
      .withTenant(contextOf(principal), async (trx) => {
        await lockTenantConfig(trx);
        const state = await loadModuleState(trx, principal.plan);
        let enabled = state.toggles.get(key) ?? getModule(key).defaultEnabled;
        if (input.enabled !== undefined) {
          const check = checkModuleToggle(principal.plan, state.enabled, key, input.enabled);
          if (!check.ok) {
            throw new ApiError(409, TOGGLE_ERRORS[check.reason], {
              meta: { modules: check.modules },
            });
          }
          enabled = input.enabled;
        }
        let settings = state.settings.get(key) ?? {};
        if (input.settings !== undefined) {
          const parsed = parseModuleSettings(key, { ...settings, ...input.settings });
          if (!parsed.ok)
            throw ApiError.validation(parsed.issues.map((m) => ({ path: 'settings', message: m })));
          settings = parsed.value;
        }
        const sortOrder =
          input.sortOrder === undefined ? (state.sortOrders.get(key) ?? null) : input.sortOrder;
        await trx
          .insertInto('tenant_modules')
          .values({
            tenant_id: principal.tenantId,
            module_key: key,
            enabled,
            settings: JSON.stringify(settings),
            sort_order: sortOrder,
            updated_by: principal.userId,
          })
          .onConflict((oc) =>
            oc.columns(['tenant_id', 'module_key']).doUpdateSet({
              enabled,
              settings: JSON.stringify(settings),
              sort_order: sortOrder,
              updated_at: new Date(),
              updated_by: principal.userId,
            }),
          )
          .execute();
        await this.bumpConfigVersion(trx, principal.tenantId);
        await this.audit.record(trx, principal.tenantId, {
          action: 'settings.module_updated',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'module',
          entityId: key,
          data: { enabled, settingsChanged: input.settings !== undefined, sortOrder },
          ip: meta.ip,
          requestId: meta.requestId,
        });
      })
      .then(async () => {
        this.realtime.emit(rooms.tenant(principal.tenantId), 'config.changed', {
          reason: 'modules',
        });
        return this.listModules(principal);
      });
  }

  /**
   * Texts customers see (QR pages) are owner-level: a staff member who may
   * edit texts must not be able to put payment instructions in front of guests.
   */
  private lockReason(principal: Principal, key: string): TextEntryView['lockReason'] {
    if (isLockedKey(key)) return 'safety';
    if (isGuestFacingKey(key) && !principal.permissions.has('settings.manage')) return 'owner_only';
    return null;
  }

  listTexts(principal: Principal, locale: Locale, q?: string): Promise<TextEntryView[]> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const overrides = (await loadTextOverrides(trx))[locale] ?? {};
      const needle = q?.trim().toLowerCase();
      const entries: TextEntryView[] = [];
      for (const [key, defaultValue] of FLAT_MESSAGES[locale]) {
        const override = overrides[key] ?? null;
        if (
          needle &&
          ![key, defaultValue, override ?? ''].some((v) => v.toLowerCase().includes(needle))
        )
          continue;
        const lockReason = this.lockReason(principal, key);
        entries.push({ key, defaultValue, override, locked: lockReason !== null, lockReason });
      }
      return entries;
    });
  }

  async updateTexts(
    principal: Principal,
    input: UpdateTextsRequest,
    meta: ClientMeta,
  ): Promise<{ updated: number }> {
    const forbidden = input.entries.flatMap((entry, index) =>
      this.lockReason(principal, entry.key) === 'owner_only'
        ? [{ path: `entries.${index}.key`, message: 'text_key_locked' }]
        : [],
    );
    if (forbidden.length > 0) throw new ApiError(403, 'text_key_locked', { errors: forbidden });

    const errors: { path: string; message: string }[] = [];
    const writes: { key: string; value: string | null }[] = [];
    input.entries.forEach((entry, index) => {
      if (entry.value === null || entry.value.trim() === '') {
        if (!FLAT_MESSAGES[input.locale].has(entry.key))
          errors.push({ path: `entries.${index}.key`, message: 'text_key_unknown' });
        else writes.push({ key: entry.key, value: null });
        return;
      }
      const check = validateOverride(input.locale, entry.key, entry.value);
      if (check.ok) writes.push({ key: entry.key, value: check.value });
      else errors.push({ path: `entries.${index}.value`, message: check.code });
    });
    if (errors.length > 0) throw ApiError.validation(errors, 'text_invalid');

    await this.db.withTenant(contextOf(principal), async (trx) => {
      await lockTenantConfig(trx);
      const before = (await loadTextOverrides(trx))[input.locale] ?? {};
      for (const w of writes) {
        if (w.value === null) {
          await trx
            .deleteFrom('tenant_texts')
            .where('locale', '=', input.locale)
            .where('key', '=', w.key)
            .execute();
        } else {
          await trx
            .insertInto('tenant_texts')
            .values({
              tenant_id: principal.tenantId,
              locale: input.locale,
              key: w.key,
              value: w.value,
              updated_by: principal.userId,
            })
            .onConflict((oc) =>
              oc.columns(['tenant_id', 'locale', 'key']).doUpdateSet({
                value: w.value as string,
                updated_at: new Date(),
                updated_by: principal.userId,
              }),
            )
            .execute();
        }
      }
      await this.bumpConfigVersion(trx, principal.tenantId);
      // Old and new wording, so a misleading change can be traced and undone. Batches
      // of 5 keep every record well under audit_log's 16 KB data limit (5 × 2 × 200 chars).
      const changes = writes.map((w) => ({ key: w.key, from: before[w.key] ?? null, to: w.value }));
      for (let i = 0; i < changes.length; i += 5) {
        await this.audit.record(trx, principal.tenantId, {
          action: 'settings.texts_updated',
          actorType: 'user',
          actorId: principal.userId,
          data: { locale: input.locale, changes: changes.slice(i, i + 5) },
          ip: meta.ip,
          requestId: meta.requestId,
        });
      }
    });
    this.realtime.emit(rooms.tenant(principal.tenantId), 'config.changed', { reason: 'texts' });
    return { updated: writes.length };
  }

  moduleState(trx: Tx, principal: Pick<Principal, 'plan'>): Promise<ModuleState> {
    return loadModuleState(trx, principal.plan);
  }

  private async bumpConfigVersion(trx: Tx, tenantId: string): Promise<void> {
    await trx
      .updateTable('tenants')
      .set((eb) => ({ config_version: eb('config_version', '+', 1) }))
      .where('id', '=', tenantId)
      .execute();
  }
}

/** Serialises concurrent configuration edits of one tenant. */
async function lockTenantConfig(trx: Tx): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtext('tenant-config:' || current_setting('app.tenant_id')))`.execute(
    trx,
  );
}
