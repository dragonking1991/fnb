import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/i18n/translator.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/speech/speaker.dart';
import 'package:fnb_mobile/core/speech/speech_input.dart';
import 'package:fnb_mobile/core/speech/speech_reading.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/kitchen/kitchen_screen.dart';
import 'package:fnb_mobile/features/kitchen/kitchen_tickets.dart';
import 'package:fnb_mobile/features/kitchen/kitchen_voice_command.dart';
import 'package:fnb_mobile/generated/modules.g.dart';
import 'package:fnb_mobile/generated/order_rules.g.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _branch = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _otherBranch = '0e9d8c7b-6a5f-4e3d-8c2b-1a0f9e8d7c6b';
const _b1 = '7a2d3c4e-5f60-4718-9a2b-3c4d5e6f7a8b';
const _b2 = '8b3e4d5f-6071-4829-8b3c-4d5e6f7a8b9c';
const _pho = '11111111-1111-4111-8111-111111111111';
const _tra = '22222222-2222-4222-8222-222222222222';
const _cafe = '33333333-3333-4333-8333-333333333333';
const _banhMi = '44444444-4444-4444-8444-444444444444';

const _readAloud = 'Đọc to';
const _undo = 'Hoàn tác';

Map<String, Object?> _item(
  String id,
  String name,
  int quantity,
  String status, {
  String? note,
  List<Object?>? options,
}) => {
  'id': id,
  'name': name,
  'quantity': quantity,
  'note': note,
  'kitchenStatus': status,
  'options': ?options,
};

Map<String, Object?> _ticket(
  String orderId,
  String code, {
  required Duration age,
  required List<Map<String, Object?>> items,
  String? tableId,
  String? tableName,
  String source = 'pos',
}) => {
  'orderId': orderId,
  'code': code,
  'tableId': tableId,
  'tableName': tableName,
  'source': source,
  'createdAt': DateTime.now().toUtc().subtract(age).toIso8601String(),
  'items': items,
};

/// Oldest first, as the API sends them.
List<Map<String, Object?>> _tickets() => [
  _ticket(
    'a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3',
    '260514-0003',
    age: const Duration(minutes: 25),
    items: [_item(_banhMi, 'Bánh mì', 3, 'pending')],
  ),
  _ticket(
    'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
    '260514-0001',
    tableId: _b1,
    tableName: 'B1',
    age: const Duration(minutes: 12),
    items: [
      _item(
        _pho,
        'Phở bò',
        2,
        'pending',
        note: 'ít hành <nhiều rau>',
        options: [
          {'name': 'Tái', 'groupName': 'Kiểu bò'},
        ],
      ),
      _item(_tra, 'Trà đá', 1, 'preparing'),
    ],
  ),
  _ticket(
    'a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2',
    '260514-0002',
    tableId: _b2,
    tableName: 'B2',
    source: 'qr',
    age: const Duration(minutes: 3),
    items: [_item(_cafe, 'Cà phê sữa', 1, 'ready')],
  ),
];

http.Response _json(int status, Object body) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

/// The kitchen API of one branch: applies moves and drops served lines.
class _KitchenServer {
  final List<Map<String, Object?>> tickets = _tickets();
  final List<Object?> patches = [];
  int gets = 0;
  bool refuse = false;

  late final MockClient client = MockClient((request) async {
    final path = request.url.path;
    if (request.method == 'GET' && path == '/v1/branches/$_branch/kitchen/tickets') {
      gets++;
      return _json(200, tickets);
    }
    if (request.method == 'GET' && path == '/v1/branches/$_otherBranch/kitchen/tickets') {
      return _json(200, <Object?>[]);
    }
    if (request.method == 'PATCH' && path == '/v1/branches/$_branch/kitchen/items') {
      final body = jsonDecode(request.body) as Map<String, Object?>;
      patches.add(body);
      if (refuse) return _json(409, {'code': 'kitchen_move_not_allowed', 'status': 409});
      final ids = (body['itemIds']! as List<Object?>).toSet();
      for (final ticket in tickets) {
        final items = ticket['items']! as List<Map<String, Object?>>;
        for (final item in items) {
          if (ids.contains(item['id'])) item['kitchenStatus'] = body['status'];
        }
        items.removeWhere((item) => item['kitchenStatus'] == 'served');
      }
      tickets.removeWhere((ticket) => (ticket['items']! as List<Object?>).isEmpty);
      return _json(200, {'itemIds': ids.toList(), 'status': body['status']});
    }
    return _json(404, {'code': 'not_found'});
  });
}

