import {
  COLOR_ROLES,
  KITCHEN_STATUS_TONES,
  PALETTES,
  RADII,
  SPACING,
  TABLE_STATUS_TONES,
  TOUCH_TARGET,
  TYPOGRAPHY,
  type Palette,
} from '@fnb/design-tokens';
import { HEADER, dartColor, dartString } from './dart.ts';

const sizeName = (k: string): string => (/^\d/.test(k) ? `xl${k.replace('xl', '')}` : k);

export function generateTokens(): string {
  const fields = COLOR_ROLES.map((r) => `  final Color ${r};`).join('\n');
  const ctor = COLOR_ROLES.map((r) => `    required this.${r},`).join('\n');
  const instance = (p: Palette): string =>
    COLOR_ROLES.map((r) => `    ${r}: ${dartColor(p[r])},`).join('\n');
  const tones = (m: Record<string, string>): string =>
    Object.entries(m)
      .map(([k, v]) => `  ${dartString(k)}: FnbTone.${v},`)
      .join('\n');
  return `${HEADER('packages/design-tokens/src/tokens.ts')}
import 'package:flutter/painting.dart';

/// Semantic colour palette shared with the web apps (CSS variables).
/// Every text/background pair is WCAG AA contrast-tested at the source.
class FnbPalette {
  const FnbPalette({
${ctor}
  });

${fields}

  static const FnbPalette light = FnbPalette(
${instance(PALETTES.light)}
  );

  static const FnbPalette dark = FnbPalette(
${instance(PALETTES.dark)}
  );
}

/// 4-pt spacing scale (logical pixels).
abstract final class FnbSpacing {
${Object.entries(SPACING)
  .map(([k, v]) => `  static const double s${k} = ${v};`)
  .join('\n')}
}

abstract final class FnbRadii {
${Object.entries(RADII)
  .map(([k, v]) => `  static const double ${k} = ${v};`)
  .join('\n')}
}

/// Minimum touch targets: 44 (iOS) / 48 (Material) / 56 for busy POS screens.
abstract final class FnbTouchTarget {
${Object.entries(TOUCH_TARGET)
  .map(([k, v]) => `  static const double ${k} = ${v};`)
  .join('\n')}
}

abstract final class FnbTypeScale {
${Object.entries(TYPOGRAPHY.sizes)
  .map(([k, v]) => `  static const double ${sizeName(k)} = ${v};`)
  .join('\n')}
}

/// Status tones. A status is always shown with icon + label, never colour alone.
enum FnbTone { neutral, primary, success, warning, danger, info, reserved }

const Map<String, FnbTone> kTableStatusTones = {
${tones(TABLE_STATUS_TONES)}
};

const Map<String, FnbTone> kKitchenStatusTones = {
${tones(KITCHEN_STATUS_TONES)}
};
`;
}
