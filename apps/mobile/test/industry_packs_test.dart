import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/common/widgets.dart';
import 'package:fnb_mobile/features/industry_packs/industry_forms.dart';
import 'package:fnb_mobile/features/industry_packs/resources_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'en');
}

Future<void> _mount(
  WidgetTester tester,
  Widget child,
  Future<http.Response> Function(http.Request) handler,
) async {
  final client = ApiClient(
    baseUrl: Uri.parse('https://api.test'),
    tokens: MemoryTokenStore(),
    httpClient: MockClient(handler),
  );
  final container = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      preferencesProvider.overrideWith(_English.new),
      apiClientProvider.overrideWithValue(client),
      appConfigProvider.overrideWith(
        (ref) async => const AppConfig(
          tenantName: 'Demo',
          userDisplayName: 'Owner',
          industryKey: 'clinic',
          roles: [],
          permissions: {'resource.view', 'resource.manage'},
          branches: [Branch(id: '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b', name: 'Main')],
          modules: {},
          nav: [],
          textOverrides: {},
          configVersion: '1',
        ),
      ),
    ],
  );
  addTearDown(() {
    container.dispose();
    client.close();
  });
  await container.read(appConfigProvider.future);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(
        theme: buildTheme(Brightness.light),
        home: Scaffold(body: child),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'clinical draft is masked after backgrounding and retries the exact uncertain write',
    (tester) async {
      final writes = <http.Request>[];
      await _mount(
        tester,
        Builder(
          builder: (context) => TextButton(
            onPressed: () => editIndustry(
              context,
              title: 'industry.note',
              path: '/v1/notes',
              sensitive: true,
              fields: const [IndustryInput('text', 'industry.note', multiline: true)],
              body: (values) => {'text': values['text']},
            ),
            child: const Text('Open'),
          ),
        ),
        (request) async {
          writes.add(request);
          if (writes.length == 1) throw http.ClientException('lost response');
          return http.Response('{}', 201, headers: {'content-type': 'application/json'});
        },
      );
      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'Private observation');
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      expect(tester.widget<TextField>(find.byType(TextField)).enabled, isFalse);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(find.byType(TextField), findsNothing);
      await tester.tap(find.text('Reveal draft'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Retry same request'));
      await tester.pumpAndSettle();
      expect(writes, hasLength(2));
      expect(writes[1].body, writes[0].body);
      expect(writes[1].headers['idempotency-key'], writes[0].headers['idempotency-key']);
    },
  );

  testWidgets('weekday chips send selected days without free-text parsing', (tester) async {
    final writes = <http.Request>[];
    await _mount(
      tester,
      Builder(
        builder: (context) => TextButton(
          onPressed: () => editIndustry(
            context,
            title: 'industry.recurring',
            path: '/v1/windows',
            fields: const [
              IndustryInput('weekdays', 'industry.weekdays', type: IndustryInputType.weekdays),
            ],
            body: (values) => {'weekdays': values['weekdays']!.split(',').map(int.parse).toList()},
          ),
          child: const Text('Open'),
        ),
      ),
      (request) async {
        writes.add(request);
        return http.Response('{}', 201, headers: {'content-type': 'application/json'});
      },
    );
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Monday'));
    await tester.tap(find.text('Wednesday'));
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(jsonDecode(writes.single.body), {
      'weekdays': [1, 3],
    });
  });

  testWidgets('disabled resources screen makes no request', (tester) async {
    final requests = <http.Request>[];
    await _mount(tester, const ResourcesScreen(), (request) async {
      requests.add(request);
      return http.Response('{}', 200);
    });
    expect(requests, isEmpty);
    expect(find.byType(StateMessage), findsOneWidget);
  });
}
