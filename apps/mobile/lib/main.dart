import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/app.dart';
import 'core/network/api_problem.dart';
import 'core/preferences/preferences.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final preferences = await SharedPreferencesWithCache.create(
    cacheOptions: const SharedPreferencesWithCacheOptions(allowList: PrefKeys.all),
  );
  runApp(
    ProviderScope(
      overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
      // Only network hiccups are retried (with backoff); API errors are final.
      retry: (count, error) =>
          error is NetworkFailure && count < 5 ? Duration(seconds: 1 << count) : null,
      child: const FnbApp(),
    ),
  );
}
