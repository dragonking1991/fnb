import { describe, expect, it } from 'vitest';
import { renderThemeCss } from './css.js';
import { COLOR_ROLES, CONTRAST_PAIRS, PALETTES, contrastRatio, cssVar } from './tokens.js';

describe('design tokens', () => {
  it.each(Object.entries(PALETTES))(
    '%s palette meets WCAG AA contrast for every pair',
    (_, palette) => {
      for (const [fg, bg, min] of CONTRAST_PAIRS) {
        const ratio = contrastRatio(palette[fg], palette[bg]);
        expect(ratio, `${fg} on ${bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
      }
    },
  );

  it('computes the reference WCAG ratio', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });

  it('defines every role as #RRGGBB in both themes and emits it to CSS', () => {
    const css = renderThemeCss();
    for (const palette of Object.values(PALETTES)) {
      for (const role of COLOR_ROLES) expect(palette[role]).toMatch(/^#[0-9A-F]{6}$/);
    }
    for (const role of COLOR_ROLES) expect(css).toContain(`${cssVar(role)}:`);
    expect(css).toContain(":root[data-theme='system']");
  });
});
