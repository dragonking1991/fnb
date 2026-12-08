import {
  KITCHEN_LIMITS,
  KITCHEN_SETTABLE_STATUSES,
  KITCHEN_STATUSES,
  KITCHEN_TRANSITIONS,
  MENU_LIMITS,
  MODULE_CATALOG,
  MODULE_KEYS,
  ORDER_LIMITS,
  PERMISSIONS,
  PERMISSION_KEYS,
  QUICK_NOTE_LIMITS,
  SURFACES,
  VOICE_LIMITS,
} from '@fnb/contracts';
import { HEADER, dartString, uniqueIdentifiers } from './dart.ts';

function limitsClass(name: string, doc: string, limits: Readonly<Record<string, number>>): string {
  const fields = Object.entries(limits).map(([key, value]) => {
    if (!/^[a-z][A-Za-z0-9]*$/.test(key) || !Number.isSafeInteger(value)) {
      throw new Error(`${name}.${key}: expected an integer limit`);
    }
    return `  static const int ${key} = ${value};`;
  });
  return `/// ${doc}\nabstract final class ${name} {\n${fields.join('\n')}\n}`;
}

export function generateOrderRules(): string {
  const list = (values: readonly string[]) => `[${values.map(dartString).join(', ')}]`;
  const transitions = KITCHEN_STATUSES.map(
    (from) => `  ${dartString(from)}: ${list(KITCHEN_TRANSITIONS[from])},`,
  ).join('\n');
  return `${HEADER('packages/contracts/src/{schemas/{orders,voice,kitchen,menu},modules/catalog}.ts')}
// The API enforces these; the app applies them first only to explain.

${limitsClass('OrderLimits', 'Order line caps (`ORDER_LIMITS`).', ORDER_LIMITS)}

${limitsClass('QuickNoteLimits', 'Orders module quick note chips (`QUICK_NOTE_LIMITS`).', QUICK_NOTE_LIMITS)}

${limitsClass('MenuLimits', 'Menu caps (`MENU_LIMITS`).', MENU_LIMITS)}

${limitsClass('VoiceLimits', 'Voice draft caps (`VOICE_LIMITS`).', VOICE_LIMITS)}

${limitsClass('KitchenLimits', 'Kitchen screen caps (`KITCHEN_LIMITS`).', KITCHEN_LIMITS)}

/// Statuses the kitchen sets; voiding is a cashier/manager action.
const List<String> kKitchenSettableStatuses = ${list(KITCHEN_SETTABLE_STATUSES)};

/// Allowed kitchen moves: one step back undoes a mis-tap.
const Map<String, List<String>> kKitchenTransitions = {
${transitions}
};
`;
}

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
    layer: ${dartString(m.layer)},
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
    required this.layer,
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
  final String layer;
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
