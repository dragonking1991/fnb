import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/i18n/translator.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/order_rules.g.dart';
import '../common/widgets.dart';
import 'menu.dart';
import 'order_cart.dart';
import 'order_draft.dart';

/// How many options a group asks for, in words ("Required · pick 1").
String optionRuleText(Translator t, MenuOptionGroup group) {
  final min = group.minSelect;
  final max = group.maxSelect;
  if (min == 0) {
    return max == 1 ? t(T.menuRuleOptionalOne) : t(T.menuRuleOptional, {'max': max});
  }
  return min == max
      ? t(T.menuRuleExactly, {'min': min})
      : t(T.menuRuleRange, {'min': min, 'max': max});
}

/// Options of one dish (size, toppings…): picked before adding it, or changed
/// for the order line [lineKey]. [optionIds] and [quantity] fill the form.
Future<void> showOptionSheet(
  BuildContext context, {
  required OrderTarget target,
  required Menu menu,
  required MenuProduct product,
  String? lineKey,
  List<String> optionIds = const [],
  int quantity = 1,
}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  showDragHandle: true,
  builder: (_) => _OptionSheet(
    target: target,
    menu: menu,
    product: product,
    lineKey: lineKey,
    optionIds: optionIds,
    quantity: quantity,
  ),
);

/// Groups with too few or too many picks.
Set<String> _groupsToFix(List<String> problems) => {
  for (final problem in problems)
    if (problem.split(':') case [final kind, final groupId] when kind != 'option_unavailable')
      groupId,
};

class _OptionSheet extends ConsumerStatefulWidget {
  const _OptionSheet({
    required this.target,
    required this.menu,
    required this.product,
    required this.lineKey,
    required this.optionIds,
    required this.quantity,
  });

  final OrderTarget target;
  final Menu menu;
  final MenuProduct product;
  final String? lineKey;
  final List<String> optionIds;
  final int quantity;

  @override
  ConsumerState<_OptionSheet> createState() => _OptionSheetState();
}

class _OptionSheetState extends ConsumerState<_OptionSheet> {
  final Map<String, GlobalKey> _groupKeys = {};
  late List<String> _picked;
  late int _quantity = widget.quantity.clamp(1, OrderLimits.quantityMax);
  late bool _attempted;
  bool _noRoom = false;

  bool get _editing => widget.lineKey != null;

  @override
  void initState() {
    super.initState();
    // Sold-out picks are dropped, and no group starts above its maximum.
    final counts = <String, int>{};
    _picked = [];
    for (final (:group, :option) in widget.menu.pickedOptions(widget.product, widget.optionIds)) {
      final count = counts[group.id] ?? 0;
      if (!option.available || count >= group.maxSelect) continue;
      counts[group.id] = count + 1;
      _picked.add(option.id);
    }
    // A line opened because its options changed shows what to fix straight away.
    _attempted =
        _editing && widget.menu.checkOptionPicks(widget.product, widget.optionIds).isNotEmpty;
  }

  void _choose(MenuOptionGroup group, String? optionId) => setState(() {
    final inGroup = {for (final option in group.options) option.id};
    _picked = [
      for (final id in _picked)
        if (!inGroup.contains(id)) id,
      ?optionId,
    ];
  });

  void _toggle(MenuOptionGroup group, String optionId, {required bool on}) => setState(() {
    if (!on) {
      _picked = [
        for (final id in _picked)
          if (id != optionId) id,
      ];
      return;
    }
    final inGroup = group.options.where((option) => _picked.contains(option.id)).length;
    if (inGroup < group.maxSelect) _picked = [..._picked, optionId];
  });

