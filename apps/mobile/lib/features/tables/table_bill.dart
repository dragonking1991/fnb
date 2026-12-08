import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../generated/order_rules.g.dart';
import '../kitchen/kitchen_tickets.dart';

const _orderStatuses = {'open', 'pending_confirmation', 'awaiting_payment', 'paid', 'cancelled'};
const _tableStatuses = {'available', 'occupied', 'awaiting_payment', 'reserved'};

int _money(Object? value) {
  if (value is! int || value < 0) throw const FormatException('money');
  return value;
}

String _id(Object? value) {
  if (value is! String || !isUuid(value)) throw const FormatException('id');
  return value;
}

/// One line of a round as the cashier sees it (`OrderView.items`).
class BillLine {
  const BillLine({
    required this.id,
    required this.name,
    required this.quantity,
    required this.unitPriceVnd,
    required this.optionsVnd,
    required this.kitchenStatus,
    this.options = const [],
    this.note,
    this.voidReason,
    this.productId,
    this.optionIds = const [],
  });

  factory BillLine.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('bill line');
    final name = json['name'];
    final quantity = json['quantity'];
    final status = json['kitchenStatus'];
    final note = json['note'];
    final reason = json['voidReason'];
    final options = json['options'] ?? const <Object?>[];
    if (name is! String ||
        quantity is! int ||
        quantity < 1 ||
        status is! String ||
        !kKitchenTransitions.containsKey(status) ||
        (note != null && note is! String) ||
        (reason != null && reason is! String) ||
        options is! List<Object?> ||
        options.length > OrderLimits.optionsPerLine) {
      throw const FormatException('bill line fields');
    }
    var optionsVnd = 0;
    final picked = <KitchenOption>[];
    final optionIds = <String>[];
    for (final option in options) {
      if (option is! Map<String, Object?>) throw const FormatException('bill option');
      if (option['optionId'] case final String id when isUuid(id)) optionIds.add(id);
      final optionName = option['name'];
      final group = option['groupName'];
      if (optionName is! String || (group != null && group is! String)) {
        throw const FormatException('bill option fields');
      }
      optionsVnd += _money(option['priceVnd']);
      final cleanGroup = group is String ? sanitizePlainText(group) : '';
      picked.add((
        name: sanitizePlainText(optionName),
        groupName: cleanGroup.isEmpty ? null : cleanGroup,
      ));
    }
    final cleanNote = note is String ? sanitizePlainText(note) : '';
    final cleanReason = reason is String ? sanitizePlainText(reason) : '';
    return BillLine(
      id: _id(json['id']),
      name: sanitizePlainText(name),
      quantity: quantity,
      unitPriceVnd: _money(json['unitPriceVnd']),
      optionsVnd: optionsVnd,
      kitchenStatus: status,
      options: List.unmodifiable(picked),
      note: cleanNote.isEmpty ? null : cleanNote,
      voidReason: cleanReason.isEmpty ? null : cleanReason,
      productId: switch (json['productId']) {
        final String id when isUuid(id) => id,
        _ => null,
      },
      optionIds: optionIds.length == options.length ? List.unmodifiable(optionIds) : const [],
    );
  }

  final String id;
  final String name;
  final int quantity;
  final int unitPriceVnd;

  /// Sum of the picked options' prices, added to each unit.
  final int optionsVnd;
  final String kitchenStatus;
  final List<KitchenOption> options;
  final String? note;
  final String? voidReason;

  /// To order the same dish again; null when the API did not say.
  final String? productId;

  /// Ids of [options]; empty when any is unknown.
  final List<String> optionIds;

  bool get voided => kitchenStatus == 'voided';
  int get totalVnd => quantity * (unitPriceVnd + optionsVnd);
}

/// One round (order) of the table's bill.
class BillRound {
  const BillRound({
    required this.id,
    required this.code,
    required this.status,
    required this.version,
    required this.subtotalVnd,
    required this.discountVnd,
    required this.totalVnd,
    required this.paidVnd,
    required this.lines,
  });