/// Records what is read; a reading lasts until [finish] or [stop].
class _FakeSpeaker implements Speaker {
  final ValueNotifier<bool> _speaking = ValueNotifier(false);
  final List<(String, String)> spoken = [];
  bool hasVoice = true;
  int stops = 0;

  @override
  ValueListenable<bool> get speaking => _speaking;

  @override
  Future<bool> speak(String text, {required String locale}) async {
    if (!hasVoice) {
      _speaking.value = false;
      return false;
    }
    spoken.add((text, locale));
    _speaking.value = true;
    return true;
  }

  @override
  Future<void> stop() async {
    stops++;
    _speaking.value = false;
  }

  void finish() => _speaking.value = false;
}

class _FakeSpeechInput implements SpeechInput {
  late void Function(String words) _onWords;
  late void Function(double level) _onLevel;
  late void Function(HeardSpeech heard) _onHeard;
  late void Function(SpeechProblem problem) _onProblem;
  int listens = 0;

  @override
  Future<void> listen({
    required String localeId,
    required void Function(String words) onWords,
    required void Function(double level) onLevel,
    required void Function(HeardSpeech heard) onHeard,
    required void Function(SpeechProblem problem) onProblem,
  }) async {
    listens++;
    _onWords = onWords;
    _onLevel = onLevel;
    _onHeard = onHeard;
    _onProblem = onProblem;
  }

  @override
  Future<void> stop() async {}

  @override
  Future<void> cancel() async {}

  void say(String words, {bool unsure = false}) {
    _onWords(words);
    _onLevel(0);
    _onHeard(HeardSpeech(words, unsure: unsure));
  }

  void fail(SpeechProblem problem) => _onProblem(problem);
}

class _AutoRead extends KitchenAutoRead {
  _AutoRead({required this.on});

  final bool on;

  @override
  bool build() => on;

  @override
  Future<void> set({required bool on}) async => state = on;
}

class _KitchenDevice extends PreferencesController {
  @override
  Preferences build() =>
      const Preferences(themeMode: ThemeMode.light, locale: 'vi', surface: AppSurface.kds);
}

const _branchNames = {_branch: 'Quận 1', _otherBranch: 'Quận 3'};

AppConfig _config({required bool canUpdate, required bool voice, required List<String> branches}) =>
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
        'displayName': 'Bếp',
        'roles': [
          {'key': 'kitchen', 'name': 'Bếp / Bar', 'isSystem': true},
        ],
      },
      'surface': 'kds',
      'permissions': ['kitchen.view', if (canUpdate) 'kitchen.update_status'],
      'branches': [
        for (final id in branches) {'id': id, 'name': _branchNames[id]},
      ],
      'modules': [
        {'key': 'kitchen', 'settings': <String, Object?>{}},
        if (voice)
          {
            'key': 'voice_ordering',
            'settings': {'guestVoice': true},
          },
      ],
      'nav': <Object?>[],
      'textOverrides': {'vi': <String, Object?>{}, 'en': <String, Object?>{}},
      'configVersion': '1',
    });

typedef _Kitchen = ({
  _KitchenServer server,
  _FakeSpeaker speaker,
  _FakeSpeechInput speech,
  RealtimeClient realtime,
  // The owner switches voice ordering on or off; the app reloads its config.
  void Function({required bool on}) setVoice,
  // The owner changes the branches this account may see; the app reloads its config.
  void Function(List<String> branches) setBranches,
});

