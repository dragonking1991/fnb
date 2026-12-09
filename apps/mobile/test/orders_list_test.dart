import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/orders/orders_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '11111111-1111-4111-8111-111111111111';
const _paid = '22222222-2222-4222-8222-222222222222';
const _cancelled = '33333333-3333-4333-8333-333333333333';
const _item = '44444444-4444-4444-8444-444444444444';

class _Preferences extends PreferencesController {
  @override
  Preferences build() => const Preferences(locale: 'en', themeMode: ThemeMode.light);
}

Map<String, Object?> _order(String id, String code, String status, {int paid = 0}) => {
  'id': id,
  'code': code,
  'source': 'pos',
  'status': status,
  'tableName': 'T1',
  'itemCount': 2,
  'totalVnd': 90000,
  'paidVnd': paid,
  'createdByName': 'Cashier',
  'createdAt': '2026-12-08T03:15:00.000Z',
  'closedAt': null,
};

void main() {
  testWidgets('lists today, filters by status and opens the order detail', (tester) async {
    final client = MockClient((request) async {
      if (request.url.path == '/v1/branches/$_branch/orders') {
        return http.Response(
          jsonEncode({
            'day': '2026-12-08',
            'timezone': 'Asia/Ho_Chi_Minh',
            'truncated': false,
            'orders': [
              _order(_paid, '261208-0002', 'paid', paid: 90000),
              _order(_cancelled, '261208-0001', 'cancelled'),
            ],
          }),
          200,
        );
      }
      expect(request.url.path, '/v1/branches/$_branch/orders/$_paid');
      return http.Response(
        jsonEncode({
          'version': 3,
          'totalVnd': 90000,
          'status': 'paid',
          'items': [
            {'id': _item, 'name': 'Latte', 'quantity': 2, 'kitchenStatus': 'voided'},
          ],
        }),
        200,
      );
    });
    const config = AppConfig(
      industryKey: 'fnb',
      tenantName: 'Demo',
      userDisplayName: 'Cashier',
      roles: [],
      permissions: {'order.view'},
      branches: [Branch(id: _branch, name: 'Main')],
      modules: {'orders'},
      nav: [],
      textOverrides: {},
      configVersion: '1',
    );
    final container = ProviderContainer(
      overrides: [
        preferencesProvider.overrideWith(_Preferences.new),
        appConfigProvider.overrideWith((_) async => config),
        realtimeProvider.overrideWithValue(null as RealtimeClient?),
        apiClientProvider.overrideWithValue(
          ApiClient(
            baseUrl: Uri.parse('http://api.test'),
            tokens: MemoryTokenStore(),
            httpClient: client,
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
          home: const Scaffold(body: OrdersScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('2 orders · collected'), findsOneWidget);
    expect(find.text('T1 · 261208-0002'), findsOneWidget);
    expect(find.text('T1 · 261208-0001'), findsOneWidget);

    await tester.tap(find.text('Paid').first);
    await tester.pumpAndSettle();
    expect(find.text('T1 · 261208-0001'), findsNothing);

    await tester.tap(find.text('In progress'));
    await tester.pumpAndSettle();
    expect(find.text('No orders match this filter.'), findsOneWidget);

    await tester.tap(find.text('All'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('T1 · 261208-0002'));
    await tester.pumpAndSettle();
    expect(find.text('2 × Latte'), findsOneWidget);
    expect(find.text('Voided'), findsOneWidget);
  });
}
