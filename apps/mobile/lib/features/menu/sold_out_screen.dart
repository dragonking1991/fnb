import 'dart:async';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/order_rules.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import '../orders/menu.dart';
import '../orders/option_sheet.dart';
import 'sold_out.dart';

/// Sold out, per branch: staff switch dishes and options off as they run out
/// and back on when they return. Ordering screens follow at once
/// (`menu.changed`), and the API refuses orders for what is off.
class SoldOutScreen extends ConsumerStatefulWidget {
  const SoldOutScreen({super.key});

  @override
  ConsumerState<SoldOutScreen> createState() => _SoldOutScreenState();
}

class _SoldOutScreenState extends ConsumerState<SoldOutScreen> {
  String? _selectedBranch;

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).requireValue;
    if (!config.can(Perm.menuView) || !config.can(Perm.menuToggleAvailability)) {
      return StateMessage(icon: LucideIcons.lockKeyhole, title: t(T.posNoAccess));
    }
    if (config.branches.isEmpty) {
      return StateMessage(
        icon: LucideIcons.store,
        title: t(T.menuSoldOutNoBranchTitle),
        description: t(T.menuSoldOutNoBranchDescription),
      );
    }
    final branch = config.branches.firstWhere(
      (branch) => branch.id == _selectedBranch,
      orElse: () => config.branches.first,
    );
    // Each branch gets its own switches, filter and search.
    return _BranchSoldOut(
      key: ValueKey(branch.id),
      branches: config.branches,
      branch: branch,
      onBranch: (id) => setState(() => _selectedBranch = id),
    );
  }
}

/// A switch flipped on screen but not saved yet; [token] tells repeated flips apart.
typedef _Pending = ({bool available, int token});

class _BranchSoldOut extends ConsumerStatefulWidget {
  const _BranchSoldOut({
    required this.branches,
    required this.branch,
    required this.onBranch,
    super.key,
  });

  final List<Branch> branches;
  final Branch branch;
  final ValueChanged<String> onBranch;

  @override
  ConsumerState<_BranchSoldOut> createState() => _BranchSoldOutState();
}

class _BranchSoldOutState extends ConsumerState<_BranchSoldOut> {
  static const double _maxWidth = 760;

  final _search = TextEditingController();
  String _query = '';
  SoldOutFilter _filter = SoldOutFilter.all;
  final Map<String, _Pending> _pending = {};
  Set<String> _kept = const {};
  bool _restoring = false;
  bool _confirming = false;
  // Saves run one after another, in the order the switches were flipped.
  Future<void> _queue = Future<void>.value();
  int _lastToken = 0;

  String get _branchId => widget.branch.id;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  SoldOutBoard _board(Menu menu) => SoldOutBoard(
    menu,
    pending: {for (final MapEntry(:key, :value) in _pending.entries) key: value.available},
    kept: _kept,
    filter: _filter,
    query: _query,
  );

  /// Saves after every earlier change; false when it failed (the message is
  /// shown). Saves still queued when the branch is left go through.
  Future<bool> _save(List<AvailabilityChange> changes) {
    final api = ref.read(apiClientProvider);
    final t = ref.read(translatorProvider);
    final messenger = ScaffoldMessenger.of(context);
    final branchId = _branchId;
    final run = _queue.then((_) async {
      try {
        final menu = await updateAvailability(api, branchId, changes);
        if (mounted) ref.read(menuProvider(branchId).notifier).replace(menu);
        return true;
      } on ApiProblem catch (problem) {
        _show(messenger, LucideIcons.circleAlert, t.errorText(problem.code));
        // Refused: the list is probably behind (an entry was deleted meanwhile).
        if (mounted) ref.invalidate(menuProvider(branchId));
      } on NetworkFailure {
        _show(messenger, LucideIcons.cloudOff, t(T.menuSoldOutSaveFailed));
      } on FormatException {
        _show(messenger, LucideIcons.circleAlert, t.errorText('internal_error'));
      }
      return false;
    });
    _queue = run.then<void>((_) {}, onError: (Object _) {});
    return run;
  }