/// The kitchen board of a kitchen device, signed in as the kitchen.
Future<_Kitchen> _openBoard(
  WidgetTester tester, {
  bool canUpdate = true,
  bool autoRead = false,
  bool twoBranches = false,
  Size size = const Size(800, 1600),
}) async {
  var voice = true;
  var branches = [_branch, if (twoBranches) _otherBranch];
  tester.view
    ..physicalSize = size
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final server = _KitchenServer();
  final speaker = _FakeSpeaker();
  final speech = _FakeSpeechInput();
  // Never connects: the test delivers its events.
  final realtime = RealtimeClient(
    baseUrl: Uri.parse('http://api.test/'),
    surface: 'kds',
    accessToken: () async => null,
  );
  addTearDown(realtime.dispose);
  final container = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      preferencesProvider.overrideWith(_KitchenDevice.new),
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      realtimeProvider.overrideWithValue(realtime),
      appConfigProvider.overrideWith(
        (ref) async => _config(canUpdate: canUpdate, voice: voice, branches: branches),
      ),
      apiClientProvider.overrideWithValue(
        ApiClient(
          baseUrl: Uri.parse('http://api.test/'),
          tokens: MemoryTokenStore(),
          httpClient: server.client,
        ),
      ),
      speakerProvider.overrideWithValue(speaker),
      speechInputProvider.overrideWithValue(speech),
      kitchenAutoReadProvider.overrideWith(() => _AutoRead(on: autoRead)),
    ],
  );
  addTearDown(container.dispose);
  await container.read(appConfigProvider.future);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(
        theme: buildTheme(Brightness.light),
        home: const Scaffold(body: KitchenScreen()),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return (
    server: server,
    speaker: speaker,
    speech: speech,
    realtime: realtime,
    setVoice: ({required bool on}) {
      voice = on;
      container.invalidate(appConfigProvider);
    },
    setBranches: (List<String> ids) {
      branches = ids;
      container.invalidate(appConfigProvider);
    },
  );
}

Future<void> _open(WidgetTester tester, String tile) async {
  await tester.tap(find.text(tile));
  await tester.pumpAndSettle();
}

