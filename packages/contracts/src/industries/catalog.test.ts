import { describe, expect, it } from 'vitest';
import { MODULE_CATALOG } from '../modules/catalog.js';
import { PLANS } from '../surfaces.js';
import { buildNavigation } from '../modules/resolve.js';
import { DEFAULT_ROLE_PERMISSIONS } from '../roles.js';
import {
  INDUSTRIES,
  INDUSTRY_CATALOG,
  INDUSTRY_TERM_KEYS,
  hasCompleteIndustryTranslations,
  resolveIndustryModules,
  industryNavigation,
} from './catalog.js';

describe('industry presets', () => {
  it('has a complete vi/en terminology pack for every industry', () => {
    for (const industry of INDUSTRY_CATALOG) {
      expect(hasCompleteIndustryTranslations(industry), industry.key).toBe(true);
      for (const locale of ['vi', 'en'] as const) {
        expect(Object.keys(industry.terminology[locale]).sort()).toEqual(
          [...INDUSTRY_TERM_KEYS].sort(),
        );
        for (const value of Object.values(industry.terminology[locale])) {
          expect(value.trim()).not.toBe('');
          expect(/[<>]/.test(value)).toBe(false);
        }
      }
    }
  });

  it('only resolves a shipped preset and preserves dependency and plan rules', () => {
    for (const plan of PLANS)
      for (const industry of INDUSTRY_CATALOG) {
        const enabled = resolveIndustryModules(industry.key, plan);
        for (const key of enabled) {
          const module = MODULE_CATALOG.find((item) => item.key === key)!;
          expect(module.dependsOn.every((dependency) => enabled.has(dependency))).toBe(true);
        }
      }
    expect(resolveIndustryModules('clinic', 'core').has('patient_records')).toBe(true);
    expect(resolveIndustryModules('fitness', 'core').has('memberships')).toBe(true);
    expect(resolveIndustryModules('services', 'core').has('installment_billing')).toBe(true);
  });
  it('keeps neutral preset navigation while allowing explicit hybrid module choices', () => {
    const industry = INDUSTRIES.spa;
    const nav = buildNavigation(
      'admin',
      resolveIndustryModules('spa', 'pro'),
      new Set(DEFAULT_ROLE_PERMISSIONS.owner),
    );
    const filtered = industryNavigation(industry, nav, new Map());
    expect(filtered.map((entry) => entry.route)).toContain('/appointments');
    expect(filtered.map((entry) => entry.route)).not.toContain('/menu');
    expect(
      industryNavigation(industry, nav, new Map([['menu', true]])).map((entry) => entry.route),
    ).toContain('/menu');
  });
});
