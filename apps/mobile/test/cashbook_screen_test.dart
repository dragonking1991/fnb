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
import 'package:fnb_mobile/features/cashbook/cashbook_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _category = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5c';
const _me = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5d';
const _other = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5e';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'en');
}

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

Map<String, Object?> _entry(String id, String createdBy) => {
  'id': id,
  'branchId': _branch,
  'kind': 'out',
  'categoryId': _category,
  'categoryName': 'Supplies',
  'amountVnd': 20000,
  'method': 'cash',
  'occurredOn': '2026-12-08',
  'reason': 'Buy ice',
  'status': 'pending',
  'createdBy': createdBy,
  'createdAt': '2026-12-08T03:00:00Z',
  'approvedBy': null,
};

Future<void> _mount(
  WidgetTester tester,
  Future<http.Response> Function(http.Request) handler, {
  required Set<String> permissions,
}) async {
  final api = ApiClient(
    baseUrl: Uri.parse('https://api.test'),
    tokens: MemoryTokenStore(),
    httpClient: MockClient(handler),
  );
  final container = ProviderContainer(
    retry: (count, error) => null,
    overrides: [
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      preferencesProvider.overrideWith(_English.new),
      apiClientProvider.overrideWithValue(api),
      realtimeProvider.overrideWithValue(null),
      appConfigProvider.overrideWith(
        (ref) async => AppConfig(
          industryKey: 'fnb',
          tenantName: 'Demo',
          userId: _me,
          userDisplayName: 'Me',
          roles: const [],
          permissions: permissions,
          branches: const [Branch(id: _branch, name: 'Main')],
          modules: const {'cashbook'},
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
        home: const Scaffold(body: CashbookScreen()),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('lost entry response keeps the draft and retries the same payload and key', (
    tester,
  ) async {
    final writes = <http.Request>[];
    await _mount(tester, permissions: const {'cashbook.create'}, (request) async {
      if (request.method == 'POST') {
        writes.add(request);
        if (writes.length == 1) throw http.ClientException('lost response');
        return _json(_entry(_other, _me), 201);
      }
      if (request.url.path.endsWith('/categories')) {
        return _json({
          'categories': [
            {'id': _category, 'kind': 'out', 'name': 'Supplies', 'isActive': true, 'version': 1},
          ],
        });
      }
      return _json({
        'entries': [_entry(_other, _me)],
        'nextCursor': null,
      });
    });
    expect(find.text('You only see entries you recorded.'), findsOneWidget);
    // Own pending entries never offer approval.
    expect(find.text('Approve'), findsNothing);

    await tester.tap(find.widgetWithText(DropdownButtonFormField<String>, 'Category'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Supplies').last);
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'Amount (VND)'), '20000');
    await tester.enterText(find.widgetWithText(TextField, 'Description'), 'Buy ice');
    await tester.ensureVisible(find.text('Submit for approval'));
    await tester.tap(find.text('Submit for approval'));
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextField>(find.widgetWithText(TextField, 'Description')).enabled,
      isFalse,
    );
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(writes.length, 2);
    expect(writes[1].body, writes[0].body);
    expect(writes[1].headers['idempotency-key'], writes[0].headers['idempotency-key']);
    final body = jsonDecode(writes[0].body) as Map<String, Object?>;
    expect(body['categoryId'], _category);
    expect(body['kind'], 'out');
    expect(find.text('Entry submitted. It counts once someone else approves it.'), findsOneWidget);
  });

  testWidgets('approver confirms a decision on entries recorded by someone else only', (
    tester,
  ) async {
    final decisions = <http.Request>[];
    await _mount(tester, permissions: const {'cashbook.approve', 'cashbook.view'}, (request) async {
      if (request.method == 'POST') {
        decisions.add(request);
        return _json({..._entry(_other, _other), 'status': 'approved', 'approvedBy': _me});
      }
      return _json({
        'entries': [_entry(_other, _other), _entry(_category, _me)],
        'nextCursor': null,
      });
    });
    expect(find.text('Approve'), findsOneWidget);
    await tester.tap(find.text('Approve'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();
    expect(decisions, hasLength(1));
    expect(decisions.single.url.path, endsWith('/cashbook/entries/$_other/decision'));
    expect(jsonDecode(decisions.single.body), {'status': 'approved'});
    expect(decisions.single.headers['idempotency-key'], isNotEmpty);
  });
}
