import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/treatment_packages/treatment_packages_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _customer = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5c';
const _package = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5d';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'en');
}

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});
const _row = {
  'id': _package,
  'name': 'Facial',
  'customerName': 'Lan',
  'sessions': 5,
  'sessionsRemaining': 4,
  'priceVnd': 500000,
  'status': 'active',
  'expiresOn': null,
};
Future<void> _mount(
  WidgetTester tester,
  Future<http.Response> Function(http.Request) handler, {
  bool enabled = true,
}) async {
  final api = ApiClient(
    baseUrl: Uri.parse('https://api.test'),
    tokens: MemoryTokenStore(),
    httpClient: MockClient(handler),
  );
  final container = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      preferencesProvider.overrideWith(_English.new),
      apiClientProvider.overrideWithValue(api),
      appConfigProvider.overrideWith(
        (ref) async => AppConfig(
          industryKey: 'spa',
          tenantName: 'Demo',
          userDisplayName: 'Owner',
          roles: const [],
          permissions: const {'customer.view', 'treatment_package.view', 'treatment_package.sell'},
          branches: const [Branch(id: _branch, name: 'Main')],
          modules: {'customers', if (enabled) 'treatment_packages'},
          nav: const [],
          textOverrides: const {},
          configVersion: '1',
        ),
      ),
    ],
  );
  addTearDown(() {
    container.dispose();
    api.close();
  });
  await container.read(appConfigProvider.future);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(
        theme: buildTheme(Brightness.light),
        home: const Scaffold(body: TreatmentPackagesScreen()),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('shows remaining sessions and retries a lost sale with the same payload and key', (
    tester,
  ) async {
    final writes = <http.Request>[];
    await _mount(tester, (request) async {
      if (request.method == 'POST') {
        writes.add(request);
        if (writes.length == 1) throw http.ClientException('lost response');
        return _json(_row, 201);
      }
      if (request.url.path.endsWith('/customers')) {
        return _json({
          'customers': [
            {
              'id': _customer,
              'name': 'Lan',
              'phone': '+84912345678',
              'tags': <String>[],
              'notes': '',
              'messagingConsent': false,
              'version': 1,
            },
          ],
          'nextCursor': null,
        });
      }
      return _json({
        'packages': [_row],
        'nextCursor': null,
      });
    });
    await tester.enterText(find.widgetWithText(TextField, 'Find customer'), 'Lan');
    await tester.tap(find.text('Search'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(DropdownButtonFormField<String>, 'Customer'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Lan · +84912345678').last);
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'Package name'), 'Facial');
    await tester.enterText(find.widgetWithText(TextField, 'sessions'), '5');
    await tester.enterText(find.widgetWithText(TextField, 'Price (VND)'), '500000');
    await tester.ensureVisible(find.text('Sell a package'));
    await tester.tap(find.text('Sell a package'));
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextField>(find.widgetWithText(TextField, 'Package name')).enabled,
      isFalse,
    );
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(writes, hasLength(2));
    expect(writes[1].body, writes[0].body);
    expect(writes[1].headers['idempotency-key'], writes[0].headers['idempotency-key']);
    expect(find.text('Package sale recorded.'), findsOneWidget);
  });

  testWidgets('disabled module sends no request', (tester) async {
    final requests = <http.Request>[];
    await _mount(tester, enabled: false, (request) async {
      requests.add(request);
      return _json({
        'packages': [_row],
        'nextCursor': null,
      });
    });
    expect(requests, isEmpty);
  });
}
