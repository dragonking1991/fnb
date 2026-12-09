import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/network/pending_orders.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/speech/speaker.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/tables/momo_sheet.dart';
import 'package:fnb_mobile/features/tables/table_bill.dart';
import 'package:fnb_mobile/features/tables/table_bill_screen.dart';
import 'package:fnb_mobile/features/tables/vietqr_sheet.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

const _branch = '11111111-1111-4111-8111-111111111111';
const _table = '22222222-2222-4222-8222-222222222222';
const _round = '33333333-3333-4333-8333-333333333333';
const _qrRound = '44444444-4444-4444-8444-444444444444';
const _latte = '55555555-5555-4555-8555-555555555555';
const _espresso = '66666666-6666-4666-8666-666666666666';
const _momoId = '77777777-7777-4777-8777-777777777777';

Map<String, Object?> _momo({String status = 'pending'}) => {
  'id': _momoId,
  'status': status,
  'amountVnd': 100000,
  'orderVersion': 2,
  'expiresAt': DateTime.now().add(const Duration(minutes: 9, seconds: 30)).toIso8601String(),
  'qrCode': '00020101021226110007vn.momo38${'0' * 40}',
  'payUrl': 'https://test-payment.momo.vn/pay/x',
  'deeplink': null,
  'sandbox': false,
};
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

