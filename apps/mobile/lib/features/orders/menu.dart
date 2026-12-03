import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';

class MenuProduct {
  MenuProduct({
    required this.id,
    required this.name,
    required this.priceVnd,
    required this.available,
    required this.categoryId,
  });

  final String id;
  final String name;
  final int priceVnd;

  /// Sold out today when false: shown, but not orderable.
  final bool available;
  final String categoryId;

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

/// The branch menu as staff see it: sold-out dishes included.
class Menu {
  Menu(List<MenuCategory> categories)
    : categories = List.unmodifiable(categories.where((c) => c.products.isNotEmpty)),
      _products = {
        for (final category in categories)
          for (final product in category.products) product.id: product,
      };

  /// Defensive parsing: unexpected shapes throw [FormatException].
  factory Menu.fromJson(Object? json) {
    final categories = json is Map<String, Object?> ? json['categories'] : null;
    if (categories is! List<Object?>) throw const FormatException('menu');
    return Menu([for (final category in categories) _category(category)]);
  }

  final List<MenuCategory> categories;
  final Map<String, MenuProduct> _products;

  MenuProduct? product(String id) => _products[id];

  bool isAvailable(String id) => _products[id]?.available ?? false;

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
  if (id is! String ||
      !isUuid(id) ||
      name is! String ||
      price is! int ||
      price < 0 ||
      available is! bool) {
    throw const FormatException('product fields');
  }
  return MenuProduct(
    id: id,
    name: name,
    priceVnd: price,
    available: available,
    categoryId: categoryId,
  );
}

final menuProvider = FutureProvider.autoDispose.family<Menu, String>((ref, branchId) async {
  if (!isUuid(branchId)) throw ArgumentError.value(branchId, 'branchId');
  final json = await ref.watch(apiClientProvider).get('/v1/branches/$branchId/menu');
  return Menu.fromJson(json);
});
