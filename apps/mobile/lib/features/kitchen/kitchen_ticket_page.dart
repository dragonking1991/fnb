import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/speech/speech_locale.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/modules.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import 'kitchen_tickets.dart';
import 'kitchen_widgets.dart';

typedef _Move = void Function(List<KitchenItem> items, String status);

/// One table (or takeaway order): its open rounds, line by line, to cook,
/// mark ready and serve, and (with voice ordering on) a button that reads the
/// order aloud.
class KitchenTicketPage extends ConsumerStatefulWidget {
  const KitchenTicketPage({
    required this.branchId,
    required this.groupKey,
    required this.title,
    super.key,
  });

  final String branchId;

  /// [KitchenGroup.key] of the tile that was opened.
  final String groupKey;

  /// Shown until the tickets load, and once the table is done.
  final String title;

  @override
  ConsumerState<KitchenTicketPage> createState() => _KitchenTicketPageState();
}

class _KitchenTicketPageState extends ConsumerState<KitchenTicketPage> {
  late String _title = widget.title;
  // Lines with an update on the way: their buttons wait for it.
  final Set<String> _busy = {};
  late final KitchenUpdates _updates = KitchenUpdates(context, widget.branchId);

  static const ButtonStyle _tall = ButtonStyle(
    minimumSize: WidgetStatePropertyAll(Size.fromHeight(FnbTouchTarget.comfortable)),
  );

  Future<void> _move(List<KitchenItem> items, String status) async {
    final t = ref.read(translatorProvider);
    final ids = [for (final item in items) item.id];
    setState(() => _busy.addAll(ids));
    final updates = _updates;
    if (await updates.move(ids, status)) {
      final what = items.length == 1 ? items.single.name : _title;
      updates.offerUndo('$what · ${t('kitchen.status.$status')}', (undone) async {
        if (undone) await updates.undo(items, status);
      });
    }
    if (!mounted) return;
    // Keep the buttons waiting until the list shows the move.
    try {
      await ref.read(kitchenTicketsProvider(widget.branchId).future);
    } on Object {
      // The page shows load errors itself.
    }
    if (mounted) setState(() => _busy.removeAll(ids));
  }

  /// Served lines leave the kitchen for good, so the update waits for the
  /// undo to expire; meanwhile the line is hidden on every kitchen view.
  void _serve(KitchenItem item) {
    final t = ref.read(translatorProvider);
    final serving = ref.read(kitchenServingProvider.notifier)..hide(item.id);
    final updates = _updates;
    updates.offerUndo('${item.name} · ${t(T.kitchenStatusServed)}', (undone) async {
      if (undone || !await updates.move([item.id], 'served')) serving.show(item.id);
    });
  }

