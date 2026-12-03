import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/modules.g.dart';
import '../../generated/order_rules.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import '../tables/tables_screen.dart';
import 'menu.dart';
import 'order_cart.dart';
import 'order_draft.dart';
import 'voice_order_sheet.dart';

/// Subtotal of the dishes still on the menu (the API prices the order itself).
int subtotalOf(OrderCart cart, Menu menu) => cart.lines.fold(0, (sum, entry) {
  final product = menu.product(entry.key);
  return product != null && product.available ? sum + product.priceVnd * entry.value.quantity : sum;
});

/// Staff order taking for one table: pick from the menu (or dictate), review,
/// send to the kitchen. Shown only with `order.create` + `menu.view`; the API
/// re-checks access, prices and availability on every request.
class OrderComposerScreen extends ConsumerStatefulWidget {
  const OrderComposerScreen({required this.branchId, required this.tableId, super.key});

  final String branchId;
  final String tableId;

  @override
  ConsumerState<OrderComposerScreen> createState() => _OrderComposerScreenState();
}

class _OrderComposerScreenState extends ConsumerState<OrderComposerScreen> {
  final _search = TextEditingController();
  String _query = '';
  String? _category;
  bool _confirmingDiscard = false;

  OrderTarget get _target => (branchId: widget.branchId, tableId: widget.tableId);

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null) {
      return Scaffold(
        appBar: AppBar(),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    final allowed =
        isUuid(widget.branchId) &&
        isUuid(widget.tableId) &&
        config.can(Perm.orderCreate) &&
        config.can(Perm.menuView) &&
        config.branches.any((branch) => branch.id == widget.branchId);
    if (!allowed) {
      return Scaffold(
        appBar: AppBar(),
        body: StateMessage(icon: LucideIcons.lockKeyhole, title: t(T.posNoAccess)),
      );
    }

    ref.listen(orderDraftProvider(_target).select((draft) => draft.sentCode), (_, code) {
      if (code != null) _sent(code);
    });
    final draft = ref.watch(orderDraftProvider(_target));
    final menu = ref.watch(menuProvider(widget.branchId));
    final tableName = ref
        .watch(tablesProvider(widget.branchId))
        .value
        ?.where((table) => table.id == widget.tableId)
        .firstOrNull
        ?.name;
    final voice = config.modules.contains(ModuleKeys.voiceOrdering);

    return PopScope(
      canPop: draft.isBlank,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !draft.sending) unawaited(_confirmDiscard());
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            tableName == null ? t(T.ordersNewOrder) : t(T.ordersComposer, {'table': tableName}),
          ),
        ),
        body: menu.when(
          skipLoadingOnRefresh: true,
          skipLoadingOnReload: true,
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => StateMessage(
            icon: LucideIcons.cloudOff,
            title: t(T.commonStatesError),
            action: FilledButton.icon(
              onPressed: () => ref.invalidate(menuProvider(widget.branchId)),
              icon: const Icon(LucideIcons.refreshCw),
              label: Text(t(T.commonActionsRetry)),
            ),
          ),
          data: (menu) => _MenuBody(
            menu: menu,
            target: _target,
            search: _search,
            query: _query,
            category: _query.isEmpty ? _category : null,
            onQuery: (value) => setState(() => _query = value),
            onCategory: (id) => setState(() {
              _category = id;
              _search.clear();
              _query = '';
            }),
          ),
        ),
        bottomNavigationBar: menu.value == null
            ? null
            : _OrderBar(
                target: _target,
                menu: menu.value!,
                voice: voice,
                onReview: () => unawaited(_openReview()),
                onVoice: () => unawaited(_openVoice()),
              ),
      ),
    );
  }

  Future<void> _openReview({String? added}) async {
    ref.read(orderDraftProvider(_target).notifier).clearFailure();
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => _ReviewSheet(target: _target, added: added),
    );
  }

  Future<void> _openVoice() async {
    final added = await showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => VoiceOrderSheet(target: _target),
    );
    if (!mounted || added == null || added == 0) return;
    final t = ref.read(translatorProvider);
    await _openReview(added: t.plural('orders.voice.added', added));
  }

  /// The kitchen has the order: close any sheet, confirm, back to the tables
  /// (unless voice lines still wait for review).
  void _sent(String code) {
    final t = ref.read(translatorProvider);
    final route = ModalRoute.of(context);
    final navigator = Navigator.of(context)..popUntil((other) => other == route);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            const Icon(LucideIcons.circleCheck, size: 18),
            const SizedBox(width: FnbSpacing.s2),
            Expanded(child: Text(t(T.ordersSent, {'code': code}))),
          ],
        ),
      ),
    );
    if (ref.read(orderDraftProvider(_target)).voice.isEmpty) navigator.pop();
  }

  Future<void> _confirmDiscard() async {
    if (_confirmingDiscard) return;
    _confirmingDiscard = true;
    final t = ref.read(translatorProvider);
    final discard = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        icon: const Icon(LucideIcons.triangleAlert),
        title: Text(t(T.ordersDiscardTitle)),
        content: Text(t(T.ordersDiscardBody)),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(t(T.commonActionsCancel)),
          ),
          FilledButton.icon(
            onPressed: () => Navigator.of(context).pop(true),
            style: FilledButton.styleFrom(
              backgroundColor: context.palette.danger,
              foregroundColor: context.palette.onDanger,
            ),
            icon: const Icon(LucideIcons.trash2, size: 18),
            label: Text(t(T.ordersDiscard)),
          ),
        ],
      ),
    );
    _confirmingDiscard = false;
    if (discard == true && mounted) Navigator.of(context).pop();
  }
}

