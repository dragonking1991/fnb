/**
 * Design tokens — the single source of truth for colours, spacing, radii and
 * typography across the web apps (CSS variables) and Flutter (generated Dart).
 *
 * Colour roles are semantic: components never use raw hex values, so light /
 * dark themes and tenant branding swap cleanly. Every text/background pair is
 * contrast-tested (WCAG 2.2 AA) in tokens.test.ts.
 */
export const COLOR_ROLES = [
  'canvas',
  'surface',
  'surfaceMuted',
  'line',
  'lineStrong',
  'fg',
  'fgMuted',
  'primary',
  'onPrimary',
  'primarySoft',
  'onPrimarySoft',
  'success',
  'onSuccess',
  'successSoft',
  'onSuccessSoft',
  'warning',
  'onWarning',
  'warningSoft',
  'onWarningSoft',
  'danger',
  'onDanger',
  'dangerSoft',
  'onDangerSoft',
  'info',
  'onInfo',
  'infoSoft',
  'onInfoSoft',
  'reserved',
  'onReserved',
  'reservedSoft',
  'onReservedSoft',
  'ring',
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];
export type ThemeName = 'light' | 'dark';
export type Palette = Readonly<Record<ColorRole, string>>;

export const PALETTES: Readonly<Record<ThemeName, Palette>> = {
  light: {
    canvas: '#F6F8FB',
    surface: '#FFFFFF',
    surfaceMuted: '#EEF2F6',
    line: '#E2E8F0',
    lineStrong: '#7C8899',
    fg: '#0F172A',
    fgMuted: '#4B5869',
    primary: '#0F766E',
    onPrimary: '#FFFFFF',
    primarySoft: '#CCFBF1',
    onPrimarySoft: '#134E4A',
    success: '#15803D',
    onSuccess: '#FFFFFF',
    successSoft: '#DCFCE7',
    onSuccessSoft: '#14532D',
    warning: '#B45309',
    onWarning: '#FFFFFF',
    warningSoft: '#FEF3C7',
    onWarningSoft: '#78350F',
    danger: '#B91C1C',
    onDanger: '#FFFFFF',
    dangerSoft: '#FEE2E2',
    onDangerSoft: '#7F1D1D',
    info: '#1D4ED8',
    onInfo: '#FFFFFF',
    infoSoft: '#DBEAFE',
    onInfoSoft: '#1E3A8A',
    reserved: '#6D28D9',
    onReserved: '#FFFFFF',
    reservedSoft: '#EDE9FE',
    onReservedSoft: '#4C1D95',
    ring: '#0F766E',
  },
  dark: {
    canvas: '#0B1120',
    surface: '#121A2B',
    surfaceMuted: '#1A2436',
    line: '#263247',
    lineStrong: '#64748B',
    fg: '#E8EDF5',
    fgMuted: '#A3B0C2',
    primary: '#2DD4BF',
    onPrimary: '#042F2E',
    primarySoft: '#0F3B38',
    onPrimarySoft: '#99F6E4',
    success: '#4ADE80',
    onSuccess: '#052E16',
    successSoft: '#0E2F1D',
    onSuccessSoft: '#86EFAC',
    warning: '#FBBF24',
    onWarning: '#422006',
    warningSoft: '#3A2A0A',
    onWarningSoft: '#FCD34D',
    danger: '#F87171',
    onDanger: '#450A0A',
    dangerSoft: '#3B1418',
    onDangerSoft: '#FCA5A5',
    info: '#60A5FA',
    onInfo: '#0B1B3A',
    infoSoft: '#14264A',
    onInfoSoft: '#93C5FD',
    reserved: '#A78BFA',
    onReserved: '#1E1038',
    reservedSoft: '#251C46',
    onReservedSoft: '#C4B5FD',
    ring: '#2DD4BF',
  },
};

/** Status → tone. Status is ALWAYS shown with icon + label, never colour alone. */
export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'reserved';

export const TABLE_STATUS_TONES = {
  available: 'success',
  occupied: 'info',
  awaiting_payment: 'warning',
  reserved: 'reserved',
} as const satisfies Record<string, Tone>;

export const KITCHEN_STATUS_TONES = {
  pending: 'warning',
  preparing: 'info',
  ready: 'success',
  served: 'neutral',
  voided: 'danger',
} as const satisfies Record<string, Tone>;

/** 4-pt spacing scale (px / logical pixels). */
export const SPACING = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const RADII = { sm: 6, md: 10, lg: 14, xl: 20, full: 9999 } as const;

/** Minimum touch targets: 44 (iOS HIG) / 48 (Material) / 56 for busy POS. */
export const TOUCH_TARGET = { min: 44, comfortable: 48, pos: 56 } as const;

export const TYPOGRAPHY = {
  /** Be Vietnam Pro is designed for Vietnamese diacritics; system fallbacks. */
  fontFamily:
    "var(--fnb-font-brand, 'Be Vietnam Pro'), system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  fontFamilyMono: "ui-monospace, 'SF Mono', 'Cascadia Code', Menlo, Consolas, monospace",
  sizes: { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30 },
  weights: { regular: 400, medium: 500, semibold: 600, bold: 700 },
} as const;

export const MOTION = { fastMs: 120, normalMs: 200 } as const;

/** Text/background pairs that must stay readable (minimum contrast ratio). */
export const CONTRAST_PAIRS: readonly (readonly [ColorRole, ColorRole, number])[] = [
  ['fg', 'canvas', 4.5],
  ['fg', 'surface', 4.5],
  ['fg', 'surfaceMuted', 4.5],
  ['fgMuted', 'canvas', 4.5],
  ['fgMuted', 'surface', 4.5],
  ['fgMuted', 'surfaceMuted', 4.5],
  ['primary', 'surface', 4.5],
  ['primary', 'canvas', 4.5],
  ['onPrimary', 'primary', 4.5],
  ['onPrimarySoft', 'primarySoft', 4.5],
  ['lineStrong', 'surface', 3],
  ['ring', 'canvas', 3],
  ['ring', 'surface', 3],
  ...(['success', 'warning', 'danger', 'info', 'reserved'] as const).flatMap((t) => {
    const cap = `${t[0]!.toUpperCase()}${t.slice(1)}`;
    return [
      [`on${cap}` as ColorRole, t, 4.5],
      [`on${cap}Soft` as ColorRole, `${t}Soft` as ColorRole, 4.5],
      [t, 'surface', 4.5],
    ] as const;
  }),
];

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

/** WCAG 2.x contrast ratio between two #RRGGBB colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** camelCase role → CSS custom property name, e.g. onPrimarySoft → --fnb-on-primary-soft. */
export function cssVar(role: ColorRole): string {
  return `--fnb-${role.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}
