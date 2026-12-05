import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_client.dart';
import '../../core/preferences/preferences.dart';
import '../../core/speech/speaker.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../generated/i18n.g.dart';
import '../../generated/order_rules.g.dart';

/// An option picked on a kitchen line ("Size L", "Ít đá"). [groupName] is
/// null on lines ordered before option groups existed.
typedef KitchenOption = ({String name, String? groupName});

/// One line of a kitchen ticket (`KitchenItemView`).
class KitchenItem {
  const KitchenItem({
    required this.id,
    required this.name,
    required this.quantity,
    required this.status,
    this.note,
    this.options = const [],
  });

  /// Defensive parsing: unexpected shapes throw [FormatException]. `options`
  /// may be missing (an API from before them).
  factory KitchenItem.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('kitchen item');
    final id = json['id'];
    final name = json['name'];
    final quantity = json['quantity'];
    final note = json['note'];
    final status = json['kitchenStatus'];
    final options = json['options'] ?? const <Object?>[];
    if (id is! String ||
        !isUuid(id) ||
        name is! String ||
        quantity is! int ||
        quantity < 1 ||
        status is! String ||
        !kKitchenTransitions.containsKey(status) ||
        (note != null && note is! String) ||
        options is! List<Object?> ||
        options.length > OrderLimits.optionsPerLine) {
      throw const FormatException('kitchen item fields');
    }
    final cleanNote = note is String ? sanitizePlainText(note) : '';
    return KitchenItem(
      id: id,
      name: sanitizePlainText(name),
      quantity: quantity,
      status: status,
      note: cleanNote.isEmpty ? null : cleanNote,
      options: List.unmodifiable(options.map(_option)),
    );
  }

  final String id;
  final String name;
  final int quantity;
  final String status;
  final String? note;

  /// Picked options, in menu order.
  final List<KitchenOption> options;

  /// Still to cook; ready lines only wait to be served.
  bool get toCook => status == 'pending' || status == 'preparing';

  /// The one move offered next: pending → preparing → ready → served.
  String? get nextStatus =>
      const {'pending': 'preparing', 'preparing': 'ready', 'ready': 'served'}[status];
}

KitchenOption _option(Object? json) {
  if (json is! Map<String, Object?>) throw const FormatException('kitchen option');
  final name = json['name'];
  final groupName = json['groupName'];
  if (name is! String || (groupName != null && groupName is! String)) {
    throw const FormatException('kitchen option fields');
  }
  final group = groupName is String ? sanitizePlainText(groupName) : '';
  return (name: sanitizePlainText(name), groupName: group.isEmpty ? null : group);
}

/// Options of a line with those of one group together (they come in menu
/// order): "Topping: Trân châu, Thạch" rather than the group twice.
List<({String? group, List<String> names})> groupKitchenOptions(List<KitchenOption> options) {
  final groups = <({String? group, List<String> names})>[];
  for (final (:name, :groupName) in options) {
    final last = groups.lastOrNull;
    if (last != null && groupName != null && last.group == groupName) {
      last.names.add(name);
    } else {
      groups.add((group: groupName, names: [name]));
    }
  }
  return groups;
}

/// "Size: L · Topping: Trân châu, Thạch", for the ticket.
String kitchenOptionsText(List<KitchenOption> options) => [
  for (final (:group, :names) in groupKitchenOptions(options))
    group == null ? names.join(', ') : '$group: ${names.join(', ')}',
].join(' · ');

/// One round (an order) with the lines the kitchen still has to finish
/// (`KitchenTicketView`, also the `kitchen.ticket` realtime payload).
class KitchenTicket {
  const KitchenTicket({
    required this.orderId,
    required this.code,
    required this.tableId,
    required this.tableName,
    required this.fromGuest,
    required this.createdAt,
    required this.items,
  });

  factory KitchenTicket.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('kitchen ticket');
    final orderId = json['orderId'];
    final code = json['code'];
    final tableId = json['tableId'];
    final tableName = json['tableName'];
    final source = json['source'];
    final createdAt = json['createdAt'];
    final items = json['items'];
    if (orderId is! String ||
        !isUuid(orderId) ||
        code is! String ||
        source is! String ||
        createdAt is! String ||
        items is! List<Object?> ||
        (tableId != null && (tableId is! String || !isUuid(tableId))) ||
        (tableName != null && tableName is! String)) {
      throw const FormatException('kitchen ticket fields');
    }
    return KitchenTicket(
      orderId: orderId,
      code: sanitizePlainText(code),
      tableId: tableId is String ? tableId : null,
      tableName: tableName is String ? sanitizePlainText(tableName) : null,
      fromGuest: source == 'qr',
      createdAt: DateTime.parse(createdAt),
      items: List.unmodifiable(items.map(KitchenItem.fromJson)),
    );
  }

  final String orderId;
  final String code;

  /// Null for takeaway orders.
  final String? tableId;
  final String? tableName;

  /// Ordered by a guest from the table's QR code.
  final bool fromGuest;
  final DateTime createdAt;
  final List<KitchenItem> items;

  /// Tile and page title: the table, or "Mang về {code}".
  String label(Translator t) =>
      tableId == null ? t(T.kitchenTakeaway, {'code': code}) : tableName ?? code;

  /// How a reading starts: "Bàn B1" / "Đơn mang về {code}".
  String speechLabel(Translator t) => tableId == null
      ? t(T.kitchenSpeechTakeaway, {'code': code})
      : t(T.kitchenSpeechTable, {'table': tableName ?? code});

  KitchenTicket _withItems(List<KitchenItem> items) => KitchenTicket(
    orderId: orderId,
    code: code,
    tableId: tableId,
    tableName: tableName,
    fromGuest: fromGuest,
    createdAt: createdAt,
    items: items,
  );
}