  factory BillRound.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('bill round');
    final code = json['code'];
    final status = json['status'];
    final version = json['version'];
    final items = json['items'];
    if (code is! String ||
        status is! String ||
        !_orderStatuses.contains(status) ||
        version is! int ||
        version < 1 ||
        items is! List<Object?>) {
      throw const FormatException('bill round fields');
    }
    return BillRound(
      id: _id(json['id']),
      code: sanitizePlainText(code),
      status: status,
      version: version,
      subtotalVnd: _money(json['subtotalVnd']),
      discountVnd: _money(json['discountVnd']),
      totalVnd: _money(json['totalVnd']),
      paidVnd: _money(json['paidVnd']),
      lines: List.unmodifiable(items.map(BillLine.fromJson)),
    );
  }

  final String id;
  final String code;
  final String status;
  final int version;
  final int subtotalVnd;
  final int discountVnd;
  final int totalVnd;
  final int paidVnd;
  final List<BillLine> lines;

  /// QR rounds still awaiting confirmation are shown but not billed.
  bool get payable => status == 'open' || status == 'awaiting_payment';
  List<BillLine> get liveLines => [
    for (final line in lines)
      if (!line.voided) line,
  ];

  /// A split moves whole lines; paid or discounted rounds stay as they are.
  bool get canSplit => payable && paidVnd == 0 && discountVnd == 0 && liveLines.length > 1;
}

/// Unpaid rounds of one table, oldest first (`TableBillView`).
class TableBill {
  const TableBill({
    required this.tableId,
    required this.tableName,
    required this.tableStatus,
    required this.rounds,
    required this.subtotalVnd,
    required this.discountVnd,
    required this.totalVnd,
    required this.paidVnd,
    required this.dueVnd,
  });

  factory TableBill.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('bill');
    final table = json['table'];
    final orders = json['orders'];
    if (table is! Map<String, Object?> || orders is! List<Object?>) {
      throw const FormatException('bill fields');
    }
    final name = table['name'];
    final status = table['status'];
    if (name is! String || status is! String || !_tableStatuses.contains(status)) {
      throw const FormatException('bill table');
    }
    return TableBill(
      tableId: _id(table['id']),
      tableName: sanitizePlainText(name),
      tableStatus: status,
      rounds: List.unmodifiable(orders.map(BillRound.fromJson)),
      subtotalVnd: _money(json['subtotalVnd']),
      discountVnd: _money(json['discountVnd']),
      totalVnd: _money(json['totalVnd']),
      paidVnd: _money(json['paidVnd']),
      dueVnd: _money(json['dueVnd']),
    );
  }

  final String tableId;
  final String tableName;
  final String tableStatus;
  final List<BillRound> rounds;
  final int subtotalVnd;
  final int discountVnd;
  final int totalVnd;
  final int paidVnd;
  final int dueVnd;

  List<BillRound> get payableRounds => [
    for (final round in rounds)
      if (round.payable) round,
  ];

  bool get hasPendingQr => rounds.any((round) => round.status == 'pending_confirmation');

  /// The rounds and versions on screen: the server refuses the request
  /// (`bill_changed`) if any of them changed since.
  List<Map<String, Object>> get snapshot => [
    for (final round in payableRounds) {'orderId': round.id, 'version': round.version},
  ];
}

typedef BillTarget = ({String branchId, String tableId});

const _refreshOn = {
  'order.created',
  'order.updated',
  'payment.succeeded',
  'qr.order_requested',
  'kitchen.item_updated',
  'floor.changed',
};

/// Live bill: reloaded on order, payment and kitchen events of its branch.
final tableBillProvider = FutureProvider.autoDispose.family<TableBill, BillTarget>((
  ref,
  target,
) async {
  if (!isUuid(target.branchId) || !isUuid(target.tableId)) {
    throw ArgumentError.value(target, 'target');
  }
  final client = ref.watch(realtimeProvider);
  final subscription = client?.events.where((event) => _refreshOn.contains(event.name)).listen((
    event,
  ) {
    final from = event.data['branchId'];
    if (from is! String || from == target.branchId) ref.invalidateSelf();
  });
  void reconnected() {
    if (client?.status.value == RealtimeStatus.online) ref.invalidateSelf();
  }

  client?.status.addListener(reconnected);
  ref.onDispose(() {
    unawaited(subscription?.cancel());
    client?.status.removeListener(reconnected);
  });
  final json = await ref
      .watch(apiClientProvider)
      .get('/v1/branches/${target.branchId}/tables/${target.tableId}/bill');
  return TableBill.fromJson(json);
});
