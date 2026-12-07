import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../preferences/preferences.dart';
import 'printer_target.dart';

/// The printers a print hub can drive. Kitchen tickets go to the station that
/// makes the dish; bills and receipts (payment details) only to the cashier.
enum PrinterRole { cashier, kitchen, bar }

const Set<int> kPaperWidthsMm = {58, 80};

class PrinterConfig {
  const PrinterConfig({required this.target, required this.paperMm});

  final PrinterTarget target;
  final int paperMm;

  /// Printable dots per line at 203 dpi.
  int get dots => paperMm == 58 ? 384 : 576;

  /// Font A characters per line.
  int get columns => paperMm == 58 ? 32 : 48;
}

class PrinterSettings {
  const PrinterSettings({this.hubEnabled = false, this.raster = true, this.printers = const {}});

  final bool hubEnabled;

  /// Print as an image: keeps Vietnamese accents that text mode folds away.
  final bool raster;
  final Map<PrinterRole, PrinterConfig> printers;

  PrinterConfig? operator [](PrinterRole role) => printers[role];
}

const _hostKeys = {
  PrinterRole.cashier: PrefKeys.printerHost,
  PrinterRole.kitchen: PrefKeys.kitchenPrinterHost,
  PrinterRole.bar: PrefKeys.barPrinterHost,
};
const _paperKeys = {
  PrinterRole.cashier: PrefKeys.printerPaper,
  PrinterRole.kitchen: PrefKeys.kitchenPrinterPaper,
  PrinterRole.bar: PrefKeys.barPrinterPaper,
};

final printerSettingsProvider = NotifierProvider<PrinterSettingsController, PrinterSettings>(
  PrinterSettingsController.new,
);

/// Per-device printer setup. Stored addresses are parsed again on every read,
/// so a tampered preference can never point the hub outside the shop's LAN.
class PrinterSettingsController extends Notifier<PrinterSettings> {
  @override
  PrinterSettings build() {
    final store = ref.watch(sharedPreferencesProvider);
    final printers = <PrinterRole, PrinterConfig>{};
    for (final role in PrinterRole.values) {
      final target = PrinterTarget.tryParse(store.getString(_hostKeys[role]!) ?? '', 9100);
      final paper = store.getInt(_paperKeys[role]!);
      if (target != null) {
        printers[role] = PrinterConfig(
          target: target,
          paperMm: kPaperWidthsMm.contains(paper) ? paper! : 80,
        );
      }
    }
    return PrinterSettings(
      hubEnabled: store.getBool(PrefKeys.printHub) ?? false,
      raster: store.getBool(PrefKeys.printRaster) ?? true,
      printers: Map.unmodifiable(printers),
    );
  }

  Future<void> setHubEnabled({required bool enabled}) async {
    await ref.read(sharedPreferencesProvider).setBool(PrefKeys.printHub, enabled);
    ref.invalidateSelf();
  }

  Future<void> setRaster({required bool raster}) async {
    await ref.read(sharedPreferencesProvider).setBool(PrefKeys.printRaster, raster);
    ref.invalidateSelf();
  }

  Future<void> setPrinter(PrinterRole role, PrinterConfig printer) async {
    final store = ref.read(sharedPreferencesProvider);
    await store.setString(_hostKeys[role]!, printer.target.host);
    await store.setInt(_paperKeys[role]!, printer.paperMm);
    ref.invalidateSelf();
  }

  Future<void> removePrinter(PrinterRole role) async {
    final store = ref.read(sharedPreferencesProvider);
    await store.remove(_hostKeys[role]!);
    await store.remove(_paperKeys[role]!);
    ref.invalidateSelf();
  }
}
