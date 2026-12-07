import type { Locale, MenuOptionGroupView, PrintStation } from '@fnb/contracts';
import { foldForMatching } from '@fnb/i18n';
import type { Translate } from '@fnb/web-kit';
import { ChefHat, CupSoda, type LucideIcon } from 'lucide-react';

/** Where a category's kitchen tickets print. */
export const STATION_ICONS: Record<PrintStation, LucideIcon> = { kitchen: ChefHat, bar: CupSoda };

/** The menu page's parts in tab order (`?tab=`); products is the default. */
export const MENU_TABS = ['products', 'options', 'sold-out'] as const;
export type MenuTab = (typeof MENU_TABS)[number];

export const menuHref = (tab: MenuTab, branchId?: string): string =>
  tab === 'products'
    ? '/menu'
    : `/menu?tab=${tab}${branchId ? `&branch=${encodeURIComponent(branchId)}` : ''}`;

/** Plain digits, or digits grouped by thousands ("35.000", "35,000", "35 000"). */
const AMOUNT = /^(?:\d+|\d{1,3}(?:[.,\s]\d{3})+)$/u;

/**
 * A whole-đồng price as typed, with or without grouping and a trailing "đ"
 * or "₫"; null when it is not a price up to `max`.
 */
export function parseVnd(input: string, max: number): number | null {
  const text = input.trim().replace(/\s*(?:đ|₫|vnd)$/iu, '');
  if (!AMOUNT.test(text)) return null;
  const amount = Number(text.replace(/[.,\s]/gu, ''));
  return Number.isSafeInteger(amount) && amount <= max ? amount : null;
}

/** A price for an input field: grouped digits without the currency ("35.000"). */
export const amountText = (locale: Locale, amount: number): string =>
  new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 0 }).format(
    amount,
  );

/** How many options a group asks for, in words ("Required · pick 1"). */
export function ruleText(
  t: Translate,
  group: Pick<MenuOptionGroupView, 'minSelect' | 'maxSelect'>,
): string {
  const { minSelect: min, maxSelect: max } = group;
  if (min === 0) return max === 1 ? t('menu.rule.optionalOne') : t('menu.rule.optional', { max });
  return min === max ? t('menu.rule.exactly', { min }) : t('menu.rule.range', { min, max });
}

/** Name filter that ignores case and Vietnamese diacritics ("ca phe" finds "Cà phê"). */
export function nameMatcher(query: string): (name: string) => boolean {
  const needle = foldForMatching(query.trim());
  return (name) => needle === '' || foldForMatching(name).includes(needle);
}

/** The validation message reported for one field ("minSelect" → "min_above_max"). */
export const fieldError = (
  result: { readonly fields?: readonly { readonly path: string; readonly message: string }[] },
  path: string,
): string | undefined => result.fields?.find((f) => f.path === path)?.message;