  Future<void> _readAloud(KitchenGroup group) async {
    final t = ref.read(translatorProvider);
    final spoken = await ref
        .read(kitchenReaderProvider)
        .readNow(
          kitchenSpeech(t, group.speechLabel(t), group.items.where((item) => item.toCook)),
          locale: speechLocale(t.locale),
        );
    if (!spoken && mounted) _updates.show(t(T.kitchenNoVoice));
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    final canUpdate = config?.can(Perm.kitchenUpdateStatus) ?? false;
    final readAloud = config?.modules.contains(ModuleKeys.voiceOrdering) ?? false;
    final reader = ref.watch(kitchenReaderProvider);
    final hidden = ref.watch(kitchenServingProvider).keys.toSet();
    final tickets = ref.watch(kitchenTicketsProvider(widget.branchId));
    final list = tickets.value;
    final group = list == null
        ? null
        : groupTickets(list, hidden: hidden).where((g) => g.key == widget.groupKey).firstOrNull;
    if (group != null) _title = group.label(t);

    final Widget body;
    if (group != null) {
      body = KitchenClock(
        builder: (context, now) => ListView(
          padding: const EdgeInsets.all(FnbSpacing.s4),
          children: [
            for (final ticket in group.tickets) ...[
              _RoundCard(
                ticket: ticket,
                now: now,
                canUpdate: canUpdate,
                busy: _busy,
                onMove: (items, status) => unawaited(_move(items, status)),
                onServe: _serve,
              ),
              const SizedBox(height: FnbSpacing.s3),
            ],
          ],
        ),
      );
    } else if (list != null) {
      body = StateMessage(
        icon: LucideIcons.circleCheck,
        title: t(T.kitchenEmpty),
        action: OutlinedButton.icon(
          onPressed: () => unawaited(Navigator.of(context).maybePop()),
          icon: const Icon(LucideIcons.arrowLeft),
          label: Text(t(T.commonActionsBack)),
        ),
      );
    } else if (tickets.hasError) {
      body = StateMessage(
        icon: LucideIcons.cloudOff,
        title: t(T.commonStatesError),
        action: FilledButton.icon(
          onPressed: () => ref.invalidate(kitchenTicketsProvider(widget.branchId)),
          icon: const Icon(LucideIcons.refreshCw),
          label: Text(t(T.commonActionsRetry)),
        ),
      );
    } else {
      body = const Center(child: CircularProgressIndicator());
    }

    return Scaffold(
      appBar: AppBar(title: Text(_title)),
      body: body,
      bottomNavigationBar: group == null || !readAloud
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(
                  FnbSpacing.s4,
                  FnbSpacing.s2,
                  FnbSpacing.s4,
                  FnbSpacing.s3,
                ),
                child: ValueListenableBuilder<bool>(
                  valueListenable: reader.speaking,
                  builder: (context, speaking, _) => speaking
                      ? OutlinedButton.icon(
                          onPressed: () => unawaited(reader.stop()),
                          style: _tall,
                          icon: const Icon(LucideIcons.square),
                          label: Text(t(T.kitchenStopReading)),
                        )
                      : FilledButton.icon(
                          onPressed: group.items.any((item) => item.toCook)
                              ? () => unawaited(_readAloud(group))
                              : null,
                          style: _tall,
                          icon: const Icon(LucideIcons.volume2),
                          label: Text(t(T.kitchenReadAloud)),
                        ),
                ),
              ),
            ),
    );
  }
}

/// Kitchen updates and their messages. Holds no [BuildContext]: an undo or a
/// delayed "served" may finish after the page has closed.
class KitchenUpdates {
  KitchenUpdates(BuildContext context, this.branchId)
    : _container = ProviderScope.containerOf(context, listen: false),
      _messenger = ScaffoldMessenger.of(context);

  final String branchId;
  final ProviderContainer _container;
  final ScaffoldMessengerState _messenger;

  Translator get _t => _container.read(translatorProvider);

  /// True once the API has moved the lines.
  Future<bool> move(List<String> itemIds, String status) =>
      _send(() => moveKitchenItems(_container.read(apiClientProvider), branchId, itemIds, status));

  Future<bool> undo(List<KitchenItem> before, String movedTo) =>
      _send(() => undoKitchenMove(_container.read(apiClientProvider), branchId, before, movedTo));

  Future<bool> _send(Future<void> Function() update) async {
    try {
      await update();
      return true;
    } on ApiProblem catch (problem) {
      show(_t.errorText(problem.code));
      return false;
    } on NetworkFailure {
      show(_t(T.kitchenUpdateFailed));
      return false;
    } finally {
      // Also after a refusal: the lines were probably moved on another screen.
      _container.invalidate(kitchenTicketsProvider(branchId));
    }
  }

  void show(String message) {
    _messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  /// Offers to undo for five seconds; [onClosed] learns whether it was used.
  /// A newer message closes the offer early, as if it had expired.
  void offerUndo(String message, Future<void> Function(bool undone) onClosed) {
    _messenger.hideCurrentSnackBar();
    final bar = _messenger.showSnackBar(
      SnackBar(
        content: Text(message),
        duration: const Duration(seconds: 5),
        // An action makes a bar stay until dismissed otherwise.
        persist: false,
        action: SnackBarAction(label: _t(T.kitchenUndo), onPressed: () {}),
      ),
    );
    unawaited(bar.closed.then((reason) => onClosed(reason == SnackBarClosedReason.action)));
  }
}

/// One round (order) of the table.
class _RoundCard extends ConsumerWidget {
  const _RoundCard({
    required this.ticket,
    required this.now,
    required this.canUpdate,
    required this.busy,
    required this.onMove,
    required this.onServe,
  });

