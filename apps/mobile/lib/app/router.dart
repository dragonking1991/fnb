import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/auth/session.dart';
import '../core/preferences/preferences.dart';
import '../features/auth/login_screen.dart';
import '../features/orders/order_composer_screen.dart';
import '../features/setup/device_enrollment_screen.dart';
import '../features/setup/surface_picker_screen.dart';
import '../features/shell/app_shell.dart';
import '../features/tables/table_bill_screen.dart';
import 'screens.dart';

const _publicRoutes = {'/splash', '/login', '/enroll', '/setup'};

/// Navigation guard (UX only: the API authorises every request itself):
/// restoring → splash, signed out → login, no device mode → setup.
String? guardRoute(SessionState? session, Preferences prefs, String location) {
  if (session == null) return location == '/splash' ? null : '/splash';
  if (session is SignedOut) return location == '/login' || location == '/enroll' ? null : '/login';
  if (prefs.surface == null) return location == '/setup' ? null : '/setup';
  return _publicRoutes.contains(location) ? '/home' : null;
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref
    ..listen(sessionProvider, (_, _) => refresh.value++)
    ..listen(preferencesProvider.select((p) => p.surface), (_, _) => refresh.value++)
    ..onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: refresh,
    redirect: (context, state) => guardRoute(
      ref.read(sessionProvider).value,
      ref.read(preferencesProvider),
      state.matchedLocation,
    ),
    routes: [
      GoRoute(
        path: '/splash',
        builder: (_, _) => const Scaffold(body: Center(child: CircularProgressIndicator())),
      ),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      GoRoute(path: '/enroll', builder: (_, _) => const DeviceEnrollmentScreen()),
      GoRoute(path: '/setup', builder: (_, _) => const SurfacePickerScreen()),
      // Above the sections: takes the whole screen (the composer checks access).
      GoRoute(
        path: '/order/:branchId/:tableId',
        builder: (_, state) => OrderComposerScreen(
          branchId: state.pathParameters['branchId']!,
          tableId: state.pathParameters['tableId']!,
        ),
      ),
      GoRoute(
        path: '/bill/:branchId/:tableId',
        builder: (_, state) => TableBillScreen(
          branchId: state.pathParameters['branchId']!,
          tableId: state.pathParameters['tableId']!,
        ),
      ),
      ShellRoute(
        builder: (context, state, child) => child,
        routes: [
          GoRoute(
            path: '/:section',
            builder: (_, state) => AppShell(
              location: '/${state.pathParameters['section']}',
              registry: kScreenRegistry,
            ),
          ),
        ],
      ),
    ],
    debugLogDiagnostics: kDebugMode,
  );
});
