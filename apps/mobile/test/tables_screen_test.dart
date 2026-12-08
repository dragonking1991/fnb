import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/tables/tables_screen.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';

class _Vietnamese extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'vi');
}

AppConfig _config() => AppConfig.fromJson({
  'tenant': {'id': 't', 'code': 'demo', 'name': 'Cà Phê Demo', 'plan': 'pro', 'industryKey': 'fnb'},
  'user': {
    'id': 'u',
    'displayName': 'Phục vụ',
    'roles': [
      {'key': 'waiter', 'name': 'Phục vụ', 'isSystem': true},
    ],
  },
  'surface': 'pos',
  'permissions': ['table.view'],
  'branches': [
    {'id': _branch, 'name': 'Quận 1'},
  ],
  'modules': [
    {'key': 'tables', 'settings': <String, Object?>{}},
  ],
  'nav': [
    {
      'moduleKey': 'tables',
      'route': '/tables',
      'labelKey': 'nav.tables',
      'icon': 'layout-grid',
      'order': 10,
    },
  ],
  'textOverrides': {'vi': <String, Object?>{}, 'en': <String, Object?>{}},
  'configVersion': '1',
});

TableInfo _table(String name, String area) =>
    TableInfo(id: name, name: name, areaName: area, seats: 4, status: 'available');

void main() {
  testWidgets('empty tables explain the next step and allow an explicit refresh', (tester) async {
    var tables = <TableInfo>[];
    final container = ProviderContainer(
      overrides: [
        preferencesProvider.overrideWith(_Vietnamese.new),
        tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
        realtimeProvider.overrideWithValue(null),
        appConfigProvider.overrideWith((ref) async => _config()),
        tablesProvider.overrideWith((ref, branchId) async => tables),
      ],
    );
    addTearDown(container.dispose);
    await container.read(appConfigProvider.future);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: buildTheme(Brightness.light),
          home: const Scaffold(body: TablesScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('Nhờ quản lý thêm hoặc bật lại bàn'), findsOneWidget);
    expect(find.text('Quét QR mở bàn'), findsNothing);
    tables = [_table('B1', 'Tầng 1')];
    await tester.tap(find.text('Tải lại màn hình'));
    await tester.pumpAndSettle();
    expect(find.text('B1'), findsOneWidget);
  });

  testWidgets('shows every table again when the selected area is renamed or removed', (
    tester,
  ) async {
    var tables = [_table('B1', 'Tầng 1'), _table('B2', 'Sân vườn')];
    final container = ProviderContainer(
      overrides: [
        preferencesProvider.overrideWith(_Vietnamese.new),
        tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
        realtimeProvider.overrideWithValue(null),
        appConfigProvider.overrideWith((ref) async => _config()),
        tablesProvider.overrideWith((ref, branchId) async => tables),
      ],
    );
    addTearDown(container.dispose);
    await container.read(appConfigProvider.future);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: buildTheme(Brightness.light),
          home: const Scaffold(body: TablesScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(ChoiceChip, 'Sân vườn'));
    await tester.pumpAndSettle();
    expect(find.text('B1'), findsNothing);
    expect(find.text('B2'), findsOneWidget);

    // The manager renames the area on the web; floor.changed refreshes the list.
    tables = [_table('B1', 'Tầng 1'), _table('B2', 'Ban công')];
    container.invalidate(tablesProvider(_branch));
    await tester.pumpAndSettle();

    expect(find.text('B1'), findsOneWidget);
    expect(find.text('B2'), findsOneWidget);
    final all = tester.widget<ChoiceChip>(find.widgetWithText(ChoiceChip, 'Tất cả khu vực'));
    expect(all.selected, isTrue);
  });
}
