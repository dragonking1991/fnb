import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/app/app.dart';
import 'package:fnb_mobile/app/router.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/modules/module_registry.dart';
import 'package:fnb_mobile/core/preferences/pinned_navigation.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/printing/print_hub.dart';
import 'package:fnb_mobile/features/shell/app_shell.dart';
import 'package:fnb_mobile/generated/modules.g.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _MemoryPreferences extends Fake implements SharedPreferencesWithCache {
  final values = <String, Object>{};
  @override
  String? getString(String key) => values[key] as String?;
  @override
  bool? getBool(String key) => values[key] as bool?;
  @override
  Future<void> setString(String key, String value) async => values[key] = value;
  @override
  Future<void> setBool(String key, bool value) async => values[key] = value;
  @override
  Future<void> remove(String key) async => values.remove(key);
}

class _SignedInSession extends SessionController {
  @override
  Future<SessionState> build() async => const SignedIn();
}

void main() {
  testWidgets('pin menu hides routes no longer returned by the RBAC-filtered config', (
    tester,
  ) async {
    final store = _MemoryPreferences()..values[PrefKeys.locale] = 'en';
    const config = AppConfig(
      tenantId: 'tenant',
      userId: 'user',
      industryKey: 'fnb',
      tenantName: 'Demo',
      userDisplayName: 'Cashier',
      roles: [],
      permissions: {},
      branches: [],
      modules: {},
      nav: [
        NavItem(
          moduleKey: 'tables',
          route: '/tables',
          labelKey: 'nav.tables',
          icon: 'layout-grid',
          order: 1,
        ),
        NavItem(
          moduleKey: 'core',
          route: '/settings',
          labelKey: 'nav.deviceSettings',
          icon: 'settings',
          order: 2,
        ),
      ],
      textOverrides: {},
      configVersion: '1',
    );
    final container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(store),
        appConfigProvider.overrideWith((_) async => config),
        sessionProvider.overrideWith(_SignedInSession.new),
        realtimeProvider.overrideWithValue(null),
        printHubProvider.overrideWithValue(null),
      ],
    );
    addTearDown(container.dispose);
    const scope = (tenantId: 'tenant', userId: 'user');
    final pins = container.read(pinnedNavigationProvider(scope).notifier);
    await pins.toggle('/shifts', ['/shifts']);
    await pins.toggle('/tables', ['/tables']);
    await container.read(appConfigProvider.future);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: buildTheme(Brightness.light),
          home: AppShell(
            location: '/tables',
            registry: ScreenRegistry({'/tables': (_) => const SizedBox.expand()}),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Pinned shortcuts'));
    await tester.pumpAndSettle();
    expect(find.text('Unpin this screen'), findsOneWidget);
    expect(
      find.byType(PopupMenuItem<String>),
      findsNWidgets(2),
      reason: 'only the current visible table shortcut and pin toggle are shown',
    );
    await tester.tap(find.text('Unpin this screen'));
    await tester.pumpAndSettle();
    expect(container.read(pinnedNavigationProvider(scope)), ['/shifts']);
  });

  testWidgets('phone bar keeps pinned screens and moves the rest under More', (tester) async {
    tester.view
      ..devicePixelRatio = 1
      ..physicalSize = const Size(390, 844);
    addTearDown(tester.view.reset);
    final store = _MemoryPreferences()..values[PrefKeys.locale] = 'en';
    const routes = ['tables', 'orders', 'menu', 'shift', 'memberships', 'quotes', 'recall'];
    final config = AppConfig(
      tenantId: 'tenant',
      userId: 'user',
      industryKey: 'fnb',
      tenantName: 'Demo',
      userDisplayName: 'Cashier',
      roles: const [],
      permissions: const {},
      branches: const [],
      modules: const {},
      nav: [
        for (final (i, route) in routes.indexed)
          NavItem(
            moduleKey: route,
            route: '/$route',
            labelKey: 'nav.$route',
            icon: 'layout-grid',
            order: i,
          ),
      ],
      textOverrides: const {},
      configVersion: '1',
    );
    final container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(store),
        appConfigProvider.overrideWith((_) async => config),
        sessionProvider.overrideWith(_SignedInSession.new),
        realtimeProvider.overrideWithValue(null),
        printHubProvider.overrideWithValue(null),
      ],
    );
    addTearDown(container.dispose);
    await container
        .read(pinnedNavigationProvider((tenantId: 'tenant', userId: 'user')).notifier)
        .toggle('/recall', ['/recall']);
    await container.read(appConfigProvider.future);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: buildTheme(Brightness.light),
          home: AppShell(
            location: '/quotes',
            registry: ScreenRegistry({'/quotes': (_) => const SizedBox.expand()}),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final bar = find.byType(NavigationBar);
    final labels = tester
        .widgetList<NavigationDestination>(
          find.descendant(of: bar, matching: find.byType(NavigationDestination)),
        )
        .map((destination) => destination.label);
    expect(labels, ['Follow-up', 'Tables', 'Orders', 'Menu', 'More']);
    expect(
      tester.widget<NavigationBar>(bar).selectedIndex,
      4,
      reason: 'a screen outside the bar marks More as current',
    );

    await tester.tap(find.descendant(of: bar, matching: find.text('More')));
    await tester.pumpAndSettle();
    final sheet = find.byType(BottomSheet);
    expect(find.descendant(of: sheet, matching: find.byType(ListTile)), findsNWidgets(7));
    expect(tester.widget<ListTile>(find.widgetWithText(ListTile, 'Quotes')).selected, isTrue);
  });

  testWidgets('one-hand mode lowers phone workspace and large text respects system scaling', (
    tester,
  ) async {
    tester.view
      ..physicalSize = const Size(400, 800)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    double? height;
    double? textSize;
    Widget app({double systemScale = 1, double keyboard = 0}) => MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(
          size: const Size(400, 800),
          textScaler: TextScaler.linear(systemScale),
          viewInsets: EdgeInsets.only(bottom: keyboard),
        ),
        child: DeviceAccessibility(
          oneHand: true,
          largeText: true,
          child: Builder(
            builder: (context) {
              height = MediaQuery.sizeOf(context).height;
              textSize = MediaQuery.textScalerOf(context).scale(16);
              return const SizedBox.expand(key: ValueKey('workspace'));
            },
          ),
        ),
      ),
    );
    await tester.pumpWidget(app());
    expect(tester.getTopLeft(find.byKey(const ValueKey('workspace'))).dy, 160);
    expect(height, 640);
    expect(textSize, 20.8);
    await tester.pumpWidget(app(systemScale: 2, keyboard: 300));
    expect(height, 800);
    expect(textSize, 32);
  });
  test('device accessibility settings persist across other preference edits and reload', () async {
    final store = _MemoryPreferences();
    final container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(store)],
    );
    addTearDown(container.dispose);
    final controller = container.read(preferencesProvider.notifier);
    await controller.setOneHand(true);
    await controller.setLargeText(true);
    await controller.setThemeMode(ThemeMode.dark);
    await controller.setLocale('en');
    await controller.setSurface(AppSurface.waiter);
    await controller.setSurface(null);
    container.invalidate(preferencesProvider);
    final restored = container.read(preferencesProvider);
    expect(restored.oneHand, isTrue);
    expect(restored.largeText, isTrue);
    expect(restored.locale, 'en');
    expect(restored.themeMode, ThemeMode.dark);
    expect(restored.surface, isNull);
  });

  test(
    'navigation pins are stored per tenant/user and only accessible routes can be added',
    () async {
      final store = _MemoryPreferences();
      final container = ProviderContainer(
        overrides: [sharedPreferencesProvider.overrideWithValue(store)],
      );
      addTearDown(container.dispose);
      const first = (tenantId: 'tenant-a', userId: 'user-a');
      const otherUser = (tenantId: 'tenant-a', userId: 'user-b');
      const otherTenant = (tenantId: 'tenant-b', userId: 'user-a');
      final pins = container.read(pinnedNavigationProvider(first).notifier);
      await pins.toggle('/tables', ['/tables']);
      await pins.toggle('/payments', ['/tables']);
      await pins.toggle('/order/customer-id', ['/order/customer-id']);
      expect(container.read(pinnedNavigationProvider(first)), ['/tables']);
      expect(container.read(pinnedNavigationProvider(otherUser)), isEmpty);
      expect(container.read(pinnedNavigationProvider(otherTenant)), isEmpty);
      container.invalidate(pinnedNavigationProvider(first));
      expect(container.read(pinnedNavigationProvider(first)), ['/tables']);
      await container.read(pinnedNavigationProvider(first).notifier).toggle('/tables', ['/tables']);
      expect(container.read(pinnedNavigationProvider(first)), isEmpty);
    },
  );
  test('maps every icon of the shared module catalog to the same Lucide icon as the web', () {
    final names = {
      for (final module in kModuleCatalog) ...[
        module.icon,
        for (final entry in module.nav) entry.icon,
      ],
    };
    expect(names.where((name) => !kNavIcons.containsKey(name)), isEmpty);
  });

  group('AppConfig.fromJson', () {
    Map<String, Object?> sample() => {
      'tenant': {
        'id': 't',
        'code': 'demo',
        'name': 'Cà Phê Demo',
        'plan': 'pro',
        'industryKey': 'fnb',
      },
      'user': {
        'id': 'u',
        'displayName': 'Thu ngân',
        'roles': [
          {'key': 'cashier', 'name': 'Thu ngân', 'isSystem': true},
          {'key': 'custom_ab12cd34ef56', 'name': 'Pha chế ca tối', 'isSystem': false},
        ],
      },
      'surface': 'pos',
      'permissions': ['order.view', 'table.view'],
      'branches': [
        {'id': 'b1', 'name': 'Quận 1'},
      ],
      'modules': [
        {'key': 'tables', 'settings': <String, Object?>{}},
        {
          'key': 'printing',
          'settings': {'paperWidthMm': 58},
        },
      ],
      'nav': [
        {
          'moduleKey': 'core',
          'route': '/settings',
          'labelKey': 'nav.deviceSettings',
          'icon': 'settings',
          'order': 999,
        },
        {
          'moduleKey': 'tables',
          'route': '/tables',
          'labelKey': 'nav.tables',
          'icon': 'layout-grid',
          'order': 10,
        },
      ],
      'textOverrides': {
        'vi': {'nav.tables': 'Sơ đồ phòng', 'bad': 42},
        'en': <String, Object?>{},
      },
      'configVersion': '7',
    };

    test('parses the server config and orders navigation', () {
      final config = AppConfig.fromJson(sample());
      expect(config.nav.map((n) => n.route), ['/tables', '/settings']);
      expect((config.tenantId, config.userId), ('t', 'u'));
      expect(config.can('table.view'), isTrue);
      expect(config.modules, {'tables', 'printing'});
      expect(config.moduleSettings['printing'], {'paperWidthMm': 58});
      expect(config.textOverrides['vi'], {'nav.tables': 'Sơ đồ phòng'});
      expect(config.roles.map((r) => (r.key, r.name, r.isSystem)), [
        ('cashier', 'Thu ngân', true),
        ('custom_ab12cd34ef56', 'Pha chế ca tối', false),
      ]);
    });

    test('rejects malformed payloads instead of guessing', () {
      expect(() => AppConfig.fromJson(sample()..['nav'] = 'oops'), throwsFormatException);
      expect(() => AppConfig.fromJson(null), throwsFormatException);
      final unknownIndustry = sample();
      (unknownIndustry['tenant']! as Map<String, Object?>)['industryKey'] = 'unknown';
      expect(() => AppConfig.fromJson(unknownIndustry), throwsFormatException);
    });
  });

  group('guardRoute', () {
    const withSurface = Preferences(
      themeMode: ThemeMode.system,
      locale: 'vi',
      surface: AppSurface.pos,
    );
    const noSurface = Preferences(themeMode: ThemeMode.system, locale: 'vi');

    test('splash while restoring, login when signed out, setup without device mode', () {
      expect(guardRoute(null, withSurface, '/tables'), '/splash');
      expect(guardRoute(const SignedOut(), withSurface, '/tables'), '/login');
      expect(guardRoute(const SignedOut(), withSurface, '/login'), isNull);
      expect(guardRoute(const SignedIn(), noSurface, '/tables'), '/setup');
    });

    test('signed-in users leave public routes for the app', () {
      expect(guardRoute(const SignedIn(), withSurface, '/login'), '/home');
      expect(guardRoute(const SignedIn(), withSurface, '/tables'), isNull);
    });
  });
}
