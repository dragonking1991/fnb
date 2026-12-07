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
import 'package:fnb_mobile/features/tables/table_bill.dart';
import 'package:fnb_mobile/features/tables/table_bill_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '11111111-1111-4111-8111-111111111111';
const _table = '22222222-2222-4222-8222-222222222222';
const _round = '33333333-3333-4333-8333-333333333333';
const _qrRound = '44444444-4444-4444-8444-444444444444';
const _latte = '55555555-5555-4555-8555-555555555555';
const _espresso = '66666666-6666-4666-8666-666666666666';
const _product = '77777777-7777-4777-8777-777777777777';
const _option = '88888888-8888-4888-8888-888888888888';

const _billPath = '/v1/branches/$_branch/tables/$_table/bill';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(locale: 'en', themeMode: ThemeMode.light);
}

Map<String, Object?> _line(
  String id,
  String name,
  int quantity,
  int price, {
  String status = 'pending',
  String? voidReason,
  List<Object?> options = const [],
}) => {
  'id': id,
  'productId': _product,
  'name': name,
  'unitPriceVnd': price,
  'quantity': quantity,
  'note': null,
  'kitchenStatus': status,
  'voidReason': voidReason,
  'options': options,
};

/// Round 1 (open, v2): 2 × Latte (L +5k) and a voided Espresso.
/// Round 2: a guest's QR order still awaiting confirmation (not billed).
Map<String, Object?> _bill() => {
  'table': {'id': _table, 'name': 'T1', 'status': 'occupied'},
  'orders': [
    {
      'id': _round,
      'code': 'A001',
      'status': 'open',
      'tableId': _table,
      'subtotalVnd': 100000,
      'discountVnd': 0,
      'totalVnd': 100000,
      'paidVnd': 0,
      'version': 2,
      'createdAt': '2025-01-01T00:00:00Z',
      'items': [
        _line(
          _latte,
          'Latte',
          2,
          45000,
          options: [
            {'optionId': _option, 'name': 'L', 'groupName': 'Size', 'priceVnd': 5000},
          ],
        ),
        _line(_espresso, 'Espresso', 1, 30000, status: 'voided', voidReason: 'Wrong dish'),
      ],
    },
    {
      'id': _qrRound,
      'code': 'A002',
      'status': 'pending_confirmation',
      'tableId': _table,
      'subtotalVnd': 30000,
      'discountVnd': 0,
      'totalVnd': 30000,
      'paidVnd': 0,
      'version': 1,
      'createdAt': '2025-01-01T00:05:00Z',
      'items': [_line('99999999-9999-4999-8999-999999999999', 'Espresso', 1, 30000)],
    },
  ],
  'subtotalVnd': 100000,
  'discountVnd': 0,
  'totalVnd': 100000,
  'paidVnd': 0,
  'dueVnd': 100000,
};

typedef _Post = ({String path, Map<String, Object?> body, String? key});

