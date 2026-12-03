import 'dart:async';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/preferences/preferences.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/speech/speech_locale.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/modules.g.dart';
import '../common/widgets.dart';
import 'kitchen_ticket_page.dart';
import 'kitchen_tickets.dart';
import 'kitchen_widgets.dart';

/// Kitchen display: one tile per waiting table, longest wait first, kept
/// current by realtime events. With voice ordering on, a kitchen device can
/// read new tickets aloud.
class KitchenScreen extends ConsumerStatefulWidget {
  const KitchenScreen({super.key});

  @override
  ConsumerState<KitchenScreen> createState() => _KitchenScreenState();
}

class _KitchenScreenState extends ConsumerState<KitchenScreen> {
  String? _selectedBranch;
  // Branch on screen, for the realtime listener.
  String? _shownBranch;
  StreamSubscription<RealtimeEvent>? _events;
  RealtimeClient? _client;
  RealtimeStatus? _status;
  // Table of the latest new ticket, shown for a few seconds.
  String? _arrival;
  Timer? _arrivalTimer;

  static const _refreshOn = {'kitchen.ticket', 'kitchen.item_updated', 'order.created'};

  @override
  void initState() {
    super.initState();
    ref
      ..listenManual(realtimeProvider, (_, client) => _subscribe(client), fireImmediately: true)
      // The owner turned voice off: nothing more is read, starting now.
      ..listenManual(appConfigProvider.select((c) => c.value?.modules), (_, modules) {
        if (modules != null && !modules.contains(ModuleKeys.voiceOrdering)) {
          unawaited(ref.read(kitchenReaderProvider).stop());
        }
      })
      // The branch on screen was taken off this account: its readings go with it.
      ..listenManual(appConfigProvider.select((c) => c.value?.branches), (_, branches) {
        final shown = _shownBranch;
        if (branches != null && shown != null && !branches.any((b) => b.id == shown)) {
          unawaited(ref.read(kitchenReaderProvider).stop());
        }
      });
  }

  void _subscribe(RealtimeClient? client) {
    unawaited(_events?.cancel());
    _client?.status.removeListener(_onStatus);
    _client = client;
    _status = client?.status.value;
    client?.status.addListener(_onStatus);
    _events = client?.events.where((e) => _refreshOn.contains(e.name)).listen(_onEvent);
  }

  /// Back online: tickets sent meanwhile never arrived.
  void _onStatus() {
    final status = _client?.status.value;
    if (status == RealtimeStatus.online && _status != RealtimeStatus.online) {
      final branch = _shownBranch;
      if (branch != null) ref.invalidate(kitchenTicketsProvider(branch));
    }
    _status = status;
  }

  void _onEvent(RealtimeEvent event) {
    final branch = _shownBranch;
    // Staff covering several branches hear all of them; only the one on screen matters.
    final from = event.data['branchId'];
    if (branch == null || (from is String && from != branch)) return;
    ref.invalidate(kitchenTicketsProvider(branch));
    if (event.name == 'kitchen.ticket') _announce(event.data);
  }

  void _announce(Map<String, Object?> data) {
    final KitchenTicket ticket;
    try {
      ticket = KitchenTicket.fromJson(data);
    } on FormatException {
      return;
    }
    final t = ref.read(translatorProvider);
    _arrivalTimer?.cancel();
    _arrivalTimer = Timer(const Duration(seconds: 8), () => setState(() => _arrival = null));
    setState(() => _arrival = ticket.label(t));
    final config = ref.read(appConfigProvider).value;
    if (config == null ||
        !_mayReadAloud(config, ref.read(preferencesProvider).surface) ||
        !ref.read(kitchenAutoReadProvider)) {
      return;
    }
    final reading = ref
        .read(kitchenReaderProvider)
        .enqueue(
          kitchenSpeech(t, ticket.speechLabel(t), ticket.items),
          locale: speechLocale(t.locale),
        );
    unawaited(
      reading.then((spoken) {
        if (!spoken && mounted) _showNoVoice();
      }),
    );
  }

  /// Reading aloud comes with voice ordering, and only kitchen devices read
  /// new tickets by themselves.
  static bool _mayReadAloud(AppConfig config, AppSurface? surface) =>
      surface == AppSurface.kds && config.modules.contains(ModuleKeys.voiceOrdering);

