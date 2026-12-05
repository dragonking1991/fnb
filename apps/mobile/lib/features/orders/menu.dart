import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';

class MenuOption {
  const MenuOption({
    required this.id,
    required this.name,
    required this.priceVnd,
    required this.available,
  });

  final String id;
  final String name;

  /// Added to the dish price.
  final int priceVnd;

  /// False while sold out in this branch.
  final bool available;
}

/// Size, toppings…: pick at least [minSelect] (0 = optional) and at most
/// [maxSelect] of [options].
class MenuOptionGroup {
  MenuOptionGroup({
    required this.id,
    required this.name,
    required this.minSelect,
    required this.maxSelect,
    required List<MenuOption> options,
  }) : options = List.unmodifiable(options);

  final String id;
  final String name;
  final int minSelect;
  final int maxSelect;

  /// In display order.
  final List<MenuOption> options;

  /// One option at most: chosen with radio buttons.
  bool get single => maxSelect == 1;

  MenuOption? option(String id) => options.where((option) => option.id == id).firstOrNull;
}

class MenuProduct {
  MenuProduct({
    required this.id,
    required this.name,
    required this.priceVnd,
    required this.available,
    required this.categoryId,
    this.soldOut = false,
    List<String> optionGroupIds = const [],
  }) : optionGroupIds = List.unmodifiable(optionGroupIds);

  final String id;
  final String name;
  final int priceVnd;

  /// Can be ordered now: not sold out, and every required option group has
  /// enough options left. Unavailable dishes are shown, but not orderable.
  final bool available;

  /// Marked sold out in this branch.
  final bool soldOut;
  final String categoryId;

  /// Option groups offered, in display order (see [Menu.optionGroups]).
  final List<String> optionGroupIds;

  bool get hasOptions => optionGroupIds.isNotEmpty;

  late final String _folded = foldVietnamese(name).toLowerCase();

  /// [query] is folded and lower-cased: "pho" finds "Phở bò".
  bool matches(String query) => _folded.contains(query);
}

class MenuCategory {
  const MenuCategory({required this.id, required this.name, required this.products});

  final String id;
  final String name;
  final List<MenuProduct> products;
}

/// A picked option with its group, for display.
typedef PickedOption = ({MenuOptionGroup group, MenuOption option});

/// The branch menu as staff see it: sold-out dishes included.
class Menu {
  Menu(List<MenuCategory> categories, {List<MenuOptionGroup> optionGroups = const []})
    : categories = List.unmodifiable(categories.where((c) => c.products.isNotEmpty)),
      optionGroups = List.unmodifiable(optionGroups),
      _products = {
        for (final category in categories)
          for (final product in category.products) product.id: product,
      },
      _groups = {for (final group in optionGroups) group.id: group};

  /// Defensive parsing: unexpected shapes throw [FormatException]. Fields
  /// added with options may be missing (an API from before them).
  factory Menu.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('menu');
    final categories = json['categories'];
    final groups = json['optionGroups'] ?? const <Object?>[];
    if (categories is! List<Object?> || groups is! List<Object?>) {
      throw const FormatException('menu fields');
    }
    return Menu(
      [for (final category in categories) _category(category)],
      optionGroups: [for (final group in groups) _group(group)],
    );
  }

  final List<MenuCategory> categories;

  /// Groups offered by the listed dishes.
  final List<MenuOptionGroup> optionGroups;
  final Map<String, MenuProduct> _products;
  final Map<String, MenuOptionGroup> _groups;

  MenuProduct? product(String id) => _products[id];

  MenuOptionGroup? group(String id) => _groups[id];

  bool isAvailable(String id) => _products[id]?.available ?? false;

  /// The groups offered with [product], in display order.
  List<MenuOptionGroup> groupsOf(MenuProduct product) => [
    for (final id in product.optionGroupIds) ?_groups[id],
  ];

  /// What is wrong with the options picked for a line of [product], as the
  /// API words it (`checkOptionPicks` in @fnb/contracts):
  /// `option_unavailable:<optionId>` (not offered for the dish, or sold out),
  /// `option_required:<groupId>` (too few), `option_too_many:<groupId>`.
  /// Empty when the picks are fine.
  List<String> checkOptionPicks(MenuProduct product, Iterable<String> optionIds) {
    final problems = <String>[];
    final counts = <String, int>{};
    for (final id in optionIds) {
      String? groupId;
      for (final gid in product.optionGroupIds) {
        final option = _groups[gid]?.option(id);
        if (option != null) {
          if (option.available) groupId = gid;
          break;
        }
      }
      if (groupId == null) {
        problems.add('option_unavailable:$id');
      } else {
        counts[groupId] = (counts[groupId] ?? 0) + 1;
      }
    }
    for (final group in groupsOf(product)) {
      final picked = counts[group.id] ?? 0;
      if (picked < group.minSelect) {
        problems.add('option_required:${group.id}');
      } else if (picked > group.maxSelect) {
        problems.add('option_too_many:${group.id}');
      }
    }
    return problems;
  }

  /// Options preselected when [product] is added in one go (voice): the first
  /// available options of each required group, up to its minimum. Null when
  /// a required group cannot be filled.
  List<String>? defaultOptionIds(MenuProduct product) {
    final picked = <String>[];
    for (final group in groupsOf(product)) {
      if (group.minSelect == 0) continue;
      final options = group.options.where((o) => o.available).take(group.minSelect).toList();
      if (options.length < group.minSelect) return null;
      picked.addAll(options.map((o) => o.id));
    }
    return picked;
  }

  /// The picked options in menu order, with their group.
  List<PickedOption> pickedOptions(MenuProduct product, Iterable<String> optionIds) {
    final ids = optionIds.toSet();
    return [
      for (final group in groupsOf(product))
        for (final option in group.options)
          if (ids.contains(option.id)) (group: group, option: option),
    ];
  }

  /// Price of one dish with the picked options — for display; the API prices
  /// every order itself.
  int unitPrice(MenuProduct product, Iterable<String> optionIds) => pickedOptions(
    product,
    optionIds,
  ).fold(product.priceVnd, (sum, picked) => sum + picked.option.priceVnd);

  /// "2 Phở bò, 1 Trà đá": real dishes, preferably from two categories
  /// (same pick as the guest ordering page).
  String? get spokenExample {
    final available = [
      for (final category in categories) category.products.where((p) => p.available).toList(),
    ];
    final firsts = [
      for (final list in available)
        if (list.isNotEmpty) list.first,
    ];
    final picks = (firsts.length >= 2 ? firsts : available.expand((list) => list)).take(2).toList();
    if (picks.isEmpty) return null;
    return [for (final (i, product) in picks.indexed) '${i == 0 ? 2 : 1} ${product.name}']
        .join(', ');
  }
}

