// GENERATED CODE - DO NOT MODIFY BY HAND.
// Source: packages/design-tokens/src/tokens.ts
// Regenerate with `pnpm codegen` (CI runs `pnpm codegen:check`).
// coverage:ignore-file
// ignore_for_file: type=lint

import 'package:flutter/painting.dart';

/// Semantic colour palette shared with the web apps (CSS variables).
/// Every text/background pair is WCAG AA contrast-tested at the source.
class FnbPalette {
  const FnbPalette({
    required this.canvas,
    required this.surface,
    required this.surfaceMuted,
    required this.line,
    required this.lineStrong,
    required this.fg,
    required this.fgMuted,
    required this.primary,
    required this.onPrimary,
    required this.primarySoft,
    required this.onPrimarySoft,
    required this.success,
    required this.onSuccess,
    required this.successSoft,
    required this.onSuccessSoft,
    required this.warning,
    required this.onWarning,
    required this.warningSoft,
    required this.onWarningSoft,
    required this.danger,
    required this.onDanger,
    required this.dangerSoft,
    required this.onDangerSoft,
    required this.info,
    required this.onInfo,
    required this.infoSoft,
    required this.onInfoSoft,
    required this.reserved,
    required this.onReserved,
    required this.reservedSoft,
    required this.onReservedSoft,
    required this.ring,
  });

  final Color canvas;
  final Color surface;
  final Color surfaceMuted;
  final Color line;
  final Color lineStrong;
  final Color fg;
  final Color fgMuted;
  final Color primary;
  final Color onPrimary;
  final Color primarySoft;
  final Color onPrimarySoft;
  final Color success;
  final Color onSuccess;
  final Color successSoft;
  final Color onSuccessSoft;
  final Color warning;
  final Color onWarning;
  final Color warningSoft;
  final Color onWarningSoft;
  final Color danger;
  final Color onDanger;
  final Color dangerSoft;
  final Color onDangerSoft;
  final Color info;
  final Color onInfo;
  final Color infoSoft;
  final Color onInfoSoft;
  final Color reserved;
  final Color onReserved;
  final Color reservedSoft;
  final Color onReservedSoft;
  final Color ring;

  static const FnbPalette light = FnbPalette(
    canvas: Color(0xFFF6F8FB),
    surface: Color(0xFFFFFFFF),
    surfaceMuted: Color(0xFFEEF2F6),
    line: Color(0xFFE2E8F0),
    lineStrong: Color(0xFF7C8899),
    fg: Color(0xFF0F172A),
    fgMuted: Color(0xFF4B5869),
    primary: Color(0xFF0F766E),
    onPrimary: Color(0xFFFFFFFF),
    primarySoft: Color(0xFFCCFBF1),
    onPrimarySoft: Color(0xFF134E4A),
    success: Color(0xFF15803D),
    onSuccess: Color(0xFFFFFFFF),
    successSoft: Color(0xFFDCFCE7),
    onSuccessSoft: Color(0xFF14532D),
    warning: Color(0xFFB45309),
    onWarning: Color(0xFFFFFFFF),
    warningSoft: Color(0xFFFEF3C7),
    onWarningSoft: Color(0xFF78350F),
    danger: Color(0xFFB91C1C),
    onDanger: Color(0xFFFFFFFF),
    dangerSoft: Color(0xFFFEE2E2),
    onDangerSoft: Color(0xFF7F1D1D),
    info: Color(0xFF1D4ED8),
    onInfo: Color(0xFFFFFFFF),
    infoSoft: Color(0xFFDBEAFE),
    onInfoSoft: Color(0xFF1E3A8A),
    reserved: Color(0xFF6D28D9),
    onReserved: Color(0xFFFFFFFF),
    reservedSoft: Color(0xFFEDE9FE),
    onReservedSoft: Color(0xFF4C1D95),
    ring: Color(0xFF0F766E),
  );

  static const FnbPalette dark = FnbPalette(
    canvas: Color(0xFF0B1120),
    surface: Color(0xFF121A2B),
    surfaceMuted: Color(0xFF1A2436),
    line: Color(0xFF263247),
    lineStrong: Color(0xFF64748B),
    fg: Color(0xFFE8EDF5),
    fgMuted: Color(0xFFA3B0C2),
    primary: Color(0xFF2DD4BF),
    onPrimary: Color(0xFF042F2E),
    primarySoft: Color(0xFF0F3B38),
    onPrimarySoft: Color(0xFF99F6E4),
    success: Color(0xFF4ADE80),
    onSuccess: Color(0xFF052E16),
    successSoft: Color(0xFF0E2F1D),
    onSuccessSoft: Color(0xFF86EFAC),
    warning: Color(0xFFFBBF24),
    onWarning: Color(0xFF422006),
    warningSoft: Color(0xFF3A2A0A),
    onWarningSoft: Color(0xFFFCD34D),
    danger: Color(0xFFF87171),
    onDanger: Color(0xFF450A0A),
    dangerSoft: Color(0xFF3B1418),
    onDangerSoft: Color(0xFFFCA5A5),
    info: Color(0xFF60A5FA),
    onInfo: Color(0xFF0B1B3A),
    infoSoft: Color(0xFF14264A),
    onInfoSoft: Color(0xFF93C5FD),
    reserved: Color(0xFFA78BFA),
    onReserved: Color(0xFF1E1038),
    reservedSoft: Color(0xFF251C46),
    onReservedSoft: Color(0xFFC4B5FD),
    ring: Color(0xFF2DD4BF),
  );
}

/// 4-pt spacing scale (logical pixels).
abstract final class FnbSpacing {
  static const double s0 = 0;
  static const double s1 = 4;
  static const double s2 = 8;
  static const double s3 = 12;
  static const double s4 = 16;
  static const double s5 = 20;
  static const double s6 = 24;
  static const double s8 = 32;
  static const double s10 = 40;
  static const double s12 = 48;
  static const double s16 = 64;
}

abstract final class FnbRadii {
  static const double sm = 6;
  static const double md = 10;
  static const double lg = 14;
  static const double xl = 20;
  static const double full = 9999;
}

/// Minimum touch targets: 44 (iOS) / 48 (Material) / 56 for busy POS screens.
abstract final class FnbTouchTarget {
  static const double min = 44;
  static const double comfortable = 48;
  static const double pos = 56;
}

abstract final class FnbTypeScale {
  static const double xs = 12;
  static const double sm = 14;
  static const double md = 16;
  static const double lg = 18;
  static const double xl = 20;
  static const double xl2 = 24;
  static const double xl3 = 30;
}

/// Status tones. A status is always shown with icon + label, never colour alone.
enum FnbTone { neutral, primary, success, warning, danger, info, reserved }

const Map<String, FnbTone> kTableStatusTones = {
  'available': FnbTone.success,
  'occupied': FnbTone.info,
  'awaiting_payment': FnbTone.warning,
  'reserved': FnbTone.reserved,
};

const Map<String, FnbTone> kKitchenStatusTones = {
  'pending': FnbTone.warning,
  'preparing': FnbTone.info,
  'ready': FnbTone.success,
  'served': FnbTone.neutral,
  'voided': FnbTone.danger,
};
