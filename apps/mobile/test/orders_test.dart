import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/format/money.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/network/pending_orders.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/speech/speech_input.dart';
import 'package:fnb_mobile/core/speech/speech_reading.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/orders/draft_recovery.dart';
import 'package:fnb_mobile/features/orders/frequent_items.dart';
import 'package:fnb_mobile/features/orders/menu.dart';
import 'package:fnb_mobile/features/orders/order_cart.dart';
import 'package:fnb_mobile/features/orders/order_composer_screen.dart';
import 'package:fnb_mobile/features/orders/order_draft.dart';
import 'package:fnb_mobile/features/orders/quick_notes.dart';
import 'package:fnb_mobile/features/orders/voice_draft.dart';
import 'package:fnb_mobile/features/tables/tables_screen.dart';
import 'package:fnb_mobile/generated/order_rules.g.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _table = '7a2d3c4e-5f60-4718-9a2b-3c4d5e6f7a8b';
const _pho = '11111111-1111-4111-8111-111111111111';
const _tra = '22222222-2222-4222-8222-222222222222';
const _cafe = '33333333-3333-4333-8333-333333333333';
const _traSua = '44444444-4444-4444-8444-444444444444';
const _size = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1';
const _topping = 'c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2';
const _sizeM = 'd1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1';
const _sizeL = 'd2d2d2d2-d2d2-4d2d-8d2d-d2d2d2d2d2d2';
const _pearl = 'e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1';
const _jelly = 'e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e2';
const _pudding = 'e3e3e3e3-e3e3-4e3e-8e3e-e3e3e3e3e3e3';
const OrderTarget _target = (branchId: _branch, tableId: _table);

/// With [options], Trà sữa joins the drinks: a size (M or L, required) and up
/// to two toppings. The options in [optionsOut] are sold out.
Map<String, Object?> _menuJson({
  bool phoAvailable = true,
  bool options = false,
  Set<String> optionsOut = const {_pudding},
}) {
  Map<String, Object?> option(String id, String name, int price) => {
    'id': id,
    'name': name,
    'priceVnd': price,
    'available': !optionsOut.contains(id),
  };
  return {
    'categories': [
      {
        'id': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'name': 'Món chính',
        'products': [
          {'id': _pho, 'name': 'Phở bò', 'priceVnd': 55000, 'available': phoAvailable},
        ],
      },
      {
        'id': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'name': 'Đồ uống',
        'products': [
          {'id': _tra, 'name': 'Trà đá', 'priceVnd': 5000, 'available': true},
          {'id': _cafe, 'name': 'Cà phê sữa', 'priceVnd': 29000, 'available': false},
          if (options)
            {
              'id': _traSua,
              'name': 'Trà sữa',
              'priceVnd': 30000,
              'available': !optionsOut.containsAll([_sizeM, _sizeL]),
              'optionGroupIds': [_size, _topping],
            },
        ],
      },
    ],
    if (options)
      'optionGroups': [
        {
          'id': _size,
          'name': 'Size',
          'minSelect': 1,
          'maxSelect': 1,
          'options': [option(_sizeM, 'M', 0), option(_sizeL, 'L', 5000)],
        },
        {
          'id': _topping,
          'name': 'Topping',
          'minSelect': 0,
          'maxSelect': 2,
          'options': [
            option(_pearl, 'Trân châu', 5000),
            option(_jelly, 'Thạch', 4000),
            option(_pudding, 'Pudding', 6000),
          ],
        },
      ],
  };
}

http.Response _json(int status, Object body) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

ApiClient _api(MockClient client) => ApiClient(
  baseUrl: Uri.parse('http://api.test/'),
  tokens: MemoryTokenStore(),
  httpClient: client,
);

ProviderContainer _container(MockClient client) {
  final container = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      apiClientProvider.overrideWithValue(_api(client)),
      frequentItemsProvider.overrideWith(_MemoryFrequent.new),
    ],
  );
  addTearDown(container.dispose);
  container.listen(orderDraftProvider(_target), (_, _) {});
  return container;
}

VoiceDraftLine _heard(String id, String name, int quantity, {String note = '', bool low = false}) =>
    VoiceDraftLine(
      product: VoiceProductRef(productId: id, name: name),
      quantity: quantity,
      note: note,
      heard: name.toLowerCase(),
      lowConfidence: low,
      alternatives: const [],
    );

class _MemoryFrequent extends FrequentItems {
  _MemoryFrequent([this.seed]);

  final String? seed;
  String? saved;

  @override
  String? load() => seed;

  @override
  Future<void> save(String json) async => saved = json;
}

class _Vietnamese extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'vi');
}

