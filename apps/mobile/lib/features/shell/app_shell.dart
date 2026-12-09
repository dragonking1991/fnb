import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/modules/module_registry.dart';
import '../../core/network/pending_orders.dart';
import '../../core/preferences/pinned_navigation.dart';
import '../../core/preferences/preferences.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/plain_text.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import '../printing/print_hub.dart';
import '../tables/tables_screen.dart';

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
    final screen =
        registry.builderFor(current.route)?.call(context) ??
        StateMessage(
          icon: navIcon(current.icon),
          title: t(T.commonComingSoonTitle),
          description: t(T.commonComingSoonDescription),
        );
    final pending = ref
        .watch(pendingOrdersProvider)
        .where(
          (order) =>
              config.can('order.create') &&
              config.can('menu.view') &&
              config.branches.any((branch) => branch.id == order.branchId),
        )
        .toList();
    final body = Column(
      children: [
        if (pending.isNotEmpty)
          Material(
            color: Theme.of(context).colorScheme.errorContainer,
            child: ListTile(
              leading: const Icon(LucideIcons.cloudOff),
              title: Text(t('pos.network.pending', {'count': pending.length})),
              subtitle: Text(t('pos.network.queueHint')),
              trailing: const Icon(LucideIcons.chevronRight),
              onTap: () => showModalBottomSheet<void>(
                context: context,
                useSafeArea: true,
                showDragHandle: true,
                builder: (sheetContext) => ListView(
                  shrinkWrap: true,
                  children: [
                    for (final order in pending)
                      ListTile(
                        title: Text(
                          ref
                                  .read(tablesProvider(order.branchId))
                                  .value
                                  ?.where((table) => table.id == order.tableId)
                                  .firstOrNull
                                  ?.name ??
                              t(T.ordersNewOrder),
                        ),
                        subtitle: Text(t('pos.network.reviewRetry')),
                        trailing: const Icon(LucideIcons.chevronRight),
                        onTap: () {
                          Navigator.of(sheetContext).pop();
                          context.push('/order/${order.branchId}/${order.tableId}');
                        },
                      ),
                  ],
                ),
              ),
            ),
          ),
        Expanded(child: screen),
      ],
    );
    final wide = MediaQuery.sizeOf(context).width >= 720;
    final bar = AppBar(
      title: Text(t(current.labelKey)),
      actions: [
        if (config.tenantId != null && config.userId != null)
          _PinMenu(config: config, current: current),
        const _ConnectionChip(),
        const SizedBox(width: FnbSpacing.s3),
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
      bottomNavigationBar: nav.length < 2 ? null : _PhoneBar(config: config, current: current),
    );
  }
}

/// A phone bar holds five destinations at most. With more screens, the first
/// four (pinned ones first) stay in the bar and "More" lists every screen.
class _PhoneBar extends ConsumerWidget {
  const _PhoneBar({required this.config, required this.current});

  static const _slots = 5;

  final AppConfig config;
  final NavItem current;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final nav = config.nav;
    final pins = config.tenantId != null && config.userId != null
        ? ref.watch(pinnedNavigationProvider((tenantId: config.tenantId!, userId: config.userId!)))
        : const <String>[];
    final overflow = nav.length > _slots;
    final bar = overflow
        ? [
            for (final route in pins) ...nav.where((item) => item.route == route),
            ...nav.where((item) => !pins.contains(item.route)),
          ].take(_slots - 1).toList()
        : nav;
    final selected = bar.indexOf(current);
    return NavigationBar(
      selectedIndex: selected < 0 ? bar.length : selected,
      onDestinationSelected: (i) {
        if (i < bar.length) {
          context.go(bar[i].route);
          return;
        }
        unawaited(
          showModalBottomSheet<void>(
            context: context,
            useSafeArea: true,
            showDragHandle: true,
            isScrollControlled: true,
            builder: (sheetContext) => ListView(
              shrinkWrap: true,
              children: [
                for (final item in nav)
                  ListTile(
                    leading: Icon(navIcon(item.icon)),
                    title: Text(t(item.labelKey)),
                    selected: item == current,
                    trailing: item == current ? const Icon(LucideIcons.check) : null,
                    onTap: () {
                      Navigator.of(sheetContext).pop();
                      context.go(item.route);
                    },
                  ),
              ],
            ),
          ),
        );
      },
      destinations: [
        for (final item in bar)
          NavigationDestination(icon: Icon(navIcon(item.icon)), label: t(item.labelKey)),
        if (overflow)
          NavigationDestination(icon: const Icon(LucideIcons.ellipsis), label: t(T.posMore)),
      ],
    );
  }
}

class _PinMenu extends ConsumerWidget {
  const _PinMenu({required this.config, required this.current});

  final AppConfig config;
  final NavItem current;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scope = (tenantId: config.tenantId!, userId: config.userId!);
    final pins = ref.watch(pinnedNavigationProvider(scope));
    final t = ref.watch(translatorProvider);
    return PopupMenuButton<String>(
      tooltip: t('pos.pins.title'),
      icon: Icon(pins.contains(current.route) ? LucideIcons.pinOff : LucideIcons.pin),
      onSelected: (route) {
        if (route == 'toggle') {
          unawaited(
            ref
                .read(pinnedNavigationProvider(scope).notifier)
                .toggle(current.route, config.nav.map((entry) => entry.route)),
          );
        } else if (config.nav.any((entry) => entry.route == route)) {
          context.go(route);
        }
      },
      itemBuilder: (_) => [
        PopupMenuItem(
          value: 'toggle',
          child: Text(t(pins.contains(current.route) ? 'pos.pins.unpin' : 'pos.pins.pin')),
        ),
        for (final item in config.nav.where((item) => pins.contains(item.route)))
          PopupMenuItem(
            value: item.route,
            child: ListTile(
              leading: Icon(navIcon(item.icon)),
              title: Text(t(item.labelKey)),
              contentPadding: EdgeInsets.zero,
            ),
          ),
      ],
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
    return ValueListenableBuilder<bool>(
      valueListenable: ref.watch(apiClientProvider).offline,
      builder: (context, offline, _) => offline
          ? StatusBadge(
              tone: FnbTone.danger,
              icon: LucideIcons.cloudOff,
              label: t('pos.network.offline'),
            )
          : client == null
          ? const SizedBox.shrink()
          : ValueListenableBuilder<RealtimeStatus>(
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
                        status == RealtimeStatus.connecting
                            ? T.commonStatesSyncing
                            : T.commonStatesOffline,
                      ),
                    ),
            ),
    );
  }
}
