import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/device_identity.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/setup/device_enrollment_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

class _FixedPreferences extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.system, locale: 'en');
}

Widget _app({required http.Client client, required DeviceIdentityStore identities}) {
  final tokens = MemoryTokenStore();
  return ProviderScope(
    overrides: [
      preferencesProvider.overrideWith(_FixedPreferences.new),
      tokenStoreProvider.overrideWithValue(tokens),
      deviceIdentityStoreProvider.overrideWithValue(identities),
      apiClientProvider.overrideWithValue(
        ApiClient(baseUrl: Uri.parse('http://api.test/'), tokens: tokens, httpClient: client),
      ),
    ],
    child: MaterialApp(theme: buildTheme(Brightness.light), home: const DeviceEnrollmentScreen()),
  );
}

void main() {
  testWidgets('stores the returned device identity after successful activation', (tester) async {
    final identities = MemoryDeviceIdentityStore();
    final client = MockClient((request) async {
      expect(request.url.path, '/v1/devices/enroll');
      expect(jsonDecode(request.body), {'tenantCode': 'demo', 'code': '1234567890'});
      return http.Response(
        jsonEncode({
          'deviceId': '00000000-0000-4000-8000-000000000001',
          'deviceSecret': 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
          'branchId': '00000000-0000-4000-8000-000000000002',
          'kind': 'pos',
        }),
        200,
      );
    });
    await tester.pumpWidget(_app(client: client, identities: identities));
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'demo');
    await tester.enterText(fields.at(1), '1234567890');
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();

    expect((await identities.read())?.id, '00000000-0000-4000-8000-000000000001');
    expect(find.text('Device activated. Sign in with your staff account.'), findsOneWidget);
  });
}