AppConfig _config({required bool voice, required bool canOrder, bool canView = false}) =>
    AppConfig.fromJson({
      'tenant': {
        'id': 't',
        'code': 'demo',
        'name': 'Cà Phê Demo',
        'plan': 'pro',
        'industryKey': 'fnb',
      },
      'user': {
        'id': 'u',
        'displayName': 'Phục vụ',
        'roles': [
          {'key': 'waiter', 'name': 'Phục vụ', 'isSystem': true},
        ],
      },
      'surface': 'pos',
      'permissions': [
        'table.view',
        'menu.view',
        if (canOrder) 'order.create',
        if (canView) 'order.view',
      ],
      'branches': [
        {'id': _branch, 'name': 'Quận 1'},
      ],
      'modules': [
        {'key': 'tables', 'settings': <String, Object?>{}},
        if (voice) {'key': 'voice_ordering', 'settings': <String, Object?>{}},
      ],
      'nav': <Object?>[],
      'textOverrides': {'vi': <String, Object?>{}, 'en': <String, Object?>{}},
      'configVersion': '1',
    });

/// Records each listen; the test says what was heard.
class _FakeSpeech implements SpeechInput {
  final locales = <String>[];
  void Function(HeardSpeech heard)? _onHeard;
  void Function(SpeechProblem problem)? _onProblem;

  @override
  Future<void> listen({
    required String localeId,
    required void Function(String words) onWords,
    required void Function(double level) onLevel,
    required void Function(HeardSpeech heard) onHeard,
    required void Function(SpeechProblem problem) onProblem,
  }) async {
    locales.add(localeId);
    _onHeard = onHeard;
    _onProblem = onProblem;
  }

  void hear(String text, {required bool unsure}) {
    final onHeard = _onHeard;
    _end();
    onHeard?.call(HeardSpeech(text, unsure: unsure));
  }

  /// Stopped before any words: the recogniser reports no speech.
  @override
  Future<void> stop() async {
    final onProblem = _onProblem;
    _end();
    onProblem?.call(SpeechProblem.noSpeech);
  }

  @override
  Future<void> cancel() async => _end();

  void _end() {
    _onHeard = null;
    _onProblem = null;
  }
}

/// The composer for table B1, pushed over a stand-in tables screen.
Future<ProviderContainer> _openComposer(
  WidgetTester tester,
  MockClient client, {
  bool voice = true,
  bool canOrder = true,
  SpeechInput? speech,
  Map<String, int> frequent = const {},
  bool canView = false,
}) async {
  // Tall enough for every sheet to lay out whole.
  tester.view
    ..physicalSize = const Size(800, 1600)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final container = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      preferencesProvider.overrideWith(_Vietnamese.new),
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      realtimeProvider.overrideWithValue(null),
      appConfigProvider.overrideWith(
        (ref) async => _config(voice: voice, canOrder: canOrder, canView: canView),
      ),
      apiClientProvider.overrideWithValue(_api(client)),
      tablesProvider.overrideWith(
        (ref, branchId) async => const [
          TableInfo(id: _table, name: 'B1', areaName: 'Tầng 1', seats: 4, status: 'available'),
        ],
      ),
      speechInputProvider.overrideWithValue(speech ?? _FakeSpeech()),
      frequentItemsProvider.overrideWith(() => _MemoryFrequent(jsonEncode(frequent))),
    ],
  );
  addTearDown(container.dispose);
  await container.read(appConfigProvider.future);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(
        theme: buildTheme(Brightness.light),
        home: Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => unawaited(
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => const OrderComposerScreen(branchId: _branch, tableId: _table),
                    ),
                  ),
                ),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return container;
}

