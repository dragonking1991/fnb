import { LOCALES, type Locale, type TextOverrides } from '@fnb/contracts';
import { validateOverride } from '@fnb/i18n';
import type { Tx } from '../../infra/database/database.js';

/**
 * The tenant's stored text overrides, re-validated on read so a bad row can
 * never reach a client. `prefixes` limits the keys returned (public pages
 * only get the texts they render).
 */
export async function loadTextOverrides(
  trx: Tx,
  prefixes?: readonly string[],
): Promise<TextOverrides> {
  const rows = await trx.selectFrom('tenant_texts').select(['locale', 'key', 'value']).execute();
  const out: Partial<Record<Locale, Record<string, string>>> = {};
  for (const locale of LOCALES) out[locale] = Object.create(null) as Record<string, string>;
  for (const row of rows) {
    if (prefixes && !prefixes.some((prefix) => row.key.startsWith(prefix))) continue;
    const check = validateOverride(row.locale, row.key, row.value);
    if (check.ok) (out[row.locale] as Record<string, string>)[row.key] = check.value;
  }
  return out;
}
