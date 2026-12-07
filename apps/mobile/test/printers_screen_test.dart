import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/printing/printer_client.dart';
import 'package:fnb_mobile/core/printing/printer_settings.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/settings/printers_screen.dart';
import 'package:material_ui/material_ui.dart';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(locale: 'en', themeMode: ThemeMode.light);
}

/// Keeps settings in memory instead of the device store.
class _MemoryPrinters extends PrinterSettingsController {
  @override
  PrinterSettings build() => const PrinterSettings(raster: false);

  @override
  Future<void> setHubEnabled({required bool enabled}) async =>
      state = PrinterSettings(hubEnabled: enabled, raster: state.raster, printers: state.printers);

  @override
  Future<void> setPrinter(PrinterRole role, PrinterConfig printer) async => state = PrinterSettings(
    hubEnabled: state.hubEnabled,
    raster: state.raster,
    printers: {...state.printers, role: printer},
  );
}

void main() {
  testWidgets('saves a LAN printer with the shop paper width; the hub says why it cannot run', (
    tester,
  ) async {
    tester.view
      ..physicalSize = const Size(1080, 2400)
      ..devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    final sent = <String>[];
    final container = ProviderContainer(
      overrides: [
        preferencesProvider.overrideWith(_English.new),
        realtimeProvider.overrideWithValue(null),
        printerSettingsProvider.overrideWith(_MemoryPrinters.new),
        printerSendProvider.overrideWithValue((target, _) async => sent.add(target.host)),
        appConfigProvider.overrideWith(
          (_) async => const AppConfig(
            industryKey: 'fnb',
            tenantName: 'Demo',
            userDisplayName: 'Manager',
            roles: [],
            permissions: {'printer.manage'},
            branches: [Branch(id: '11111111-1111-4111-8111-111111111111', name: 'Main')],
            modules: {'printing'},
            moduleSettings: {
              'printing': {'paperWidthMm': 58},
            },
            nav: [],
            textOverrides: {},
            configVersion: '1',
          ),
        ),
      ],
    );
    addTearDown(container.dispose);
    await container.read(appConfigProvider.future);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: buildTheme(Brightness.light),
          home: const Scaffold(body: PrintersScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Use this device as the print hub'));
    await tester.pumpAndSettle();
    expect(find.textContaining('someone who can take payments'), findsOneWidget);

    await tester.tap(find.text('Kitchen'));
    await tester.pumpAndSettle();
    expect(tester.widget<SegmentedButton<int>>(find.byType(SegmentedButton<int>)).selected, {
      58,
    }, reason: 'a new printer starts at the paper width set for the shop');
    final address = find.widgetWithText(TextFormField, 'IP address');
    await tester.enterText(address, '8.8.8.8');
    await tester.tap(find.widgetWithText(OutlinedButton, 'Test print'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Only printers on the local network'), findsOneWidget);
    expect(sent, isEmpty);

    await tester.enterText(address, '192.168.1.21');
    await tester.tap(find.widgetWithText(OutlinedButton, 'Test print'));
    await tester.pumpAndSettle();
    expect(sent, ['192.168.1.21']);
    expect(find.text('Test ticket sent'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pumpAndSettle();
    expect(find.byType(SegmentedButton<int>), findsNothing);
    expect(container.read(printerSettingsProvider)[PrinterRole.kitchen]?.paperMm, 58);
    expect(find.text('192.168.1.21 · 58 mm'), findsOneWidget);
  });
}
