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
import 'package:fnb_mobile/features/reports/reports_screen.dart';
import 'package:fnb_mobile/features/shifts/cash_vouchers_screen.dart';
import 'package:fnb_mobile/features/shifts/shift_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _id = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5c';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'en');
}

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

Future<void> _mount(
  WidgetTester tester,
  Widget screen,
  Future<http.Response> Function(http.Request) handler, {
  Set<String> permissions = const {
    'dashboard.view',
    'report.view',
    'cash_voucher.create',
    'shift.open',
  },
  Set<String> modules = const {'reports', 'shifts'},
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
      currentShiftProvider.overrideWith(
        (ref, branch) async => const ShiftInfo(_id, 100000, null, null),
      ),
      appConfigProvider.overrideWith(
        (ref) async => AppConfig(
          industryKey: 'fnb',
          tenantName: 'Demo',
          userDisplayName: 'Owner',
          roles: const [],
          permissions: permissions,
          branches: const [Branch(id: _branch, name: 'Main')],
          modules: modules,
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
        home: Scaffold(body: screen),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('switching between owner sections starts and stops overview polling', (tester) async {
    final overview = ValueNotifier(false);
    addTearDown(overview.dispose);
    var requests = 0;
    await _mount(
      tester,
      ValueListenableBuilder(
        valueListenable: overview,
        builder: (context, value, child) => ReportsScreen(overview: value),
      ),
      (request) async {
        requests++;
        return _json(
          request.url.path.endsWith('/dashboard')
              ? {
                  'day': '2026-12-08',
                  'timezone': 'Asia/Ho_Chi_Minh',
                  'generatedAt': '2026-12-08T07:00:00Z',
                  'netReceiptsVnd': 0,
                  'paidOrders': 0,
                  'openTables': 0,
                }
              : {
                  'from': '2026-12-08',
                  'to': '2026-12-08',
                  'collections': <Object?>[],
                  'shifts': <Object?>[],
                  'topProducts': <Object?>[],
                },
        );
      },
    );
    overview.value = true;
    await tester.pumpAndSettle();
    final beforePolling = requests;
    await tester.pump(const Duration(seconds: 31));
    await tester.pumpAndSettle();
    expect(requests, beforePolling + 1);
    overview.value = false;
    await tester.pumpAndSettle();
    final beforeStopped = requests;
    await tester.pump(const Duration(seconds: 31));
    await tester.pumpAndSettle();
    expect(requests, beforeStopped);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('owner overview reads real data, recovers errors, polls only while resumed', (
    tester,
  ) async {
    var requests = 0;
    await _mount(tester, const ReportsScreen(overview: true), (request) async {
      expect(request.url.path, '/v1/branches/$_branch/dashboard');
      requests++;
      if (requests == 1) return _json({'code': 'internal_error'}, 503);
      return _json({
        'day': '2026-12-08',
        'timezone': 'Asia/Ho_Chi_Minh',
        'generatedAt': '2026-12-08T07:00:00Z',
        'netReceiptsVnd': requests * 10000,
        'paidOrders': 2,
        'openTables': 3,
      });
    });
    expect(requests, 1);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.textContaining('20,000'), findsOneWidget);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    final before = requests;
    await tester.pump(const Duration(seconds: 35));
    expect(requests, before);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    await tester.pumpAndSettle();
    expect(requests, before + 1);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('reports show daily methods, shifts and top products without write requests', (
    tester,
  ) async {
    await _mount(tester, const ReportsScreen(), (request) async {
      expect(request.method, 'GET');
      expect(request.url.path, '/v1/branches/$_branch/reports/sales');
      expect(request.url.queryParameters['from'], isNotNull);
      return _json({
        'from': '2026-12-08',
        'to': '2026-12-08',
        'collections': [
          {'day': '2026-12-08', 'method': 'cash', 'amountVnd': 45000, 'transactions': 1},
        ],
        'shifts': [
          {'shiftId': _id, 'amountVnd': 45000},
        ],
        'topProducts': [
          {'name': 'Latte', 'quantity': 1},
        ],
      });
    });
    expect(find.textContaining('45,000'), findsWidgets);
    await tester.drag(find.byType(ListView).first, const Offset(0, -500));
    await tester.pumpAndSettle();
    expect(find.text('Latte'), findsOneWidget);
    expect(find.text(_id), findsOneWidget);
  });

  testWidgets('disabled reports and missing dashboard permission make no data request', (
    tester,
  ) async {
    var requests = 0;
    await _mount(tester, const ReportsScreen(), (_) async {
      requests++;
      return _json({});
    }, modules: {});
    await _mount(tester, const ReportsScreen(overview: true), (_) async {
      requests++;
      return _json({});
    }, permissions: {});
    expect(requests, 0);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('lost voucher response freezes fields and retries identical payload/key', (
    tester,
  ) async {
    final writes = <http.Request>[];
    await _mount(tester, const CashVouchersScreen(), (request) async {
      if (request.method == 'POST') {
        writes.add(request);
        if (writes.length == 1) throw http.ClientException('lost response');
        return _json({
          'id': _id,
          'kind': 'out',
          'amountVnd': 20000,
          'reason': 'Buy supplies',
          'status': 'pending',
        });
      }
      return _json({'vouchers': <Object?>[], 'nextCursor': null});
    });
    await tester.enterText(find.widgetWithText(TextField, 'Amount (VND)'), '20000');
    await tester.ensureVisible(find.widgetWithText(TextField, 'Reason'));
    await tester.enterText(find.widgetWithText(TextField, 'Reason'), 'Buy supplies');
    await tester.ensureVisible(find.text('Submit for approval'));
    await tester.tap(find.text('Submit for approval'));
    await tester.pumpAndSettle();
    expect(tester.widget<TextField>(find.widgetWithText(TextField, 'Reason')).enabled, isFalse);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(writes.length, 2);
    expect(writes[1].body, writes[0].body);
    expect(writes[1].headers['idempotency-key'], writes[0].headers['idempotency-key']);
    expect(
      find.text('Voucher submitted. It affects drawer cash only after approval.'),
      findsOneWidget,
    );
  });
}
