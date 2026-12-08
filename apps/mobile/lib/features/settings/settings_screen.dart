import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/preferences/preferences.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';

const String kAppVersion = String.fromEnvironment('APP_VERSION', defaultValue: '0.1.0');

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final prefs = ref.watch(preferencesProvider);
    final controller = ref.read(preferencesProvider.notifier);
    final config = ref.watch(appConfigProvider).value;

    return ListView(
      padding: const EdgeInsets.all(FnbSpacing.s4),
      children: [
        if (config != null)
          _Section(
            child: ListTile(
              leading: const Icon(LucideIcons.store),
              title: Text(config.tenantName),
              subtitle: Text(
                [
                  config.userDisplayName,
                  ...config.roles.map((r) => r.isSystem ? t('roles.${r.key}') : r.name),
                ].join(' · '),
              ),
            ),
          ),
        _Section(
          title: t(T.deviceSettingsAppearance),
          child: SegmentedButton<ThemeMode>(
            segments: [
              ButtonSegment(
                value: ThemeMode.light,
                icon: const Icon(LucideIcons.sun),
                label: Text(t(T.commonThemeLight)),
              ),
              ButtonSegment(
                value: ThemeMode.dark,
                icon: const Icon(LucideIcons.moon),
                label: Text(t(T.commonThemeDark)),
              ),
              ButtonSegment(
                value: ThemeMode.system,
                icon: const Icon(LucideIcons.monitor),
                label: Text(t(T.commonThemeSystem)),
              ),
            ],
            selected: {prefs.themeMode},
            onSelectionChanged: (selection) => controller.setThemeMode(selection.first),
          ),
        ),
        _Section(
          title: t(T.deviceSettingsLanguage),
          child: SegmentedButton<String>(
            segments: [
              for (final locale in kSupportedLocales)
                ButtonSegment(value: locale, label: Text(t('common.language.$locale'))),
            ],
            selected: {prefs.locale},
            onSelectionChanged: (selection) => controller.setLocale(selection.first),
          ),
        ),
        _Section(
          child: ListTile(
            leading: const Icon(LucideIcons.arrowLeftRight),
            title: Text(t(T.posSwitchSurface)),
            subtitle: prefs.surface == null ? null : Text(t('pos.surface.${prefs.surface!.name}')),
            trailing: const Icon(LucideIcons.chevronRight),
            onTap: () => controller.setSurface(null),
          ),
        ),
        _Section(
          title: t('pos.accessibility.title'),
          child: Column(
            children: [
              SwitchListTile(
                title: Text(t('pos.accessibility.oneHand')),
                subtitle: Text(t('pos.accessibility.oneHandHint')),
                value: prefs.oneHand,
                onChanged: controller.setOneHand,
              ),
              SwitchListTile(
                title: Text(t('pos.accessibility.largeText')),
                subtitle: Text(t('pos.accessibility.largeTextHint')),
                value: prefs.largeText,
                onChanged: controller.setLargeText,
              ),
            ],
          ),
        ),
        _Section(
          title: t(T.deviceSettingsAbout),
          child: ListTile(
            leading: const Icon(LucideIcons.info),
            title: Text(t(T.commonAppName)),
            subtitle: Text(t(T.deviceSettingsVersion, {'version': kAppVersion})),
          ),
        ),
        const SizedBox(height: FnbSpacing.s2),
        OutlinedButton.icon(
          onPressed: () => ref.read(sessionProvider.notifier).logout(),
          icon: const Icon(LucideIcons.logOut),
          label: Text(t(T.commonActionsSignOut)),
        ),
      ],
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.child, this.title});

  final String? title;
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: FnbSpacing.s4),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (title != null)
          Padding(
            padding: const EdgeInsets.only(left: FnbSpacing.s1, bottom: FnbSpacing.s2),
            child: Text(
              title!.toUpperCase(),
              style: TextStyle(
                color: context.palette.fgMuted,
                fontSize: FnbTypeScale.xs,
                fontWeight: FontWeight.w600,
                letterSpacing: 0.6,
              ),
            ),
          ),
        if (child is ListTile) Card(child: child) else child,
      ],
    ),
  );
}
