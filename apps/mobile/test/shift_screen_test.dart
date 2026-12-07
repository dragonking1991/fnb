import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/shifts/shift_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '11111111-1111-4111-8111-111111111111';
const _shift = '22222222-2222-4222-8222-222222222222';

class _Preferences extends PreferencesController {
  @override
  Preferences build() => const Preferences(locale: 'en', themeMode: ThemeMode.light);
}

void main() {
  testWidgets('does not request drawer data without shift access', (tester) async {
    var requests = 0;
    final client = MockClient((request) async {
      requests++;
      return http.Response('{}', 200);
    });
    final container = ProviderContainer(
      overrides: [
        preferencesProvider.overrideWith(_Preferences.new),
        appConfigProvider.overrideWith(
          (_) async => const AppConfig(
            industryKey: 'fnb',
            tenantName: 'Demo',
            userDisplayName: 'Waiter',
            roles: [],
            permissions: {},
            branches: [Branch(id: _branch, name: 'Main')],
            modules: {},
            nav: [],
            textOverrides: {},
            configVersion: '1',
          ),
        ),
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
          home: const Scaffold(body: ShiftScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    expect(requests, 0);
  });

  testWidgets('shows expected cash only after a committed blind close; retries reuse the key', (
    tester,
  ) async {
    var closed = false;
    final keys = <String?>[];
    final client = MockClient((request) async {
      if (request.method == 'POST') {
        expect(request.url.path, '/v1/branches/$_branch/shifts/$_shift/close');
        expect(jsonDecode(request.body), {'countedCashVnd': 189000});
        keys.add(request.headers['idempotency-key']);
        if (keys.length == 1) throw http.ClientException('offline');
        closed = true;
      }
      return http.Response(
        jsonEncode(
          closed && request.method == 'GET'
              ? null
              : {
                  'id': _shift,
                  'status': closed ? 'closed' : 'open',
                  'openingCashVnd': 100000,
                  'expectedCashVnd': closed ? 190000 : null,
                  'countedCashVnd': closed ? 189000 : null,
                },
        ),
        200,
      );
    });
    final container = ProviderContainer(
      overrides: [
        preferencesProvider.overrideWith(_Preferences.new),
        appConfigProvider.overrideWith(
          (_) async => const AppConfig(
            industryKey: 'fnb',
            tenantName: 'Demo',
            userDisplayName: 'Cashier',
            roles: [],
            permissions: {'shift.open', 'shift.close'},
            branches: [Branch(id: _branch, name: 'Main')],
            modules: {'shifts'},
            nav: [],
            textOverrides: {},
            configVersion: '1',
          ),
        ),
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
          home: const Scaffold(body: ShiftScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('Expected cash:'), findsNothing);
    await tester.enterText(find.byType(TextField), '189000');
    await tester.tap(find.widgetWithText(FilledButton, 'Close shift'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Expected cash:'), findsNothing);
    expect(find.textContaining('Could not save the shift.'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Close shift'));
    await tester.pumpAndSettle();
    expect(keys, hasLength(2));
    expect(keys.first, isNotNull);
    expect(keys.last, keys.first);
    expect(find.textContaining('Expected cash:'), findsOneWidget);
    expect(find.text('Shift closed'), findsOneWidget);
  });
}
