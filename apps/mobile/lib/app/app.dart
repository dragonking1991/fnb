import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/config/app_config.dart';
import '../core/preferences/preferences.dart';
import '../core/theme/app_theme.dart';
import '../generated/i18n.g.dart';
import 'router.dart';

class FnbApp extends ConsumerWidget {
  const FnbApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final prefs = ref.watch(preferencesProvider);
    final t = ref.watch(translatorProvider);
    return MaterialApp.router(
      title: t(T.commonAppName),
      debugShowCheckedModeBanner: false,
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      themeMode: prefs.themeMode,
      locale: Locale(prefs.locale),
      supportedLocales: [for (final code in kSupportedLocales) Locale(code)],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      routerConfig: ref.watch(routerProvider),
      builder: (context, child) => DeviceAccessibility(
        oneHand: prefs.oneHand,
        largeText: prefs.largeText,
        child: child ?? const SizedBox.shrink(),
      ),
    );
  }
}

class DeviceAccessibility extends StatelessWidget {
  const DeviceAccessibility({
    required this.oneHand,
    required this.largeText,
    required this.child,
    super.key,
  });

  final bool oneHand;
  final bool largeText;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    return ColoredBox(
      color: Theme.of(context).scaffoldBackgroundColor,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final lower = oneHand && constraints.maxWidth < 720 && media.viewInsets.bottom == 0;
          final size = Size(constraints.maxWidth, constraints.maxHeight * (lower ? 0.8 : 1));
          return Align(
            alignment: Alignment.bottomCenter,
            child: SizedBox.fromSize(
              size: size,
              child: MediaQuery(
                data: media.copyWith(
                  size: size,
                  textScaler: largeText && media.textScaler.scale(16) < 20.8
                      ? const TextScaler.linear(1.3)
                      : media.textScaler,
                ),
                child: child,
              ),
            ),
          );
        },
      ),
    );
  }
}
