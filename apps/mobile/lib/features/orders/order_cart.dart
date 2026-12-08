import 'dart:convert';
import 'dart:math';

import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../generated/order_rules.g.dart';

/// The same dish with the same options is one line, whatever order the
/// options were picked in.
String lineKey(String productId, Iterable<String> optionIds) =>
    [productId, ...optionIds.toList()..sort()].join('+');

/// Unique and sorted, or null when they cannot be sent.
List<String>? _normaliseOptions(Iterable<String> optionIds) {
  final ids = optionIds.toSet().toList();
  if (ids.length > OrderLimits.optionsPerLine || !ids.every(isUuid)) return null;
  return List.unmodifiable(ids..sort());
}

class CartLine {
  const CartLine({
    required this.productId,
    required this.name,
    required this.quantity,
    this.note = '',
    this.optionIds = const [],
  });

  final String productId;

  /// Name when added, for messages about a dish that has since left the menu.
  final String name;
  final int quantity;
  final String note;

  /// Picked options, sorted: part of what makes the line (see [lineKey]).
  final List<String> optionIds;

  CartLine _with({int? quantity, String? note, List<String>? optionIds}) => CartLine(
    productId: productId,
    name: name,
    quantity: quantity ?? this.quantity,
    note: note ?? this.note,
    optionIds: optionIds ?? this.optionIds,
  );
}

/// A dish on its way into the cart (picked from the menu, or a reviewed voice line).
class NewLine {
  const NewLine({
    required this.productId,
    required this.name,
    required this.quantity,
    this.note = '',
    this.optionIds = const [],
  });

  final String productId;
  final String name;
  final int quantity;
  final String note;
  final List<String> optionIds;
}

/// The order being put together: one line per dish and set of options, keyed
/// by [lineKey], in the order they were added. Immutable. Caps mirror the API
/// (`ORDER_LIMITS`) so a send is never refused for size.
class OrderCart {
  const OrderCart._(this._lines);

  static const OrderCart empty = OrderCart._({});

  final Map<String, CartLine> _lines;

  Iterable<MapEntry<String, CartLine>> get lines => _lines.entries;
  Iterable<String> get keys => _lines.keys;

  /// Dishes in the cart, each once.
  Iterable<String> get productIds => {for (final line in _lines.values) line.productId};
  bool get isEmpty => _lines.isEmpty;
  int get lineCount => _lines.length;

  /// Number of dishes (quantities added up).
  int get count => _lines.values.fold(0, (sum, line) => sum + line.quantity);

  CartLine? operator [](String key) => _lines[key];

  /// Dishes of [productId], whatever their options.
  int quantityOf(String productId) => _lines.values
      .where((line) => line.productId == productId)
      .fold(0, (sum, line) => sum + line.quantity);

  /// Name of a dish in the cart, as it was added.
  String? nameOf(String productId) =>
      _lines.values.where((line) => line.productId == productId).firstOrNull?.name;

  /// Adds a dish. The same dish with the same options joins its line:
  /// quantities add up (capped) and a new note is appended once with "; ".
  /// A line that is invalid, or new when the cart is full
  /// ([OrderLimits.itemsMax]), leaves the cart unchanged.
  OrderCart add(NewLine line) {
    final optionIds = _normaliseOptions(line.optionIds);
    if (!isUuid(line.productId) || optionIds == null || line.quantity < 1) return this;
    final key = lineKey(line.productId, optionIds);
    final current = _lines[key];
    if (current == null && _lines.length >= OrderLimits.itemsMax) return this;
    return OrderCart._({
      ..._lines,
      key: CartLine(
        productId: line.productId,
        name: current?.name ?? line.name,
        quantity: min((current?.quantity ?? 0) + line.quantity, OrderLimits.quantityMax),
        note: _joinNotes(current?.note ?? '', line.note),
        optionIds: optionIds,
      ),
    });
  }

  /// Reviewed voice lines on top of the cart; lines that no longer fit are skipped.
  OrderCart plus(Iterable<NewLine> lines) => lines.fold(this, (cart, line) => cart.add(line));

  /// New quantity for a line (capped); 0 or less removes it.
  OrderCart withQuantity(String key, int quantity) {
    final current = _lines[key];
    if (current == null) return this;
    if (quantity <= 0) return without([key]);
    return OrderCart._({
      ..._lines,
      key: current._with(quantity: min(quantity, OrderLimits.quantityMax)),
    });
  }

