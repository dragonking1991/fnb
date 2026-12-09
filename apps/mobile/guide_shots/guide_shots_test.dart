// Renders the real app against recorded API responses to make user-guide
// screenshots. Not part of `flutter test`; run with:
//   flutter test guide_shots/guide_shots_test.dart --update-goldens \
//     --dart-define=SHOTS=/tmp/fnb-shots
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/app/app.dart';
import 'package:fnb_mobile/app/router.dart';
import 'package:fnb_mobile/core/auth/device_identity.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/speech/speaker.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _root = String.fromEnvironment('SHOTS', defaultValue: '/tmp/fnb-shots');
const _only = String.fromEnvironment('ONLY');
const _locales = String.fromEnvironment('LOCALES', defaultValue: 'vi,en');

class _MemoryPreferences extends Fake implements SharedPreferencesWithCache {
  final values = <String, Object>{};
  @override
  String? getString(String key) => values[key] as String?;
  @override
  bool? getBool(String key) => values[key] as bool?;
  @override
  int? getInt(String key) => values[key] as int?;
  @override
  double? getDouble(String key) => values[key] as double?;
  @override
  List<String>? getStringList(String key) => values[key] as List<String>?;
  @override
  bool containsKey(String key) => values.containsKey(key);
  @override
  Future<void> setString(String key, String value) async => values[key] = value;
  @override
  Future<void> setBool(String key, bool value) async => values[key] = value;
  @override
  Future<void> setInt(String key, int value) async => values[key] = value;
  @override
  Future<void> setDouble(String key, double value) async => values[key] = value;
  @override
  Future<void> setStringList(String key, List<String> value) async => values[key] = value;
  @override
  Future<void> remove(String key) async => values.remove(key);
}

class _SilentSpeaker implements Speaker {
  @override
  final ValueNotifier<bool> speaking = ValueNotifier(false);
  @override
  Future<bool> speak(String text, {required String locale}) async => true;
  @override
  Future<void> stop() async {}
}

class _SignedIn extends SessionController {
  @override
  Future<SessionState> build() async => const SignedIn();
}

class _SignedOut extends SessionController {
  _SignedOut([this.expired = false]);
  final bool expired;
  @override
  Future<SessionState> build() async => SignedOut(expired: expired);
}

/// Replays `fixtures/<profile>.json`; unknown requests are listed in `<profile>.missing`.
class _Fixtures {
  _Fixtures(this.profile) {
    final file = File('$_root/fixtures/$profile.json');
    if (file.existsSync()) {
      data = (jsonDecode(file.readAsStringSync()) as Map<String, Object?>).cast();
    }
  }
  final String profile;
  Map<String, Object?> data = {};
  bool offline = false;

  Future<http.Response> handle(http.Request request) async {
    if (offline) throw http.ClientException('offline');
    final key =
        '${request.method} ${request.url.path}'
        '${request.url.hasQuery ? '?${request.url.query}' : ''}';
    final hit = data[key] as Map<String, Object?>?;
    if (hit == null) {
      File('$_root/fixtures/$profile.missing')
        ..createSync(recursive: true)
        ..writeAsStringSync('$key\n', mode: FileMode.append);
      return http.Response(
        jsonEncode({'type': 'about:blank', 'title': 'Not recorded', 'status': 404}),
        404,
        headers: {'content-type': 'application/problem+json'},
      );
    }
    return http.Response(
      jsonEncode(hit['body']),
      hit['status']! as int,
      headers: {'content-type': 'application/json'},
    );
  }
}

class Scene {
  const Scene(
    this.name, {
    required this.profile,
    this.kind = 'pos',
    this.route,
    this.signedIn = true,
    this.expired = false,
    this.dark = false,
    this.tablet = false,
    this.allNav = false,
    this.offline = false,
    this.act,
  });
  final String name;
  final String profile;
  final String? kind;
  final String? route;
  final bool signedIn;
  final bool expired;
  final bool dark;
  final bool tablet;
  final bool allNav;
  final bool offline;
  final Future<void> Function(WidgetTester tester, String locale)? act;
}

