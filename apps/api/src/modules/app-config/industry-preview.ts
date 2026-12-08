import {
  INDUSTRY_TERM_KEYS,
  LOCALES,
  getIndustry,
  resolveIndustryModules,
  type IndustryChangePreview,
  type IndustryKey,
  type ModuleKey,
  type Plan,
  type TextOverrides,
} from '@fnb/contracts';

export function industryPreview(
  current: IndustryKey,
  target: IndustryKey,
  plan: Plan,
  configVersion: string,
  enabled: ReadonlySet<ModuleKey>,
  overrides: TextOverrides,
): IndustryChangePreview {
  const before = getIndustry(current);
  const after = getIndustry(target);
  const available = after.availability === 'available';
  const next = available && current !== target ? resolveIndustryModules(target, plan) : enabled;
  return {
    industryKey: target,
    previousIndustryKey: current,
    configVersion,
    available,
    enabledModules: [...next],
    modulesToEnable: [...next].filter((key) => !enabled.has(key)),
    modulesToDisable: [...enabled].filter((key) => !next.has(key)),
    terminologyChanges: LOCALES.flatMap((locale) =>
      INDUSTRY_TERM_KEYS.flatMap((key) => {
        const from = overrides[locale]?.[key] ?? before.terminology[locale][key];
        const to = overrides[locale]?.[key] ?? after.terminology[locale][key];
        return from === to ? [] : [{ locale, key, from, to }];
      }),
    ),
    preservesData: true,
  };
}