class _MenuBody extends ConsumerWidget {
  const _MenuBody({
    required this.menu,
    required this.target,
    required this.search,
    required this.query,
    required this.category,
    required this.onQuery,
    required this.onCategory,
  });

  final Menu menu;
  final OrderTarget target;
  final TextEditingController search;
  final String query;
  final String? category;
  final ValueChanged<String> onQuery;
  final ValueChanged<String?> onCategory;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    if (menu.categories.isEmpty) {
      return StateMessage(
        icon: LucideIcons.utensilsCrossed,
        title: t(T.ordersEmptyMenu),
        action: OutlinedButton.icon(
          onPressed: () => ref.invalidate(menuProvider(target.branchId)),
          icon: const Icon(LucideIcons.refreshCw),
          label: Text(t(T.commonActionsRetry)),
        ),
      );
    }
    final folded = foldVietnamese(query.trim()).toLowerCase();
    final sections = [
      for (final section in menu.categories)
        if (category == null || section.id == category)
          (
            category: section,
            products: [
              for (final product in section.products)
                if (folded.isEmpty || product.matches(folded)) product,
            ],
          ),
    ].where((section) => section.products.isNotEmpty).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(FnbSpacing.s4, FnbSpacing.s3, FnbSpacing.s4, 0),
          child: TextField(
            controller: search,
            onChanged: onQuery,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              hintText: t(T.ordersSearchMenu),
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
        ),
        if (menu.categories.length > 1)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(FnbSpacing.s4, FnbSpacing.s3, FnbSpacing.s4, 0),
            child: Row(
              children: [
                ChoiceChip(
                  label: Text(t(T.ordersAllCategories)),
                  selected: category == null,
                  onSelected: (_) => onCategory(null),
                ),
                for (final section in menu.categories) ...[
                  const SizedBox(width: FnbSpacing.s2),
                  ChoiceChip(
                    label: Text(section.name),
                    selected: category == section.id,
                    onSelected: (_) => onCategory(section.id),
                  ),
                ],
              ],
            ),
          ),
        Expanded(
          child: sections.isEmpty
              ? StateMessage(
                  icon: LucideIcons.searchX,
                  title: t(T.ordersNoResults, {'query': query.trim()}),
                )
              : RefreshIndicator(
                  onRefresh: () => ref.refresh(menuProvider(target.branchId).future),
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.only(bottom: FnbSpacing.s6),
                    children: [
                      for (final section in sections) ...[
                        Padding(
                          padding: const EdgeInsets.fromLTRB(
                            FnbSpacing.s4,
                            FnbSpacing.s4,
                            FnbSpacing.s4,
                            FnbSpacing.s1,
                          ),
                          child: Text(
                            section.category.name,
                            style: TextStyle(
                              color: palette.fgMuted,
                              fontSize: FnbTypeScale.sm,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        for (final product in section.products)
                          _ProductRow(product: product, target: target),
                      ],
                    ],
                  ),
                ),
        ),
      ],
    );
  }
}

class _ProductRow extends ConsumerWidget {
  const _ProductRow({required this.product, required this.target});

  final MenuProduct product;
  final OrderTarget target;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final quantity = ref.watch(
      orderDraftProvider(target).select((draft) => draft.cart[product.id]?.quantity ?? 0),
    );
    final sending = ref.watch(orderDraftProvider(target).select((draft) => draft.sending));
    final controller = ref.read(orderDraftProvider(target).notifier);

