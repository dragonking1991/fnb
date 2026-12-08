import 'dart:ui' show PlatformDispatcher;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart' show ThemeMode;
import 'package:shared_preferences/shared_preferences.dart';

import '../../generated/i18n.g.dart';
import '../../generated/modules.g.dart';

/// Surfaces this app can run as; the admin surface is the web app.
const List<AppSurface> kDeviceSurfaces = [
  AppSurface.pos,
  AppSurface.waiter,
  AppSurface.kds,
  AppSurface.owner,
];

/// Non-sensitive, per-device settings (tokens live in [SecureTokenStore]).
abstract final class PrefKeys {
  static const theme = 'fnb.theme';
  static const locale = 'fnb.locale';
  static const surface = 'fnb.surface';
  static const oneHand = 'fnb.accessibility.oneHand';
  static const largeText = 'fnb.accessibility.largeText';
  static const pinnedNavigation = 'fnb.navigation.pins';
  static const printerHost = 'fnb.printer.host';
  static const printerPaper = 'fnb.printer.paper';
  static const kitchenPrinterHost = 'fnb.printer.kitchen.host';
  static const kitchenPrinterPaper = 'fnb.printer.kitchen.paper';
  static const barPrinterHost = 'fnb.printer.bar.host';
  static const barPrinterPaper = 'fnb.printer.bar.paper';
  static const printHub = 'fnb.print.hub';
  static const printRaster = 'fnb.print.raster';
  static const kitchenAutoRead = 'fnb.kitchen.autoRead';
  static const frequentItems = 'fnb.orders.frequent';
  static const all = {
    theme,
    locale,
    surface,
    oneHand,
    largeText,
    pinnedNavigation,
    printerHost,
    printerPaper,
    kitchenPrinterHost,
    kitchenPrinterPaper,
    barPrinterHost,
    barPrinterPaper,
    printHub,
    printRaster,
    kitchenAutoRead,
    frequentItems,
  };
}

class Preferences {
  const Preferences({
    required this.themeMode,
    required this.locale,
    this.surface,
    this.oneHand = false,
    this.largeText = false,
  });

  final ThemeMode themeMode;
  final String locale;
  final AppSurface? surface;
  final bool oneHand;
  final bool largeText;

  Preferences copyWith({ThemeMode? themeMode, String? locale, bool? oneHand, bool? largeText}) =>
      Preferences(
        themeMode: themeMode ?? this.themeMode,
        locale: locale ?? this.locale,
        surface: surface,
        oneHand: oneHand ?? this.oneHand,
        largeText: largeText ?? this.largeText,
      );
}

/// Overridden in `main()` with an instance limited to [PrefKeys.all].
final sharedPreferencesProvider = Provider<SharedPreferencesWithCache>(
  (ref) => throw UnimplementedError('sharedPreferencesProvider must be overridden'),
);

final preferencesProvider = NotifierProvider<PreferencesController, Preferences>(
  PreferencesController.new,
);

class PreferencesController extends Notifier<Preferences> {
  SharedPreferencesWithCache get _store => ref.read(sharedPreferencesProvider);

  @override
  Preferences build() {
    final store = ref.watch(sharedPreferencesProvider);
    final themes = {for (final mode in ThemeMode.values) mode.name: mode};
    final surfaces = {for (final surface in kDeviceSurfaces) surface.name: surface};
    return Preferences(
      themeMode: themes[store.getString(PrefKeys.theme)] ?? ThemeMode.system,
      locale:
          _supported(store.getString(PrefKeys.locale)) ??
          _supported(PlatformDispatcher.instance.locale.languageCode) ??
          kDefaultLocale,
      surface: surfaces[store.getString(PrefKeys.surface)],
      oneHand: store.getBool(PrefKeys.oneHand) ?? false,
      largeText: store.getBool(PrefKeys.largeText) ?? false,
    );
  }

  static String? _supported(String? locale) =>
      locale != null && kSupportedLocales.contains(locale) ? locale : null;

  Future<void> setThemeMode(ThemeMode mode) async {
    await _store.setString(PrefKeys.theme, mode.name);
    state = state.copyWith(themeMode: mode);
  }

  Future<void> setLocale(String locale) async {
    if (_supported(locale) == null) return;
    await _store.setString(PrefKeys.locale, locale);
    state = state.copyWith(locale: locale);
  }

  Future<void> setOneHand(bool value) async {
    await _store.setBool(PrefKeys.oneHand, value);
    state = state.copyWith(oneHand: value);
  }

  Future<void> setLargeText(bool value) async {
    await _store.setBool(PrefKeys.largeText, value);
    state = state.copyWith(largeText: value);
  }

  Future<void> setSurface(AppSurface? surface) async {
    if (surface != null && !kDeviceSurfaces.contains(surface)) return;
    if (surface == null) {
      await _store.remove(PrefKeys.surface);
    } else {
      await _store.setString(PrefKeys.surface, surface.name);
    }
    state = Preferences(
      themeMode: state.themeMode,
      locale: state.locale,
      surface: surface,
      oneHand: state.oneHand,
      largeText: state.largeText,
    );
  }
}