  void _save(Menu menu, MenuProduct product, List<MenuOptionGroup> groups) {
    final problems = menu.checkOptionPicks(product, _picked);
    if (problems.isNotEmpty) {
      setState(() => _attempted = true);
      final toFix = _groupsToFix(problems);
      final first = groups.where((group) => toFix.contains(group.id)).firstOrNull;
      final target = first == null ? null : _groupKeys[first.id]?.currentContext;
      if (target != null) {
        Scrollable.ensureVisible(
          target,
          duration: const Duration(milliseconds: 200),
          alignment: 0.1,
        );
      }
      return;
    }
    final drafts = ref.read(orderDraftProvider(widget.target).notifier);
    final key = widget.lineKey;
    if (key != null) {
      drafts.changeOptions(key, _picked, _quantity);
    } else if (!drafts.addDish(
      NewLine(productId: product.id, name: product.name, quantity: _quantity, optionIds: _picked),
    )) {
      setState(() => _noRoom = true);
      return;
    }
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    // The menu may change while the sheet is open (sold out elsewhere).
    final menu = ref.watch(menuProvider(widget.target.branchId)).value ?? widget.menu;
    final product = menu.product(widget.product.id) ?? widget.product;
    final groups = menu.groupsOf(product);
    final problems = menu.checkOptionPicks(product, _picked);
    final toFix = _attempted ? _groupsToFix(problems) : const <String>{};
    final total = menu.unitPrice(product, _picked) * _quantity;
    final sending = ref.watch(orderDraftProvider(widget.target).select((d) => d.sending));

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.9),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetHeader(
            icon: LucideIcons.slidersHorizontal,
            title: product.name,
            onClose: () => Navigator.of(context).maybePop(),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(
              FnbSpacing.s5 + 22 + FnbSpacing.s2,
              0,
              FnbSpacing.s5,
              FnbSpacing.s2,
            ),
            child: Text(
              formatVnd(t.locale, product.priceVnd),
              style: TextStyle(
                color: palette.fgMuted,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
          ),
          Divider(height: 1, color: palette.line),
          Flexible(
            child: groups.isEmpty
                ? Padding(
                    padding: const EdgeInsets.all(FnbSpacing.s6),
                    child: Text(
                      t(T.ordersOptionsEmpty),
                      textAlign: TextAlign.center,
                      style: TextStyle(color: palette.fgMuted),
                    ),
                  )
                : ListView(
                    shrinkWrap: true,
                    padding: const EdgeInsets.fromLTRB(
                      FnbSpacing.s5,
                      FnbSpacing.s2,
                      FnbSpacing.s5,
                      FnbSpacing.s4,
                    ),
                    children: [
                      for (final group in groups)
                        _OptionGroup(
                          key: _groupKeys.putIfAbsent(group.id, GlobalKey.new),
                          group: group,
                          picked: _picked,
                          invalid: toFix.contains(group.id),
                          onChoose: (optionId) => _choose(group, optionId),
                          onToggle: (String optionId, {required bool on}) =>
                              _toggle(group, optionId, on: on),
                        ),
                    ],
                  ),
          ),
          DecoratedBox(
            decoration: BoxDecoration(
              border: Border(top: BorderSide(color: palette.line)),
            ),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(
                  FnbSpacing.s5,
                  FnbSpacing.s3,
                  FnbSpacing.s5,
                  FnbSpacing.s4,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (_noRoom) ...[
                      Notice(
                        tone: FnbTone.danger,
                        text: t(T.ordersLinesMax, {'count': OrderLimits.itemsMax}),
                        alert: true,
                      ),
                      const SizedBox(height: FnbSpacing.s3),
                    ] else if (!product.available && !_editing) ...[
                      Notice(tone: FnbTone.warning, text: t(T.ordersSoldOut), alert: true),
                      const SizedBox(height: FnbSpacing.s3),
                    ],
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            t(T.ordersOptionsQuantity),
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                        ),
                        QuantityStepper(
                          name: product.name,
                          quantity: _quantity,
                          removable: false,
                          onChanged: (quantity) => setState(() => _quantity = quantity),
                        ),
                      ],
                    ),
                    const SizedBox(height: FnbSpacing.s3),
                    // Full width so the total never gets cut off; the label may shorten, the price may not.
                    FilledButton(
                      onPressed: sending || (!product.available && !_editing)
                          ? null
                          : () => _save(menu, product, groups),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(FnbTouchTarget.pos),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(_editing ? LucideIcons.check : LucideIcons.plus, size: 20),
                          const SizedBox(width: FnbSpacing.s2),
                          Flexible(
                            child: Text(
                              t(_editing ? T.ordersOptionsUpdate : T.ordersOptionsAdd),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          Text(
                            ' · ${formatVnd(t.locale, total)}',
                            style: const TextStyle(fontFeatures: [FontFeature.tabularFigures()]),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Value of the "None" choice of an optional single group.
const String _none = '';

class _OptionGroup extends ConsumerWidget {
  const _OptionGroup({
    required this.group,
    required this.picked,
    required this.invalid,
    required this.onChoose,
    required this.onToggle,
    super.key,
  });

  final MenuOptionGroup group;
  final List<String> picked;

  /// Too few or too many picks (after a save attempt).
  final bool invalid;
  final ValueChanged<String?> onChoose;
  final void Function(String optionId, {required bool on}) onToggle;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final chosen = group.options.where((option) => picked.contains(option.id)).toList();
    final atMax = chosen.length >= group.maxSelect;
    final ruleColor = invalid ? palette.danger : palette.fgMuted;

    final rows = <Widget>[
      if (group.single && group.minSelect == 0)
        RadioListTile<String>(
          value: _none,
          controlAffinity: ListTileControlAffinity.leading,
          contentPadding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s2),
          title: Text(t(T.ordersOptionsNone)),
        ),
      for (final option in group.options)
        _optionRow(context, t, option, checked: picked.contains(option.id), atMax: atMax),
    ];

    final list = DecoratedBox(
      decoration: BoxDecoration(
        border: Border.all(color: invalid ? palette.danger : palette.line),
        borderRadius: BorderRadius.circular(FnbRadii.lg),
      ),
      child: Column(
        children: [
          for (final (index, row) in rows.indexed) ...[
            if (index > 0) Divider(height: 1, color: palette.line),
            row,
          ],
        ],
      ),
    );

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: FnbSpacing.s3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: FnbSpacing.s3,
            runSpacing: FnbSpacing.s1,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Semantics(
                header: true,
                child: Text(group.name, style: const TextStyle(fontWeight: FontWeight.w600)),
              ),
              Semantics(
                liveRegion: invalid,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (invalid) ...[
                      Icon(LucideIcons.circleAlert, size: 14, color: ruleColor),
                      const SizedBox(width: FnbSpacing.s1),
                    ],
                    Text(
                      optionRuleText(t, group),
                      style: TextStyle(
                        color: ruleColor,
                        fontSize: FnbTypeScale.xs,
                        fontWeight: invalid ? FontWeight.w600 : null,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: FnbSpacing.s2),
          if (group.single)
            RadioGroup<String>(
              groupValue: chosen.firstOrNull?.id ?? _none,
              onChanged: (value) => onChoose(value == null || value == _none ? null : value),
              child: list,
            )
          else
            list,
        ],
      ),
    );
  }

  Widget _optionRow(
    BuildContext context,
    Translator t,
    MenuOption option, {
    required bool checked,
    required bool atMax,
  }) {
    final palette = context.palette;
    final soldOut = !option.available;
    final Widget? trailing = soldOut
        ? StatusBadge(
            tone: FnbTone.neutral,
            icon: LucideIcons.ban,
            label: t(T.ordersOptionsSoldOut),
          )
        : option.priceVnd > 0
        ? Text(
            '+${formatVnd(t.locale, option.priceVnd)}',
            style: TextStyle(
              color: palette.fgMuted,
              fontSize: FnbTypeScale.sm,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          )
        : null;
    final title = Text(
      option.name,
      style: TextStyle(
        decoration: soldOut ? TextDecoration.lineThrough : null,
        color: soldOut ? palette.fgMuted : null,
      ),
    );
    const padding = EdgeInsets.symmetric(horizontal: FnbSpacing.s2);
    if (group.single) {
      return RadioListTile<String>(
        value: option.id,
        enabled: !soldOut || checked,
        controlAffinity: ListTileControlAffinity.leading,
        contentPadding: padding,
        title: title,
        secondary: trailing,
      );
    }
    final blocked = (soldOut && !checked) || (!checked && atMax);
    return CheckboxListTile(
      value: checked,
      onChanged: blocked ? null : (on) => onToggle(option.id, on: on ?? false),
      controlAffinity: ListTileControlAffinity.leading,
      contentPadding: padding,
      title: title,
      secondary: trailing,
    );
  }
}
