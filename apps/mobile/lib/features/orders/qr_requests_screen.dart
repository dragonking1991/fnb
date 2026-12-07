import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/network/api_problem.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import '../kitchen/kitchen_tickets.dart';
import 'order_cart.dart';
import 'qr_requests.dart';

class QrRequestsScreen extends ConsumerStatefulWidget {
  const QrRequestsScreen({super.key});

  @override
  ConsumerState<QrRequestsScreen> createState() => _QrRequestsScreenState();
}

class _QrRequestsScreenState extends ConsumerState<QrRequestsScreen> {
  String? _branch;

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).requireValue;
    if (!config.can(Perm.qrOrderingConfirm) ||
        !config.can(Perm.orderView) ||
        config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.shield, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final requests = ref.watch(pendingQrOrdersProvider(branch));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (config.branches.length > 1)
          Padding(
            padding: const EdgeInsets.all(FnbSpacing.s3),
            child: SegmentedButton<String>(
              segments: [
                for (final b in config.branches) ButtonSegment(value: b.id, label: Text(b.name)),
              ],
              selected: {branch},
              onSelectionChanged: (values) => setState(() => _branch = values.first),
            ),
          ),
        Padding(
          padding: const EdgeInsets.all(FnbSpacing.s3),
          child: Text(t(T.ordersQrRequestsHint)),
        ),
        Expanded(
          child: requests.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (_, _) => StateMessage(
              icon: LucideIcons.cloudOff,
              title: t(T.commonStatesError),
              action: FilledButton.icon(
                onPressed: () => ref.invalidate(pendingQrOrdersProvider(branch)),
                icon: const Icon(LucideIcons.refreshCw),
                label: Text(t(T.commonActionsRetry)),
              ),
            ),
            data: (list) => list.isEmpty
                ? StateMessage(icon: LucideIcons.circleCheck, title: t(T.ordersQrRequestsEmpty))
                : RefreshIndicator(
                    onRefresh: () => ref.refresh(pendingQrOrdersProvider(branch).future),
                    child: ListView.builder(
                      physics: const AlwaysScrollableScrollPhysics(),
                      itemCount: list.length,
                      itemBuilder: (context, index) {
                        final order = list[index];
                        return Card(
                          margin: const EdgeInsets.symmetric(
                            horizontal: FnbSpacing.s3,
                            vertical: FnbSpacing.s2,
                          ),
                          child: ListTile(
                            leading: const Icon(LucideIcons.bell),
                            title: Text(order.tableName ?? order.code),
                            subtitle: Text(
                              '${order.code} · ${formatVnd(t.locale, order.totalVnd)}',
                            ),
                            trailing: const Icon(LucideIcons.chevronRight),
                            onTap: () => showModalBottomSheet<void>(
                              context: context,
                              isScrollControlled: true,
                              useSafeArea: true,
                              builder: (_) => _QrReview(
                                target: (branchId: branch, orderId: order.id),
                                title: order.tableName ?? order.code,
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
          ),
        ),
      ],
    );
  }
}

class _QrReview extends ConsumerStatefulWidget {
  const _QrReview({required this.target, required this.title});

  final QrOrderTarget target;
  final String title;

  @override
  ConsumerState<_QrReview> createState() => _QrReviewState();
}

class _QrReviewState extends ConsumerState<_QrReview> {
  final _key = newIdempotencyKey();
  bool _busy = false;
  String? _error;

  Future<void> _confirm(QrOrderDetail order) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final t = ref.read(translatorProvider);
    final target = widget.target;
    try {
      await ref
          .read(apiClientProvider)
          .post(
            '/v1/branches/${target.branchId}/orders/${target.orderId}/confirm',
            body: {'version': order.version},
            idempotencyKey: _key,
          );
      if (!mounted) return;
      ref.invalidate(pendingQrOrdersProvider(target.branchId));
      Navigator.of(context).pop();
    } on ApiProblem catch (problem) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = problem.status == 409 ? t(T.ordersQrChanged) : t(T.ordersQrConfirmFailed);
      });
      if (problem.status == 409) {
        ref.invalidate(qrOrderDetailProvider(target));
        ref.invalidate(pendingQrOrdersProvider(target.branchId));
      }
    } on NetworkFailure {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = t(T.ordersQrConfirmFailed);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final detail = ref.watch(qrOrderDetailProvider(widget.target));
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * 0.8,
      child: Padding(
        padding: const EdgeInsets.all(FnbSpacing.s4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(widget.title, style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: FnbSpacing.s3),
            if (_error case final error?) ...[
              Notice(tone: FnbTone.danger, text: error, alert: true),
              const SizedBox(height: FnbSpacing.s3),
            ],
            Expanded(
              child: detail.when(
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (_, _) => StateMessage(
                  icon: LucideIcons.cloudOff,
                  title: t(T.commonStatesError),
                  action: FilledButton.icon(
                    onPressed: () => ref.invalidate(qrOrderDetailProvider(widget.target)),
                    icon: const Icon(LucideIcons.refreshCw),
                    label: Text(t(T.commonActionsRetry)),
                  ),
                ),
                data: (order) => Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(
                      child: ListView(
                        children: [
                          for (final item in order.items)
                            ListTile(
                              title: Text('${item.quantity} × ${item.name}'),
                              subtitle: Text(
                                [
                                  if (item.options.isNotEmpty) kitchenOptionsText(item.options),
                                  if (item.note != null) item.note!,
                                ].join('\n'),
                              ),
                            ),
                        ],
                      ),
                    ),
                    Text('${t(T.ordersTotal)}: ${formatVnd(t.locale, order.totalVnd)}'),
                    const SizedBox(height: FnbSpacing.s3),
                    if (order.status != 'pending_confirmation')
                      Notice(tone: FnbTone.warning, text: t(T.ordersQrChanged))
                    else
                      FilledButton.icon(
                        onPressed: _busy ? null : () => _confirm(order),
                        icon: _busy
                            ? const SizedBox.square(
                                dimension: 18,
                                child: CircularProgressIndicator(),
                              )
                            : const Icon(LucideIcons.circleCheck),
                        label: Text(t(T.ordersQrConfirm)),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
