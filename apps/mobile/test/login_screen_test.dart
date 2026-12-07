import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/device_identity.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/auth/login_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

class _FixedPreferences extends PreferencesController {
  _FixedPreferences(this._initial);

  final Preferences _initial;

  @override
  Preferences build() => _initial;
}

Widget _app({
  required String locale,
  required Brightness brightness,
  required http.Client client,
  TokenStore? store,
  DeviceIdentityStore? identityStore,
}) {
  final tokens = store ?? MemoryTokenStore();
  final device =
      identityStore ??
      MemoryDeviceIdentityStore(
        const DeviceIdentity(
          id: '00000000-0000-4000-8000-000000000001',
          secret: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
          kind: 'pos',
        ),
      );
  return ProviderScope(
    overrides: [
      preferencesProvider.overrideWith(
        () => _FixedPreferences(Preferences(themeMode: ThemeMode.system, locale: locale)),
      ),
      tokenStoreProvider.overrideWithValue(tokens),
      deviceIdentityStoreProvider.overrideWithValue(device),
      apiClientProvider.overrideWithValue(
        ApiClient(baseUrl: Uri.parse('http://api.test/'), tokens: tokens, httpClient: client),
      ),
    ],
    child: MaterialApp(theme: buildTheme(brightness), home: const LoginScreen()),
  );
}

Future<void> _fillAndSubmit(WidgetTester tester) async {
  final fields = find.byType(TextFormField);
  await tester.enterText(fields.at(0), 'demo');
  await tester.enterText(fields.at(1), 'cashier');
  await tester.enterText(fields.at(2), 'secret-pass');
  await tester.tap(find.byType(FilledButton));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('renders in Vietnamese with the light theme', (tester) async {
    final client = MockClient((_) async => http.Response('{}', 500));
    await tester.pumpWidget(_app(locale: 'vi', brightness: Brightness.light, client: client));
    expect(find.text('Mã cửa hàng'), findsOneWidget);
    expect(find.text('Đăng nhập'), findsWidgets);
  });

  testWidgets('renders in English with the dark theme', (tester) async {
    final client = MockClient((_) async => http.Response('{}', 500));
    await tester.pumpWidget(_app(locale: 'en', brightness: Brightness.dark, client: client));
    await tester.pumpAndSettle();
    expect(find.text('Store code'), findsOneWidget);
    expect(find.text('Sign in'), findsWidgets);
  });

  testWidgets('validates required fields before calling the API', (tester) async {
    var calls = 0;
    final client = MockClient((_) async {
      calls++;
      return http.Response('{}', 500);
    });
    await tester.pumpWidget(_app(locale: 'en', brightness: Brightness.light, client: client));
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();
    expect(calls, 0);
  });

  testWidgets('shows a generic message for wrong credentials (no account enumeration)', (
    tester,
  ) async {
    final client = MockClient(
      (_) async => http.Response(jsonEncode({'code': 'invalid_credentials', 'status': 401}), 401),
    );
    await tester.pumpWidget(_app(locale: 'en', brightness: Brightness.light, client: client));
    await _fillAndSubmit(tester);
    expect(find.textContaining('incorrect'), findsOneWidget);
  });

  testWidgets('stores tokens securely after a successful sign-in', (tester) async {
    final store = MemoryTokenStore();
    final client = MockClient((request) async {
      expect(jsonDecode(request.body), {
        'tenantCode': 'demo',
        'username': 'cashier',
        'password': 'secret-pass',
        'deviceId': '00000000-0000-4000-8000-000000000001',
        'deviceSecret': 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      });
      return http.Response(
        jsonEncode({
          'tokenType': 'Bearer',
          'accessToken': 'at',
          'accessTokenExpiresAt': DateTime.now().add(const Duration(minutes: 15)).toIso8601String(),
          'refreshToken': 'rt',
          'refreshTokenExpiresAt': DateTime.now().add(const Duration(days: 30)).toIso8601String(),
        }),
        200,
      );
    });
    await tester.pumpWidget(
      _app(locale: 'vi', brightness: Brightness.light, client: client, store: store),
    );
    await _fillAndSubmit(tester);
    expect((await store.read())?.refreshToken, 'rt');
  });

  testWidgets('requires device enrollment before calling the login API', (tester) async {
    var calls = 0;
    final client = MockClient((_) async {
      calls++;
      return http.Response('{}', 500);
    });
    await tester.pumpWidget(
      _app(
        locale: 'en',
        brightness: Brightness.light,
        client: client,
        identityStore: MemoryDeviceIdentityStore(),
      ),
    );
    await _fillAndSubmit(tester);
    expect(calls, 0);
    expect(find.text('Activate this device before signing in.'), findsOneWidget);
  });
}
