import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/modules/module_registry.dart';
import '../../core/preferences/preferences.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/plain_text.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import '../printing/print_hub.dart';

/// Navigation built from the server's app-config: only enabled modules the
/// user may use on this surface appear. NavigationRail on tablets (POS/KDS),
/// a bottom NavigationBar on phones.
class AppShell extends ConsumerWidget {
  const AppShell({required this.location, required this.registry, super.key});

  final String location;
  final ScreenRegistry registry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider);
    // Keep the realtime connection (and the print hub, when this device is
    // one) running while the shell is shown, also under pushed screens.
    ref
      ..watch(realtimeProvider)
      ..watch(printHubProvider)
      ..listen(
        printHubLogProvider,
        (before, after) => _announceFailure(context, ref, before, after),
      );

    return config.when(
      loading: () => const Scaffold(body: Center(child: CircularProgressIndicator())),
      error: (_, _) => Scaffold(
        body: StateMessage(
          icon: LucideIcons.cloudOff,
          title: t(T.commonStatesError),
          description: t(T.commonStatesOffline),
          action: Wrap(
            spacing: FnbSpacing.s3,
            runSpacing: FnbSpacing.s3,
            alignment: WrapAlignment.center,
            children: [
              FilledButton.icon(
                onPressed: () => ref.invalidate(appConfigProvider),
                icon: const Icon(LucideIcons.refreshCw),
                label: Text(t(T.commonActionsRetry)),
              ),
              OutlinedButton(
                onPressed: () => ref.read(sessionProvider.notifier).logout(),
                child: Text(t(T.commonActionsSignOut)),
              ),
            ],
          ),
        ),
      ),
      data: (config) => _Shell(config: config, location: location, registry: registry),
    );
  }
}

/// A print that failed after its retries: say so wherever staff are, since
/// nobody else will print it (the server gave the job to this device).
void _announceFailure(
  BuildContext context,
  WidgetRef ref,
  List<HubJob>? before,
  List<HubJob> after,
) {
  final was = {for (final job in before ?? const <HubJob>[]) job.jobId: job.status};
  for (final job in after) {
    if (job.status != HubJobStatus.failed || was[job.jobId] == HubJobStatus.failed) continue;
    final t = ref.read(translatorProvider);
    final doc = job.document;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          duration: const Duration(seconds: 10),
          content: Row(
            children: [
              const Icon(LucideIcons.printerX, size: 18),
              const SizedBox(width: FnbSpacing.s2),
              Expanded(
                child: Text(
                  t(T.printingFailedToast, {
                    'kind': t('printing.kind.${doc.kind.wire}'),
                    'table': doc.tableName ?? '—',
                  }),
                ),
              ),
            ],
          ),
          action: SnackBarAction(
            label: t(T.commonActionsRetry),
            onPressed: () => unawaited(ref.read(printHubProvider)?.retry(job)),
          ),
        ),
      );
    return;
  }
}

class _Shell extends ConsumerWidget {
  const _Shell({required this.config, required this.location, required this.registry});

  final AppConfig config;
  final String location;
  final ScreenRegistry registry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final nav = config.nav;
    final index = nav.indexWhere((item) => item.route == location);

    // No module on this surface for this user (e.g. a waiter on the KDS).
    final onlySettings = nav.every((item) => item.route == '/settings');
    if (nav.isEmpty || (onlySettings && location != '/settings')) {
      return Scaffold(
        body: StateMessage(
          icon: LucideIcons.lock,
          title: t(T.posNoAccess),
          action: FilledButton(
            onPressed: () => ref.read(preferencesProvider.notifier).setSurface(null),
            child: Text(t(T.posSwitchSurface)),
          ),
        ),
      );
    }
    // Unknown or no-longer-allowed route (module switched off): go to the first one.
    if (index < 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (context.mounted) context.go(nav.first.route);
      });
      return const Scaffold(body: SizedBox.shrink());
    }

    final current = nav[index];
    final body =
        registry.builderFor(current.route)?.call(context) ??
        StateMessage(
          icon: navIcon(current.icon),
          title: t(T.commonComingSoonTitle),
          description: t(T.commonComingSoonDescription),
        );
    final wide = MediaQuery.sizeOf(context).width >= 720;
    final bar = AppBar(
      title: Text(t(current.labelKey)),
      actions: const [
        _ConnectionChip(),
        SizedBox(width: FnbSpacing.s3),
      ],
    );

    if (wide) {
      return Scaffold(
        appBar: bar,
        body: Row(
          children: [
            NavigationRail(
              selectedIndex: index,
              labelType: NavigationRailLabelType.all,
              onDestinationSelected: (i) => context.go(nav[i].route),
              destinations: [
                for (final item in nav)
                  NavigationRailDestination(
                    icon: Icon(navIcon(item.icon)),
                    label: Text(t(item.labelKey)),
                  ),
              ],
            ),
            const VerticalDivider(width: 1),
            Expanded(child: body),
          ],
        ),
      );
    }
    return Scaffold(
      appBar: bar,
      body: body,
      bottomNavigationBar: nav.length < 2
          ? null
          : NavigationBar(
              selectedIndex: index,
              onDestinationSelected: (i) => context.go(nav[i].route),
              destinations: [
                for (final item in nav)
                  NavigationDestination(icon: Icon(navIcon(item.icon)), label: t(item.labelKey)),
              ],
            ),
    );
  }
}

/// Live connection state: icon + text, never colour alone.
class _ConnectionChip extends ConsumerStatefulWidget {
  const _ConnectionChip();

  @override
  ConsumerState<_ConnectionChip> createState() => _ConnectionChipState();
}

class _ConnectionChipState extends ConsumerState<_ConnectionChip> {
  StreamSubscription<RealtimeEvent>? _subscription;
  RealtimeClient? _client;

  @override
  void dispose() {
    unawaited(_subscription?.cancel());
    super.dispose();
  }

  void _listen(RealtimeClient? client) {
    if (identical(client, _client)) return;
    _client = client;
    unawaited(_subscription?.cancel());
    _subscription = client?.events
        .where((e) => {'qr.order_requested', 'qr.service_requested'}.contains(e.name))
        .listen((event) {
          final table = event.data['tableName'];
          if (!mounted || table is! String) return;
          final t = ref.read(translatorProvider);
          final requestType = event.data['requestType'];
          final message = switch (requestType) {
            'call_staff' => t(T.posQrCallStaffToast, {'table': sanitizePlainText(table)}),
            'request_bill' => t(T.posQrBillToast, {'table': sanitizePlainText(table)}),
            _ when event.name == 'qr.order_requested' => t(T.posQrRequestToast, {
              'table': sanitizePlainText(table),
            }),
            _ => null,
          };
          if (message == null) return;
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
        });
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final client = ref.watch(realtimeProvider);
    _listen(client);
    if (client == null) return const SizedBox.shrink();
    return ValueListenableBuilder<RealtimeStatus>(
      valueListenable: client.status,
      builder: (context, status, _) => status == RealtimeStatus.online
          ? StatusBadge(
              tone: FnbTone.success,
              icon: LucideIcons.wifi,
              label: t(T.commonStatesOnline),
            )
          : StatusBadge(
              tone: status == RealtimeStatus.connecting ? FnbTone.warning : FnbTone.danger,
              icon: LucideIcons.wifiOff,
              label: t(
                status == RealtimeStatus.connecting ? T.commonStatesSyncing : T.commonStatesOffline,
              ),
            ),
    );
  }
}