/// Round 1 (open, v[version]): 2 × Latte (L +5k) and a voided Espresso.
/// Round 2: a guest's QR order still awaiting confirmation (not billed).
Map<String, Object?> _bill({int version = 2}) => {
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
      'version': version,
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

class _RecordingSpeaker implements Speaker {
  @override
  final ValueNotifier<bool> speaking = ValueNotifier(false);
  final readings = <({String text, String locale})>[];
  bool available = true;
  bool stopFails = false;
  int stops = 0;

  @override
  Future<bool> speak(String text, {required String locale}) async {
    readings.add((text: text, locale: locale));
    speaking.value = available;
    return available;
  }

  @override
  Future<void> stop() async {
    stops++;
    if (stopFails) throw Exception('Device stop failed');
    speaking.value = false;
  }
}

Future<ProviderContainer> _pump(
  WidgetTester tester, {
  required Set<String> permissions,
  required http.Response Function(_Post post) onPost,
  void Function()? onBill,
  Map<String, Object?> Function()? bill,
  Set<String> modules = const {'tables'},
  RealtimeClient? realtime,
  Speaker? speaker,
}) async {
  tester.view
    ..physicalSize = const Size(1080, 2400)
    ..devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  final client = MockClient((request) async {
    if (request.method == 'GET') {
      expect(request.url.path, _billPath);
      onBill?.call();
      return http.Response(jsonEncode((bill ?? _bill)()), 200);
    }
    return onPost((
      path: request.url.path,
      body: jsonDecode(request.body) as Map<String, Object?>,
      key: request.headers['idempotency-key'],
    ));
  });
  final container = ProviderContainer(
    overrides: [
      if (speaker != null) speakerProvider.overrideWithValue(speaker),
      preferencesProvider.overrideWith(_English.new),
      realtimeProvider.overrideWithValue(realtime),
      appConfigProvider.overrideWith(
        (_) async => AppConfig(
          industryKey: 'fnb',
          tenantName: 'Demo',
          userDisplayName: 'Cashier',
          roles: const [],
          permissions: permissions,
          branches: const [Branch(id: _branch, name: 'Main')],
          modules: modules,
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

const _payload =
    '00020101021238570010A00000072701270006970436011300123456789010208QRIBFTTA'
    '53037045406100000';

Map<String, Object?> _intent({int version = 2, String code = 'FNBK7Q2M9X4TA'}) => {
  'id': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'code': code,
  'amountVnd': 100000,
  'orderVersion': version,
  'expiresAt': DateTime.now().toUtc().add(const Duration(minutes: 10)).toIso8601String(),
  'qrPayload': _payload,
  'bank': {
    'bin': '970436',
    'name': 'Vietcombank',
    'accountNumber': '0011223344',
    'accountName': 'CONG TY FNB',
  },
};

RealtimeClient _realtime() {
  final realtime = RealtimeClient(
    baseUrl: Uri.parse('http://api.test'),
    surface: 'pos',
    accessToken: () async => null,
  );
  addTearDown(realtime.dispose);
  return realtime;
}

void main() {
  testWidgets('guest total explicitly reports a device voice stop failure', (tester) async {
    final speaker = _RecordingSpeaker();
    await _pump(
      tester,
      permissions: _cashier,
      onPost: (_) => throw StateError('guest total must not send payments'),
      speaker: speaker,
    );
    await tester.tap(find.byTooltip('Show total to guest'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Read total aloud'));
    await tester.pumpAndSettle();
    speaker.stopFails = true;
    await tester.tap(find.text('Stop reading'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Could not stop the device voice'), findsOneWidget);
    speaker.stopFails = false;
  });

  testWidgets(
    'guest total reads the current amount, stops on bill changes and reports missing voices',
    (tester) async {
      var due = 100000;
      final speaker = _RecordingSpeaker();
      final container = await _pump(
        tester,
        permissions: _cashier,
        onPost: (_) => throw StateError('guest total must not send payments'),
        bill: () => _bill()..['dueVnd'] = due,
        speaker: speaker,
      );
      await tester.tap(find.byTooltip('Show total to guest'));
      await tester.pumpAndSettle();
      expect(
        tester.widget<Text>(find.byKey(const ValueKey('guest-total-amount'))).data,
        '₫100,000',
      );
      await tester.tap(find.text('Read total aloud'));
      await tester.pumpAndSettle();
      expect(speaker.readings.single, (
        text: 'The amount due is 100000 Vietnamese dong.',
        locale: 'en-US',
      ));
      expect(find.text('Stop reading'), findsOneWidget);
      due = 40000;
      container.invalidate(tableBillProvider((branchId: _branch, tableId: _table)));
      await container.read(tableBillProvider((branchId: _branch, tableId: _table)).future);
      await tester.pumpAndSettle();
      expect(speaker.speaking.value, isFalse);
      expect(tester.widget<Text>(find.byKey(const ValueKey('guest-total-amount'))).data, '₫40,000');
      speaker.available = false;
      await tester.tap(find.text('Read total aloud'));
      await tester.pumpAndSettle();
      expect(speaker.readings.last.text, contains('40000'));
      expect(find.textContaining('Could not read aloud'), findsOneWidget);
      final before = speaker.stops;
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(speaker.stops, greaterThan(before));
    },
  );

  testWidgets(
    'payments are never queued or retried automatically; an explicit retry keeps its key',
    (tester) async {
      final posts = <_Post>[];
      final container = await _pump(
        tester,
        permissions: _cashier,
        onPost: (post) {
          posts.add(post);
          throw http.ClientException('offline');
        },
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Take payment'));
      await tester.pumpAndSettle();
      await tester.enterText(find.widgetWithText(TextField, 'Cash received'), '100000');
      await tester.tap(
        find.byWidgetPredicate((w) => w is FilledButton && w.onPressed != null).last,
      );
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 30));
      expect(posts, hasLength(1));
      expect(container.read(pendingOrdersProvider), isEmpty);
      await tester.tap(
        find.byWidgetPredicate((w) => w is FilledButton && w.onPressed != null).last,
      );
      await tester.pumpAndSettle();
      expect(posts, hasLength(2));
      expect(posts.last.key, posts.first.key);
      expect(posts.last.body, posts.first.body);
    },
  );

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
    var haptics = 0;
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (
      call,
    ) async {
      if (call.method == 'HapticFeedback.vibrate') haptics++;
      return null;
    });
    addTearDown(
      () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        null,
      ),
    );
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
    expect(find.text('VietQR'), findsNothing, reason: 'the vietqr module is off');
    expect(find.byTooltip('Print bill'), findsNothing, reason: 'the printing module is off');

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
    expect(haptics, 1);
  });

  testWidgets('a bill of free items closes the table with a zero tender', (tester) async {
    final posts = <_Post>[];
    await _pump(
      tester,
      permissions: _cashier,
      bill: () => _bill()..['dueVnd'] = 0,
      onPost: (post) {
        posts.add(post);
        return http.Response(
          jsonEncode({'amountVnd': 0, 'changeVnd': 0, 'remainingVnd': 0, 'tableReleased': false}),
          200,
        );
      },
    );
    await tester.tap(find.widgetWithText(FilledButton, 'Take payment'));
    await tester.pumpAndSettle();
    expect(find.textContaining('only free items'), findsOneWidget);
    expect(find.widgetWithText(TextField, 'Cash received'), findsNothing);
    await tester.tap(find.widgetWithText(FilledButton, 'Close table (nothing due)'));
    await tester.pumpAndSettle();
    expect(posts.single.body, {
      'rounds': [
        {'orderId': _round, 'version': 2},
      ],
      'method': 'cash',
      'amountVnd': 0,
      'receivedCashVnd': 0,
    });
  });

  testWidgets('void waits five seconds and undo or closing prevents any request', (tester) async {
    final posts = <_Post>[];
    await _pump(
      tester,
      permissions: _cashier,
      onPost: (post) {
        posts.add(post);
        return http.Response('{}', 200);
      },
    );
    await tester.tap(find.byTooltip('Void · Latte'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'Void reason'), 'Wrong dish');
    await tester.enterText(find.widgetWithText(TextField, 'Approver username'), 'manager');
    await tester.enterText(find.widgetWithText(TextField, 'Approver password'), 'approved');
    await tester.tap(find.widgetWithText(FilledButton, 'Void item'));
    await tester.pump(const Duration(milliseconds: 4999));
    expect(posts, isEmpty);
    await tester.tap(find.widgetWithText(FilledButton, 'Undo'));
    await tester.pump(const Duration(seconds: 6));
    expect(posts, isEmpty);
    expect(find.text('Void reason'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Void item'));
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.byTooltip('Close'));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 6));
    expect(posts, isEmpty);
    expect(find.text('Void reason'), findsNothing);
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
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(find.text('The approver’s username or password is incorrect.'), findsOneWidget);

    await tester.enterText(find.widgetWithText(TextField, 'Approver password'), 'right');
    await tester.tap(find.widgetWithText(FilledButton, 'Void item'));
    await tester.pump(const Duration(seconds: 5));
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

  testWidgets('Print bill retries a lost request with its key and reloads a changed bill', (
    tester,
  ) async {
    final posts = <_Post>[];
    var loads = 0;
    final replies = <http.Response Function()>[
      () => throw http.ClientException('connection reset'),
      () => http.Response(jsonEncode({'code': 'bill_changed'}), 409),
      () => http.Response(
        jsonEncode({
          'jobId': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          'copy': 1,
          'hubOnline': false,
        }),
        201,
      ),
    ];
    await _pump(
      tester,
      permissions: _cashier,
      modules: const {'tables', 'printing'},
      onBill: () => loads++,
      onPost: (post) {
        posts.add(post);
        return replies.removeAt(0)();
      },
    );
    Future<void> printBill() async {
      await tester.tap(find.byTooltip('Print bill'));
      await tester.pumpAndSettle();
    }

    Future<void> dismissToast() async {
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
    }

    await printBill();
    expect(find.textContaining('Could not save'), findsOneWidget);
    await dismissToast();
    await printBill();
    expect(find.textContaining('changed on another device'), findsOneWidget);
    expect(loads, 2);
    await dismissToast();
    await printBill();
    expect(find.textContaining('No print hub is online'), findsOneWidget);

    expect(posts.map((post) => post.path).toSet(), {
      '/v1/branches/$_branch/tables/$_table/print-bill',
    });
    expect(posts.first.body, {
      'rounds': [
        {'orderId': _round, 'version': 2},
      ],
    });
    expect(posts[1].key, posts[0].key, reason: 'the same bill after a lost response');
    expect(posts[2].key, isNot(posts[1].key), reason: 'a new request once the server answered');
  });

  test('a VietQR intent is checked field by field before it is shown', () {
    final intent = PaymentIntent.fromJson(_intent());
    expect(intent.bankName, 'Vietcombank');
    expect(intent.orderVersion, 2);
    for (final broken in [
      {..._intent(), 'qrPayload': '$_payload\n'},
      {..._intent(), 'code': 'fnb-1'},
      {..._intent(), 'amountVnd': 0},
      {
        ..._intent(),
        'bank': {'bin': '970436', 'accountNumber': '00-11', 'accountName': 'X'},
      },
    ]) {
      expect(() => PaymentIntent.fromJson(broken), throwsFormatException);
    }
  });

  test('a code goes stale when its round changes amount or leaves the bill', () {
    final intent = PaymentIntent.fromJson(_intent());
    expect(freshnessOf(intent, _round, TableBill.fromJson(_bill())), IntentFreshness.fresh);
    expect(
      freshnessOf(intent, _round, TableBill.fromJson(_bill(version: 3))),
      IntentFreshness.changed,
    );
    expect(freshnessOf(intent, _qrRound, TableBill.fromJson(_bill())), IntentFreshness.closed);
    final now = DateTime.utc(2025);
    expect(formatCountdown(now, now.add(const Duration(minutes: 9, seconds: 5))), '09:05');
    expect(formatCountdown(now, now.subtract(const Duration(seconds: 1))), '00:00');
  });

  testWidgets('VietQR shows the exact code and closes only on the bank confirmation', (
    tester,
  ) async {
    final realtime = _realtime();
    final posts = <_Post>[];
    await _pump(
      tester,
      permissions: _cashier,
      modules: const {'tables', 'vietqr'},
      realtime: realtime,
      onPost: (post) {
        posts.add(post);
        return http.Response(jsonEncode(_intent()), 201);
      },
    );
    await tester.tap(find.text('VietQR'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(posts.single.path, '/v1/branches/$_branch/orders/$_round/payment-intents');
    expect(posts.single.body, isEmpty);
    expect(find.byType(QrImageView), findsOneWidget);
    expect(find.text('FNBK7Q2M9X4TA'), findsOneWidget);
    expect(find.text('0011223344'), findsOneWidget);
    expect(find.textContaining('Expires in 09:'), findsOneWidget);

    // A cash tender on the same round elsewhere is not this transfer.
    realtime.debugReceive(
      const RealtimeEvent('payment.succeeded', {
        'branchId': _branch,
        'orderId': _round,
        'amountVnd': 100000,
        'method': 'cash',
      }),
    );
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byType(QrImageView), findsOneWidget);

    realtime.debugReceive(
      const RealtimeEvent('payment.succeeded', {
        'branchId': _branch,
        'orderId': _round,
        'amountVnd': 100000,
        'method': 'bank_transfer',
      }),
    );
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byType(QrImageView), findsNothing);
    expect(find.text('Received ₫100,000 by transfer'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Close'));
    await tester.pumpAndSettle();
    expect(find.text('Received ₫100,000 by transfer'), findsOneWidget);
    expect(posts, hasLength(1));
  });

  testWidgets('a VietQR code for an outdated amount is hidden until renewed', (tester) async {
    var version = 2;
    final posts = <_Post>[];
    await _pump(
      tester,
      permissions: _cashier,
      modules: const {'tables', 'vietqr'},
      bill: () => _bill(version: version),
      onPost: (post) {
        posts.add(post);
        final intent = _intent(version: version);
        // An item lands right after the first code is issued.
        version = 3;
        return http.Response(jsonEncode(intent), 201);
      },
    );
    await tester.tap(find.text('VietQR'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.byType(QrImageView), findsNothing);
    expect(find.textContaining('The round changed'), findsOneWidget);
    expect(find.textContaining('review queue'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'New code'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(posts, hasLength(2));
    expect(find.byType(QrImageView), findsOneWidget);
  });

  testWidgets('VietQR without a live payout account explains what to do', (tester) async {
    await _pump(
      tester,
      permissions: _cashier,
      modules: const {'tables', 'vietqr'},
      onPost: (_) => http.Response(
        jsonEncode({
          'code': 'validation_failed',
          'errors': [
            {'path': 'bankAccountId', 'message': 'no_active_payout_account'},
          ],
        }),
        422,
      ),
    );
    await tester.tap(find.text('VietQR'));
    await tester.pumpAndSettle();
    expect(find.textContaining('No payout account is live yet'), findsOneWidget);
    expect(find.byType(QrImageView), findsNothing);
  });

  test('a MoMo payment is checked field by field before it is shown', () {
    final payment = MomoPayment.fromJson(_momo());
    expect(payment.amountVnd, 100000);
    expect(payment.sandbox, isFalse);
    for (final broken in [
      {..._momo(), 'qrCode': 'momo\nqr-payload-0001'},
      {..._momo(), 'status': 'paid'},
      {..._momo(), 'amountVnd': 0},
      {..._momo(), 'sandbox': 'no'},
    ]) {
      expect(() => MomoPayment.fromJson(broken), throwsFormatException);
    }
  });

  testWidgets('MoMo shows the QR and settles from a status check when the IPN is late', (
    tester,
  ) async {
    final realtime = _realtime();
    final posts = <_Post>[];
    await _pump(
      tester,
      permissions: _cashier,
      modules: const {'tables', 'momo'},
      realtime: realtime,
      onPost: (post) {
        posts.add(post);
        final checking = post.path.endsWith('/check');
        return http.Response(
          jsonEncode(_momo(status: checking ? 'succeeded' : 'pending')),
          checking ? 200 : 201,
        );
      },
    );
    expect(find.text('VietQR'), findsNothing);
    await tester.tap(find.text('MoMo'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(posts.single.path, '/v1/branches/$_branch/orders/$_round/momo-payments');
    expect(find.byType(QrImageView), findsOneWidget);
    expect(find.textContaining('Expires in 09:'), findsOneWidget);

    // A VietQR transfer for the same round is not this MoMo payment.
    realtime.debugReceive(
      const RealtimeEvent('payment.succeeded', {
        'branchId': _branch,
        'orderId': _round,
        'amountVnd': 100000,
        'method': 'bank_transfer',
      }),
    );
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byType(QrImageView), findsOneWidget);

    await tester.tap(find.widgetWithText(OutlinedButton, 'Check status'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(posts.last.path, '/v1/branches/$_branch/orders/$_round/momo-payments/$_momoId/check');
    expect(find.byType(QrImageView), findsNothing);
    expect(find.text('Received ₫100,000 by MoMo'), findsOneWidget);
  });

  testWidgets('a waiter can order more but not take payment, split or move', (tester) async {
    await _pump(
      tester,
      permissions: const {'order.view', 'order.create', 'menu.view', 'order.update'},
      onPost: (_) => fail('no request expected'),
    );
    expect(find.widgetWithText(OutlinedButton, 'Order more'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Take payment'), findsNothing);
    expect(find.text('VietQR'), findsNothing);
    expect(find.text('Split bill'), findsNothing);
    expect(find.byTooltip('More actions'), findsNothing);
  });
}
