import {
  MODULE_CATALOG,
  MODULE_KEYS,
  PERMISSIONS,
  PERMISSION_KEYS,
  SURFACES,
} from '@fnb/contracts';
import { HEADER, dartString, uniqueIdentifiers } from './dart.ts';

export function generatePermissions(): string {
  const ids = uniqueIdentifiers(PERMISSION_KEYS);
  const constants = PERMISSION_KEYS.map(
    (p) => `  static const String ${ids.get(p)} = ${dartString(p)};`,
  ).join('\n');
  const sensitive = PERMISSION_KEYS.filter((p) => PERMISSIONS[p].sensitive)
    .map((p) => `  ${dartString(p)},`)
    .join('\n');
  const owner = PERMISSION_KEYS.map(
    (p) => `  ${dartString(p)}: ${dartString(PERMISSIONS[p].module)},`,
  ).join('\n');
  return `${HEADER('packages/contracts/src/permissions.ts')}
/// Permission keys (\`resource.action\`). The API is the authority; the app
/// only uses these to hide what the user cannot do.
abstract final class Perm {
${constants}
}

/// Money/stock/security actions: shown with a lock icon, audited server-side.
const Set<String> kSensitivePermissions = {
${sensitive}
};

/// Permission → owning module (a disabled module disables its permissions).
const Map<String, String> kPermissionModule = {
${owner}
};
`;
}

export function generateModules(): string {
  const ids = uniqueIdentifiers(MODULE_KEYS);
  const keyConstants = MODULE_KEYS.map(
    (k) => `  static const String ${ids.get(k)} = ${dartString(k)};`,
  ).join('\n');
  const modules = MODULE_CATALOG.map((m) => {
    const nav = m.nav
      .map(
        (n) =>
          `      NavEntryDef(surface: AppSurface.${n.surface}, route: ${dartString(n.route)}, labelKey: ${dartString(n.labelKey)}, icon: ${dartString(n.icon)}, requires: ${n.requires ? dartString(n.requires) : 'null'}, order: ${n.order}),`,
      )
      .join('\n');
    return `  ModuleDef(
    key: ${dartString(m.key)},
    tier: ${dartString(m.tier)},
    canDisable: ${m.canDisable},
    defaultEnabled: ${m.defaultEnabled},
    dependsOn: [${m.dependsOn.map(dartString).join(', ')}],
    icon: ${dartString(m.icon)},
    labelKey: ${dartString(m.labelKey)},
    descriptionKey: ${dartString(m.descriptionKey)},
    nav: [${nav ? `\n${nav}\n    ` : ''}],
  ),`;
  }).join('\n');
  return `${HEADER('packages/contracts/src/modules/catalog.ts')}
/// Application surfaces (one UX per job).
enum AppSurface { ${SURFACES.join(', ')} }

abstract final class ModuleKeys {
${keyConstants}
  static const List<String> all = [${MODULE_KEYS.map(dartString).join(', ')}];
}

class NavEntryDef {
  const NavEntryDef({
    required this.surface,
    required this.route,
    required this.labelKey,
    required this.icon,
    required this.requires,
    required this.order,
  });

  final AppSurface surface;
  final String route;
  final String labelKey;
  final String icon;

  /// Permission needed to see the entry; null = any signed-in user.
  final String? requires;
  final int order;
}

class ModuleDef {
  const ModuleDef({
    required this.key,
    required this.tier,
    required this.canDisable,
    required this.defaultEnabled,
    required this.dependsOn,
    required this.icon,
    required this.labelKey,
    required this.descriptionKey,
    required this.nav,
  });

  final String key;
  final String tier;
  final bool canDisable;
  final bool defaultEnabled;
  final List<String> dependsOn;
  final String icon;
  final String labelKey;
  final String descriptionKey;
  final List<NavEntryDef> nav;
}

const List<ModuleDef> kModuleCatalog = [
${modules}
];
`;
}
