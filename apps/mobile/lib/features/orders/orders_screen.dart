import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import '../kitchen/kitchen_tickets.dart';
import 'order_list.dart';
import 'qr_requests.dart';

/// Server cap on one day's list (`ORDER_LIST_LIMIT` in @fnb/contracts).
const kOrderListLimit = 200;

enum OrderFilter { active, paid, cancelled, all }

bool _matches(OrderFilter filter, String status) => switch (filter) {
  OrderFilter.active => const {'open', 'pending_confirmation', 'awaiting_payment'}.contains(status),
  OrderFilter.paid => status == 'paid',
  OrderFilter.cancelled => status == 'cancelled',
  OrderFilter.all => true,
};

({FnbTone tone, IconData icon}) orderStatusStyle(String status) => switch (status) {
  'open' => (tone: FnbTone.primary, icon: LucideIcons.circleDot),
  'pending_confirmation' => (tone: FnbTone.warning, icon: LucideIcons.hourglass),
  'awaiting_payment' => (tone: FnbTone.info, icon: LucideIcons.wallet),
  'paid' => (tone: FnbTone.success, icon: LucideIcons.circleCheck),
  _ => (tone: FnbTone.neutral, icon: LucideIcons.circleX),
};

class OrdersScreen extends ConsumerStatefulWidget {
  const OrdersScreen({super.key});