Future<void> _settle(WidgetTester tester, [int frames = 15]) async {
  for (var i = 0; i < frames; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

String _slug(String route) => route.replaceAll(RegExp('^/'), '').replaceAll('/', '-');

const _uuid = '0b8f6a52-7d0e-4c55-9a1e-3f4d5c6b7a81';
final _secret = 'A' * 43;

Future<void> _shoot(WidgetTester tester, String file) async {
  await expectLater(find.byType(FnbApp), matchesGoldenFile(Uri.file(file)));
  stdout.writeln('shot $file');
}

Future<void> _run(WidgetTester tester, Scene scene, String locale) async {
  final fixtures = _Fixtures(scene.profile)..offline = scene.offline;
  final store = _MemoryPreferences()
    ..values[PrefKeys.locale] = locale
    ..values[PrefKeys.theme] = scene.dark ? 'dark' : 'light';
  if (scene.signedIn && scene.kind != null && scene.route != '/setup') {
    store.values[PrefKeys.surface] = scene.kind!;
  }
  final api = ApiClient(
    baseUrl: Uri.parse('https://api.example.com'),
    tokens: MemoryTokenStore(
      StoredSession(
        accessToken: 'recorded',
        accessTokenExpiresAt: DateTime.now().add(const Duration(days: 1)),
        refreshToken: 'recorded',
        refreshTokenExpiresAt: DateTime.now().add(const Duration(days: 30)),
      ),
    ),
    httpClient: MockClient(fixtures.handle),
  );
  final container = ProviderContainer(
    retry: (count, error) => null,
    overrides: [
      sharedPreferencesProvider.overrideWithValue(store),
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      apiClientProvider.overrideWithValue(api),
      realtimeProvider.overrideWithValue(null),
      speakerProvider.overrideWithValue(_SilentSpeaker()),
      deviceIdentityStoreProvider.overrideWithValue(
        MemoryDeviceIdentityStore(
          scene.kind == null ? null : DeviceIdentity(id: _uuid, secret: _secret, kind: scene.kind!),
        ),
      ),
      sessionProvider.overrideWith(
        scene.signedIn ? _SignedIn.new : () => _SignedOut(scene.expired),
      ),
    ],
  );
  final size = scene.tablet ? const Size(1280, 800) : const Size(390, 844);
  final ratio = scene.tablet ? 1.5 : 2.0;
  tester.view
    ..devicePixelRatio = ratio
    ..physicalSize = size * ratio;
  await tester.pumpWidget(UncontrolledProviderScope(container: container, child: const FnbApp()));
  await _settle(tester, 10);
  final router = container.read(routerProvider);
  if (scene.route != null && scene.route != '/setup') {
    router.go(scene.route!);
    await _settle(tester);
  }
  final dir = '$_root/app/$locale';
  if (scene.allNav) {
    final config = container.read(appConfigProvider).value;
    for (final item in config?.nav ?? const <NavItem>[]) {
      router.go(item.route);
      await _settle(tester);
      await _shoot(tester, '$dir/${scene.name}-${_slug(item.route)}.png');
    }
  } else {
    if (scene.act != null) await scene.act!(tester, locale);
    await _shoot(tester, '$dir/${scene.name}.png');
  }
  await tester.pumpWidget(const SizedBox.shrink());
  container.dispose();
  api.close();
}

Future<void> _font(String family, List<String> files) async {
  final loader = FontLoader(family);
  for (final file in files) {
    loader.addFont(
      Future.value(ByteData.sublistView(File('$_root/fonts/$file').readAsBytesSync())),
    );
  }
  await loader.load();
}

const _branch = '01a25961-f52b-7cb9-aca5-8879945a3aea';
const _freeTable = '01a25961-f627-7569-81dd-5945d0d288d7';
const _busyTable = '01a25961-f61d-7973-b8b1-10cd2c1de9b7';

Future<void> _openMore(WidgetTester tester, String locale) async {
  await tester.tap(find.byIcon(LucideIcons.ellipsis));
  await _settle(tester, 8);
}

Future<void> _addTwo(WidgetTester tester, String locale) async {
  for (final index in [0, 0, 2]) {
    await tester.tap(find.byIcon(LucideIcons.plus).at(index));
    await _settle(tester, 4);
  }
}

final scenes = <Scene>[
  // Start
  const Scene('app-enroll', profile: 'public', kind: null, signedIn: false, route: '/enroll'),
  const Scene('app-login', profile: 'public', signedIn: false),
  const Scene('app-login-expired', profile: 'public', signedIn: false, expired: true),
  const Scene('app-setup', profile: 'fnb-owner', route: '/setup'),
  // Every screen the server gives each surface
  const Scene('app-fnb-pos', profile: 'fnb-owner', allNav: true, tablet: true),
  const Scene('app-fnb-waiter', profile: 'fnb-owner', kind: 'waiter', allNav: true),
  const Scene('app-fnb-kds', profile: 'fnb-owner', kind: 'kds', allNav: true, tablet: true),
  const Scene('app-fnb-owner', profile: 'fnb-owner', kind: 'owner', allNav: true),
  const Scene('app-fnb-cashier', profile: 'fnb-staff', allNav: true),
  const Scene('app-spa', profile: 'spa-owner', kind: 'owner', allNav: true),
  const Scene('app-clinic', profile: 'clinic-owner', kind: 'owner', allNav: true),
  const Scene('app-fitness', profile: 'fitness-owner', kind: 'owner', allNav: true),
  const Scene('app-services', profile: 'services-owner', kind: 'owner', allNav: true),
  // Variants and situations
  const Scene('app-tables-tablet', profile: 'fnb-owner', route: '/tables', tablet: true),
  const Scene('app-tables-dark', profile: 'fnb-owner', route: '/tables', dark: true),
  const Scene('app-offline', profile: 'fnb-owner', offline: true),
  const Scene(
    'app-order',
    profile: 'fnb-owner',
    route: '/order/$_branch/$_freeTable',
    tablet: true,
  ),
  const Scene(
    'app-order-cart',
    profile: 'fnb-owner',
    route: '/order/$_branch/$_freeTable',
    tablet: true,
    act: _addTwo,
  ),
  const Scene('app-bill', profile: 'fnb-owner', route: '/bill/$_branch/$_busyTable', tablet: true),
  const Scene('app-more', profile: 'fnb-staff', route: '/tables', act: _openMore),
];

void main() {
  setUpAll(() async {
    await _font('Roboto', ['Roboto-Regular.ttf', 'Roboto-Medium.ttf', 'Roboto-Bold.ttf']);
    await _font('MaterialIcons', ['MaterialIcons-Regular.otf']);
    await _font('packages/lucide_icons_flutter/Lucide', ['lucide.ttf']);
  });

  for (final locale in _locales.split(',')) {
    for (final scene in scenes) {
      if (_only.isNotEmpty && !_only.split(',').contains(scene.name)) continue;
      testWidgets('${scene.name} $locale', (tester) async {
        debugDisableShadows = false;
        try {
          await _run(tester, scene, locale);
        } finally {
          debugDisableShadows = true;
          tester.view.reset();
        }
      });
    }
  }
}