Future<ProviderContainer> _pump(
  WidgetTester tester, {
  required Set<String> permissions,
  required http.Response Function(_Post post) onPost,
  void Function()? onBill,
}) async {
  tester.view
    ..physicalSize = const Size(1080, 2400)
    ..devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  final client = MockClient((request) async {
    if (request.method == 'GET') {
      expect(request.url.path, _billPath);
      onBill?.call();
      return http.Response(jsonEncode(_bill()), 200);
    }
    return onPost((
      path: request.url.path,
      body: jsonDecode(request.body) as Map<String, Object?>,
      key: request.headers['idempotency-key'],
    ));
  });
  final container = ProviderContainer(
    overrides: [
      preferencesProvider.overrideWith(_English.new),
      realtimeProvider.overrideWithValue(null),
      appConfigProvider.overrideWith(
        (_) async => AppConfig(
          industryKey: 'fnb',
          tenantName: 'Demo',
          userDisplayName: 'Cashier',
          roles: const [],
          permissions: permissions,
          branches: const [Branch(id: _branch, name: 'Main')],
          modules: const {'tables'},
          nav: const [],
          textOverrides: const {},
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
        home: const TableBillScreen(branchId: _branch, tableId: _table),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return container;
}

const _cashier = {
  'order.view',
  'order.create',
  'menu.view',
  'order.update',
  'order.split_merge',
  'table.transfer',
  'payment.collect',
  'shift.open',
};

void main() {
  test('the snapshot names payable rounds only; options count in each unit', () {
    final bill = TableBill.fromJson(_bill());
    expect(bill.snapshot, [
      {'orderId': _round, 'version': 2},
    ]);
    expect(bill.hasPendingQr, isTrue);
    final latte = bill.rounds.first.lines.first;
    expect(latte.totalVnd, 100000);
    expect(bill.rounds.first.liveLines, hasLength(1));
    expect(bill.rounds.first.canSplit, isFalse);
  });

  test('suggests the exact amount, then the next larger notes', () {
    expect(cashSuggestions(185000), [185000, 200000, 500000]);
    expect(cashSuggestions(200000), [200000, 500000]);
    expect(cashSuggestions(0), isEmpty);
  });

  testWidgets('takes a partial cash tender against the rounds on screen', (tester) async {
    final posts = <_Post>[];
    await _pump(
      tester,
      permissions: _cashier,
      onPost: (post) {
        posts.add(post);
        return http.Response(
          jsonEncode({
            'amountVnd': 60000,
            'changeVnd': 40000,
            'remainingVnd': 40000,
            'tableReleased': false,
          }),
          200,
        );
      },
    );
    expect(find.text('Round A001'), findsOneWidget);
    expect(find.textContaining('Voided · Wrong dish'), findsOneWidget);
    expect(find.textContaining('awaiting confirmation'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Take payment'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'Amount for this tender'), '60000');
    await tester.enterText(find.widgetWithText(TextField, 'Cash received'), '100000');
    await tester.pumpAndSettle();
    expect(find.text('Change'), findsOneWidget);
    await tester.tap(find.byWidgetPredicate((w) => w is FilledButton && w.onPressed != null).last);
    await tester.pumpAndSettle();

    expect(posts.single.path, '/v1/branches/$_branch/tables/$_table/payments');
    expect(posts.single.key, isNotNull);
    expect(posts.single.body, {
      'rounds': [
        {'orderId': _round, 'version': 2},
      ],
      'method': 'cash',
      'amountVnd': 60000,
      'receivedCashVnd': 100000,
    });
    expect(find.textContaining('Remaining'), findsOneWidget);
  });

  testWidgets('a wrong approver password is shown in the sheet; a corrected one voids', (
    tester,
  ) async {
    final posts = <_Post>[];
    await _pump(
      tester,
      permissions: _cashier,
      onPost: (post) {
        posts.add(post);
        return posts.length == 1
            ? http.Response(jsonEncode({'code': 'approval_invalid'}), 403)
            : http.Response('{}', 200);
      },
    );
    await tester.tap(find.byTooltip('Void · Latte'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'Void reason'), 'Guest left');
    await tester.enterText(find.widgetWithText(TextField, 'Approver username'), ' Manager ');
    await tester.enterText(find.widgetWithText(TextField, 'Approver password'), 'wrong');
    await tester.tap(find.widgetWithText(FilledButton, 'Void item'));
    await tester.pumpAndSettle();
    expect(find.text('The approver’s username or password is incorrect.'), findsOneWidget);

    await tester.enterText(find.widgetWithText(TextField, 'Approver password'), 'right');
    await tester.tap(find.widgetWithText(FilledButton, 'Void item'));
    await tester.pumpAndSettle();

    expect(posts, hasLength(2));
    expect(posts.last.path, '/v1/branches/$_branch/orders/$_round/items/$_latte/void');
    expect(posts.last.body, {
      'version': 2,
      'reason': 'Guest left',
      'approval': {'username': 'manager', 'password': 'right'},
    });
    expect(find.text('Approver'), findsNothing);
    expect(find.text('Latte voided'), findsOneWidget);
  });

  testWidgets('a bill changed elsewhere closes the sheet and reloads', (tester) async {
    var loads = 0;
    await _pump(
      tester,
      permissions: _cashier,
      onBill: () => loads++,
      onPost: (_) => http.Response(jsonEncode({'code': 'bill_changed'}), 409),
    );
    expect(loads, 1);
    await tester.tap(find.widgetWithText(OutlinedButton, 'Discount'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'Discount percent (0–100)'), '10');
    await tester.pumpAndSettle();
    expect(find.text('−₫10,000'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, 'Discount reason'), 'Regular');
    await tester.enterText(find.widgetWithText(TextField, 'Approver username'), 'manager');
    await tester.enterText(find.widgetWithText(TextField, 'Approver password'), 'secret');
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pumpAndSettle();

    expect(find.text('Discount reason'), findsNothing);
    expect(find.textContaining('The table’s bill just changed'), findsNothing);
    expect(find.textContaining('changed on another device'), findsOneWidget);
    expect(loads, 2);
  });

  testWidgets('a waiter can order more but not take payment, split or move', (tester) async {
    await _pump(
      tester,
      permissions: const {'order.view', 'order.create', 'menu.view', 'order.update'},
      onPost: (_) => fail('no request expected'),
    );
    expect(find.widgetWithText(OutlinedButton, 'Order more'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Take payment'), findsNothing);
    expect(find.text('Split bill'), findsNothing);
    expect(find.byTooltip('More actions'), findsNothing);
  });
}