  OrderCart withNote(String key, String note) {
    final current = _lines[key];
    if (current == null) return this;
    return OrderCart._({..._lines, key: current._with(note: clipText(note, OrderLimits.noteMax))});
  }

  /// Other options (and quantity) for a line. It keeps its place, or joins
  /// the line that already has the same dish with those options.
  OrderCart withOptions(String key, Iterable<String> optionIds, int quantity) {
    final current = _lines[key];
    final options = _normaliseOptions(optionIds);
    if (current == null || options == null || quantity < 1) return this;
    final next = lineKey(current.productId, options);
    if (next != key && _lines.containsKey(next)) {
      return without([key]).add(
        NewLine(
          productId: current.productId,
          name: current.name,
          quantity: quantity,
          note: current.note,
          optionIds: options,
        ),
      );
    }
    return OrderCart._({
      for (final MapEntry(key: k, value: line) in _lines.entries)
        if (k == key)
          next: line._with(optionIds: options, quantity: min(quantity, OrderLimits.quantityMax))
        else
          k: line,
    });
  }

  OrderCart without(Iterable<String> keys) {
    final remove = keys.toSet();
    if (!remove.any(_lines.containsKey)) return this;
    return OrderCart._({
      for (final MapEntry(:key, :value) in _lines.entries)
        if (!remove.contains(key)) key: value,
    });
  }

  /// Restores a removed line in place, merging rather than replacing later edits.
  OrderCart restore(CartLine line, int index) {
    final key = lineKey(line.productId, line.optionIds);
    final merged = add(
      NewLine(
        productId: line.productId,
        name: line.name,
        quantity: line.quantity,
        note: line.note,
        optionIds: line.optionIds,
      ),
    );
    if (_lines.containsKey(key) || !merged._lines.containsKey(key)) return merged;
    final entries = _lines.entries.toList();
    entries.insert(index.clamp(0, entries.length), MapEntry(key, merged._lines[key]!));
    return OrderCart._(Map.fromEntries(entries));
  }

  /// Drops every line of these dishes (sold out, or gone from the menu).
  OrderCart withoutProducts(Iterable<String> productIds) {
    final remove = productIds.toSet();
    return without([
      for (final MapEntry(:key, :value) in _lines.entries)
        if (remove.contains(value.productId)) key,
    ]);
  }

  /// `items` of the create-order request: notes cleaned as the API will, and
  /// notes and options left out when empty.
  List<Map<String, Object>> toRequestItems() => [
    for (final line in _lines.values)
      {
        'productId': line.productId,
        'quantity': line.quantity,
        ...?_noteField(line.note),
        if (line.optionIds.isNotEmpty) 'optionIds': line.optionIds,
      },
  ];

  static Map<String, Object>? _noteField(String note) {
    final clean = clipText(sanitizePlainText(note), OrderLimits.noteMax).trim();
    return clean.isEmpty ? null : {'note': clean};
  }

  static String _joinNotes(String current, String note) {
    final extra = note.trim();
    if (extra.isEmpty || current.split('; ').contains(extra)) return current;
    return clipText(current.isEmpty ? extra : '$current; $extra', OrderLimits.noteMax);
  }
}

/// [note] with [tag] removed if it is one of its `; `-separated parts (case
/// insensitive), otherwise appended. Unchanged when the tag does not fit.
String toggleNoteTag(String note, String tag) {
  final clean = tag.trim();
  if (clean.isEmpty) return note;
  final parts = _noteParts(note);
  final wanted = clean.toLowerCase();
  final kept = parts.where((p) => p.toLowerCase() != wanted).toList();
  if (kept.length != parts.length) return kept.join('; ');
  final next = [...parts, clean].join('; ');
  return next.length > OrderLimits.noteMax ? note : next;
}

/// Whether [tag] is one of [note]'s `; `-separated parts (case insensitive).
bool noteHasTag(String note, String tag) {
  final wanted = tag.trim().toLowerCase();
  return wanted.isNotEmpty && _noteParts(note).any((p) => p.toLowerCase() == wanted);
}

List<String> _noteParts(String note) =>
    note.split(';').map((p) => p.trim()).where((p) => p.isNotEmpty).toList();

final Random _random = Random.secure();

/// 32 URL-safe characters (192 random bits): the API's `Idempotency-Key` format.
String newIdempotencyKey() => base64Url.encode(List<int>.generate(24, (_) => _random.nextInt(256)));
