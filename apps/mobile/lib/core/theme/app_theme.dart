import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../../generated/design_tokens.g.dart';

/// The shared semantic palette, reachable from any widget: `context.palette`.
class FnbColors extends ThemeExtension<FnbColors> {
  const FnbColors(this.palette);

  final FnbPalette palette;

  @override
  FnbColors copyWith({FnbPalette? palette}) => FnbColors(palette ?? this.palette);

  @override
  FnbColors lerp(FnbColors? other, double t) => t < 0.5 ? this : (other ?? this);
}

extension FnbThemeContext on BuildContext {
  FnbPalette get palette => Theme.of(this).extension<FnbColors>()!.palette;
}

/// Background/foreground pair for a status tone (always shown with icon + label).
({Color background, Color foreground}) toneColors(FnbPalette p, FnbTone tone) => switch (tone) {
  FnbTone.neutral => (background: p.surfaceMuted, foreground: p.fgMuted),
  FnbTone.primary => (background: p.primarySoft, foreground: p.onPrimarySoft),
  FnbTone.success => (background: p.successSoft, foreground: p.onSuccessSoft),
  FnbTone.warning => (background: p.warningSoft, foreground: p.onWarningSoft),
  FnbTone.danger => (background: p.dangerSoft, foreground: p.onDangerSoft),
  FnbTone.info => (background: p.infoSoft, foreground: p.onInfoSoft),
  FnbTone.reserved => (background: p.reservedSoft, foreground: p.onReservedSoft),
};

/// Material theme generated from the same tokens as the web apps' CSS.
ThemeData buildTheme(Brightness brightness) {
  final p = brightness == Brightness.dark ? FnbPalette.dark : FnbPalette.light;
  final radius = BorderRadius.circular(FnbRadii.md);
  // Same typography ThemeData uses, so button labels keep the platform font family.
  final typography = Typography.material2021(platform: defaultTargetPlatform);
  final label = (brightness == Brightness.dark ? typography.white : typography.black).labelLarge;
  final scheme = ColorScheme(
    brightness: brightness,
    primary: p.primary,
    onPrimary: p.onPrimary,
    primaryContainer: p.primarySoft,
    onPrimaryContainer: p.onPrimarySoft,
    secondary: p.info,
    onSecondary: p.onInfo,
    secondaryContainer: p.infoSoft,
    onSecondaryContainer: p.onInfoSoft,
    tertiary: p.reserved,
    onTertiary: p.onReserved,
    error: p.danger,
    onError: p.onDanger,
    errorContainer: p.dangerSoft,
    onErrorContainer: p.onDangerSoft,
    surface: p.surface,
    onSurface: p.fg,
    onSurfaceVariant: p.fgMuted,
    surfaceContainerLowest: p.canvas,
    surfaceContainerLow: p.surface,
    surfaceContainer: p.surface,
    surfaceContainerHigh: p.surfaceMuted,
    surfaceContainerHighest: p.surfaceMuted,
    outline: p.lineStrong,
    outlineVariant: p.line,
  );
  return ThemeData(
    colorScheme: scheme,
    scaffoldBackgroundColor: p.canvas,
    extensions: [FnbColors(p)],
    materialTapTargetSize: MaterialTapTargetSize.padded,
    appBarTheme: AppBarTheme(
      backgroundColor: p.surface,
      foregroundColor: p.fg,
      elevation: 0,
      scrolledUnderElevation: 0,
      shape: Border(bottom: BorderSide(color: p.line)),
    ),
    cardTheme: CardThemeData(
      color: p.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(FnbRadii.lg),
        side: BorderSide(color: p.line),
      ),
    ),
    dividerTheme: DividerThemeData(color: p.line, space: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: p.surface,
      border: OutlineInputBorder(
        borderRadius: radius,
        borderSide: BorderSide(color: p.line),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: radius,
        borderSide: BorderSide(color: p.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: radius,
        borderSide: BorderSide(color: p.ring, width: 2),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(64, FnbTouchTarget.comfortable),
        shape: RoundedRectangleBorder(borderRadius: radius),
        textStyle: label?.copyWith(fontSize: FnbTypeScale.md, fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(64, FnbTouchTarget.comfortable),
        shape: RoundedRectangleBorder(borderRadius: radius),
        side: BorderSide(color: p.line),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: p.surface,
      indicatorColor: p.primarySoft,
    ),
    navigationRailTheme: NavigationRailThemeData(
      backgroundColor: p.surface,
      indicatorColor: p.primarySoft,
    ),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}