  Future<void> _toggle(MenuItemKind kind, String id, String name, {required bool available}) async {
    final token = ++_lastToken;
    final t = ref.read(translatorProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _pending[id] = (available: available, token: token);
      if (available && _filter == SoldOutFilter.soldOut) _kept = {..._kept, id};
    });
    try {
      if (await _save([(kind: kind, id: id, available: available)])) {
        _show(
          messenger,
          available ? LucideIcons.circleCheck : LucideIcons.ban,
          t(available ? T.menuSoldOutMarkedBack : T.menuSoldOutMarkedOut, {'name': name}),
        );
      }
    } finally {
      // A later flip of the same switch owns the entry now.
      if (mounted && _pending[id]?.token == token) setState(() => _pending.remove(id));
    }
  }

  Future<void> _confirmRestore(SoldOutBoard board) async {
    if (_confirming) return;
    _confirming = true;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => _RestoreDialog(board: board, branchName: widget.branch.name),
    );
    _confirming = false;
    if (confirmed == true && mounted) await _restoreAll();
  }

  /// Everything shown as sold out back on sale, in runs the API accepts;
  /// stops at the first run refused.
  Future<void> _restoreAll() async {
    final menu = ref.read(menuProvider(_branchId)).value;
    if (menu == null || _restoring) return;
    final changes = _board(menu).restoreChanges;
    if (changes.isEmpty) return;
    final t = ref.read(translatorProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _restoring = true;
      if (_filter == SoldOutFilter.soldOut) _kept = {..._kept, for (final c in changes) c.id};
    });
    var restored = 0;
    try {
      for (final run in chunked(changes, MenuLimits.itemsPerUpdate)) {
        if (!await _save(run)) break;
        restored += run.length;
      }
    } finally {
      if (mounted) setState(() => _restoring = false);
    }
    if (restored == changes.length) {
      _show(messenger, LucideIcons.circleCheck, t.plural('menu.soldOut.restored', restored));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final menuState = ref.watch(menuProvider(_branchId));
    final menu = menuState.value;

    final Widget content;
    if (menu != null) {
      // A failed refresh keeps the last menu on screen.
      content = _content(t, _board(menu), stale: menuState.hasError);
    } else if (menuState.hasError) {
      content = StateMessage(
        icon: LucideIcons.cloudOff,
        title: t(T.commonStatesError),
        description: switch (menuState.error) {
          ApiProblem(:final code) => t.errorText(code),
          _ => null,
        },
        action: FilledButton.icon(
          onPressed: () => ref.invalidate(menuProvider(_branchId)),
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
        if (widget.branches.length > 1)
          Padding(
            padding: const EdgeInsets.fromLTRB(FnbSpacing.s4, FnbSpacing.s3, FnbSpacing.s4, 0),
            child: SegmentedButton<String>(
              segments: [
                for (final branch in widget.branches)
                  ButtonSegment(value: branch.id, label: Text(branch.name)),
              ],
              selected: {_branchId},
              // Putting everything back takes several saves: the branch stays until they end.
              onSelectionChanged: _restoring
                  ? null
                  : (selection) => widget.onBranch(selection.first),
            ),
          ),
        Expanded(child: content),
      ],
    );
  }

  Widget _content(Translator t, SoldOutBoard board, {required bool stale}) {
    final Widget? empty;
    if (board.entryCount == 0) {
      empty = StateMessage(icon: LucideIcons.utensilsCrossed, title: t(T.menuSoldOutEmpty));
    } else if (board.categoryCards.isEmpty && board.groupCards.isEmpty) {
      empty = board.searching
          ? StateMessage(
              icon: LucideIcons.searchX,
              title: t(T.menuNoResults, {'query': _query.trim()}),
            )
          : StateMessage(icon: LucideIcons.circleCheck, title: t(T.menuSoldOutNone));
    } else {
      empty = null;
    }

    return RefreshIndicator(
      onRefresh: () => ref.refresh(menuProvider(_branchId).future),
      child: LayoutBuilder(
        builder: (context, constraints) {
          // Wide screens: one readable column.
          final side = max(FnbSpacing.s4, (constraints.maxWidth - _maxWidth) / 2);
          return CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              SliverPadding(
                padding: EdgeInsets.fromLTRB(side, FnbSpacing.s3, side, 0),
                sliver: SliverList.list(
                  children: [
                    if (stale) ...[
                      Notice(
                        tone: FnbTone.warning,
                        icon: LucideIcons.cloudOff,
                        text: t(T.menuSoldOutStale),
                      ),
                      const SizedBox(height: FnbSpacing.s3),
                    ],
                    _Header(
                      board: board,
                      branch: widget.branches.length > 1 ? null : widget.branch,
                      search: _search,
                      query: _query,
                      onQuery: (query) => setState(() => _query = query),
                      filter: _filter,
                      onFilter: (filter) => setState(() {
                        _filter = filter;
                        _kept = const {};
                      }),
                      restoring: _restoring,
                      onRestore: () => unawaited(_confirmRestore(board)),
                    ),
                  ],
                ),
              ),
              if (empty != null)
                SliverFillRemaining(hasScrollBody: false, child: empty)
              else
                SliverPadding(
                  padding: EdgeInsets.fromLTRB(side, FnbSpacing.s5, side, FnbSpacing.s6),
                  sliver: SliverList.list(children: _sections(t, board)),
                ),
            ],
          );
        },
      ),
    );
  }

  List<Widget> _sections(Translator t, SoldOutBoard board) {
    ValueChanged<bool>? toggle(MenuItemKind kind, String id, String name) =>
        _restoring ? null : (on) => unawaited(_toggle(kind, id, name, available: on));

    return [
      if (board.categoryCards.isNotEmpty)
        _Section(
          icon: LucideIcons.utensilsCrossed,
          title: t(T.menuSoldOutProducts),
          cards: [
            for (final card in board.categoryCards)
              _EntryCard(
                key: ValueKey(card.category.id),
                icon: LucideIcons.folder,
                title: card.category.name,
                entries: [
                  for (final product in card.products)
                    _EntryRow(
                      key: ValueKey(product.id),
                      name: product.name,
                      on: board.productOn(product),
                      blocked: board.blocked(product),
                      onToggle: toggle(MenuItemKind.product, product.id, product.name),
                    ),
                ],
              ),
          ],
        ),
      if (board.categoryCards.isNotEmpty && board.groupCards.isNotEmpty)
        const SizedBox(height: FnbSpacing.s6),
      if (board.groupCards.isNotEmpty)
        _Section(
          icon: LucideIcons.slidersHorizontal,
          title: t(T.menuSoldOutOptions),
          cards: [
            for (final card in board.groupCards)
              _EntryCard(
                key: ValueKey(card.group.id),
                icon: LucideIcons.slidersHorizontal,
                title: card.group.name,
                badge: StatusBadge(
                  tone: card.group.minSelect > 0 ? FnbTone.primary : FnbTone.neutral,
                  icon: card.group.minSelect > 0 ? LucideIcons.asterisk : LucideIcons.circleDashed,
                  label: optionRuleText(t, card.group),
                ),
                entries: [
                  for (final option in card.options)
                    _EntryRow(
                      key: ValueKey(option.id),
                      name: option.name,
                      on: board.optionOn(option),
                      onToggle: toggle(MenuItemKind.option, option.id, option.name),
                    ),
                ],
              ),
          ],
        ),
    ];
  }
}