MenuCategory _category(Object? json) {
  if (json is! Map<String, Object?>) throw const FormatException('category');
  final id = json['id'];
  final name = json['name'];
  final products = json['products'];
  if (id is! String || !isUuid(id) || name is! String || products is! List<Object?>) {
    throw const FormatException('category fields');
  }
  return MenuCategory(
    id: id,
    name: name,
    products: [for (final product in products) _product(product, id)],
  );
}

MenuProduct _product(Object? json, String categoryId) {
  if (json is! Map<String, Object?>) throw const FormatException('product');
  final id = json['id'];
  final name = json['name'];
  final price = json['priceVnd'];
  final available = json['available'];
  final soldOut = json['soldOut'] ?? false;
  final groupIds = json['optionGroupIds'] ?? const <Object?>[];
  if (id is! String ||
      !isUuid(id) ||
      name is! String ||
      price is! int ||
      price < 0 ||
      available is! bool ||
      soldOut is! bool ||
      groupIds is! List<Object?> ||
      !groupIds.every((groupId) => groupId is String && isUuid(groupId))) {
    throw const FormatException('product fields');
  }
  return MenuProduct(
    id: id,
    name: name,
    priceVnd: price,
    available: available,
    soldOut: soldOut,
    categoryId: categoryId,
    optionGroupIds: groupIds.cast<String>(),
  );
}

MenuOptionGroup _group(Object? json) {
  if (json is! Map<String, Object?>) throw const FormatException('option group');
  final id = json['id'];
  final name = json['name'];
  final min = json['minSelect'];
  final max = json['maxSelect'];
  final options = json['options'];
  if (id is! String ||
      !isUuid(id) ||
      name is! String ||
      min is! int ||
      max is! int ||
      min < 0 ||
      max < 1 ||
      min > max ||
      options is! List<Object?>) {
    throw const FormatException('option group fields');
  }
  return MenuOptionGroup(
    id: id,
    name: name,
    minSelect: min,
    maxSelect: max,
    options: [for (final option in options) _option(option)],
  );
}

MenuOption _option(Object? json) {
  if (json is! Map<String, Object?>) throw const FormatException('option');
  final id = json['id'];
  final name = json['name'];
  final price = json['priceVnd'];
  final available = json['available'];
  if (id is! String ||
      !isUuid(id) ||
      name is! String ||
      price is! int ||
      price < 0 ||
      available is! bool) {
    throw const FormatException('option fields');
  }
  return MenuOption(id: id, name: name, priceVnd: price, available: available);
}

/// The menu of one branch. It reloads by itself when the API reports a change
/// (`menu.changed`: sold out, prices, catalog) and after the realtime
/// connection comes back, since changes made meanwhile never arrived.
class MenuController extends AsyncNotifier<Menu> {
  MenuController(this.branchId);

  final String branchId;
  StreamSubscription<RealtimeEvent>? _events;
  RealtimeClient? _client;
  RealtimeStatus? _status;

  @override
  Future<Menu> build() async {
    if (!isUuid(branchId)) throw ArgumentError.value(branchId, 'branchId');
    ref
      ..onDispose(_unfollow)
      ..listen(realtimeProvider, (_, client) => _follow(client), fireImmediately: true);
    final json = await ref.watch(apiClientProvider).get('/v1/branches/$branchId/menu');
    return Menu.fromJson(json);
  }

  /// The menu the API answered a change with (sold out, back on sale).
  void replace(Menu menu) => state = AsyncData(menu);

  void _follow(RealtimeClient? client) {
    _unfollow();
    _client = client;
    _status = client?.status.value;
    client?.status.addListener(_onStatus);
    _events = client?.events.where((event) => event.name == 'menu.changed').listen((event) {
      // No branch: a catalog change, which every branch sees.
      final from = event.data['branchId'];
      if (from is! String || from == branchId) ref.invalidateSelf();
    });
  }

  void _unfollow() {
    unawaited(_events?.cancel());
    _events = null;
    _client?.status.removeListener(_onStatus);
    _client = null;
  }

  void _onStatus() {
    final status = _client?.status.value;
    if (status == RealtimeStatus.online && _status != RealtimeStatus.online) ref.invalidateSelf();
    _status = status;
  }
}

final menuProvider = AsyncNotifierProvider.autoDispose.family<MenuController, Menu, String>(
  MenuController.new,
);
