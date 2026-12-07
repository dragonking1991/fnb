import 'dart:async';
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
import 'package:fnb_mobile/features/menu/sold_out.dart';
import 'package:fnb_mobile/features/menu/sold_out_screen.dart';
import 'package:fnb_mobile/features/orders/menu.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _pho = '11111111-1111-4111-8111-111111111111';
const _tra = '22222222-2222-4222-8222-222222222222';
const _traSua = '44444444-4444-4444-8444-444444444444';
const _size = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1';
const _sizeM = 'd1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1';
const _sizeL = 'd2d2d2d2-d2d2-4d2d-8d2d-d2d2d2d2d2d2';

const _switchers = ['menu.view', 'menu.toggle_availability'];

http.Response _json(int status, Object body) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

/// The menu API of one branch as staff see it. Trà sữa needs a size, so it
/// cannot be ordered once both sizes are out.
class _MenuServer {
  _MenuServer(Iterable<String> soldOut) : soldOut = {...soldOut};

  final Set<String> soldOut;
  final List<Object?> saves = [];
  int loads = 0;
  bool offline = false;
  bool refuse = false;

  /// Saves are answered once it completes.
  Completer<void>? hold;

  Map<String, Object?> menu() {
    bool on(String id) => !soldOut.contains(id);
    Map<String, Object?> product(String id, String name, {bool sized = false}) => {
      'id': id,
      'name': name,
      'priceVnd': 30000,
      'soldOut': !on(id),
      'available': on(id) && (!sized || on(_sizeM) || on(_sizeL)),
      'optionGroupIds': [if (sized) _size],
    };
    Map<String, Object?> option(String id, String name) => {
      'id': id,
      'name': name,
      'priceVnd': 0,
      'available': on(id),
    };
    return {
      'categories': [
        {
          'id': 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          'name': 'Món chính',
          'products': [product(_pho, 'Phở bò')],
        },
        {
          'id': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          'name': 'Đồ uống',
          'products': [product(_tra, 'Trà đá'), product(_traSua, 'Trà sữa', sized: true)],
        },
      ],
      'optionGroups': [
        {
          'id': _size,
          'name': 'Size',
          'minSelect': 1,
          'maxSelect': 1,
          'options': [option(_sizeM, 'M'), option(_sizeL, 'L')],
        },
      ],
    };
  }

  late final MockClient client = MockClient((request) async {
    final path = request.url.path;
    if (request.method == 'GET' && path == '/v1/branches/$_branch/menu') {
      loads++;
      return _json(200, menu());
    }
    if (request.method == 'PUT' && path == '/v1/branches/$_branch/menu/availability') {
      final body = jsonDecode(request.body) as Map<String, Object?>;
      saves.add(body);
      if (hold case final hold?) await hold.future;
      if (offline) throw http.ClientException('offline');
      if (refuse) {
        return _json(422, {
          'code': 'validation_failed',
          'errors': [
            {'path': 'items', 'message': 'unknown_id'},
          ],
        });
      }
      for (final item in (body['items']! as List<Object?>).cast<Map<String, Object?>>()) {
        final id = item['id']! as String;
        if (item['available'] == true) {
          soldOut.remove(id);
        } else {
          soldOut.add(id);
        }
      }
      return _json(200, menu());
    }
    return _json(404, {'code': 'not_found'});
  });
}

class _Vietnamese extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'vi');
}

AppConfig _config(List<String> permissions) => AppConfig.fromJson({
  'tenant': {'id': 't', 'code': 'demo', 'name': 'Cà Phê Demo', 'plan': 'pro', 'industryKey': 'fnb'},
  'user': {
    'id': 'u',
    'displayName': 'Quản lý',
    'roles': [
      {'key': 'manager', 'name': 'Quản lý', 'isSystem': true},
    ],
  },
  'surface': 'pos',
  'permissions': permissions,
  'branches': [
    {'id': _branch, 'name': 'Quận 1'},
  ],
  'modules': [
    {'key': 'tables', 'settings': <String, Object?>{}},
  ],
  'nav': <Object?>[],
  'textOverrides': {'vi': <String, Object?>{}, 'en': <String, Object?>{}},
  'configVersion': '1',
});

