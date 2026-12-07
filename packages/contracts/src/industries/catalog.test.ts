import { describe, expect, it } from 'vitest';
import { MODULE_CATALOG } from '../modules/catalog.js';
import { PLANS } from '../surfaces.js';
import {
  INDUSTRIES,
  INDUSTRY_CATALOG,
  INDUSTRY_TERM_KEYS,
  getIndustry,
  hasCompleteIndustryTranslations,
  resolveIndustryModules,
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
    for (const plan of PLANS) {
      const enabled = resolveIndustryModules('fnb', plan);
      for (const key of enabled) {
        const module = MODULE_CATALOG.find((item) => item.key === key)!;
        expect(module.dependsOn.every((dependency) => enabled.has(dependency))).toBe(true);
      }
    }
    expect(() => resolveIndustryModules('spa', 'pro')).toThrow(/not available yet/);
    expect(getIndustry('fnb').availability).toBe('available');
    expect(getIndustry('spa').availability).toBe('planned');
    expect(INDUSTRIES.clinic.plannedModules).toContain('patient_records');
  });
});