  final KitchenTicket ticket;
  final DateTime now;
  final bool canUpdate;
  final Set<String> busy;
  final _Move onMove;
  final ValueChanged<KitchenItem> onServe;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final toCook = [
      for (final item in ticket.items)
        if (item.toCook) item,
    ];
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(FnbSpacing.s4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              spacing: FnbSpacing.s2,
              runSpacing: FnbSpacing.s2,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(LucideIcons.receipt, size: 16, color: palette.fgMuted),
                    const SizedBox(width: FnbSpacing.s1),
                    Text(
                      ticket.code,
                      style: TextStyle(color: palette.fgMuted, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
                TicketAgeBadge(since: ticket.createdAt, now: now),
                if (ticket.fromGuest)
                  StatusBadge(
                    tone: FnbTone.info,
                    icon: LucideIcons.smartphone,
                    label: t(T.kitchenFromGuest),
                  ),
              ],
            ),
            for (final item in ticket.items) ...[
              const Divider(height: FnbSpacing.s5),
              _ItemRow(
                item: item,
                canUpdate: canUpdate,
                busy: busy.contains(item.id),
                onMove: onMove,
                onServe: onServe,
              ),
            ],
            if (canUpdate && toCook.isNotEmpty) ...[
              const SizedBox(height: FnbSpacing.s4),
              OutlinedButton.icon(
                onPressed: toCook.any((item) => busy.contains(item.id))
                    ? null
                    : () => onMove(toCook, 'ready'),
                icon: const Icon(LucideIcons.checkCheck),
                label: Text(t(T.kitchenAllReady)),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ItemRow extends ConsumerWidget {
  const _ItemRow({
    required this.item,
    required this.canUpdate,
    required this.busy,
    required this.onMove,
    required this.onServe,
  });

  final KitchenItem item;
  final bool canUpdate;
  final bool busy;
  final _Move onMove;
  final ValueChanged<KitchenItem> onServe;

  static const Map<String, (String, IconData)> _actions = {
    'preparing': (T.kitchenStart, LucideIcons.flame),
    'ready': (T.kitchenMarkReady, LucideIcons.bellRing),
    'served': (T.kitchenMarkServed, LucideIcons.handPlatter),
  };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final step = canUpdate ? item.nextStatus : null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 48,
              child: Text(
                '${item.quantity}×',
                style: const TextStyle(
                  fontSize: FnbTypeScale.xl2,
                  fontWeight: FontWeight.w700,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.name,
                    style: const TextStyle(fontSize: FnbTypeScale.lg, fontWeight: FontWeight.w600),
                  ),
                  if (item.options.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    _ItemOptions(item.options),
                  ],
                  const SizedBox(height: FnbSpacing.s1),
                  KitchenStatusBadge(item.status),
                ],
              ),
            ),
          ],
        ),
        if (item.note case final note?) ...[
          const SizedBox(height: FnbSpacing.s2),
          Notice(
            tone: FnbTone.warning,
            icon: LucideIcons.stickyNote,
            text: '${t(T.commonLabelsNote)}: $note',
          ),
        ],
        if ((step, _actions[step]) case (final next?, (final label, final icon)?)) ...[
          const SizedBox(height: FnbSpacing.s2),
          Align(
            alignment: AlignmentDirectional.centerEnd,
            child: FilledButton.tonalIcon(
              onPressed: busy
                  ? null
                  : next == 'served'
                  ? () => onServe(item)
                  : () => onMove([item], next),
              icon: busy
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Icon(icon),
              label: Text(t(label)),
            ),
          ),
        ],
      ],
    );
  }
}

/// The options of a line, as large as the cook needs: "Size: L · Đường: Ít".
class _ItemOptions extends ConsumerWidget {
  const _ItemOptions(this.options);

  final List<KitchenOption> options;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final text = kitchenOptionsText(options);
    return Semantics(
      label: '${t(T.ordersOptionsLabel)}: $text',
      excludeSemantics: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 3),
            child: Icon(LucideIcons.slidersHorizontal, size: 16, color: palette.primary),
          ),
          const SizedBox(width: FnbSpacing.s2),
          Expanded(
            child: Text(
              text,
              style: const TextStyle(fontSize: FnbTypeScale.md, fontWeight: FontWeight.w500),
            ),
          ),
        ],
      ),
    );
  }
}
