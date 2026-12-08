import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/preferences/preferences.dart';
import '../../core/text/ids.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/order_rules.g.dart';
import 'menu.dart';
import 'option_sheet.dart';
import 'order_cart.dart';
import 'order_draft.dart';

/// Dishes remembered per device; the least ordered go first beyond this.
const int kFrequentItemsMax = 50;

/// Dishes shown in the quick row.
const int kFrequentItemsShown = 6;

const int _countMax = 1000000;

/// How often each dish was sent from this device (product id → sends). Kept
/// only in local preferences and never uploaded.
final frequentItemsProvider = NotifierProvider<FrequentItems, Map<String, int>>(FrequentItems.new);

class FrequentItems extends Notifier<Map<String, int>> {
  @override
  Map<String, int> build() => decodeFrequentItems(load());

  /// The stored JSON (overridden in tests).
  @protected
  String? load() => ref.watch(sharedPreferencesProvider).getString(PrefKeys.frequentItems);

  @protected
  Future<void> save(String json) =>
      ref.read(sharedPreferencesProvider).setString(PrefKeys.frequentItems, json);

  /// Counts one send for each dish in [productIds].
  void record(Iterable<String> productIds) {
    final next = {...state};
    for (final id in productIds.toSet()) {
      if (!isUuid(id)) continue;
      next[id] = ((next[id] ?? 0) + 1).clamp(1, _countMax);
    }
    state = Map.unmodifiable(trimFrequentItems(next));
    unawaited(save(jsonEncode(state)));
  }
}

/// Stored counts, ignoring anything malformed (preferences are user-writable
/// on rooted devices).
Map<String, int> decodeFrequentItems(String? raw) {
  if (raw == null || raw.length > 8 * 1024) return const {};
  try {
    final json = jsonDecode(raw);
    if (json is! Map) return const {};
    final counts = <String, int>{
      for (final MapEntry(:key, :value) in json.entries)
        if (key is String && isUuid(key) && value is int && value > 0)
          key: value.clamp(1, _countMax),
    };
    return Map.unmodifiable(trimFrequentItems(counts));
  } on FormatException {
    return const {};
  }
}

/// [counts] limited to the [kFrequentItemsMax] most sent dishes.
Map<String, int> trimFrequentItems(Map<String, int> counts) {
  if (counts.length <= kFrequentItemsMax) return counts;
  final sorted = _byCount(counts);
  return {for (final e in sorted.take(kFrequentItemsMax)) e.key: e.value};
}

List<MapEntry<String, int>> _byCount(Map<String, int> counts) =>
    counts.entries.toList()..sort((a, b) {
      final byCount = b.value.compareTo(a.value);
      return byCount != 0 ? byCount : a.key.compareTo(b.key);
    });

/// The most sent dishes that are on [menu] and available, best first.
List<MenuProduct> topFrequentProducts(Map<String, int> counts, Menu menu) => [
  for (final entry in _byCount(counts))
    if (menu.product(entry.key) case final product? when product.available) product,
].take(kFrequentItemsShown).toList();

/// One-tap row of the dishes this device sends most; dishes with options open
/// the picker.
class FrequentItemsRow extends ConsumerWidget {
  const FrequentItemsRow({required this.menu, required this.target, super.key});

  final Menu menu;
  final OrderTarget target;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final products = topFrequentProducts(ref.watch(frequentItemsProvider), menu);
    if (products.isEmpty) return const SizedBox.shrink();
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final sending = ref.watch(orderDraftProvider(target).select((draft) => draft.sending));

    void add(MenuProduct product) {
      if (product.hasOptions) {
        unawaited(
          showOptionSheet(
            context,
            target: target,
            menu: menu,
            product: product,
            optionIds: menu.defaultOptionIds(product) ?? const [],
          ),
        );
        return;
      }
      final controller = ref.read(orderDraftProvider(target).notifier);
      final key = lineKey(product.id, const []);
      final current = ref.read(orderDraftProvider(target)).cart[key]?.quantity ?? 0;
      if (current > 0) {
        controller.setQuantity(key, current + 1);
      } else if (!controller.addDish(
        NewLine(productId: product.id, name: product.name, quantity: 1),
      )) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(content: Text(t(T.ordersLinesMax, {'count': OrderLimits.itemsMax}))),
          );
      }
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(FnbSpacing.s4, FnbSpacing.s4, FnbSpacing.s4, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(LucideIcons.history, size: 16, color: palette.fgMuted),
              const SizedBox(width: FnbSpacing.s1),
              Text(
                t(T.ordersFrequentTitle),
                style: TextStyle(
                  color: palette.fgMuted,
                  fontSize: FnbTypeScale.sm,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          const SizedBox(height: FnbSpacing.s2),
          Wrap(
            spacing: FnbSpacing.s2,
            runSpacing: FnbSpacing.s2,
            children: [
              for (final product in products)
                ActionChip(
                  avatar: const Icon(LucideIcons.plus, size: 16),
                  label: Text(product.name),
                  tooltip: t(T.ordersFrequentAdd, {'name': product.name}),
                  onPressed: sending ? null : () => add(product),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