/// Replaces the current message; [messenger] outlives the screen, so saves
/// that end after the branch was left still report.
void _show(ScaffoldMessengerState messenger, IconData icon, String message) {
  if (!messenger.mounted) return;
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: _Message(icon: icon, text: message),
      ),
    );
}

class _Message extends StatelessWidget {
  const _Message({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    // The snack bar's text colour, for contrast in both themes.
    final color = DefaultTextStyle.of(context).style.color;
    return Row(
      children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: FnbSpacing.s2),
        Expanded(child: Text(text)),
      ],
    );
  }
}

/// Branch, count, explanation, search, filter and "put all back".
class _Header extends ConsumerWidget {
  const _Header({
    required this.board,
    required this.branch,
    required this.search,
    required this.query,
    required this.onQuery,
    required this.filter,
    required this.onFilter,
    required this.restoring,
    required this.onRestore,
  });

  final SoldOutBoard board;

  /// Shown when it is the only branch (otherwise the branch picker names it).
  final Branch? branch;
  final TextEditingController search;
  final String query;
  final ValueChanged<String> onQuery;
  final SoldOutFilter filter;
  final ValueChanged<SoldOutFilter> onFilter;
  final bool restoring;
  final VoidCallback onRestore;

  static const Map<SoldOutFilter, (IconData, String)> _filters = {
    SoldOutFilter.all: (LucideIcons.layoutList, T.menuSoldOutFilterAll),
    SoldOutFilter.soldOut: (LucideIcons.ban, T.menuSoldOutFilterSoldOut),
  };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final out = board.outCount;
    final listed = board.entryCount > 0;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(FnbSpacing.s4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (branch != null || listed) ...[
              Wrap(
                spacing: FnbSpacing.s3,
                runSpacing: FnbSpacing.s2,
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (branch case final branch?)
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(LucideIcons.store, size: 20, color: palette.fgMuted),
                        const SizedBox(width: FnbSpacing.s2),
                        Flexible(
                          child: Text(
                            branch.name,
                            style: const TextStyle(
                              fontSize: FnbTypeScale.md,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ),
                  if (listed)
                    out > 0
                        ? StatusBadge(
                            tone: FnbTone.danger,
                            icon: LucideIcons.ban,
                            label: t.plural('menu.soldOut.count', out),
                          )
                        : StatusBadge(
                            tone: FnbTone.success,
                            icon: LucideIcons.circleCheck,
                            label: t(T.menuSoldOutNone),
                          ),
                ],
              ),
              const SizedBox(height: FnbSpacing.s2),
            ],
            Text(
              t(T.menuSoldOutDescription),
              style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.sm),
            ),
            if (listed) ...[
              const SizedBox(height: FnbSpacing.s3),
              TextField(
                controller: search,
                onChanged: onQuery,
                textInputAction: TextInputAction.search,
                decoration: InputDecoration(
                  hintText: t(T.menuSoldOutSearchPlaceholder),
                  prefixIcon: const Icon(LucideIcons.search, size: 20),
                  suffixIcon: query.isEmpty
                      ? null
                      : IconButton(
                          tooltip: t(T.commonActionsClose),
                          onPressed: () {
                            search.clear();
                            onQuery('');
                          },
                          icon: const Icon(LucideIcons.x, size: 18),
                        ),
                ),
              ),
              const SizedBox(height: FnbSpacing.s3),
              Wrap(
                spacing: FnbSpacing.s2,
                runSpacing: FnbSpacing.s2,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Semantics(
                    container: true,
                    label: t(T.menuSoldOutFilterLabel),
                    child: SegmentedButton<SoldOutFilter>(
                      showSelectedIcon: false,
                      segments: [
                        for (final MapEntry(key: value, value: (icon, label)) in _filters.entries)
                          ButtonSegment(
                            value: value,
                            icon: Icon(icon, size: 18),
                            label: Text.rich(
                              TextSpan(
                                text: t(label),
                                children: [
                                  TextSpan(
                                    text: ' ${board.count(value)}',
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w400,
                                      fontFeatures: [FontFeature.tabularFigures()],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                      selected: {filter},
                      onSelectionChanged: (selection) => onFilter(selection.first),
                    ),
                  ),
                  if (out > 0)
                    OutlinedButton.icon(
                      onPressed: restoring ? null : onRestore,
                      icon: restoring
                          ? const SizedBox.square(
                              dimension: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(LucideIcons.rotateCcw, size: 18),
                      label: Text(restoring ? t(T.commonStatesSaving) : t(T.menuSoldOutRestoreAll)),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// "Items" or "Options", with their cards.
class _Section extends StatelessWidget {
  const _Section({required this.icon, required this.title, required this.cards});

  final IconData icon;
  final String title;
  final List<Widget> cards;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.only(bottom: FnbSpacing.s2),
          child: Semantics(
            header: true,
            child: Row(
              children: [
                Icon(icon, size: 16, color: palette.fgMuted),
                const SizedBox(width: FnbSpacing.s2),
                Expanded(
                  child: Text(
                    title,
                    style: TextStyle(
                      color: palette.fgMuted,
                      fontSize: FnbTypeScale.sm,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
        for (final (i, card) in cards.indexed) ...[
          if (i > 0) const SizedBox(height: FnbSpacing.s3),
          card,
        ],
      ],
    );
  }
}

/// A category or an option group, with its entries.
class _EntryCard extends StatelessWidget {
  const _EntryCard({
    required this.icon,
    required this.title,
    required this.entries,
    this.badge,
    super.key,
  });

  final IconData icon;
  final String title;
  final Widget? badge;
  final List<Widget> entries;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s4, vertical: FnbSpacing.s3),
            child: Row(
              children: [
                Icon(icon, size: 16, color: palette.fgMuted),
                const SizedBox(width: FnbSpacing.s2),
                Expanded(
                  child: Wrap(
                    spacing: FnbSpacing.s2,
                    runSpacing: FnbSpacing.s1,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Semantics(
                        header: true,
                        child: Text(
                          title,
                          style: const TextStyle(
                            fontSize: FnbTypeScale.md,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      ?badge,
                    ],
                  ),
                ),
              ],
            ),
          ),
          for (final entry in entries) ...[const Divider(height: 1), entry],
        ],
      ),
    );
  }
}

/// One dish or option: its name, and a switch that is on while it is on sale.
class _EntryRow extends ConsumerWidget {
  const _EntryRow({
    required this.name,
    required this.on,
    required this.onToggle,
    this.blocked = false,
    super.key,
  });

  final String name;

  /// Not marked sold out.
  final bool on;

  /// On sale, yet it cannot be ordered (a required option group ran out).
  final bool blocked;

  /// Null while the switch is locked.
  final ValueChanged<bool>? onToggle;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    return SwitchListTile(
      value: on,
      onChanged: onToggle,
      title: Wrap(
        spacing: FnbSpacing.s2,
        runSpacing: FnbSpacing.s1,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Text(
            name,
            // Read with the switch state: "Phở bò available, off".
            semanticsLabel: t(T.menuSoldOutAvailable, {'name': name}),
            style: TextStyle(
              color: on ? palette.fg : palette.fgMuted,
              fontSize: FnbTypeScale.md,
              fontWeight: on ? FontWeight.w500 : FontWeight.w400,
            ),
          ),
          // The switch already tells screen readers; this makes sold-out rows easy to spot.
          if (!on)
            ExcludeSemantics(
              child: StatusBadge(
                tone: FnbTone.danger,
                icon: LucideIcons.ban,
                label: t(T.menuSoldOutOut),
              ),
            ),
        ],
      ),
      subtitle: blocked
          ? Padding(
              padding: const EdgeInsets.only(top: FnbSpacing.s1),
              child: Notice(tone: FnbTone.warning, text: t(T.menuSoldOutBlocked)),
            )
          : null,
    );
  }
}

/// Confirms putting every sold-out entry back on sale, listing them.
class _RestoreDialog extends ConsumerWidget {
  const _RestoreDialog({required this.board, required this.branchName});

  final SoldOutBoard board;
  final String branchName;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    return AlertDialog(
      scrollable: true,
      icon: const Icon(LucideIcons.rotateCcw),
      title: Text(t.plural('menu.soldOut.restoreConfirm.title', board.outCount)),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(t(T.menuSoldOutRestoreConfirmDescription, {'branch': branchName})),
          if (board.outProducts.isNotEmpty)
            _NameList(
              title: t(T.menuSoldOutProducts),
              names: [for (final product in board.outProducts) (name: product.name, group: null)],
            ),
          if (board.outOptions.isNotEmpty)
            _NameList(
              title: t(T.menuSoldOutOptions),
              names: [
                for (final entry in board.outOptions)
                  (name: entry.option.name, group: entry.group.name),
              ],
            ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(false),
          child: Text(t(T.commonActionsCancel)),
        ),
        FilledButton.icon(
          onPressed: () => Navigator.of(context).pop(true),
          icon: const Icon(LucideIcons.rotateCcw, size: 18),
          label: Text(t(T.menuSoldOutRestoreAll)),
        ),
      ],
    );
  }
}

/// What "put all back" covers: names, options with their group.
class _NameList extends StatelessWidget {
  const _NameList({required this.title, required this.names});

  final String title;
  final List<({String name, String? group})> names;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    return Padding(
      padding: const EdgeInsets.only(top: FnbSpacing.s4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: TextStyle(
              color: palette.fgMuted,
              fontSize: FnbTypeScale.xs,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: FnbSpacing.s2),
          Wrap(
            spacing: FnbSpacing.s2,
            runSpacing: FnbSpacing.s2,
            children: [
              for (final (:name, :group) in names)
                DecoratedBox(
                  decoration: BoxDecoration(
                    color: palette.surfaceMuted,
                    borderRadius: BorderRadius.circular(FnbRadii.md),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: FnbSpacing.s2,
                      vertical: FnbSpacing.s1,
                    ),
                    child: Text.rich(
                      TextSpan(
                        text: name,
                        children: [
                          if (group != null)
                            TextSpan(
                              text: ' · $group',
                              style: TextStyle(color: palette.fgMuted, fontWeight: FontWeight.w400),
                            ),
                        ],
                      ),
                      style: TextStyle(
                        color: palette.fg,
                        fontSize: FnbTypeScale.xs,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
