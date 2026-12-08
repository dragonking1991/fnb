import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/customers/customers_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _id = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'en');
}

Map<String, Object?> _customer({int version = 1, String name = 'Lan'}) => {
  'id': _id,
  'name': name,
  'phone': '+84912345678',
  'tags': ['VIP'],
  'notes': 'Prefers mornings',
  'messagingConsent': false,
  'version': version,
  'consentUpdatedAt': '2026-12-08T00:00:00Z',
};

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

AppConfig _config({bool edit = true, bool enabled = true, bool view = true}) => AppConfig(
  industryKey: 'fnb',
  tenantName: 'Demo',
  userDisplayName: 'Staff',
  roles: const [],
  branches: const [],
  nav: const [],
  permissions: {if (view) 'customer.view', if (edit) 'customer.edit'},
  modules: {if (enabled) 'customers'},
  textOverrides: const {},
  configVersion: '1',
);

Future<ProviderContainer> _mount(
  WidgetTester tester,
  Future<http.Response> Function(http.Request) handler, {
  AppConfig? config,
}) async {
  final api = ApiClient(
    baseUrl: Uri.parse('https://api.test'),
    tokens: MemoryTokenStore(),
    httpClient: MockClient(handler),
  );
  final container = ProviderContainer(
    overrides: [
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      preferencesProvider.overrideWith(_English.new),
      apiClientProvider.overrideWithValue(api),
      appConfigProvider.overrideWith((ref) async => config ?? _config()),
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
        home: const Scaffold(body: CustomersScreen()),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return container;
}

void main() {
  testWidgets('search encodes spaces, accents and plus; paging keeps the applied search', (
    tester,
  ) async {
    final requests = <http.Request>[];
    await _mount(tester, (request) async {
      requests.add(request);
      return _json({
        'customers': [_customer()],
        'nextCursor': request.url.queryParameters['after'] == null ? _id : null,
      });
    });
    await tester.enterText(find.byType(TextField).first, 'Đặng Lan +84');
    await tester.tap(find.text('Search'));
    await tester.pumpAndSettle();
    expect(requests.last.url.queryParameters['q'], 'Đặng Lan +84');
    await tester.ensureVisible(find.text('Next page'));
    await tester.tap(find.text('Next page'));
    await tester.pumpAndSettle();
    expect(requests.last.url.queryParameters, containsPair('after', _id));
    expect(requests.last.url.queryParameters['q'], 'Đặng Lan +84');
    await tester.tap(find.text('First page'));
    await tester.pumpAndSettle();
    expect(requests.last.url.queryParameters.containsKey('after'), isFalse);
  });

  testWidgets('disabled module or missing view permission makes no customer request', (
    tester,
  ) async {
    var requests = 0;
    for (final config in [_config(enabled: false), _config(view: false)]) {
      await _mount(tester, (_) async {
        requests++;
        return _json({});
      }, config: config);
      expect(find.text('Add customer'), findsNothing);
    }
    expect(requests, 0);
  });

  testWidgets('view-only access can inspect but cannot edit or save', (tester) async {
    await _mount(
      tester,
      (_) async => _json({
        'customers': [_customer()],
        'nextCursor': null,
      }),
      config: _config(edit: false),
    );
    expect(find.text('Add customer'), findsNothing);
    await tester.tap(find.text('Lan'));
    await tester.pumpAndSettle();
    expect(find.text('Save'), findsNothing);
    expect(tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).onChanged, isNull);
    expect(tester.widget<TextFormField>(find.byType(TextFormField).first).enabled, isFalse);
  });

  testWidgets('create sends explicit consent false by default and refreshes saved data', (
    tester,
  ) async {
    Map<String, Object?>? saved;
    await _mount(tester, (request) async {
      if (request.method == 'POST') {
        saved = jsonDecode(request.body) as Map<String, Object?>;
        return _json(_customer(name: 'New customer'));
      }
      return _json({
        'customers': saved == null ? <Object?>[] : [_customer(name: 'New customer')],
        'nextCursor': null,
      });
    });
    await tester.tap(find.text('Add customer'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).at(0), 'New customer');
    await tester.enterText(find.byType(TextFormField).at(1), '0912345678');
    await tester.ensureVisible(find.text('Save'));
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(saved, containsPair('messagingConsent', false));
    expect(saved!.containsKey('version'), isFalse);
    expect(find.text('New customer'), findsOneWidget);
  });

  testWidgets('conflict keeps edits until explicit reload and then uses fresh version', (
    tester,
  ) async {
    final versions = <int>[];
    await _mount(tester, (request) async {
      if (request.method == 'PATCH') {
        final body = jsonDecode(request.body) as Map<String, Object?>;
        versions.add(body['version']! as int);
        if (versions.length == 1) {
          return _json({'code': 'conflict', 'detail': 'stale_version'}, 409);
        }
        return _json(_customer(version: 3));
      }
      if (request.url.path == '/v1/customers/$_id') {
        return _json(_customer(version: 2, name: 'Updated elsewhere'));
      }
      return _json({
        'customers': [_customer()],
        'nextCursor': null,
      });
    });
    await tester.tap(find.text('Lan'));
    await tester.pumpAndSettle();
    final name = tester.widget<TextFormField>(find.byType(TextFormField).first).controller!;
    await tester.enterText(find.byType(TextFormField).first, 'My edits');
    await tester.ensureVisible(find.text('Save'));
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(name.text, 'My edits');
    await tester.ensureVisible(find.text('Save'));
    expect(
      tester.widget<FilledButton>(find.widgetWithText(FilledButton, 'Save')).onPressed,
      isNull,
    );
    await tester.ensureVisible(find.text('Discard changes and reload'));
    await tester.tap(find.text('Discard changes and reload'));
    await tester.pumpAndSettle();
    expect(name.text, 'Updated elsewhere');
    await tester.ensureVisible(find.text('Save'));
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(versions, [1, 2]);
  });

  testWidgets('invalid list response shows an error and retry loads saved customers', (
    tester,
  ) async {
    var valid = false;
    await _mount(
      tester,
      (_) async => _json(
        valid
            ? {
                'customers': [_customer()],
                'nextCursor': null,
              }
            : {'customers': 'invalid', 'nextCursor': null},
      ),
    );
    expect(find.text('Lan'), findsNothing);
    valid = true;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Lan'), findsOneWidget);
  });

  testWidgets('phone conflict keeps entered fields and explicit messaging consent', (tester) async {
    Map<String, Object?>? saved;
    await _mount(tester, (request) async {
      if (request.method == 'POST') {
        saved = jsonDecode(request.body) as Map<String, Object?>;
        return _json({'code': 'conflict', 'detail': 'customer_phone_taken'}, 409);
      }
      return _json({'customers': <Object?>[], 'nextCursor': null});
    });
    await tester.tap(find.text('Add customer'));
    await tester.pumpAndSettle();
    final name = tester.widget<TextFormField>(find.byType(TextFormField).first).controller!;
    await tester.enterText(find.byType(TextFormField).at(0), 'My customer');
    await tester.enterText(find.byType(TextFormField).at(1), '0912345678');
    await tester.ensureVisible(find.byType(CheckboxListTile));
    await tester.tap(find.byType(CheckboxListTile));
    await tester.ensureVisible(find.text('Save'));
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(saved, containsPair('messagingConsent', true));
    expect(name.text, 'My customer');
    expect(
      find.text('A customer already uses this phone number. Search for the existing record.'),
      findsOneWidget,
    );
  });
}