  Future<void> _setAutoRead({required bool on}) async {
    if (!on) unawaited(ref.read(kitchenReaderProvider).stop());
    await ref.read(kitchenAutoReadProvider.notifier).set(on: on);
  }

  void _showNoVoice() {
    final t = ref.read(translatorProvider);
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(t(T.kitchenNoVoice))));
  }

  Future<void> _reload(String branchId) async {
    ref.invalidate(kitchenTicketsProvider(branchId));
    try {
      await ref.read(kitchenTicketsProvider(branchId).future);
    } on Object {
      // The board says the tickets could not be refreshed.
    }
  }

  @override
  void dispose() {
    unawaited(_events?.cancel());
    _client?.status.removeListener(_onStatus);
    _arrivalTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).requireValue;
    // Lives with the board: leaving the kitchen stops reading.
    ref.watch(kitchenReaderProvider);
    if (config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.store, title: t(T.posNoAccess));
    }
    final branchId = config.branches.any((b) => b.id == _selectedBranch)
        ? _selectedBranch!
        : config.branches.first.id;
    _shownBranch = branchId;
    final tickets = ref.watch(kitchenTicketsProvider(branchId));
    final hidden = ref.watch(kitchenServingProvider).keys.toSet();
    final readAloud = _mayReadAloud(
      config,
      ref.watch(preferencesProvider.select((p) => p.surface)),
    );
    final autoRead = readAloud && ref.watch(kitchenAutoReadProvider);
    final list = tickets.value;

    final Widget content;
    if (list != null) {
      // A failed refresh keeps the last tickets on screen.
      content = _Board(
        branchId: branchId,
        groups: groupTickets(list, hidden: hidden),
        stale: tickets.hasError,
        onRefresh: () => _reload(branchId),
      );
    } else if (tickets.hasError) {
      content = StateMessage(
        icon: LucideIcons.cloudOff,
        title: t(T.commonStatesError),
        action: FilledButton.icon(
          onPressed: () => ref.invalidate(kitchenTicketsProvider(branchId)),
          icon: const Icon(LucideIcons.refreshCw),
          label: Text(t(T.commonActionsRetry)),
        ),
      );
    } else {
      content = const Center(child: CircularProgressIndicator());
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (config.branches.length > 1)
          Padding(
            padding: const EdgeInsets.fromLTRB(FnbSpacing.s4, FnbSpacing.s3, FnbSpacing.s4, 0),
            child: SegmentedButton<String>(
              segments: [
                for (final branch in config.branches)
                  ButtonSegment(value: branch.id, label: Text(branch.name)),
              ],
              selected: {branchId},
              onSelectionChanged: (selection) {
                // Readings still waiting are for the branch being left.
                unawaited(ref.read(kitchenReaderProvider).stop());
                setState(() {
                  _selectedBranch = selection.first;
                  _arrival = null;
                });
              },
            ),
          ),
        if (readAloud)
          SwitchListTile(
            value: autoRead,
            onChanged: (on) => unawaited(_setAutoRead(on: on)),
            secondary: Icon(autoRead ? LucideIcons.volume2 : LucideIcons.volumeOff),
            title: Text(t(T.kitchenAutoRead)),
            subtitle: Text(t(T.kitchenAutoReadHint)),
          ),
        Expanded(
          child: Stack(
            children: [
              Positioned.fill(child: content),
              if (_arrival case final table?)
                Positioned(
                  left: FnbSpacing.s4,
                  right: FnbSpacing.s4,
                  bottom: FnbSpacing.s4,
                  child: IgnorePointer(
                    child: Material(
                      color: context.palette.surface,
                      elevation: 6,
                      borderRadius: BorderRadius.circular(FnbRadii.md),
                      child: Notice(
                        tone: FnbTone.info,
                        icon: LucideIcons.bellRing,
                        text: t(T.kitchenNewTicket, {'table': table}),
                        alert: true,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Board extends ConsumerWidget {
  const _Board({
    required this.branchId,
    required this.groups,
    required this.stale,
    required this.onRefresh,
  });

  final String branchId;
  final List<KitchenGroup> groups;
  final bool stale;
  final RefreshCallback onRefresh;

  static const double _tileMaxWidth = 240;
  static const double _tileMinWidth = 150;

  /// As many columns as tiles at most [_tileMaxWidth] wide need, but fewer when they would
  /// get narrower than [_tileMinWidth]: both grow with the text, so large text gets fewer,
  /// wider tiles instead of cut-off names.
  static int _columns(double width, double textScale) {
    const gap = FnbSpacing.s3;
    var columns = max(1, (width / (_tileMaxWidth * textScale + gap)).ceil());
    while (columns > 1 && (width - gap * (columns - 1)) / columns < _tileMinWidth * textScale) {
      columns--;
    }
    return columns;
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    return RefreshIndicator(
      onRefresh: onRefresh,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (stale)
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(FnbSpacing.s4, FnbSpacing.s3, FnbSpacing.s4, 0),
              sliver: SliverToBoxAdapter(
                child: Notice(
                  tone: FnbTone.warning,
                  icon: LucideIcons.cloudOff,
                  text: t(T.kitchenStale),
                ),
              ),
            ),
          if (groups.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: StateMessage(icon: LucideIcons.chefHat, title: t(T.kitchenEmpty)),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.all(FnbSpacing.s4),
              sliver: SliverLayoutBuilder(
                builder: (context, constraints) {
                  final textScale = max(
                    1.0,
                    MediaQuery.textScalerOf(context).scale(FnbTypeScale.md) / FnbTypeScale.md,
                  );
                  final columns = _columns(constraints.crossAxisExtent, textScale);
                  return KitchenClock(
                    // Each row is as tall as its tallest tile: long names and large text grow
                    // the row instead of being cut off, short tiles stay compact.
                    builder: (context, now) => SliverList.separated(
                      itemCount: (groups.length / columns).ceil(),
                      separatorBuilder: (_, _) => const SizedBox(height: FnbSpacing.s3),
                      itemBuilder: (context, row) => IntrinsicHeight(
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            for (var column = 0; column < columns; column++) ...[
                              if (column > 0) const SizedBox(width: FnbSpacing.s3),
                              Expanded(
                                child: row * columns + column < groups.length
                                    ? _TicketTile(
                                        branchId: branchId,
                                        group: groups[row * columns + column],
                                        now: now,
                                      )
                                    : const SizedBox.shrink(),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

class _TicketTile extends ConsumerWidget {
  const _TicketTile({required this.branchId, required this.group, required this.now});

  final String branchId;
  final KitchenGroup group;
  final DateTime now;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final label = group.label(t);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => unawaited(
          Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) =>
                  KitchenTicketPage(branchId: branchId, groupKey: group.key, title: label),
            ),
          ),
        ),
        child: Padding(
          padding: const EdgeInsets.all(FnbSpacing.s3),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Two lines, so long table names stay readable.
                  Expanded(
                    child: Text(
                      group.takeaway ? t(T.ordersTakeaway) : label,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: FnbTypeScale.xl2,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  if (group.fromGuest)
                    Padding(
                      padding: const EdgeInsets.only(top: FnbSpacing.s1),
                      child: Tooltip(
                        message: t(T.kitchenFromGuest),
                        child: Icon(
                          LucideIcons.smartphone,
                          size: 18,
                          color: palette.fgMuted,
                          semanticLabel: t(T.kitchenFromGuest),
                        ),
                      ),
                    ),
                ],
              ),
              // Smaller than the title, so the whole code fits even on a phone.
              if (group.takeaway)
                Row(
                  children: [
                    Icon(LucideIcons.receipt, size: 16, color: palette.fgMuted),
                    const SizedBox(width: FnbSpacing.s1),
                    Flexible(
                      child: Text(
                        group.code,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(color: palette.fgMuted, fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                ),
              const SizedBox(height: FnbSpacing.s1),
              TicketAgeBadge(since: group.since, now: now),
              const SizedBox(height: FnbSpacing.s3),
              const Spacer(),
              // Wraps rather than cutting the status short on narrow tiles or with large text.
              Wrap(
                spacing: FnbSpacing.s2,
                runSpacing: FnbSpacing.s1,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  KitchenStatusBadge(group.status),
                  Text(
                    t.plural('kitchen.items', group.quantity),
                    style: TextStyle(color: palette.fgMuted),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