void main() {
  test('kitchen voice commands require an exact supported phrase and table match', () {
    final groups = groupTickets(_tickets().map(KitchenTicket.fromJson).toList());
    expect(parseKitchenReadyCommand('xong bàn B1'), 'b1');
    expect(parseKitchenReadyCommand('Done table B1'), 'b1');
    expect(parseKitchenReadyCommand('mark table B1 ready'), 'b1');
    expect(parseKitchenReadyCommand('B1 xong'), isNull);
    expect(matchKitchenTableCommand('bàn B1', groups).single.key, _b1);
    expect(matchKitchenTableCommand('B5', groups), isEmpty);
  });

  testWidgets('the board shows one tile per table, longest wait first', (tester) async {
    await _openBoard(tester);

    final takeaway = find.text('260514-0003');
    expect(takeaway, findsOneWidget);
    expect(find.text('Mang về'), findsOneWidget);
    expect(tester.getTopLeft(takeaway).dx, lessThan(tester.getTopLeft(find.text('B1')).dx));
    expect(tester.getTopLeft(find.text('B1')).dx, lessThan(tester.getTopLeft(find.text('B2')).dx));
    expect(find.text('25 phút trước'), findsOneWidget);
    expect(find.text('12 phút trước'), findsOneWidget);
    expect(find.text('3 phút trước'), findsOneWidget);
    // B1 waits for its least advanced line.
    expect(find.text('Chờ làm'), findsNWidgets(2));
    expect(find.text('Đã xong'), findsOneWidget);
    expect(find.text('3 món'), findsNWidgets(2));
    expect(find.text('1 món'), findsOneWidget);
    expect(find.byTooltip('Khách tự gọi'), findsOneWidget);
    expect(find.text('Tự đọc phiếu mới'), findsOneWidget);
  });

  testWidgets('large text on a small phone gets one column of wider tiles', (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await _openBoard(tester, size: const Size(360, 740));

    final column = tester.getTopLeft(find.text('Mang về')).dx;
    expect(tester.getTopLeft(find.text('B1')).dx, column);
    expect(tester.getTopLeft(find.text('B2')).dx, column);
  });

  testWidgets('a table opens with its order; read aloud says what is left to cook', (tester) async {
    final kitchen = await _openBoard(tester);
    await _open(tester, 'B1');

    expect(find.text('260514-0001'), findsOneWidget);
    expect(find.text('Kiểu bò: Tái'), findsOneWidget);
    expect(find.text('Ghi chú: ít hành <nhiều rau>'), findsOneWidget);
    expect(find.text('Đang làm'), findsOneWidget);

    await tester.tap(find.text(_readAloud));
    await tester.pumpAndSettle();
    // Markup characters are not read: some engines would take them for SSML.
    expect(kitchen.speaker.spoken, [
      ('Bàn B1. 2 Phở bò, Kiểu bò Tái, ghi chú: ít hành nhiều rau. 1 Trà đá', 'vi-VN'),
    ]);

    await tester.tap(find.text('Dừng đọc'));
    await tester.pumpAndSettle();
    expect(kitchen.speaker.stops, 1);
    expect(find.text(_readAloud), findsOneWidget);

    kitchen.speaker.hasVoice = false;
    await tester.tap(find.text(_readAloud));
    await tester.pumpAndSettle();
    expect(find.text('Thiết bị chưa có giọng đọc cho ngôn ngữ này.'), findsOneWidget);
  });

  testWidgets('a kitchen voice command shows the heard words and needs confirmation', (
    tester,
  ) async {
    final kitchen = await _openBoard(tester);

    await tester.tap(find.text('Lệnh bằng giọng nói'));
    await tester.pump();
    expect(kitchen.speech.listens, 1);
    kitchen.speech.say('xong bàn B1', unsure: true);
    await tester.pumpAndSettle();

    expect(find.text('Đánh dấu B1 đã xong?'), findsOneWidget);
    expect(find.text('Đã nghe: xong bàn B1'), findsOneWidget);
    expect(find.textContaining('Hãy kiểm tra câu lệnh'), findsOneWidget);
    expect(kitchen.server.patches, isEmpty);

    await tester.tap(find.text('Huỷ'));
    await tester.pumpAndSettle();
    expect(kitchen.server.patches, isEmpty);

    await tester.tap(find.text('Lệnh bằng giọng nói'));
    await tester.pump();
    kitchen.speech.say('done table B1');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Đánh dấu đã xong'));
    await tester.pumpAndSettle();

    expect(kitchen.server.patches, hasLength(1));
    expect(kitchen.server.patches.single, {
      'itemIds': [_pho, _tra],
      'status': 'ready',
    });
    expect(find.text('Bàn B1 đã được đánh dấu xong'), findsOneWidget);
  });

  testWidgets('kitchen moves are sent at once and can be undone step by step', (tester) async {
    final kitchen = await _openBoard(tester);
    await _open(tester, 'B1');

    await tester.tap(find.text('Bắt đầu làm'));
    await tester.pumpAndSettle();
    expect(find.text('Phở bò · Đang làm'), findsOneWidget);
    expect(find.text('Đang làm'), findsNWidgets(2));
    await tester.tap(find.text(_undo));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Báo xong cả phiếu'));
    await tester.pumpAndSettle();
    expect(find.text('Đã xong'), findsNWidgets(2));
    await tester.tap(find.text(_undo));
    await tester.pumpAndSettle();

    // The API allows one step back at a time: ready → preparing → pending.
    expect(kitchen.server.patches, [
      {
        'itemIds': [_pho],
        'status': 'preparing',
      },
      {
        'itemIds': [_pho],
        'status': 'pending',
      },
      {
        'itemIds': [_pho, _tra],
        'status': 'ready',
      },
      {
        'itemIds': [_pho, _tra],
        'status': 'preparing',
      },
      {
        'itemIds': [_pho],
        'status': 'pending',
      },
    ]);
    expect(find.text('Chờ làm'), findsOneWidget);
    expect(find.text('Đang làm'), findsOneWidget);
  });

  testWidgets('a move made stale by another screen is explained and the list reloaded', (
    tester,
  ) async {
    final kitchen = await _openBoard(tester);
    await _open(tester, 'B1');
    final loads = kitchen.server.gets;
    kitchen.server.refuse = true;

    await tester.tap(find.text('Bắt đầu làm'));
    await tester.pumpAndSettle();

    expect(
      find.text(
        'Món vừa được cập nhật ở máy khác hoặc không thể chuyển sang trạng thái này. '
        'Hãy tải lại danh sách.',
      ),
      findsOneWidget,
    );
    expect(find.text(_undo), findsNothing);
    expect(kitchen.server.gets, loads + 1);
    expect(find.text('Bắt đầu làm'), findsOneWidget);
  });

  testWidgets('served is only sent once its undo has expired', (tester) async {
    final kitchen = await _openBoard(tester);
    await _open(tester, 'B2');

    await tester.tap(find.text('Đã ra món'));
    await tester.pumpAndSettle();
    expect(find.text('Cà phê sữa · Đã ra món'), findsOneWidget);
    expect(find.text('Cà phê sữa'), findsNothing);
    await tester.tap(find.text(_undo));
    await tester.pumpAndSettle();
    expect(find.text('Cà phê sữa'), findsOneWidget);
    expect(kitchen.server.patches, isEmpty);

    await tester.tap(find.text('Đã ra món'));
    await tester.pumpAndSettle();
    expect(kitchen.server.patches, isEmpty);
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(kitchen.server.patches, [
      {
        'itemIds': [_cafe],
        'status': 'served',
      },
    ]);
    expect(find.text('Chưa có phiếu nào.'), findsOneWidget);

    await tester.tap(find.text('Quay lại'));
    await tester.pumpAndSettle();
    expect(find.text('B2'), findsNothing);
    expect(find.text('B1'), findsOneWidget);
  });

  testWidgets('kitchen staff who may only look get no status buttons', (tester) async {
    await _openBoard(tester, canUpdate: false);
    expect(find.text('Lệnh bằng giọng nói'), findsNothing);
    await _open(tester, 'B1');

    expect(find.text('Phở bò'), findsOneWidget);
    expect(find.text('Bắt đầu làm'), findsNothing);
    expect(find.text('Báo xong'), findsNothing);
    expect(find.text('Báo xong cả phiếu'), findsNothing);
    expect(find.text(_readAloud), findsOneWidget);
  });

  testWidgets('new tickets refresh the board and are read aloud one after another', (tester) async {
    final kitchen = await _openBoard(tester, autoRead: true);
    final loads = kitchen.server.gets;
    // Ticket n for table B<n>, also listed by the API from now on.
    Map<String, Object?> arrive(int n) {
      final ticket = _ticket(
        'b${n}b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1',
        '260514-000$n',
        tableId: 'd${n}d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1',
        tableName: 'B$n',
        age: Duration.zero,
        items: [_item('c${n}c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'Bún chả', 1, 'pending')],
      );
      kitchen.server.tickets.add(ticket);
      return {...ticket, 'branchId': _branch};
    }

    kitchen.realtime.debugReceive(RealtimeEvent('kitchen.ticket', arrive(5)));
    await tester.pumpAndSettle();
    expect(find.text('B5'), findsOneWidget);
    expect(find.text('Phiếu mới · B5'), findsOneWidget);
    expect(kitchen.server.gets, loads + 1);
    expect(kitchen.speaker.spoken, [('Bàn B5. 1 Bún chả', 'vi-VN')]);

    // Another table arrives while B5 is being read: it waits its turn.
    kitchen.realtime.debugReceive(RealtimeEvent('kitchen.ticket', arrive(6)));
    await tester.pumpAndSettle();
    expect(find.text('Phiếu mới · B6'), findsOneWidget);
    expect(kitchen.speaker.spoken, hasLength(1));
    kitchen.speaker.finish();
    await tester.pumpAndSettle();
    expect(kitchen.speaker.spoken.last, ('Bàn B6. 1 Bún chả', 'vi-VN'));

    // Another branch's ticket is not this board's business.
    kitchen.realtime.debugReceive(
      RealtimeEvent('kitchen.ticket', {
        ..._tickets().first,
        'orderId': 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        'branchId': _otherBranch,
      }),
    );
    await tester.pumpAndSettle();
    expect(kitchen.server.gets, loads + 2);
    expect(kitchen.speaker.spoken, hasLength(2));

    await tester.pump(const Duration(seconds: 8));
    expect(find.text('Phiếu mới · B6'), findsNothing);

    // Back online after a drop: whatever was sent meanwhile is fetched.
    kitchen.realtime.status.value = RealtimeStatus.offline;
    kitchen.realtime.status.value = RealtimeStatus.online;
    await tester.pumpAndSettle();
    expect(kitchen.server.gets, loads + 3);

    await tester.tap(find.text('Tự đọc phiếu mới'));
    await tester.pumpAndSettle();
    expect(kitchen.speaker.stops, 1);
    kitchen.realtime.debugReceive(RealtimeEvent('kitchen.ticket', arrive(7)));
    await tester.pumpAndSettle();
    expect(find.text('Phiếu mới · B7'), findsOneWidget);
    expect(kitchen.speaker.spoken, hasLength(2));
  });

  testWidgets('reading aloud comes with voice ordering and stops when it is turned off', (
    tester,
  ) async {
    final kitchen = await _openBoard(tester, autoRead: true);
    final ticket = {..._tickets()[1], 'branchId': _branch};
    kitchen.realtime.debugReceive(RealtimeEvent('kitchen.ticket', ticket));
    await tester.pumpAndSettle();
    expect(kitchen.speaker.spoken, hasLength(1));

    kitchen.setVoice(on: false);
    await tester.pumpAndSettle();
    expect(kitchen.speaker.stops, 1);
    expect(find.text('Tự đọc phiếu mới'), findsNothing);

    // New tickets still show up, silently.
    kitchen.realtime.debugReceive(RealtimeEvent('kitchen.ticket', ticket));
    await tester.pumpAndSettle();
    expect(find.textContaining('Phiếu mới'), findsOneWidget);
    expect(kitchen.speaker.spoken, hasLength(1));
    await tester.pump(const Duration(seconds: 8));
    await _open(tester, 'B1');
    expect(find.text('Phở bò'), findsOneWidget);
    expect(find.text(_readAloud), findsNothing);
  });

  testWidgets('readings stop with the branch they were for', (tester) async {
    final kitchen = await _openBoard(tester, autoRead: true, twoBranches: true);
    // Two tables at once: B1 is read, B2 waits its turn.
    Future<void> arrive() async {
      for (final ticket in _tickets().skip(1)) {
        kitchen.realtime.debugReceive(
          RealtimeEvent('kitchen.ticket', {...ticket, 'branchId': _branch}),
        );
      }
      await tester.pumpAndSettle();
    }

    await arrive();
    expect(kitchen.speaker.spoken, hasLength(1));

    // The other branch has its own B2: this one's must not be read over it.
    await tester.tap(find.text('Quận 3'));
    await tester.pumpAndSettle();
    expect(kitchen.speaker.stops, 1);
    expect(find.text('B2'), findsNothing);
    kitchen.speaker.finish();
    await tester.pumpAndSettle();
    expect(kitchen.speaker.spoken, hasLength(1));

    // Back on Quận 1, which the owner then takes off this account.
    await tester.tap(find.text('Quận 1'));
    await tester.pumpAndSettle();
    await arrive();
    expect(kitchen.speaker.spoken, hasLength(2));
    final stops = kitchen.speaker.stops;
    kitchen.setBranches([_otherBranch]);
    await tester.pumpAndSettle();
    expect(kitchen.speaker.stops, stops + 1);
    kitchen.speaker.finish();
    await tester.pumpAndSettle();
    expect(kitchen.speaker.spoken, hasLength(2));
  });

  test('tickets from the API are checked and cleaned before use', () {
    Map<String, Object?> withItem(Map<String, Object?> item) =>
        _ticket('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'X', age: Duration.zero, items: [item]);

    final ticket = KitchenTicket.fromJson(
      withItem(_item(_pho, 'Phở\u202E bò', 1, 'pending', note: '  \u200B ')),
    );
    expect(ticket.items.single.name, 'Phở bò');
    expect(ticket.items.single.note, isNull);
    for (final bad in [
      _item('1; DROP', 'Phở bò', 1, 'pending'),
      _item(_pho, 'Phở bò', 0, 'pending'),
      _item(_pho, 'Phở bò', 1, 'cooking'),
    ]) {
      expect(() => KitchenTicket.fromJson(withItem(bad)), throwsFormatException);
    }
    expect(
      () => KitchenTicket.fromJson({
        ...withItem(_item(_pho, 'Phở bò', 1, 'pending')),
        'tableId': 'B1',
      }),
      throwsFormatException,
    );
  });

  test('options are grouped on the ticket and read out with their group', () {
    Map<String, Object?> traSua(List<Object?> options) =>
        _item(_tra, 'Trà sữa', 1, 'pending', note: 'ít ngọt', options: options);

    final item = KitchenItem.fromJson(
      traSua([
        {'name': 'L', 'groupName': 'Size'},
        {'name': 'Trân châu', 'groupName': 'Topping'},
        {'name': 'Thạch', 'groupName': 'Topping'},
        // Picked before option groups existed.
        {'name': 'Ít đá', 'groupName': null},
      ]),
    );
    expect(kitchenOptionsText(item.options), 'Size: L · Topping: Trân châu, Thạch · Ít đá');
    expect(
      kitchenSpeech(Translator('vi'), 'Bàn B1', [item]),
      'Bàn B1. 1 Trà sữa, Size L, Topping Trân châu, Thạch, Ít đá, ghi chú: ít ngọt',
    );

    for (final bad in [
      ['Size L'],
      [
        {'name': 1},
      ],
      [
        {'name': 'L', 'groupName': 1},
      ],
      List.filled(OrderLimits.optionsPerLine + 1, {'name': 'L'}),
    ]) {
      expect(() => KitchenItem.fromJson(traSua(bad)), throwsFormatException);
    }
  });

  test('the reading queue keeps the newest five and stops without a voice', () async {
    final speaker = _FakeSpeaker();
    final reader = KitchenReader(speaker);
    addTearDown(reader.dispose);

    final first = reader.enqueue('1', locale: 'vi-VN');
    await pumpEventQueue();
    final waiting = [for (var i = 2; i <= 7; i++) reader.enqueue('$i', locale: 'vi-VN')];
    // The oldest waiting reading made room for the newest.
    expect(await waiting.first, isTrue);
    speaker.hasVoice = false;
    speaker.finish();
    await pumpEventQueue();

    expect(await first, isTrue);
    expect(await waiting[1], isFalse);
    expect(await Future.wait(waiting.skip(2)), everyElement(isTrue));
    expect(speaker.spoken.map((s) => s.$1), ['1']);
  });
}
