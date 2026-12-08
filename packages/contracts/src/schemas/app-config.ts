import { z } from 'zod';
import type { IconName, ModuleLayer } from '../modules/catalog.js';
import { MODULE_KEYS, type ModuleKey } from '../modules/keys.js';
import type { PermissionKey } from '../permissions.js';
import type { Locale, Plan, Surface } from '../surfaces.js';
import type { IndustryKey } from '../industries/catalog.js';
import { localeSchema, surfaceSchema } from './common.js';

export const appConfigQuerySchema = z.strictObject({ surface: surfaceSchema });

export interface NavItemDto {
  readonly moduleKey: ModuleKey;
  readonly route: string;
  readonly labelKey: string;
  readonly icon: IconName;
  readonly order: number;
}

/** Tenant text overrides per locale, flat `key → text` (plain text only). */
export type TextOverrides = Partial<Record<Locale, Record<string, string>>>;

/** Keys a public QR page may receive; everything else stays private to staff surfaces. */
export const GUEST_TEXT_PREFIXES = ['qr.', 'booking.', 'common.'] as const;

export interface AppConfig {
  readonly tenant: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly plan: Plan;
    readonly industryKey: IndustryKey;
  };
  readonly user: {
    readonly id: string;
    readonly displayName: string;
    /** Built-in roles are labelled via i18n `roles.<key>`; custom roles by `name`. */
    readonly roles: readonly {
      readonly key: string;
      readonly name: string;
      readonly isSystem: boolean;
    }[];
  };
  readonly surface: Surface;
  readonly permissions: readonly PermissionKey[];
  readonly branches: readonly { readonly id: string; readonly name: string }[];
  readonly modules: readonly {
    readonly key: ModuleKey;
    readonly settings: Record<string, unknown>;
  }[];
  readonly nav: readonly NavItemDto[];
  readonly textOverrides: TextOverrides;
  /** Changes whenever modules/texts/permissions change (cache key / ETag). */
  readonly configVersion: string;
}

export const moduleKeySchema = z.enum(MODULE_KEYS);

export const updateModuleRequestSchema = z
  .strictObject({
    enabled: z.boolean().optional(),
    settings: z.record(z.string().max(60), z.unknown()).optional(),
    sortOrder: z.int().min(0).max(1000).nullable().optional(),
  })
  .refine(
    (v) => v.enabled !== undefined || v.settings !== undefined || v.sortOrder !== undefined,
    'empty_update',
  );
export type UpdateModuleRequest = z.infer<typeof updateModuleRequestSchema>;

export interface ModuleAdminView {
  readonly key: ModuleKey;
  readonly layer: ModuleLayer;
  readonly enabled: boolean;
  readonly entitled: boolean;
  readonly canDisable: boolean;
  readonly dependsOn: readonly ModuleKey[];
  readonly dependents: readonly ModuleKey[];
  readonly tier: Plan;
  readonly icon: IconName;
  readonly labelKey: string;
  readonly descriptionKey: string;
  readonly sortOrder: number | null;
  readonly settings: Record<string, unknown>;
}

export const textKeySchema = z
  .string()
  .min(3)
  .max(120)
  .regex(/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9_]+)+$/);

export const updateTextsRequestSchema = z.strictObject({
  locale: localeSchema,
  entries: z
    .array(
      z.strictObject({
        key: textKeySchema,
        /** `null` removes the override (back to the default text). */
        value: z.string().max(800).nullable(),
      }),
    )
    .min(1)
    .max(200),
});
export type UpdateTextsRequest = z.infer<typeof updateTextsRequestSchema>;

export const listTextsQuerySchema = z.strictObject({
  locale: localeSchema,
  q: z.string().max(100).optional(),
});

export interface TextEntryView {
  readonly key: string;
  readonly defaultValue: string;
  readonly override: string | null;
  readonly locked: boolean;
  /** `safety`: never editable (sign-in, errors, payments); `owner_only`: guest-facing texts. */
  readonly lockReason: 'safety' | 'owner_only' | null;
}