    void change(int next) {
      if (!controller.setQuantity(product.id, product.name, next) && next > quantity) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(content: Text(t(T.ordersLinesMax, {'count': OrderLimits.itemsMax}))),
          );
      }
    }

    final orderable = product.available && !sending;
    final Widget trailing;
    if (!product.available) {
      trailing = StatusBadge(
        tone: FnbTone.neutral,
        icon: LucideIcons.ban,
        label: t(T.ordersSoldOut),
      );
    } else if (quantity == 0) {
      trailing = IconButton.filledTonal(
        onPressed: orderable ? () => change(1) : null,
        tooltip: t(T.ordersIncrease, {'name': product.name}),
        constraints: const BoxConstraints.tightFor(
          width: FnbTouchTarget.comfortable,
          height: FnbTouchTarget.comfortable,
        ),
        icon: const Icon(LucideIcons.plus, size: 20),
      );
    } else {
      trailing = QuantityStepper(
        name: product.name,
        quantity: quantity,
        onChanged: orderable ? change : null,
      );
    }

    return InkWell(
      onTap: orderable && quantity < OrderLimits.quantityMax ? () => change(quantity + 1) : null,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: FnbTouchTarget.pos + FnbSpacing.s2),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s4, vertical: FnbSpacing.s2),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      product.name,
                      style: TextStyle(
                        fontSize: FnbTypeScale.md,
                        fontWeight: FontWeight.w600,
                        color: product.available ? palette.fg : palette.fgMuted,
                      ),
                    ),
                    Text(
                      formatVnd(t.locale, product.priceVnd),
                      style: TextStyle(
                        color: palette.fgMuted,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: FnbSpacing.s3),
              trailing,
            ],
          ),
        ),
      ),
    );
  }
}

class _OrderBar extends ConsumerWidget {
  const _OrderBar({
    required this.target,
    required this.menu,
    required this.voice,
    required this.onReview,
    required this.onVoice,
  });