  @override
  ConsumerState<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends ConsumerState<OrdersScreen> {
  String? _branch;
  OrderFilter _filter = OrderFilter.all;

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).requireValue;
    if (!config.can(Perm.orderView) || config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.shield, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final orders = ref.watch(todayOrdersProvider(branch));
    final labels = {
      OrderFilter.active: t(T.ordersListFiltersActive),
      OrderFilter.paid: t(T.ordersListFiltersPaid),
      OrderFilter.cancelled: t(T.ordersListFiltersCancelled),
      OrderFilter.all: t(T.ordersListFiltersAll),
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (config.branches.length > 1)
          Padding(
            padding: const EdgeInsets.fromLTRB(FnbSpacing.s3, FnbSpacing.s3, FnbSpacing.s3, 0),
            child: SegmentedButton<String>(
              segments: [
                for (final b in config.branches) ButtonSegment(value: b.id, label: Text(b.name)),
              ],
              selected: {branch},
              onSelectionChanged: (values) => setState(() => _branch = values.first),
            ),
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(FnbSpacing.s3, FnbSpacing.s3, FnbSpacing.s3, 0),
          child: Text(t(T.ordersListHint)),
        ),
        Padding(
          padding: const EdgeInsets.all(FnbSpacing.s3),
          child: Wrap(
            spacing: FnbSpacing.s2,
            runSpacing: FnbSpacing.s2,
            children: [
              for (final filter in OrderFilter.values)
                ChoiceChip(
                  label: Text(labels[filter]!),
                  selected: _filter == filter,
                  onSelected: (_) => setState(() => _filter = filter),
                ),
            ],
          ),
        ),
        Expanded(
          child: orders.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (_, _) => StateMessage(
              icon: LucideIcons.cloudOff,
              title: t(T.commonStatesError),
              action: FilledButton.icon(
                onPressed: () => ref.invalidate(todayOrdersProvider(branch)),
                icon: const Icon(LucideIcons.refreshCw),
                label: Text(t(T.commonActionsRetry)),
              ),
            ),
            data: (data) {
              final shown = data.orders.where((o) => _matches(_filter, o.status)).toList();
              final collected = data.orders
                  .where((o) => o.status == 'paid')
                  .fold<int>(0, (sum, o) => sum + o.paidVnd);
              return RefreshIndicator(
                onRefresh: () => ref.refresh(todayOrdersProvider(branch).future),
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.only(bottom: FnbSpacing.s4),
                  children: [
                    if (data.orders.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s3),
                        child: Text(
                          t(T.ordersListSummary, {
                            'count': data.orders.length,
                            'paid': formatVnd(t.locale, collected),
                          }),
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                      ),
                    if (data.truncated)
                      Padding(
                        padding: const EdgeInsets.all(FnbSpacing.s3),
                        child: Notice(
                          tone: FnbTone.warning,
                          text: t(T.ordersListTruncated, {'limit': kOrderListLimit}),
                        ),
                      ),
                    if (shown.isEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: FnbSpacing.s8),
                        child: StateMessage(
                          icon: LucideIcons.receipt,
                          title: t(
                            data.orders.isEmpty ? T.ordersListEmpty : T.ordersListEmptyFilter,
                          ),
                        ),
                      ),
                    for (final order in shown)
                      _OrderTile(
                        order: order,
                        onTap: () => showModalBottomSheet<void>(
                          context: context,
                          isScrollControlled: true,
                          useSafeArea: true,
                          builder: (_) => _OrderDetail(branchId: branch, order: order),
                        ),
                      ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _OrderTile extends ConsumerWidget {
  const _OrderTile({required this.order, required this.onTap});

  final OrderSummary order;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final style = orderStatusStyle(order.status);
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: FnbSpacing.s3, vertical: FnbSpacing.s1),
      child: ListTile(
        onTap: onTap,
        leading: Icon(style.icon),
        title: Text(
          '${order.tableName ?? t(T.ordersListNoTable)} · ${order.code}',
          overflow: TextOverflow.ellipsis,
        ),
        subtitle: Text(
          [
            DateFormat('HH:mm').format(order.createdAt),
            t.plural('orders.itemCount', order.itemCount),
            formatVnd(t.locale, order.totalVnd),
          ].join(' · '),
        ),
        trailing: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 140),
          child: StatusBadge(
            tone: style.tone,
            icon: style.icon,
            label: t('orders.status.${order.status}'),
          ),
        ),
      ),
    );
  }
}

class _OrderDetail extends ConsumerWidget {
  const _OrderDetail({required this.branchId, required this.order});

  final String branchId;
  final OrderSummary order;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final target = (branchId: branchId, orderId: order.id);
    final detail = ref.watch(qrOrderDetailProvider(target));
    final style = orderStatusStyle(order.status);
    final muted = context.palette.fgMuted;
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * 0.75,
      child: Padding(
        padding: const EdgeInsets.all(FnbSpacing.s4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SheetHeader(
              icon: LucideIcons.receiptText,
              title: '${order.tableName ?? t(T.ordersListNoTable)} · ${order.code}',
              onClose: () => Navigator.of(context).pop(),
            ),
            const SizedBox(height: FnbSpacing.s2),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: StatusBadge(
                tone: style.tone,
                icon: style.icon,
                label: t('orders.status.${order.status}'),
              ),
            ),
            const SizedBox(height: FnbSpacing.s2),
            Expanded(
              child: detail.when(
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (_, _) => StateMessage(
                  icon: LucideIcons.cloudOff,
                  title: t(T.commonStatesError),
                  action: FilledButton.icon(
                    onPressed: () => ref.invalidate(qrOrderDetailProvider(target)),
                    icon: const Icon(LucideIcons.refreshCw),
                    label: Text(t(T.commonActionsRetry)),
                  ),
                ),
                data: (data) => ListView(
                  children: [
                    for (final item in data.items)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          '${item.quantity} × ${item.name}',
                          style: item.status == 'voided'
                              ? TextStyle(color: muted, decoration: TextDecoration.lineThrough)
                              : null,
                        ),
                        subtitle:
                            item.options.isEmpty && item.note == null && item.status != 'voided'
                            ? null
                            : Text(
                                [
                                  if (item.status == 'voided') t(T.ordersListVoided),
                                  if (item.options.isNotEmpty) kitchenOptionsText(item.options),
                                  ?item.note,
                                ].join('\n'),
                              ),
                      ),
                  ],
                ),
              ),
            ),
            const Divider(),
            Text(
              '${t(T.ordersTotal)}: ${formatVnd(t.locale, order.totalVnd)}',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            if (order.paidVnd > 0)
              Text(t(T.ordersListPaid, {'amount': formatVnd(t.locale, order.paidVnd)})),
          ],
        ),
      ),
    );
  }
}
