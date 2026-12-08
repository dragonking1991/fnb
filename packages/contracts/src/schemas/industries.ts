import { z } from 'zod';
import {
  industryKeySchema,
  type IndustryDefinition,
  type IndustryKey,
  type IndustryTermKey,
} from '../industries/catalog.js';
import type { ModuleKey } from '../modules/keys.js';
import type { Locale } from '../surfaces.js';
import { currentPasswordSchema } from './common.js';

export const previewIndustryRequestSchema = z.strictObject({ industryKey: industryKeySchema });
export type PreviewIndustryRequest = z.infer<typeof previewIndustryRequestSchema>;

export const changeIndustryRequestSchema = z.strictObject({
  industryKey: industryKeySchema,
  configVersion: z.string().regex(/^[1-9]\d{0,15}$/),
  currentPassword: currentPasswordSchema.optional(),
});
export type ChangeIndustryRequest = z.infer<typeof changeIndustryRequestSchema>;

export interface IndustrySettingsView {
  readonly industryKey: IndustryKey;
  readonly configVersion: string;
  readonly industries: readonly IndustryDefinition[];
}

export interface IndustryChangePreview {
  readonly industryKey: IndustryKey;
  readonly previousIndustryKey: IndustryKey;
  readonly configVersion: string;
  readonly available: boolean;
  /** Effective, plan-gated modules; unchanged when the preset is unavailable or already selected. */
  readonly enabledModules: readonly ModuleKey[];
  readonly modulesToEnable: readonly ModuleKey[];
  readonly modulesToDisable: readonly ModuleKey[];
  /** Effective terminology differences after preserving account overrides. */
  readonly terminologyChanges: readonly {
    readonly locale: Locale;
    readonly key: IndustryTermKey;
    readonly from: string;
    readonly to: string;
  }[];
  readonly preservesData: true;
}
