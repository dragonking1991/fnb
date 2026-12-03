import 'dart:convert';
import 'dart:math';

import '../../core/text/plain_text.dart';
import '../../generated/order_rules.g.dart';

class CartLine {
  const CartLine({required this.name, required this.quantity, this.note = ''});

  /// Name when added, for messages about a dish that has since left the menu.
  final String name;
  final int quantity;
  final String note;
}

/// A reviewed voice line on its way into the cart.
class NewLine {
  const NewLine({
    required this.productId,
    required this.name,
    required this.quantity,
    required this.note,
  });

  final String productId;
  final String name;
  final int quantity;
  final String note;
}

/// The order being put together. Immutable; lines keep the order they were
/// added in. Caps mirror the API (`ORDER_LIMITS`) so a send is never refused
/// for size.
class OrderCart {
  const OrderCart._(this._lines);

  static const OrderCart empty = OrderCart._({});

  final Map<String, CartLine> _lines;

  Iterable<MapEntry<String, CartLine>> get lines => _lines.entries;
  Iterable<String> get productIds => _lines.keys;
  bool get isEmpty => _lines.isEmpty;
  int get lineCount => _lines.length;

  /// Number of dishes (quantities added up).
  int get count => _lines.values.fold(0, (sum, line) => sum + line.quantity);

  CartLine? operator [](String productId) => _lines[productId];

  /// 0 or less removes the line; a new line beyond [OrderLimits.itemsMax] is refused.
  OrderCart withQuantity(String productId, String name, int quantity) {
    if (quantity <= 0) return without([productId]);
    final current = _lines[productId];
    if (current == null && _lines.length >= OrderLimits.itemsMax) return this;
    return OrderCart._({
      ..._lines,
      productId: CartLine(
        name: current?.name ?? name,
        quantity: min(quantity, OrderLimits.quantityMax),
        note: current?.note ?? '',
      ),
    });
  }

  OrderCart withNote(String productId, String note) {
    final current = _lines[productId];
    if (current == null) return this;
    return OrderCart._({
      ..._lines,
      productId: CartLine(
        name: current.name,
        quantity: current.quantity,
        note: clipText(note, OrderLimits.noteMax),
      ),
    });
  }

  OrderCart without(Iterable<String> productIds) {
    final remove = productIds.toSet();
    if (!remove.any(_lines.containsKey)) return this;
    return OrderCart._({
      for (final MapEntry(:key, :value) in _lines.entries)
        if (!remove.contains(key)) key: value,
    });
  }

  /// Reviewed voice lines on top of the cart: quantities add up (capped), a
  /// new note is appended once with "; ", lines that no longer fit are skipped.
  OrderCart plus(Iterable<NewLine> lines) {
    var next = this;
    for (final line in lines) {
      if (line.quantity < 1) continue;
      final before = next[line.productId]?.quantity ?? 0;
      next = next.withQuantity(line.productId, line.name, before + line.quantity);
      final current = next[line.productId]?.note;
      final extra = line.note.trim();
      if (current == null || extra.isEmpty || current.contains(extra)) continue;
      next = next.withNote(line.productId, current.isEmpty ? extra : '$current; $extra');
    }
    return next;
  }

  /// `items` of the create-order request: notes cleaned as the API will, and
  /// left out when empty.
  List<Map<String, Object>> toRequestItems() => [
    for (final MapEntry(key: productId, value: line) in _lines.entries)
      {'productId': productId, 'quantity': line.quantity, ...?_noteField(line.note)},
  ];

  static Map<String, Object>? _noteField(String note) {
    final clean = clipText(sanitizePlainText(note), OrderLimits.noteMax).trim();
    return clean.isEmpty ? null : {'note': clean};
  }
}

final Random _random = Random.secure();

/// 32 URL-safe characters (192 random bits): the API's `Idempotency-Key` format.
String newIdempotencyKey() => base64Url.encode(List<int>.generate(24, (_) => _random.nextInt(256)));
