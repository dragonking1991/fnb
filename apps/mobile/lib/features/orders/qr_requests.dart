import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../kitchen/kitchen_tickets.dart';

class PendingQrOrder {
  const PendingQrOrder({
    required this.id,
    required this.code,
    required this.tableName,
    required this.totalVnd,
    required this.version,
  });

  factory PendingQrOrder.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('qr order');
    final id = json['id'];
    final code = json['code'];
    final tableName = json['tableName'];
    final total = json['totalVnd'];
    final version = json['version'];
    if (id is! String ||
        !isUuid(id) ||
        code is! String ||
        (tableName != null && tableName is! String) ||
        total is! int ||
        total < 0 ||
        version is! int ||
        version < 1) {
      throw const FormatException('qr order fields');
    }
    return PendingQrOrder(
      id: id,
      code: sanitizePlainText(code),
      tableName: tableName is String ? sanitizePlainText(tableName) : null,
      totalVnd: total,
      version: version,
    );
  }

  final String id;
  final String code;
  final String? tableName;
  final int totalVnd;
  final int version;
}

class QrOrderDetail {
  const QrOrderDetail(this.version, this.totalVnd, this.status, this.items);

  factory QrOrderDetail.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('qr detail');
    final version = json['version'];
    final total = json['totalVnd'];
    final status = json['status'];
    final items = json['items'];
    if (version is! int ||
        version < 1 ||
        total is! int ||
        total < 0 ||
        status is! String ||
        items is! List<Object?>) {
      throw const FormatException('qr detail fields');
    }
    return QrOrderDetail(
      version,
      total,
      status,
      List.unmodifiable(items.map(KitchenItem.fromJson)),
    );
  }

  final int version;
  final int totalVnd;
  final String status;
  final List<KitchenItem> items;
}

final pendingQrOrdersProvider = FutureProvider.autoDispose.family<List<PendingQrOrder>, String>((
  ref,
  branchId,
) async {
  if (!isUuid(branchId)) throw ArgumentError.value(branchId, 'branchId');
  final client = ref.watch(realtimeProvider);
  final subscription = client?.events
      .where((event) => const {'qr.order_requested', 'order.updated'}.contains(event.name))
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
  final json = await ref.watch(apiClientProvider).get('/v1/branches/$branchId/orders/pending-qr');
  if (json is! List<Object?>) throw const FormatException('qr orders');
  return json.map(PendingQrOrder.fromJson).toList();
});

typedef QrOrderTarget = ({String branchId, String orderId});

final qrOrderDetailProvider = FutureProvider.autoDispose.family<QrOrderDetail, QrOrderTarget>((
  ref,
  target,
) async {
  if (!isUuid(target.branchId) || !isUuid(target.orderId)) {
    throw ArgumentError.value(target, 'target');
  }
  final json = await ref
      .watch(apiClientProvider)
      .get('/v1/branches/${target.branchId}/orders/${target.orderId}');
  return QrOrderDetail.fromJson(json);
});
