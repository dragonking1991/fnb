import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/features/tables/table_qr_scanner.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '11111111-1111-4111-8111-111111111111';
const _table = '22222222-2222-4222-8222-222222222222';
const _qr = 'abcdefghijklmnopqrstuv_0123456789';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'en');
}

AppConfig _config() => AppConfig.fromJson({
  'tenant': {'id': 't', 'code': 'demo', 'name': 'Shop', 'plan': 'pro', 'industryKey': 'fnb'},
  'user': {'id': 'u', 'displayName': 'Waiter', 'roles': <Object?>[]},
  'surface': 'waiter',
  'permissions': ['table.view', 'order.view', 'order.create'],
  'branches': [
    {'id': _branch, 'name': 'Branch A'},
  ],
  'modules': [
    {'key': 'qr_ordering', 'settings': <String, Object?>{}},
  ],
  'nav': <Object?>[],
  'textOverrides': {'en': <String, Object?>{}, 'vi': <String, Object?>{}},
  'configVersion': '1',
});

void main() {
  test('extracts table tokens without following scanned URLs', () {
    const token = 'abcdefghijklmnopqrstuv_0123456789';
    expect(tableQrToken(token), token);
    expect(tableQrToken('https://order.example/t/$token'), token);
    expect(tableQrToken('http://localhost:3001/t/$token'), token);
    for (final invalid in [
      'https://order.example/t/short',
      'https://order.example/t/$token/other',
      'https://order.example/t/$token?redirect=other',
      'https://order.example/t/$token#other',
      'https://user:password@order.example/t/$token',
      'javascript:alert(1)',
      'file:///t/$token',
      'https://order.example/other/$token',
      'x' * 2049,
    ]) {
      expect(tableQrToken(invalid), isNull, reason: invalid);
    }
  });

  testWidgets('a pasted QR only opens the resolved table after confirmation', (tester) async {
    final requests = <http.Request>[];
    final client = MockClient((request) async {
      requests.add(request);
      return http.Response(
        jsonEncode({
          'branchId': _branch,
          'branchName': 'Branch A',
          'tableId': _table,
          'tableName': 'B1',
        }),
        200,
        headers: {'content-type': 'application/json'},
      );
    });
    final container = ProviderContainer(
      overrides: [
        preferencesProvider.overrideWith(_English.new),
        appConfigProvider.overrideWith((ref) async => _config()),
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
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const Scaffold(body: TableQrScanButton(branchId: _branch)),
        ),
        GoRoute(
          path: '/bill/:branchId/:tableId',
          builder: (_, _) => const Scaffold(body: Text('Resolved table bill')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Scan table QR'));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(SwitchListTile));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'https://other.example/t/$_qr');
    await tester.tap(find.text('Find table'));
    await tester.pumpAndSettle();
    expect(find.text('Open this table?'), findsOneWidget);
    expect(find.textContaining('Table B1 · Branch A'), findsOneWidget);
    expect(find.text('Resolved table bill'), findsNothing);
    expect(requests, hasLength(1));
    expect(requests.single.url.path, '/v1/branches/$_branch/tables/resolve-qr');
    expect(jsonDecode(requests.single.body), {'token': _qr});
    await tester.tap(find.text('Open table'));
    await tester.pumpAndSettle();
    expect(find.text('Resolved table bill'), findsOneWidget);
    expect(requests, hasLength(1));
  });
}
