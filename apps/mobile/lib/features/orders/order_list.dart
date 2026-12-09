import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';

const kOrderStatuses = {'open', 'pending_confirmation', 'awaiting_payment', 'paid', 'cancelled'};

class OrderSummary {
  const OrderSummary({
    required this.id,
    required this.code,
    required this.status,
    required this.tableName,
    required this.itemCount,
    required this.totalVnd,
    required this.paidVnd,
    required this.createdAt,
  });

  factory OrderSummary.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('order');
    final id = json['id'];
    final code = json['code'];
    final status = json['status'];
    final tableName = json['tableName'];
    final itemCount = json['itemCount'];
    final total = json['totalVnd'];
    final paid = json['paidVnd'];
    final createdAt = json['createdAt'] is String
        ? DateTime.tryParse(json['createdAt']! as String)
        : null;
    if (id is! String ||
        !isUuid(id) ||
        code is! String ||
        status is! String ||
        !kOrderStatuses.contains(status) ||
        (tableName != null && tableName is! String) ||
        itemCount is! int ||
        itemCount < 0 ||
        total is! int ||
        total < 0 ||
        paid is! int ||
        paid < 0 ||
        createdAt == null) {
      throw const FormatException('order fields');
    }
    return OrderSummary(
      id: id,
      code: sanitizePlainText(code),
      status: status,
      tableName: tableName is String ? sanitizePlainText(tableName) : null,
      itemCount: itemCount,
      totalVnd: total,
      paidVnd: paid,
      createdAt: createdAt.toLocal(),
    );
  }

  final String id;
  final String code;
  final String status;
  final String? tableName;
  final int itemCount;
  final int totalVnd;
  final int paidVnd;
  final DateTime createdAt;
}

class OrderList {
  const OrderList(this.truncated, this.orders);

  factory OrderList.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('order list');
    final truncated = json['truncated'];
    final orders = json['orders'];
    if (truncated is! bool || orders is! List<Object?>) {
      throw const FormatException('order list fields');
    }
    return OrderList(truncated, List.unmodifiable(orders.map(OrderSummary.fromJson)));
  }

  final bool truncated;
  final List<OrderSummary> orders;
}

/// Today's orders for a branch (branch-local day), refreshed on order events.
final todayOrdersProvider = FutureProvider.autoDispose.family<OrderList, String>((
  ref,
  branchId,
) async {
  if (!isUuid(branchId)) throw ArgumentError.value(branchId, 'branchId');
  final client = ref.watch(realtimeProvider);
  final subscription = client?.events
      .where(
        (event) => const {
          'order.created',
          'order.updated',
          'qr.order_requested',
          'payment.succeeded',
        }.contains(event.name),
      )
      .listen((event) {
        final from = event.data['branchId'];
        if (from == null || from == branchId) ref.invalidateSelf();
      });
  void reconnected() {
    if (client?.status.value == RealtimeStatus.online) ref.invalidateSelf();
  }

  client?.status.addListener(reconnected);
  ref.onDispose(() {
    unawaited(subscription?.cancel());
    client?.status.removeListener(reconnected);
  });
  final json = await ref.watch(apiClientProvider).get('/v1/branches/$branchId/orders');
  return OrderList.fromJson(json);
});