  final OrderTarget target;
  final Menu menu;
  final bool voice;
  final VoidCallback onReview;
  final VoidCallback onVoice;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final draft = ref.watch(orderDraftProvider(target));
    final count = draft.cart.count;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: palette.surface,
        border: Border(top: BorderSide(color: palette.line)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.all(FnbSpacing.s3),
          child: Row(
            children: [
              if (voice) ...[
                Badge(
                  isLabelVisible: draft.voice.isNotEmpty,
                  label: Text('${draft.voice.length}'),
                  child: IconButton.filledTonal(
                    onPressed: menu.categories.isEmpty ? null : onVoice,
                    tooltip: t(T.commonVoiceTitle),
                    constraints: const BoxConstraints.tightFor(
                      width: FnbTouchTarget.pos,
                      height: FnbTouchTarget.pos,
                    ),
                    icon: const Icon(LucideIcons.mic, size: 24),
                  ),
                ),
                const SizedBox(width: FnbSpacing.s3),
              ],
              Expanded(
                child: FilledButton(
                  onPressed: draft.cart.isEmpty ? null : onReview,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(FnbTouchTarget.pos),
                    padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s4),
                  ),
                  child: Row(
                    children: [
                      const Icon(LucideIcons.listChecks, size: 20),
                      const SizedBox(width: FnbSpacing.s2),
                      Expanded(
                        child: Text(
                          count == 0 ? t(T.ordersReview) : t.plural('orders.itemCount', count),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      if (count > 0)
                        Text(
                          formatVnd(t.locale, subtotalOf(draft.cart, menu)),
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Final check before the kitchen: quantities, notes, subtotal, send.
class _ReviewSheet extends ConsumerWidget {
  const _ReviewSheet({required this.target, this.added});

  final OrderTarget target;

  /// "Added 3 dishes" after a voice add.
  final String? added;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final draft = ref.watch(orderDraftProvider(target));
    final menu = ref.watch(menuProvider(target.branchId)).value;
    final controller = ref.read(orderDraftProvider(target).notifier);
    final lines = draft.cart.lines.toList();

    return PopScope(
      canPop: !draft.sending,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.9),
        child: Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SheetHeader(
                icon: LucideIcons.listChecks,
                title: t(T.ordersReview),
                onClose: draft.sending ? null : () => Navigator.of(context).maybePop(),
              ),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s5),
                  children: [
                    if (added != null && draft.failure == null) ...[
                      Notice(tone: FnbTone.success, text: added!, alert: true),
                      const SizedBox(height: FnbSpacing.s2),
                    ],
                    if (lines.isEmpty)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: FnbSpacing.s6),
                        child: Text(
                          t(T.ordersEmpty),
                          textAlign: TextAlign.center,
                          style: TextStyle(color: palette.fgMuted),
                        ),
                      ),
                    for (final MapEntry(key: productId, value: line) in lines)
                      _ReviewLine(
                        key: ValueKey(productId),
                        productId: productId,
                        name: line.name,
                        quantity: line.quantity,
                        note: line.note,
                        product: menu?.product(productId),
                        enabled: !draft.sending,
                        onQuantity: (quantity) =>
                            controller.setQuantity(productId, line.name, quantity),
                        onNote: (note) => controller.setNote(productId, note),
                      ),
                  ],
                ),
              ),
              Container(
                decoration: BoxDecoration(
                  border: Border(top: BorderSide(color: palette.line)),
                ),
                padding: const EdgeInsets.fromLTRB(
                  FnbSpacing.s5,
                  FnbSpacing.s3,
                  FnbSpacing.s5,
                  FnbSpacing.s4,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Text(t(T.ordersSubtotal), style: TextStyle(color: palette.fgMuted)),
                        const Spacer(),
                        Text(
                          formatVnd(t.locale, menu == null ? 0 : subtotalOf(draft.cart, menu)),
                          style: const TextStyle(
                            fontSize: FnbTypeScale.lg,
                            fontWeight: FontWeight.w700,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                      ],
                    ),
                    if (draft.failure case final failure?) ...[
                      const SizedBox(height: FnbSpacing.s3),
                      Notice(tone: FnbTone.danger, text: failure.describe(t), alert: true),
                    ],
                    const SizedBox(height: FnbSpacing.s3),
                    FilledButton.icon(
                      onPressed: draft.sending || lines.isEmpty || menu == null
                          ? null
                          : () => unawaited(controller.send(menu)),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(FnbTouchTarget.pos),
                      ),
                      icon: draft.sending
                          ? const SizedBox.square(
                              dimension: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(LucideIcons.send, size: 20),
                      label: Text(t(T.ordersSendToKitchen)),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReviewLine extends ConsumerStatefulWidget {
  const _ReviewLine({
    required this.productId,
    required this.name,
    required this.quantity,
    required this.note,
    required this.product,
    required this.enabled,
    required this.onQuantity,
    required this.onNote,
    super.key,
  });

  final String productId;
  final String name;
  final int quantity;
  final String note;

  /// Null or unavailable: the dish left the menu or sold out.
  final MenuProduct? product;
  final bool enabled;
  final ValueChanged<int> onQuantity;
  final ValueChanged<String> onNote;

  @override
  ConsumerState<_ReviewLine> createState() => _ReviewLineState();
}

class _ReviewLineState extends ConsumerState<_ReviewLine> {
  late final _note = TextEditingController(text: widget.note);

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final product = widget.product;
    final available = product != null && product.available;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: FnbSpacing.s3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.name,
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        color: available ? palette.fg : palette.fgMuted,
                      ),
                    ),
                    if (available)
                      Text(
                        formatVnd(t.locale, product.priceVnd * widget.quantity),
                        style: TextStyle(
                          color: palette.fgMuted,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      )
                    else
                      Padding(
                        padding: const EdgeInsets.only(top: FnbSpacing.s1),
                        child: StatusBadge(
                          tone: FnbTone.warning,
                          icon: LucideIcons.ban,
                          label: t(T.ordersSoldOut),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: FnbSpacing.s2),
              QuantityStepper(
                name: widget.name,
                quantity: widget.quantity,
                onChanged: widget.enabled ? widget.onQuantity : null,
              ),
            ],
          ),
          const SizedBox(height: FnbSpacing.s2),
          TextField(
            controller: _note,
            enabled: widget.enabled,
            onChanged: widget.onNote,
            maxLength: OrderLimits.noteMax,
            textInputAction: TextInputAction.done,
            decoration: InputDecoration(
              isDense: true,
              counterText: '',
              labelText: t(T.ordersNoteFor, {'name': widget.name}),
              hintText: t(T.ordersNotePlaceholder),
              prefixIcon: const Icon(LucideIcons.stickyNote, size: 18),
            ),
          ),
        ],
      ),
    );
  }
}
