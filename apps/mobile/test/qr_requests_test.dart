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
import 'package:fnb_mobile/features/orders/qr_requests_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '11111111-1111-4111-8111-111111111111';
const _order = '22222222-2222-4222-8222-222222222222';
const _item = '33333333-3333-4333-8333-333333333333';

class _Preferences extends PreferencesController {
  @override
  Preferences build() => const Preferences(locale: 'en', themeMode: ThemeMode.light);
}

Future<void> _open(
  WidgetTester tester,
  http.Client client, {
  bool permitted = true,
  RealtimeClient? realtime,
}) async {
  final config = AppConfig(
    industryKey: 'fnb',
    tenantName: 'Demo',
    userDisplayName: 'Waiter',
    roles: const [],
    permissions: permitted ? {'qr_ordering.confirm', 'order.view'} : {},
    branches: const [Branch(id: _branch, name: 'Main')],
    modules: {'qr_ordering', 'orders'},
    nav: const [],
    textOverrides: const {},
    configVersion: '1',
  );
  final container = ProviderContainer(
    overrides: [
      preferencesProvider.overrideWith(_Preferences.new),
      appConfigProvider.overrideWith((_) async => config),
      realtimeProvider.overrideWithValue(realtime),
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
        home: const Scaffold(body: QrRequestsScreen()),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

http.Response _json(Object body) => http.Response(jsonEncode(body), 200);

Map<String, Object?> _pending() => {
  'id': _order,
  'code': '261207-0001',
  'tableName': 'B1',
  'totalVnd': 45000,
  'version': 2,
};

void main() {
  testWidgets('reviews notes/options and retries confirmation with the same key', (tester) async {
    final keys = <String?>[];
    var confirmed = false;
    final client = MockClient((request) async {
      if (request.url.path.endsWith('/pending-qr')) return _json(confirmed ? [] : [_pending()]);
      if (request.method == 'POST') {
        expect(request.url.path, '/v1/branches/$_branch/orders/$_order/confirm');
        expect(jsonDecode(request.body), {'version': 2});
        keys.add(request.headers['idempotency-key']);
        if (keys.length == 1) throw http.ClientException('offline');
        confirmed = true;
        return _json({'status': 'open'});
      }
      return _json({
        'version': 2,
        'totalVnd': 45000,
        'status': 'pending_confirmation',
        'items': [
          {
            'id': _item,
            'name': 'Latte',
            'quantity': 1,
            'note': 'No sugar',
            'kitchenStatus': 'pending',
            'options': [
              {'name': 'Large', 'groupName': 'Size'},
            ],
          },
        ],
      });
    });
    await _open(tester, client);
    await tester.tap(find.text('B1'));
    await tester.pumpAndSettle();
    expect(find.text('Size: Large\nNo sugar'), findsOneWidget);
    await tester.tap(find.text('Confirm & send to kitchen'));
    await tester.pumpAndSettle();
    expect(
      find.text('Could not confirm. Try again; the same request will not be sent twice.'),
      findsOneWidget,
    );
    await tester.tap(find.text('Confirm & send to kitchen'));
    await tester.pumpAndSettle();
    expect(keys, hasLength(2));
    expect(keys.first, isNotNull);
    expect(keys.last, keys.first);
    expect(find.text('No orders waiting for confirmation.'), findsOneWidget);
  });

  testWidgets('reloads requests when realtime reconnects and does not load without access', (
    tester,
  ) async {
    var gets = 0;
    final realtime = RealtimeClient(
      baseUrl: Uri.parse('http://api.test'),
      surface: 'waiter',
      accessToken: () async => null,
    );
    addTearDown(realtime.dispose);
    final client = MockClient((_) async {
      gets++;
      return _json([]);
    });
    await _open(tester, client, realtime: realtime);
    expect(gets, 1);
    realtime.status.value = RealtimeStatus.online;
    await tester.pumpAndSettle();
    expect(gets, 2);
    await tester.pumpWidget(const SizedBox());
    await _open(tester, client, permitted: false);
    expect(gets, 2);
    expect(find.text('Your account has no access to this mode yet.'), findsOneWidget);
  });
}
