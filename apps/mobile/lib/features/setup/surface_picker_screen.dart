import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/preferences/preferences.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/modules.g.dart';

const Map<AppSurface, IconData> _surfaceIcons = {
  AppSurface.pos: LucideIcons.calculator,
  AppSurface.waiter: LucideIcons.conciergeBell,
  AppSurface.kds: LucideIcons.chefHat,
  AppSurface.owner: LucideIcons.chartColumn,
};

/// One-time device setup: what this tablet/phone is used for. Each surface
/// gets its own navigation and realtime rooms; the server still checks the
/// user's permissions for it.
class SurfacePickerScreen extends ConsumerWidget {
  const SurfacePickerScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final current = ref.watch(preferencesProvider.select((p) => p.surface));
    final palette = context.palette;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(FnbSpacing.s6),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    t(T.posChooseSurface),
                    style: Theme.of(context).textTheme.headlineSmall
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: FnbSpacing.s1),
                  Text(t(T.posChooseSurfaceHint), style: TextStyle(color: palette.fgMuted)),
                  const SizedBox(height: FnbSpacing.s6),
                  for (final surface in kDeviceSurfaces) ...[
                    Card(
                      clipBehavior: Clip.antiAlias,
                      child: ListTile(
                        minVerticalPadding: FnbSpacing.s4,
                        leading: Icon(_surfaceIcons[surface], color: palette.primary, size: 28),
                        title: Text(
                          t('pos.surface.${surface.name}'),
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        subtitle: Text(t('pos.surfaceHint.${surface.name}')),
                        trailing: Icon(
                          current == surface
                              ? LucideIcons.circleCheckBig
                              : LucideIcons.chevronRight,
                          color: current == surface ? palette.primary : palette.fgMuted,
                        ),
                        selected: current == surface,
                        onTap: () => ref.read(preferencesProvider.notifier).setSurface(surface),
                      ),
                    ),
                    const SizedBox(height: FnbSpacing.s3),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