void main() {
  testWidgets('removed draft lines restore options, notes and position for five seconds', (
    tester,
  ) async {
    final container = _container(MockClient((_) async => _json(201, {'code': 'sent'})));
    container.listen(draftRecoveryProvider(_target), (_, _) {});
    final controller = container.read(orderDraftProvider(_target).notifier)
      ..addDish(
        const NewLine(
          productId: _traSua,
          name: 'Trà sữa',
          quantity: 2,
          optionIds: [_sizeL, _pearl],
          note: 'ít đá',
        ),
      )
      ..addDish(const NewLine(productId: _tra, name: 'Trà đá', quantity: 1));
    final key = lineKey(_traSua, [_sizeL, _pearl]);
    controller.setQuantity(key, 0);
    controller.setQuantity(_tra, 3);
    await tester.pump(const Duration(milliseconds: 4900));
    container.read(draftRecoveryProvider(_target).notifier).undo();
    final cart = container.read(orderDraftProvider(_target)).cart;
    expect(cart.keys.first, key);
    expect(cart[key]?.quantity, 2);
    expect(cart[key]?.optionIds, [_sizeL, _pearl]..sort());
    expect(cart[key]?.note, 'ít đá');
    expect(cart[_tra]?.quantity, 3);
    controller.setQuantity(key, 0);
    await tester.pump(const Duration(seconds: 5));
    expect(container.read(draftRecoveryProvider(_target)), isNull);
    container.read(draftRecoveryProvider(_target).notifier).undo();
    expect(container.read(orderDraftProvider(_target)).cart[key], isNull);
  });

  testWidgets('a failed send survives closing its draft without retrying itself', (tester) async {
    var sends = 0;
    final container = ProviderContainer(
      overrides: [
        apiClientProvider.overrideWithValue(
          _api(
            MockClient((_) async {
              sends++;
              throw http.ClientException('offline');
            }),
          ),
        ),
      ],
    );

    addTearDown(container.dispose);
    final subscription = container.listen(orderDraftProvider(_target), (_, _) {});
    final controller = container.read(orderDraftProvider(_target).notifier)
      ..addDish(const NewLine(productId: _pho, name: 'Phở bò', quantity: 1));
    await controller.send(Menu.fromJson(_menuJson()));
    subscription.close();
    await tester.pump(const Duration(seconds: 30));
    expect(sends, 1);
    expect(container.read(pendingOrdersProvider), hasLength(1));
    expect(container.read(orderDraftProvider(_target)).cart[_pho]?.quantity, 1);
    container.read(pendingOrdersProvider.notifier).clear();
    await tester.pump();
    expect(container.read(orderDraftProvider(_target)).cart.isEmpty, isTrue);
  });

  test('server uncertainty remains queued, while a definite refusal unlocks the draft', () async {
    var status = 503;
    final keys = <String?>[];
    final container = _container(
      MockClient((request) async {
        keys.add(request.headers['idempotency-key']);
        return _json(status, {'code': status == 503 ? 'internal_error' : 'forbidden'});
      }),
    );
    final controller = container.read(orderDraftProvider(_target).notifier)
      ..addDish(const NewLine(productId: _pho, name: 'Phở bò', quantity: 1));
    final menu = Menu.fromJson(_menuJson());
    await controller.send(menu);
    expect(container.read(pendingOrdersProvider), hasLength(1));
    status = 403;
    await controller.send(menu);
    expect(keys.last, keys.first);
    expect(container.read(pendingOrdersProvider), isEmpty);
    expect(container.read(orderDraftProvider(_target)).locked, isFalse);
    expect(controller.addDish(const NewLine(productId: _tra, name: 'Trà đá', quantity: 1)), isTrue);
  });

  testWidgets('undo is visible for a removed review line and expires after five seconds', (
    tester,
  ) async {
    await _openComposer(tester, MockClient((_) async => _json(200, _menuJson())));
    await tester.tap(find.text('Phở bò'));
    await tester.pump();
    await tester.tap(find.text('1 món'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Bỏ Phở bò').last);
    await tester.pump();
    expect(find.text('Hoàn tác').hitTestable(), findsOneWidget);
    await tester.tap(find.text('Hoàn tác').hitTestable());
    await tester.pump();
    expect(find.text('Phở bò').hitTestable(), findsOneWidget);
    await tester.tap(find.byTooltip('Bỏ Phở bò').last);
    await tester.pump(const Duration(seconds: 5));
    expect(find.text('Hoàn tác'), findsNothing);
  });

  test(
    'an uncertain send locks edits and retries the exact request even after menu changes',
    () async {
      final keys = <String?>[];
      final bodies = <Object?>[];
      var online = false;
      final container = _container(
        MockClient((request) async {
          keys.add(request.headers['idempotency-key']);
          bodies.add(jsonDecode(request.body));
          if (!online) throw http.ClientException('offline');
          return _json(201, {'id': 'o1', 'code': '260514-0001'});
        }),
      );
      final menu = Menu.fromJson(_menuJson());
      final drafts = container.read(orderDraftProvider(_target).notifier)
        ..addDish(const NewLine(productId: _pho, name: 'Phở bò', quantity: 2))
        ..setNote(_pho, '  ít hành ');

      expect(await drafts.send(menu), isNull);
      expect(container.read(orderDraftProvider(_target)).failure, isA<OfflineFailure>());
      expect(container.read(pendingOrdersProvider), hasLength(1));
      expect(container.read(orderDraftProvider(_target)).awaitingRetry, isTrue);
      expect(await drafts.send(menu), isNull);
      drafts.addDish(const NewLine(productId: _tra, name: 'Trà đá', quantity: 1));
      online = true;
      expect(await drafts.send(Menu.fromJson(_menuJson(phoAvailable: false))), '260514-0001');

      expect(keys[0], matches(RegExp(r'^[A-Za-z0-9_-]{32}$')));
      expect(keys[1], keys[0]);
      expect(keys[2], keys[0]);
      expect(bodies.last, {
        'tableId': _table,
        'items': [
          {'productId': _pho, 'quantity': 2, 'note': 'ít hành'},
        ],
      });
      final draft = container.read(orderDraftProvider(_target));
      expect(draft.cart.isEmpty, isTrue);
      expect(draft.sentCode, '260514-0001');
      expect(container.read(pendingOrdersProvider), isEmpty);
    },
  );

  test('a dish sold out meanwhile is taken off the order and the menu reloaded', () async {
    var menuLoads = 0;
    final container = _container(
      MockClient((request) async {
        if (request.method == 'GET') {
          menuLoads++;
          return _json(200, _menuJson(phoAvailable: false));
        }
        return _json(422, {
          'code': 'validation_failed',
          'errors': [
            {'path': 'items', 'message': 'product_unavailable:$_pho'},
          ],
        });
      }),
    );
    container.listen(menuProvider(_branch), (_, _) {});
    await container.read(menuProvider(_branch).future);
    final drafts = container.read(orderDraftProvider(_target).notifier)
      ..addDish(const NewLine(productId: _pho, name: 'Phở bò', quantity: 1))
      ..addDish(const NewLine(productId: _tra, name: 'Trà đá', quantity: 2));

    // The phone's menu still showed it as available.
    expect(await drafts.send(Menu.fromJson(_menuJson())), isNull);

    final draft = container.read(orderDraftProvider(_target));
    expect(draft.cart.productIds, [_tra]);
    expect(draft.failure, isA<SoldOutFailure>().having((f) => f.names, 'names', ['Phở bò']));
    await container.read(menuProvider(_branch).future);
    expect(menuLoads, 2);
  });

  test('reviewed voice lines add up with the order; sold-out ones are left out', () {
    final container = _container(MockClient((_) async => _json(500, {})));
    final menu = Menu.fromJson(_menuJson(options: true));
    final drafts = container.read(orderDraftProvider(_target).notifier)
      ..addDish(const NewLine(productId: _pho, name: 'Phở bò', quantity: 1))
      ..setNote(_pho, 'ít hành');

    drafts.appendVoice(
      [
        _heard(_pho, 'Phở bò', 2, note: 'không rau'),
        _heard(_cafe, 'Cà phê sữa', 1),
        _heard(_tra, 'Trà đá', 3, low: true),
        _heard(_traSua, 'Trà sữa', 1),
      ],
      unsure: false,
      menu: menu,
    );
    final voice = container.read(orderDraftProvider(_target)).voice;
    expect(
      [for (final line in voice) (line.product.name, line.check)],
      [('Phở bò', false), ('Trà đá', true), ('Trà sữa', false)],
    );

    expect(drafts.addVoice(menu).added, 6);
    final draft = container.read(orderDraftProvider(_target));
    expect(draft.voice, isEmpty);
    expect(draft.cart[_pho]?.quantity, 3);
    expect(draft.cart[_pho]?.note, 'ít hành; không rau');
    expect(draft.cart[_tra]?.quantity, 3);
    // Speech names the dish only: it comes with the size every Trà sữa needs.
    expect(draft.cart[lineKey(_traSua, [_sizeM])]?.quantity, 1);
  });

  test('option picks are checked as the API does, priced, and preset for voice', () {
    final menu = Menu.fromJson(_menuJson(options: true));
    final traSua = menu.product(_traSua)!;

    expect(menu.checkOptionPicks(traSua, [_jelly, _sizeL, _pearl]), isEmpty);
    expect(menu.checkOptionPicks(traSua, const []), ['option_required:$_size']);
    expect(menu.checkOptionPicks(traSua, [_sizeM, _sizeL]), ['option_too_many:$_size']);
    // Sold out, or not an option of this dish.
    expect(menu.checkOptionPicks(traSua, [_sizeM, _pudding, _pho]), [
      'option_unavailable:$_pudding',
      'option_unavailable:$_pho',
    ]);
    expect(menu.unitPrice(traSua, [_sizeL, _pearl, _jelly]), 44000);

    List<String>? defaults(Set<String> out) {
      final menu = Menu.fromJson(_menuJson(options: true, optionsOut: out));
      return menu.defaultOptionIds(menu.product(_traSua)!);
    }

    expect(defaults(const {}), [_sizeM]);
    expect(defaults(const {_sizeM}), [_sizeL]);
    expect(defaults(const {_sizeM, _sizeL}), isNull);

    final json = _menuJson(options: true);
    final size = (json['optionGroups']! as List<Object?>).first! as Map<String, Object?>;
    Map<String, Object?> withSize(Map<String, Object?> change) => {
      ...json,
      'optionGroups': [
        {...size, ...change},
      ],
    };
    Map<String, Object?> sizeOption(Map<String, Object?> change) => {
      'id': _sizeL,
      'name': 'L',
      'priceVnd': 5000,
      'available': true,
      ...change,
    };
    for (final bad in [
      withSize({'minSelect': 2}),
      withSize({'minSelect': 0, 'maxSelect': 0}),
      withSize({
        'options': [
          sizeOption({'id': '../x'}),
        ],
      }),
      withSize({
        'options': [
          sizeOption({'priceVnd': -1}),
        ],
      }),
      {...json, 'optionGroups': 'Size'},
    ]) {
      expect(() => Menu.fromJson(bad), throwsFormatException);
    }
  });

  test('the same dish with the same options is one line, whatever order they were picked in', () {
    final large = lineKey(_traSua, [_sizeL, _pearl]);
    final medium = lineKey(_traSua, [_sizeM]);
    var cart = OrderCart.empty
        .add(
          const NewLine(
            productId: _traSua,
            name: 'Trà sữa',
            quantity: 1,
            optionIds: [_pearl, _sizeL],
          ),
        )
        .add(
          const NewLine(
            productId: _traSua,
            name: 'Trà sữa',
            quantity: 2,
            optionIds: [_sizeL, _pearl, _pearl],
          ),
        )
        .add(const NewLine(productId: _traSua, name: 'Trà sữa', quantity: 1, optionIds: [_sizeM]));

    expect(
      [for (final MapEntry(:key, :value) in cart.lines) (key, value.quantity)],
      [(large, 3), (medium, 1)],
    );
    expect(cart.quantityOf(_traSua), 4);
    // Options that could not be sent leave the order as it was.
    expect(
      cart.add(
        const NewLine(productId: _traSua, name: 'Trà sữa', quantity: 1, optionIds: ['../x']),
      ),
      same(cart),
    );

    // Given the options of the large line, the medium one joins it.
    cart = cart.withOptions(medium, [_pearl, _sizeL], 2);
    expect(cart.keys, [large]);
    expect(cart.toRequestItems(), [
      {
        'productId': _traSua,
        'quantity': 5,
        'optionIds': [_sizeL, _pearl],
      },
    ]);
  });

  test('a line whose options ran out holds the send until they are chosen again', () async {
    final sent = <Object?>[];
    final container = _container(
      MockClient((request) async {
        sent.add(jsonDecode(request.body));
        return _json(201, {'id': 'o1', 'code': '260514-0001'});
      }),
    );
    final drafts = container.read(orderDraftProvider(_target).notifier)
      ..addDish(
        const NewLine(productId: _traSua, name: 'Trà sữa', quantity: 1, optionIds: [_sizeL]),
      );

    // L ran out after it was picked, and the menu on the phone knows.
    final menu = Menu.fromJson(_menuJson(options: true, optionsOut: {_sizeL}));
    expect(await drafts.send(menu), isNull);
    expect(sent, isEmpty);
    expect(container.read(orderDraftProvider(_target)).failure, isA<OptionsChangedFailure>());

    drafts.changeOptions(lineKey(_traSua, [_sizeL]), [_sizeM], 1);
    expect(await drafts.send(menu), '260514-0001');
    expect(sent.single, {
      'tableId': _table,
      'items': [
        {
          'productId': _traSua,
          'quantity': 1,
          'optionIds': [_sizeM],
        },
      ],
    });
  });

  test('voice drafts from the API are checked before use', () {
    Map<String, Object?> draft(Map<String, Object?> line) => {
      'lines': [line],
      'unmatched': <Object?>[],
      'unavailable': <Object?>[],
      'truncated': false,
    };
    final line = {
      'productId': _pho,
      'name': 'Phở bò',
      'quantity': 250,
      'note': 'x' * 300,
      'heard': 'hai phở',
      'confidence': 'high',
      'alternatives': <Object?>[],
    };

    final parsed = VoiceDraft.fromJson(draft(line)).lines.single;
    expect(parsed.quantity, 99);
    expect(parsed.note, hasLength(140));
    expect(() => VoiceDraft.fromJson(draft({...line, 'productId': '../x'})), throwsFormatException);
    expect(
      () => VoiceDraft.fromJson(draft({...line, 'confidence': 'sure'})),
      throwsFormatException,
    );
  });

  test('quick notes toggle one part of a line note and never overflow it', () {
    expect(toggleNoteTag('', 'Ít đá'), 'Ít đá');
    expect(toggleNoteTag('ít hành', ' Mang về '), 'ít hành; Mang về');
    expect(toggleNoteTag('ít hành; MANG VỀ', 'Mang về'), 'ít hành');
    expect(noteHasTag('a;  Ít đá ;b', 'ít đá'), isTrue);
    expect(noteHasTag('Ít đá hơn', 'Ít đá'), isFalse);
    final full = 'x' * (OrderLimits.noteMax - 3);
    expect(toggleNoteTag(full, 'Cay nhiều'), full);

    expect(parseQuickNotes(['  Ít đá ', 'ÍT ĐÁ', '', 7, 'y' * 50]), ['Ít đá', 'y' * 40]);
    expect(parseQuickNotes([for (var i = 0; i < 20; i++) 'n$i']), hasLength(12));
    expect(parseQuickNotes(const []), isNull);
    expect(parseQuickNotes('Ít đá'), isNull);
  });

  test('often-ordered counts survive bad storage and keep the most sent dishes', () {
    expect(decodeFrequentItems('{"$_pho":3,"evil":9,"$_tra":-1,"$_cafe":"2"}'), {_pho: 3});
    expect(decodeFrequentItems('not json'), isEmpty);
    expect(decodeFrequentItems('[1]'), isEmpty);

    final many = {
      for (var i = 0; i < kFrequentItemsMax + 5; i++)
        '00000000-0000-4000-8000-${i.toString().padLeft(12, '0')}': i + 1,
    };
    final trimmed = trimFrequentItems(many);
    expect(trimmed, hasLength(kFrequentItemsMax));
    expect(trimmed.values.reduce((a, b) => a < b ? a : b), 6);

    final menu = Menu.fromJson(_menuJson(phoAvailable: false));
    expect(topFrequentProducts({_pho: 9, _tra: 2, _cafe: 5, _branch: 99}, menu).map((p) => p.id), [
      _tra,
    ]);
  });

  testWidgets('a picked order is noted, reviewed and sent once the network is back', (
    tester,
  ) async {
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
    final keys = <String?>[];
    Object? sent;
    var online = false;
    final container = await _openComposer(
      tester,
      MockClient((request) async {
        if (request.method == 'GET') return _json(200, _menuJson());
        keys.add(request.headers['idempotency-key']);
        if (!online) throw http.ClientException('offline');
        sent = jsonDecode(request.body);
        return _json(201, {'id': 'o7', 'code': '260514-0007'});
      }),
    );
    expect(find.text('Gọi món · B1'), findsOneWidget);

    await tester.tap(find.text('Phở bò'));
    await tester.pump();
    await tester.tap(find.byTooltip('Thêm một Phở bò'));
    await tester.tap(find.byTooltip('Thêm một Trà đá'));
    await tester.pump();
    await tester.tap(find.text('3 món'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'Ghi chú cho Phở bò'), 'ít hành');
    await tester.pump();
    // Quick note chips add to the typed note and toggle off again.
    await tester.tap(find.widgetWithText(FilterChip, 'Mang về').first);
    await tester.pump();
    await tester.tap(find.widgetWithText(FilterChip, 'Không đá').first);
    await tester.pump();
    await tester.tap(find.widgetWithText(FilterChip, 'Không đá').first);
    await tester.pump();
    expect(find.text('ít hành; Mang về'), findsOneWidget);

    await tester.tap(find.text('Gửi bếp'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Tạm khoá sửa đơn'), findsOneWidget);
    expect(haptics, 0);

    online = true;
    await tester.tap(find.text('Thử lại'));
    await tester.pumpAndSettle();

    expect(find.text('open'), findsOneWidget);
    expect(find.text('Đã gửi bếp đơn 260514-0007'), findsOneWidget);
    expect(keys, hasLength(2));
    expect(keys[1], keys[0]);
    expect(sent, {
      'tableId': _table,
      'items': [
        {'productId': _pho, 'quantity': 2, 'note': 'ít hành; Mang về'},
        {'productId': _tra, 'quantity': 1},
      ],
    });
    // Only the successful send counts towards "often ordered".
    expect(container.read(frequentItemsProvider), {_pho: 1, _tra: 1});
    expect(haptics, 1);
  });

  testWidgets('the last round is copied into the draft, without dishes gone from the menu', (
    tester,
  ) async {
    Map<String, Object?> line(String id, String product, String name, int qty, {String? note}) => {
      'id': id,
      'productId': product,
      'name': name,
      'unitPriceVnd': 5000,
      'quantity': qty,
      'note': note,
      'kitchenStatus': 'served',
      'voidReason': null,
      'options': const <Object?>[],
    };
    Map<String, Object?> round(String id, String code, List<Object?> items) => {
      'id': id,
      'code': code,
      'status': 'open',
      'tableId': _table,
      'subtotalVnd': 0,
      'discountVnd': 0,
      'totalVnd': 0,
      'paidVnd': 0,
      'version': 1,
      'createdAt': '2025-01-01T00:00:00Z',
      'items': items,
    };
    final bill = {
      'table': {'id': _table, 'name': 'B1', 'status': 'occupied'},
      'orders': [
        round('f0000000-0000-4000-8000-000000000001', 'A001', [
          line('f1000000-0000-4000-8000-000000000001', _pho, 'Phở bò', 1),
        ]),
        round('f0000000-0000-4000-8000-000000000002', 'A002', [
          line('f1000000-0000-4000-8000-000000000002', _tra, 'Trà đá', 3, note: 'ít đá'),
          line('f1000000-0000-4000-8000-000000000003', _cafe, 'Cà phê sữa', 1),
        ]),
      ],
      'subtotalVnd': 0,
      'discountVnd': 0,
      'totalVnd': 0,
      'paidVnd': 0,
      'dueVnd': 0,
    };
    final container = await _openComposer(
      tester,
      MockClient(
        (request) async => _json(200, request.url.path.endsWith('/bill') ? bill : _menuJson()),
      ),
      canView: true,
    );

    await tester.tap(find.byTooltip('Gọi lại như lượt trước'));
    await tester.pumpAndSettle();
    expect(find.text('Đã chép 3 món từ lượt A002 — kiểm tra rồi gửi'), findsOneWidget);
    final lines = container.read(orderDraftProvider(_target)).cart.lines.map((e) => e.value);
    expect([for (final l in lines) (l.productId, l.quantity, l.note)], [(_tra, 3, 'ít đá')]);
  });

  testWidgets('without order.view there is no repeat button', (tester) async {
    await _openComposer(tester, MockClient((request) async => _json(200, _menuJson())));
    expect(find.byTooltip('Gọi lại như lượt trước'), findsNothing);
  });

  testWidgets('dishes often sent from this device are one tap away until a search', (tester) async {
    await _openComposer(
      tester,
      MockClient((request) async => _json(200, _menuJson(phoAvailable: false))),
      frequent: {_tra: 5, _pho: 9, _cafe: 2},
    );
    expect(find.text('Hay gọi trên máy này'), findsOneWidget);
    // Sold-out dishes stay out of the row.
    expect(find.byTooltip('Thêm nhanh Phở bò'), findsNothing);

    await tester.tap(find.byTooltip('Thêm nhanh Trà đá'));
    await tester.pump();
    await tester.tap(find.byTooltip('Thêm nhanh Trà đá'));
    await tester.pump();
    expect(find.text('2 món'), findsOneWidget);

    await tester.enterText(find.widgetWithText(TextField, 'Tìm món'), 'cafe');
    await tester.pump();
    expect(find.text('Hay gọi trên máy này'), findsNothing);
  });

  testWidgets('options are picked in a sheet, and picked again when they run out meanwhile', (
    tester,
  ) async {
    var optionsOut = {_pudding};
    var menuLoads = 0;
    final sent = <Object?>[];
    await _openComposer(
      tester,
      MockClient((request) async {
        if (request.method == 'GET') {
          menuLoads++;
          return _json(200, _menuJson(options: true, optionsOut: optionsOut));
        }
        final body = jsonDecode(request.body) as Map<String, Object?>;
        sent.add(body);
        final picked = jsonEncode(body['items']);
        if (optionsOut.any(picked.contains)) {
          return _json(422, {
            'code': 'validation_failed',
            'errors': [
              {'path': 'items', 'message': 'option_unavailable:$_sizeL'},
            ],
          });
        }
        return _json(201, {'id': 'o8', 'code': '260514-0008'});
      }),
    );
    String total(int vnd) => ' · ${formatVnd('vi', vnd)}';

    // The required size starts on the first one left.
    await tester.tap(find.byTooltip('Thêm một Trà sữa'));
    await tester.pumpAndSettle();
    expect(find.text(total(30000)), findsOneWidget);
    await tester.tap(find.text('L'));
    await tester.tap(find.text('Trân châu'));
    await tester.tap(find.text('Thạch'));
    await tester.pump();
    expect(find.text(total(44000)), findsOneWidget);
    final pudding = find.widgetWithText(CheckboxListTile, 'Pudding');
    expect(tester.widget<CheckboxListTile>(pudding).onChanged, isNull);
    await tester.tap(find.text('Thêm'));
    await tester.pumpAndSettle();
    expect(find.text('Đã chọn 1'), findsOneWidget);

    // L runs out before the order goes: the API refuses it and the menu reloads.
    optionsOut = {_pudding, _sizeL};
    await tester.tap(find.text('1 món'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Gửi bếp'));
    await tester.pumpAndSettle();
    expect(menuLoads, 2);
    expect(
      find.text('Một số tuỳ chọn vừa hết hoặc đã thay đổi. Hãy chọn lại cho món được đánh dấu.'),
      findsOneWidget,
    );

    // The line reopens without L; the toppings are kept, the size must be picked.
    await tester.tap(find.text('Tuỳ chọn này vừa hết hoặc đã thay đổi — chạm để chọn lại.'));
    await tester.pumpAndSettle();
    expect(find.text('Đã hết'), findsNWidgets(2));
    expect(find.text(total(39000)), findsOneWidget);
    await tester.tap(find.text('Cập nhật'));
    await tester.pumpAndSettle();
    expect(find.text('Cập nhật'), findsOneWidget);
    await tester.tap(find.text('M'));
    await tester.tap(find.text('Cập nhật'));
    await tester.pumpAndSettle();
    expect(find.text('Cập nhật'), findsNothing);

    await tester.tap(find.text('Gửi bếp'));
    await tester.pumpAndSettle();
    expect(find.text('Đã gửi bếp đơn 260514-0008'), findsOneWidget);
    expect(sent.last, {
      'tableId': _table,
      'items': [
        {
          'productId': _traSua,
          'quantity': 1,
          'optionIds': [_sizeM, _pearl, _jelly],
        },
      ],
    });
  });

  testWidgets('a noisy dictation is flagged for checking, then added to the order', (tester) async {
    final speech = _FakeSpeech();
    final transcripts = <Object?>[];
    Map<String, Object?> line(String id, String name, int quantity, String note, String heard) => {
      'productId': id,
      'name': name,
      'quantity': quantity,
      'note': note,
      'heard': heard,
      'confidence': 'high',
      'alternatives': <Object?>[],
    };
    final container = await _openComposer(
      tester,
      MockClient((request) async {
        if (request.method == 'GET') return _json(200, _menuJson());
        transcripts.add(jsonDecode(request.body));
        return _json(200, {
          'lines': [
            line(_pho, 'Phở bò', 2, 'ít hành', 'hai phở bò ít hành'),
            line(_tra, 'Trà đá', 1, '', 'một trà đá'),
          ],
          'unmatched': ['bánh flan'],
          'unavailable': <Object?>[],
          'truncated': false,
        });
      }),
      speech: speech,
    );

    await tester.tap(find.byTooltip('Gọi món bằng giọng nói'));
    await tester.pumpAndSettle();
    // Stopping before saying anything is not reported as a problem.
    await tester.tap(find.byTooltip('Nhấn để nói'));
    await tester.pump();
    await tester.tap(find.byTooltip('Dừng nghe'));
    await tester.pump();
    expect(find.text('Chưa nghe rõ. Hãy nói gần micro hơn rồi thử lại.'), findsNothing);

    await tester.tap(find.byTooltip('Nhấn để nói'));
    await tester.pump();
    speech.hear('hai phở bò ít hành, một trà đá, bánh flan', unsure: true);
    await tester.pumpAndSettle();

    expect(speech.locales, ['vi-VN', 'vi-VN']);
    expect(transcripts, [
      {'transcript': 'hai phở bò ít hành, một trà đá, bánh flan'},
    ]);
    // The recogniser was unsure, so every line it produced needs a look.
    expect(find.textContaining('Cần kiểm tra'), findsNWidgets(2));
    expect(find.text('Nghe chưa rõ (có thể do ồn) — hãy kiểm tra lại từng món.'), findsOneWidget);
    expect(find.text('Chưa nhận ra: bánh flan'), findsOneWidget);

    await tester.tap(find.text('Thêm vào đơn'));
    await tester.pumpAndSettle();

    expect(find.text('Đã thêm 3 món'), findsOneWidget);
    expect(find.widgetWithText(TextField, 'ít hành'), findsOneWidget);
    final draft = container.read(orderDraftProvider(_target));
    expect(draft.voice, isEmpty);
    expect(
      [for (final MapEntry(:key, :value) in draft.cart.lines) (key, value.quantity)],
      [(_pho, 2), (_tra, 1)],
    );
  });

  testWidgets('leaving with dishes picked asks first; no microphone without voice ordering', (
    tester,
  ) async {
    await _openComposer(tester, MockClient((_) async => _json(200, _menuJson())), voice: false);
    expect(find.byTooltip('Gọi món bằng giọng nói'), findsNothing);

    await tester.tap(find.text('Trà đá'));
    await tester.pump();
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('Bỏ đơn đang soạn?'), findsOneWidget);
    await tester.tap(find.text('Huỷ'));
    await tester.pumpAndSettle();
    expect(find.text('Gọi món · B1'), findsOneWidget);

    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Bỏ đơn'));
    await tester.pumpAndSettle();
    expect(find.text('open'), findsOneWidget);
  });

  testWidgets('without permission to take orders the composer loads nothing', (tester) async {
    var requests = 0;
    await _openComposer(
      tester,
      MockClient((_) async {
        requests++;
        return _json(200, _menuJson());
      }),
      canOrder: false,
    );

    expect(find.text('Tài khoản của bạn chưa được cấp quyền cho chế độ này.'), findsOneWidget);
    expect(requests, 0);
  });
}
