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
    );
  }
}
