import 'dart:math';

import '../../core/network/api_client.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../orders/menu.dart';

/// Menu entries that can run out in a branch (`MENU_ITEM_KINDS` in @fnb/contracts).
enum MenuItemKind { product, option }

/// One sold-out switch: [available] false marks the entry sold out in the branch.
typedef AvailabilityChange = ({MenuItemKind kind, String id, bool available});

/// An option with its group, as listed and named on the sold-out screen.
typedef GroupedOption = ({MenuOptionGroup group, MenuOption option});

/// Saves [changes] (at most `MenuLimits.itemsPerUpdate`) for [branchId]. The
/// API answers with the branch menu after them, and tells every screen of the
/// branch (`menu.changed`).
Future<Menu> updateAvailability(
  ApiClient api,
  String branchId,
  List<AvailabilityChange> changes,
) async {
  if (!isUuid(branchId)) throw ArgumentError.value(branchId, 'branchId');
  final json = await api.put(
    '/v1/branches/$branchId/menu/availability',
    body: {
      'items': [
        for (final change in changes)
          {'kind': change.kind.name, 'id': change.id, 'available': change.available},
      ],
    },
  );
  return Menu.fromJson(json);
}

/// [list] cut into runs of at most [size].
List<List<T>> chunked<T>(List<T> list, int size) => [
  for (var start = 0; start < list.length; start += size)
    list.sublist(start, min(start + size, list.length)),
];

enum SoldOutFilter { all, soldOut }

/// What the sold-out screen lists for one branch: the menu as saved, with the
/// switches flipped on screen but not saved yet ([pending]: entry id → on sale).
class SoldOutBoard {
  SoldOutBoard(
    this.menu, {
    this.pending = const {},
    this.kept = const {},
    this.filter = SoldOutFilter.all,
    String query = '',
  }) : _query = foldVietnamese(query.trim()).toLowerCase();

  final Menu menu;
  final Map<String, bool> pending;

  /// Put back on sale while only sold-out entries are listed: they stay
  /// listed, so a slip can be undone, until the filter changes.
  final Set<String> kept;
  final SoldOutFilter filter;
  final String _query;

  /// Not marked sold out.
  bool productOn(MenuProduct product) => pending[product.id] ?? !product.soldOut;

  bool optionOn(MenuOption option) => pending[option.id] ?? option.available;

  /// On sale, yet a required option group has too few options left to order it.
  bool blocked(MenuProduct product) => productOn(product) && !product.soldOut && !product.available;

  late final List<MenuProduct> outProducts = [
    for (final category in menu.categories)
      for (final product in category.products)
        if (!productOn(product)) product,
  ];

  late final List<GroupedOption> outOptions = [
    for (final group in menu.optionGroups)
      for (final option in group.options)
        if (!optionOn(option)) (group: group, option: option),
  ];

  int get outCount => outProducts.length + outOptions.length;

  late final int entryCount =
      menu.categories.fold(0, (sum, category) => sum + category.products.length) +
      menu.optionGroups.fold(0, (sum, group) => sum + group.options.length);

  int count(SoldOutFilter filter) => filter == SoldOutFilter.all ? entryCount : outCount;

  bool get searching => _query.isNotEmpty;

  /// Categories with the dishes listed, in menu order. A search finds dishes
  /// by name, or every listed dish of a category by its name.
  late final List<({MenuCategory category, List<MenuProduct> products})> categoryCards = [
    for (final category in menu.categories)
      if (_found(category.name, category.products.where(_listsProduct), (p) => p.name)
          case final products when products.isNotEmpty)
        (category: category, products: products),
  ];

  /// Option groups with the options listed, searched like [categoryCards].
  late final List<({MenuOptionGroup group, List<MenuOption> options})> groupCards = [
    for (final group in menu.optionGroups)
      if (_found(group.name, group.options.where(_listsOption), (o) => o.name) case final options
          when options.isNotEmpty)
        (group: group, options: options),
  ];

  /// Every entry shown as sold out, back on sale.
  List<AvailabilityChange> get restoreChanges => [
    for (final product in outProducts)
      (kind: MenuItemKind.product, id: product.id, available: true),
    for (final entry in outOptions)
      (kind: MenuItemKind.option, id: entry.option.id, available: true),
  ];

  bool _listsProduct(MenuProduct product) =>
      filter == SoldOutFilter.all ||
      !productOn(product) ||
      blocked(product) ||
      kept.contains(product.id);

  bool _listsOption(MenuOption option) =>
      filter == SoldOutFilter.all || !optionOn(option) || kept.contains(option.id);

  bool _matches(String name) => foldVietnamese(name).toLowerCase().contains(_query);

  List<E> _found<E>(String cardName, Iterable<E> listed, String Function(E) nameOf) =>
      !searching || _matches(cardName)
      ? listed.toList()
      : listed.where((entry) => _matches(nameOf(entry))).toList();
}