/// The sold-out screen of branch Quận 1, with [soldOut] already marked.
Future<_MenuServer> _open(
  WidgetTester tester, {
  List<String> soldOut = const [],
  List<String> permissions = _switchers,
}) async {
  tester.view
    ..physicalSize = const Size(800, 1600)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final server = _MenuServer(soldOut);
  final container = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      preferencesProvider.overrideWith(_Vietnamese.new),
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      realtimeProvider.overrideWithValue(null),
      appConfigProvider.overrideWith((ref) async => _config(permissions)),
      apiClientProvider.overrideWithValue(
        ApiClient(
          baseUrl: Uri.parse('http://api.test/'),
          tokens: MemoryTokenStore(),
          httpClient: server.client,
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
        home: const Scaffold(body: SoldOutScreen()),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return server;
}

Finder _row(String name) => find.widgetWithText(SwitchListTile, name);

bool _onSale(WidgetTester tester, String name) => tester.widget<SwitchListTile>(_row(name)).value;

void main() {
  testWidgets('a switch marks a dish sold out at once; with every size out, Trà sữa is blocked', (
    tester,
  ) async {
    final server = await _open(tester, soldOut: [_tra]);
    expect(find.text('Quận 1'), findsOneWidget);
    expect(find.text('1 mục đang hết'), findsOneWidget);
    expect(_onSale(tester, 'Trà đá'), isFalse);
    expect(find.text('Hết'), findsOneWidget);

    await tester.tap(_row('Phở bò'));
    await tester.pumpAndSettle();
    expect(server.saves, [
      {
        'items': [
          {'kind': 'product', 'id': _pho, 'available': false},
        ],
      },
    ]);
    expect(find.text('Đã báo hết Phở bò.'), findsOneWidget);
    expect(find.text('2 mục đang hết'), findsOneWidget);
    expect(_onSale(tester, 'Phở bò'), isFalse);

    // Flipped quickly one after the other: saved in that order.
    await tester.tap(_row('M'));
    await tester.tap(_row('L'));
    await tester.pumpAndSettle();
    expect(server.saves.skip(1), [
      {
        'items': [
          {'kind': 'option', 'id': _sizeM, 'available': false},
        ],
      },
      {
        'items': [
          {'kind': 'option', 'id': _sizeL, 'available': false},
        ],
      },
    ]);
    expect(find.text('Không gọi được: nhóm tuỳ chọn bắt buộc đã hết'), findsOneWidget);
    expect(_onSale(tester, 'Trà sữa'), isTrue);
    expect(find.text('4 mục đang hết'), findsOneWidget);
  });

  testWidgets('what is put back stays listed under "sold out" until the filter changes', (
    tester,
  ) async {
    await _open(tester, soldOut: [_tra, _sizeL]);
    await tester.tap(find.text('Đang hết 2'));
    await tester.pumpAndSettle();
    expect(find.text('Phở bò'), findsNothing);
    expect(find.text('M'), findsNothing);
    expect(_onSale(tester, 'L'), isFalse);

    await tester.tap(_row('Trà đá'));
    await tester.pumpAndSettle();
    expect(find.text('Đã mở bán lại Trà đá.'), findsOneWidget);
    // Still there, so a slip is one tap to undo.
    expect(_onSale(tester, 'Trà đá'), isTrue);
    expect(find.text('Đang hết 1'), findsOneWidget);

    await tester.tap(find.text('Tất cả 5'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đang hết 1'));
    await tester.pumpAndSettle();
    expect(find.text('Trà đá'), findsNothing);
    expect(_onSale(tester, 'L'), isFalse);
  });

  testWidgets('putting everything back asks first, listing what will be on sale again', (
    tester,
  ) async {
    final server = await _open(tester, soldOut: [_tra, _sizeL]);
    await tester.tap(find.text('Bán lại tất cả'));
    await tester.pumpAndSettle();
    expect(find.text('Mở bán lại 2 mục đang hết?'), findsOneWidget);
    expect(
      find.text('Các món và tuỳ chọn dưới đây sẽ gọi được trở lại ngay tại Quận 1.'),
      findsOneWidget,
    );
    expect(find.text('L · Size'), findsOneWidget);
    await tester.tap(find.text('Huỷ'));
    await tester.pumpAndSettle();
    expect(server.saves, isEmpty);

    await tester.tap(find.text('Bán lại tất cả'));
    await tester.pumpAndSettle();
    await tester.tap(
      find.descendant(of: find.byType(AlertDialog), matching: find.text('Bán lại tất cả')),
    );
    await tester.pumpAndSettle();
    expect(server.saves, [
      {
        'items': [
          {'kind': 'product', 'id': _tra, 'available': true},
          {'kind': 'option', 'id': _sizeL, 'available': true},
        ],
      },
    ]);
    expect(find.text('Đã mở bán lại 2 mục.'), findsOneWidget);
    expect(find.text('Mọi món đang bán bình thường.'), findsOneWidget);
    expect(find.text('Bán lại tất cả'), findsNothing);
  });

  testWidgets('a switch flips at once, and back when the change is not saved, with the reason', (
    tester,
  ) async {
    final server = await _open(tester);
    final reply = Completer<void>();
    server
      ..offline = true
      ..hold = reply;
    await tester.tap(_row('Phở bò'));
    await tester.pump();
    expect(_onSale(tester, 'Phở bò'), isFalse);
    expect(find.text('1 mục đang hết'), findsOneWidget);

    reply.complete();
    await tester.pumpAndSettle();
    expect(find.text('Chưa lưu được thay đổi. Kiểm tra kết nối rồi thử lại.'), findsOneWidget);
    expect(_onSale(tester, 'Phở bò'), isTrue);
    expect(find.text('Mọi món đang bán bình thường.'), findsOneWidget);

    // Refused: the list is probably behind, so it is loaded again.
    server
      ..hold = null
      ..offline = false
      ..refuse = true;
    final loads = server.loads;
    await tester.tap(_row('Phở bò'));
    await tester.pumpAndSettle();
    expect(find.text('Một số trường chưa hợp lệ.'), findsOneWidget);
    expect(server.loads, loads + 1);
    expect(_onSale(tester, 'Phở bò'), isTrue);
  });

  testWidgets('staff who may not mark dishes sold out get no switches, and nothing is loaded', (
    tester,
  ) async {
    final server = await _open(tester, permissions: ['menu.view']);
    expect(find.text('Tài khoản của bạn chưa được cấp quyền cho chế độ này.'), findsOneWidget);
    expect(find.byType(SwitchListTile), findsNothing);
    expect(server.loads, 0);
  });

  test('search ignores accents and case; a matching category or group lists all it holds', () {
    final menu = Menu.fromJson(_MenuServer(const [_tra]).menu());
    List<String> listed(SoldOutBoard board) => [
      for (final card in board.categoryCards) ...card.products.map((product) => product.name),
      for (final card in board.groupCards) ...card.options.map((option) => option.name),
    ];

    expect(listed(SoldOutBoard(menu, query: ' PHO ')), ['Phở bò']);
    expect(listed(SoldOutBoard(menu, query: 'do uong')), ['Trà đá', 'Trà sữa']);
    expect(listed(SoldOutBoard(menu, query: 'size')), ['M', 'L']);
    expect(listed(SoldOutBoard(menu, query: 'tra', filter: SoldOutFilter.soldOut)), ['Trà đá']);

    // Switches flipped but not saved yet count already.
    final board = SoldOutBoard(menu, pending: {_tra: true, _sizeM: false});
    expect(board.outCount, 1);
    expect(board.restoreChanges, [(kind: MenuItemKind.option, id: _sizeM, available: true)]);
  });
}
