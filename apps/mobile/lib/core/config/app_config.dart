import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../generated/i18n.g.dart';
import '../auth/session.dart';
import '../i18n/translator.dart';
import '../preferences/preferences.dart';

class NavItem {
  const NavItem({
    required this.moduleKey,
    required this.route,
    required this.labelKey,
    required this.icon,
    required this.order,
  });

  final String moduleKey;
  final String route;
  final String labelKey;
  final String icon;
  final int order;
}

class Branch {
  const Branch({required this.id, required this.name});

  final String id;
  final String name;
}

/// A role of the signed-in user. Built-in roles are shown in the reader's
/// language (`roles.<key>`); custom roles by the name the business gave them.
class RoleLabel {
  const RoleLabel({required this.key, required this.name, required this.isSystem});

  final String key;
  final String name;
  final bool isSystem;
}

/// What the server says this user may see on this surface: enabled modules,
/// permissions, navigation and the tenant's text overrides.
class AppConfig {
  const AppConfig({
    required this.industryKey,
    required this.tenantName,
    required this.userDisplayName,
    required this.roles,
    required this.permissions,
    required this.branches,
    required this.modules,
    required this.nav,
    required this.textOverrides,
    required this.configVersion,
    this.moduleSettings = const {},
    this.tenantId,
    this.userId,
  });

  /// Defensive parsing: unexpected shapes throw [FormatException].
  factory AppConfig.fromJson(Object? json) {
    final root = _map(json, 'config');
    final tenant = _map(root['tenant'], 'tenant');
    final user = _map(root['user'], 'user');
    final overrides = _map(root['textOverrides'], 'textOverrides');
    final industryKey = _string(tenant['industryKey'], 'tenant.industryKey');
    if (!kIndustryTerms.containsKey(industryKey)) {
      throw const FormatException('tenant.industryKey: unsupported value');
    }
    return AppConfig(
      tenantId: tenant['id'] is String ? tenant['id']! as String : null,
      userId: user['id'] is String ? user['id']! as String : null,
      industryKey: industryKey,
      tenantName: _string(tenant['name'], 'tenant.name'),
      userDisplayName: _string(user['displayName'], 'user.displayName'),
      roles: [
        for (final r in _list(user['roles'], 'user.roles'))
          RoleLabel(
            key: _string(_map(r, 'role')['key'], 'role.key'),
            name: _string(_map(r, 'role')['name'], 'role.name'),
            isSystem: _map(r, 'role')['isSystem'] == true,
          ),
      ],
      permissions: _list(
        root['permissions'],
        'permissions',
      ).map((p) => _string(p, 'permission')).toSet(),
      branches: [
        for (final b in _list(root['branches'], 'branches'))
          Branch(
            id: _string(_map(b, 'branch')['id'], 'branch.id'),
            name: _string(_map(b, 'branch')['name'], 'branch.name'),
          ),
      ],
      modules: {
        for (final m in _list(root['modules'], 'modules'))
          _string(_map(m, 'module')['key'], 'module.key'),
      },
      moduleSettings: {
        for (final m in _list(root['modules'], 'modules'))
          _string(_map(m, 'module')['key'], 'module.key'): Map.unmodifiable(
            _map(_map(m, 'module')['settings'] ?? const <String, Object?>{}, 'module.settings'),
          ),
      },
      nav: [
        for (final n in _list(root['nav'], 'nav'))
          NavItem(
            moduleKey: _string(_map(n, 'nav')['moduleKey'], 'nav.moduleKey'),
            route: _string(_map(n, 'nav')['route'], 'nav.route'),
            labelKey: _string(_map(n, 'nav')['labelKey'], 'nav.labelKey'),
            icon: _string(_map(n, 'nav')['icon'], 'nav.icon'),
            order: _int(_map(n, 'nav')['order'], 'nav.order'),
          ),
      ]..sort((a, b) => a.order.compareTo(b.order)),
      textOverrides: {
        for (final locale in kSupportedLocales)
          locale: {
            for (final entry in _map(
              overrides[locale] ?? const <String, Object?>{},
              'texts',
            ).entries)
              if (entry.value is String) entry.key: entry.value! as String,
          },
      },
      configVersion: _string(root['configVersion'], 'configVersion'),
    );
  }

  final String tenantName;
  final String? tenantId;
  final String? userId;
  final String industryKey;
  final String userDisplayName;
  final List<RoleLabel> roles;
  final Set<String> permissions;
  final List<Branch> branches;
  final Set<String> modules;

  /// Settings of each enabled module, as the business saved them.
  final Map<String, Map<String, Object?>> moduleSettings;
  final List<NavItem> nav;
  final Map<String, Map<String, String>> textOverrides;
  final String configVersion;

  bool can(String permission) => permissions.contains(permission);
}

Map<String, Object?> _map(Object? value, String field) =>
    value is Map<String, Object?> ? value : throw FormatException('$field: expected object');

List<Object?> _list(Object? value, String field) =>
    value is List<Object?> ? value : throw FormatException('$field: expected list');

String _string(Object? value, String field) =>
    value is String ? value : throw FormatException('$field: expected string');

int _int(Object? value, String field) =>
    value is int ? value : throw FormatException('$field: expected int');

final appConfigProvider = FutureProvider<AppConfig>((ref) async {
  final surface = ref.watch(preferencesProvider.select((p) => p.surface));
  if (surface == null) throw StateError('No device surface selected');
  final json = await ref.watch(apiClientProvider).get('/v1/app-config?surface=${surface.name}');
  return AppConfig.fromJson(json);
});

/// Translations for the current language with the tenant's overrides once signed in.
final translatorProvider = Provider<Translator>((ref) {
  final locale = ref.watch(preferencesProvider.select((p) => p.locale));
  final signedIn = ref.watch(sessionProvider).value is SignedIn;
  final hasSurface = ref.watch(preferencesProvider.select((p) => p.surface != null));
  final overrides = signedIn && hasSurface
      ? ref.watch(appConfigProvider).value?.textOverrides[locale]
      : null;
  final industryKey = signedIn && hasSurface
      ? ref.watch(appConfigProvider).value?.industryKey ?? 'fnb'
      : 'fnb';
  return Translator(locale, industryKey: industryKey, overrides: overrides ?? const {});
});