const Map<String, int> _progress = {
  'pending': 0,
  'preparing': 1,
  'ready': 2,
  'served': 3,
  'voided': 4,
};

/// One board tile: a table's open rounds, or a single takeaway order.
class KitchenGroup {
  const KitchenGroup(this.key, this.tickets);

  /// The table id, or `order:<id>` for an order without a table.
  final String key;

  /// Oldest round first; none is empty.
  final List<KitchenTicket> tickets;

  String label(Translator t) => tickets.first.label(t);

  String speechLabel(Translator t) => tickets.first.speechLabel(t);

  /// An order without a table; its [code] tells it apart.
  bool get takeaway => tickets.first.tableId == null;

  String get code => tickets.first.code;

  /// When the table started waiting.
  DateTime get since => tickets.first.createdAt;

  bool get fromGuest => tickets.any((ticket) => ticket.fromGuest);

  Iterable<KitchenItem> get items => tickets.expand((ticket) => ticket.items);

  int get quantity => items.fold(0, (sum, item) => sum + item.quantity);

  /// The least advanced line: what the table is still waiting for.
  String get status => items
      .map((item) => item.status)
      .reduce((a, b) => (_progress[a] ?? 0) <= (_progress[b] ?? 0) ? a : b);
}

/// Tickets as board tiles, longest waiting first (the API sends tickets oldest
/// first), leaving out [hidden] lines.
List<KitchenGroup> groupTickets(List<KitchenTicket> tickets, {Set<String> hidden = const {}}) {
  final groups = <String, List<KitchenTicket>>{};
  for (final ticket in tickets) {
    final items = [
      for (final item in ticket.items)
        if (!hidden.contains(item.id)) item,
    ];
    if (items.isEmpty) continue;
    (groups[ticket.tableId ?? 'order:${ticket.orderId}'] ??= []).add(ticket._withItems(items));
  }
  return [for (final MapEntry(:key, :value) in groups.entries) KitchenGroup(key, value)];
}

/// Open tickets of a branch (`GET /v1/branches/:id/kitchen/tickets`).
final kitchenTicketsProvider = FutureProvider.autoDispose.family<List<KitchenTicket>, String>((
  ref,
  branchId,
) async {
  if (!isUuid(branchId)) throw ArgumentError.value(branchId, 'branchId');
  final json = await ref.watch(apiClientProvider).get('/v1/branches/$branchId/kitchen/tickets');
  if (json is! List<Object?>) throw const FormatException('kitchen tickets');
  return List.unmodifiable(json.map(KitchenTicket.fromJson));
});

/// Moves lines to [status]. The API refuses what [kKitchenTransitions] does
/// not allow (409 `kitchen_move_not_allowed`); the same status is a no-op.
Future<void> moveKitchenItems(
  ApiClient api,
  String branchId,
  Iterable<String> itemIds,
  String status,
) async {
  final ids = itemIds.toSet().toList();
  if (!isUuid(branchId) || !ids.every(isUuid) || !kKitchenSettableStatuses.contains(status)) {
    throw ArgumentError('Invalid kitchen move to $status');
  }
  for (var start = 0; start < ids.length; start += KitchenLimits.itemsPerUpdate) {
    final end = min(start + KitchenLimits.itemsPerUpdate, ids.length);
    await api.patch(
      '/v1/branches/$branchId/kitchen/items',
      body: {'itemIds': ids.sublist(start, end), 'status': status},
    );
  }
}

/// Puts lines moved to [movedTo] back to their statuses in [before], one step
/// back at a time as the API allows: ready → preparing → pending.
Future<void> undoKitchenMove(
  ApiClient api,
  String branchId,
  List<KitchenItem> before,
  String movedTo,
) async {
  if (movedTo == 'ready') {
    await moveKitchenItems(api, branchId, [for (final item in before) item.id], 'preparing');
  }
  final pending = [
    for (final item in before)
      if (item.status == 'pending') item.id,
  ];
  if (pending.isNotEmpty) await moveKitchenItems(api, branchId, pending, 'pending');
}

// Android reads at most 4000 characters at once.
const int _speechMaxChars = 3900;
final RegExp _markup = RegExp('[<>]');
final RegExp _spaces = RegExp(r'\s+');

// Some Android engines parse SSML: names and notes must not become markup.
String _speakable(String text) => text.replaceAll(_markup, ' ').replaceAll(_spaces, ' ').trim();

