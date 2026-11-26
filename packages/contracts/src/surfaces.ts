/**
 * Application surfaces. Each surface is a distinct UX optimised for one job:
 * - admin:  web back-office for owners/managers (desktop browser)
 * - pos:    cashier tablet/desktop (Flutter) — also the LAN Print Hub
 * - waiter: phone/handheld order taking (Flutter)
 * - kds:    kitchen/bar display (Flutter)
 * - owner:  owner's mobile dashboard (Flutter)
 */
export const SURFACES = ['admin', 'pos', 'waiter', 'kds', 'owner'] as const;
export type Surface = (typeof SURFACES)[number];

export const LOCALES = ['vi', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'vi';

/** Subscription plans; each includes every module tier at or below it. */
export const PLANS = ['core', 'standard', 'pro'] as const;
export type Plan = (typeof PLANS)[number];
