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
import 'package:fnb_mobile/features/settings/payout_accounts_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

const _pending = '11111111-1111-4111-8111-111111111111';
const _live = '22222222-2222-4222-8222-222222222222';
const _owner = ['payout_account.manage'];

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(locale: 'en', themeMode: ThemeMode.light);
}

Map<String, Object?> _account(String id, String state, {String number = '0011223344'}) => {
  'id': id,
  'bankBin': '970436',
  'bankName': 'Vietcombank',
  'accountNumber': number,
  'accountName': 'CONG TY FNB',
  'state': state,
  'inUse': state == 'live',
  'createdAt': '2025-01-01T00:00:00Z',
  'createdBy': 'An',
  'approveBefore': state == 'awaiting_device' ? '2025-01-02T00:00:00Z' : null,
  'verifiedAt': null,
  'verifiedBy': null,
  'verifiedDevice': null,
  'activatesAt': null,
  'disabledAt': null,
  'disabledBy': null,
};

http.Response _json(int status, Object body) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

typedef _Post = ({String path, Object? body});

Future<({List<_Post> posts, int Function() loads})> _open(
  WidgetTester tester, {
  List<String> permissions = _owner,
  required List<Map<String, Object?>> accounts,
  http.Response Function(_Post post)? onPost,
}) async {
  tester.view
    ..physicalSize = const Size(800, 1600)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final posts = <_Post>[];
  var loads = 0;
  final client = MockClient((request) async {
    if (request.method == 'GET' && request.url.path == '/v1/payout-accounts') {
      loads++;
      return _json(200, accounts);
    }
    if (request.method == 'POST') {
      final post = (path: request.url.path, body: jsonDecode(request.body));
      posts.add(post);
      return onPost!(post);
    }
    return _json(404, {'code': 'not_found'});
  });
  final container = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      preferencesProvider.overrideWith(_English.new),
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      realtimeProvider.overrideWithValue(null),
      appConfigProvider.overrideWith(
        (ref) async => AppConfig.fromJson({
          'tenant': {
            'id': 't',
            'code': 'demo',
            'name': 'Demo',
            'plan': 'pro',
            'industryKey': 'fnb',
          },
          'user': {
            'id': 'u',
            'displayName': 'Owner',
            'roles': [
              {'key': 'owner', 'name': 'Owner', 'isSystem': true},
            ],
          },
          'surface': 'pos',
          'permissions': permissions,
          'branches': <Object?>[],
          'modules': [
            {'key': 'vietqr', 'settings': <String, Object?>{}},
          ],
          'nav': <Object?>[],
          'textOverrides': {'vi': <String, Object?>{}, 'en': <String, Object?>{}},
          'configVersion': '1',
        }),
      ),
      apiClientProvider.overrideWithValue(
        ApiClient(
          baseUrl: Uri.parse('http://api.test/'),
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
        home: const Scaffold(body: PayoutAccountsScreen()),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return (posts: posts, loads: () => loads);
}

void main() {
  testWidgets('an owner approves a pending account here with their password', (tester) async {
    final activates = DateTime.utc(2025, 1, 3, 9, 30);
    var refuse = true;
    final server = await _open(
      tester,
      accounts: [_account(_pending, 'awaiting_device')],
      onPost: (_) => refuse
          ? _json(403, {'code': 'device_approval_required'})
          : _json(200, {
              ..._account(_pending, 'cooling_off'),
              'activatesAt': activates.toIso8601String(),
            }),
    );
    expect(find.text('Awaiting device approval'), findsOneWidget);
    expect(find.text('0011 2233 44'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Approve'));
    await tester.pumpAndSettle();
    final sheetApprove = find.widgetWithText(FilledButton, 'Approve').last;
    await tester.tap(sheetApprove);
    await tester.pumpAndSettle();
    expect(server.posts, isEmpty, reason: 'no password, no request');

    await tester.enterText(find.widgetWithText(TextField, 'Your password'), 'secret');
    await tester.pump();
    await tester.tap(sheetApprove);
    await tester.pumpAndSettle();
    expect(find.textContaining('other than the one that sent the request'), findsOneWidget);
    expect(find.text('secret'), findsNothing, reason: 'a refused password is cleared');

    refuse = false;
    await tester.enterText(find.widgetWithText(TextField, 'Your password'), 'secret');
    await tester.pump();
    await tester.tap(sheetApprove);
    await tester.pumpAndSettle();
    expect(server.posts.map((p) => p.path), [
      '/v1/payout-accounts/$_pending/verify',
      '/v1/payout-accounts/$_pending/verify',
    ]);
    expect(server.posts.last.body, {'currentPassword': 'secret'});
    final local = activates.toLocal();
    String two(int n) => n.toString().padLeft(2, '0');
    expect(
      find.text(
        'Approved — the account is used from '
        '${two(local.day)}/${two(local.month)} ${two(local.hour)}:${two(local.minute)}',
      ),
      findsOneWidget,
    );
    expect(server.loads(), 2);
  });

  testWidgets('disabling the only live account warns that VietQR stops', (tester) async {
    final server = await _open(
      tester,
      accounts: [
        _account(_live, 'live'),
        _account(_pending, 'awaiting_device', number: '99887766'),
      ],
      onPost: (_) => _json(200, _account(_live, 'disabled')),
    );
    expect(find.text('Used for QR codes'), findsOneWidget);
    await tester.tap(find.widgetWithText(TextButton, 'Disable account'));
    await tester.pumpAndSettle();
    expect(find.textContaining('only live account'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, 'Your password'), 'secret');
    await tester.pump();
    await tester.tap(find.widgetWithText(FilledButton, 'Disable account'));
    await tester.pumpAndSettle();
    expect(server.posts.single.path, '/v1/payout-accounts/$_live/disable');
    expect(find.text('Account disabled'), findsOneWidget);
  });

  testWidgets('staff without the permission see nothing and load nothing', (tester) async {
    final server = await _open(tester, permissions: const ['order.create'], accounts: const []);
    expect(find.text('0011 2233 44'), findsNothing);
    expect(server.loads(), 0);
  });
}
