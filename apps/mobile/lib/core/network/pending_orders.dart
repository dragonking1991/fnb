import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Only failed, idempotent kitchen sends enter this session-memory queue.
/// Retrying is always explicit; payments must never enter it.
class PendingOrder {
  const PendingOrder({
    required this.tableId,
    required this.branchId,
    required this.release,
    required this.discard,
  });

  final String tableId;
  final String branchId;
  final void Function() release;
  final void Function() discard;
}

class PendingOrders extends Notifier<List<PendingOrder>> {
  @override
  List<PendingOrder> build() => const [];

  bool contains(String branchId, String tableId) =>
      state.any((entry) => entry.branchId == branchId && entry.tableId == tableId);

  void add(PendingOrder order) {
    if (state.any((entry) => entry.branchId == order.branchId && entry.tableId == order.tableId)) {
      return;
    }
    state = [...state, order];
  }

  void remove(String branchId, String tableId) {
    final removed = state
        .where((entry) => entry.branchId == branchId && entry.tableId == tableId)
        .toList();
    state = state.where((entry) => entry.branchId != branchId || entry.tableId != tableId).toList();
    for (final entry in removed) {
      entry.release();
    }
  }

  void clear() {
    final previous = state;
    state = const [];
    for (final entry in previous) {
      entry.discard();
    }
  }
}

final pendingOrdersProvider = NotifierProvider<PendingOrders, List<PendingOrder>>(
  PendingOrders.new,
);