/// What the kitchen hears: "Bàn B1. 2 Phở bò, ghi chú: ít hành. 1 Trà sữa,
/// Size L, Topping Trân châu, Thạch". Options are read with their group (the
/// name alone often means nothing: "L", "Ít").
String kitchenSpeech(Translator t, String label, Iterable<KitchenItem> items) {
  final parts = [_speakable(label)];
  for (final item in items) {
    final note = _speakable(item.note ?? '');
    parts.add(
      [
        t(T.kitchenSpeechItem, {'quantity': item.quantity, 'name': _speakable(item.name)}),
        for (final (:group, :names) in groupKitchenOptions(item.options))
          group == null
              ? _speakable(names.join(', '))
              : t(T.kitchenSpeechOption, {
                  'group': _speakable(group),
                  'option': _speakable(names.join(', ')),
                }),
        if (note.isNotEmpty) t(T.kitchenSpeechNote, {'note': note}),
      ].join(', '),
    );
  }
  return clipText(_speakable(parts.join('. ')), _speechMaxChars);
}

/// "Read new tickets aloud", remembered on this device only.
final kitchenAutoReadProvider = NotifierProvider<KitchenAutoRead, bool>(KitchenAutoRead.new);

class KitchenAutoRead extends Notifier<bool> {
  @override
  bool build() => ref.watch(sharedPreferencesProvider).getBool(PrefKeys.kitchenAutoRead) ?? false;

  Future<void> set({required bool on}) async {
    state = on;
    await ref.read(sharedPreferencesProvider).setBool(PrefKeys.kitchenAutoRead, on);
  }
}

/// Lines marked served whose undo is still offered: hidden on every kitchen
/// view but not sent yet. A line stays hidden once sent (the API stops
/// listing it) and is forgotten after a while.
final kitchenServingProvider = NotifierProvider<KitchenServing, Map<String, DateTime>>(
  KitchenServing.new,
);

class KitchenServing extends Notifier<Map<String, DateTime>> {
  static const Duration _forgetAfter = Duration(minutes: 10);

  @override
  Map<String, DateTime> build() => const {};

  void hide(String itemId) {
    final now = DateTime.now();
    state = {
      for (final MapEntry(:key, :value) in state.entries)
        if (now.difference(value) < _forgetAfter) key: value,
      itemId: now,
    };
  }

  /// Undone, or the update failed.
  void show(String itemId) {
    if (state.containsKey(itemId)) state = {...state}..remove(itemId);
  }
}

typedef _Reading = ({String text, String locale, Completer<bool> spoken});

/// Reads tickets aloud one after another: a new ticket waits for the one
/// being read instead of cutting it off.
class KitchenReader {
  KitchenReader(this._speaker) {
    _speaker.speaking.addListener(_next);
  }

  /// Readings kept waiting at most; the oldest is dropped beyond that.
  static const int queueMax = 5;

  final Speaker _speaker;
  final List<_Reading> _queue = [];
  // Readings handed to the speaker that have not started yet.
  int _starting = 0;
  bool _disposed = false;

  ValueListenable<bool> get speaking => _speaker.speaking;

  /// Reads [text] now, cutting off whatever is being read; waiting readings
  /// follow. False when the device has no voice for [locale].
  Future<bool> readNow(String text, {required String locale}) => _start(text, locale);

  /// Reads [text] after the readings before it. False when the device has no
  /// voice for [locale]; true once read or dropped.
  Future<bool> enqueue(String text, {required String locale}) {
    final spoken = Completer<bool>();
    if (_queue.length >= queueMax) _queue.removeAt(0).spoken.complete(true);
    _queue.add((text: text, locale: locale, spoken: spoken));
    _next();
    return spoken.future;
  }

  /// Stops reading and drops the waiting readings.
  Future<void> stop() {
    _drop();
    return _speaker.stop();
  }

  void dispose() {
    _disposed = true;
    _speaker.speaking.removeListener(_next);
    _drop();
    unawaited(_speaker.stop());
  }

  void _drop() {
    for (final reading in _queue) {
      reading.spoken.complete(true);
    }
    _queue.clear();
  }

  Future<bool> _start(String text, String locale) async {
    _starting++;
    var spoken = false;
    try {
      spoken = await _speaker.speak(text, locale: locale);
    } on Exception {
      // The engine failed: nothing can be read, as without a voice.
    } finally {
      _starting--;
    }
    // Waiting readings are in the same language and would fail the same way.
    if (!spoken) _drop();
    _next();
    return spoken;
  }

  void _next() {
    if (_disposed || _starting > 0 || _speaker.speaking.value || _queue.isEmpty) return;
    final reading = _queue.removeAt(0);
    unawaited(_start(reading.text, reading.locale).then(reading.spoken.complete));
  }
}

/// Lives while a kitchen view is open; closing the kitchen stops reading.
final kitchenReaderProvider = Provider.autoDispose<KitchenReader>((ref) {
  final reader = KitchenReader(ref.watch(speakerProvider));
  ref.onDispose(reader.dispose);
  return reader;
});
