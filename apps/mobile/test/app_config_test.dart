import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/app/router.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/modules/module_registry.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/generated/modules.g.dart';
import 'package:material_ui/material_ui.dart' show ThemeMode;

void main() {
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
