import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/feedback/success_feedback.dart';
import '../../core/format/money.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/ids.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import '../kitchen/kitchen_tickets.dart';
import '../orders/order_cart.dart';
import 'guest_total_screen.dart';
import 'momo_sheet.dart';
import 'table_bill.dart';
import 'tables_screen.dart';
import 'vietqr_sheet.dart';

const _roundBadges = <String, (FnbTone, IconData)>{
  'open': (FnbTone.info, LucideIcons.utensilsCrossed),
  'awaiting_payment': (FnbTone.warning, LucideIcons.wallet),
  'pending_confirmation': (FnbTone.warning, LucideIcons.qrCode),
};

const _reasonMax = 200;
const _vndMax = 1000000000;

final _digits = [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)];

Future<R?> _openSheet<R>(BuildContext context, Widget sheet) => showModalBottomSheet<R>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  showDragHandle: true,
  builder: (_) => sheet,
);

void _toast(BuildContext context, IconData icon, String text) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Row(
        children: [
          Icon(icon, size: 18),
          const SizedBox(width: FnbSpacing.s2),
          Expanded(child: Text(text)),
        ],
      ),
    ),
  );
}

/// A table's open bill at the counter: every unpaid round with its lines,
/// and the actions on it (order more, void, discount, split, move, pay).
/// The API authorises each action again; buttons only hide what would fail.
class TableBillScreen extends ConsumerWidget {
  const TableBillScreen({required this.branchId, required this.tableId, super.key});

  final String branchId;
  final String tableId;

  BillTarget get _target => (branchId: branchId, tableId: tableId);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null) {
      return Scaffold(
        appBar: AppBar(),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    if (!config.can(Perm.orderView) ||
        !isUuid(tableId) ||
        !config.branches.any((branch) => branch.id == branchId)) {
      return Scaffold(
        appBar: AppBar(),
        body: StateMessage(icon: LucideIcons.shield, title: t(T.posNoAccess)),
      );
    }
    final bill = ref.watch(tableBillProvider(_target));
    final loaded = bill.value;
    return Scaffold(
      appBar: AppBar(
        title: Text(t(T.billTitle, {'table': loaded?.tableName ?? ''})),
        actions: [
          if (loaded != null)
            IconButton(
              tooltip: t('pos.guestTotal.title'),
              icon: const Icon(LucideIcons.maximize),
              onPressed: () => Navigator.of(context)
                  .push(MaterialPageRoute<void>(builder: (_) => GuestTotalScreen(target: _target))),
            ),
          if (loaded != null &&
              loaded.payableRounds.isNotEmpty &&
              config.modules.contains('printing') &&
              config.can(Perm.paymentCollect))
            _PrintBillButton(target: _target, bill: loaded),
          if (loaded != null) _MoveMenu(target: _target, bill: loaded, config: config),
        ],
      ),
      body: bill.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => error is ApiProblem && error.status == 404
            ? StateMessage(icon: LucideIcons.mapPinOff, title: t(T.ordersTableGone))
            : StateMessage(
                icon: LucideIcons.cloudOff,
                title: t(T.commonStatesError),
                action: FilledButton.icon(
                  onPressed: () => ref.invalidate(tableBillProvider(_target)),
                  icon: const Icon(LucideIcons.refreshCw),
                  label: Text(t(T.commonActionsRetry)),
                ),
              ),
        data: (data) => _BillBody(target: _target, bill: data, config: config),
      ),
      bottomNavigationBar: loaded == null
          ? null
          : _BillFooter(target: _target, bill: loaded, config: config),
    );
  }
}

/// Asks the shop's print hub for a provisional bill of the rounds on screen;
/// the API refuses with `bill_changed` when the bill moved on meanwhile.
class _PrintBillButton extends ConsumerStatefulWidget {
  const _PrintBillButton({required this.target, required this.bill});

  final BillTarget target;
  final TableBill bill;

  @override
  ConsumerState<_PrintBillButton> createState() => _PrintBillButtonState();
}

class _PrintBillButtonState extends ConsumerState<_PrintBillButton> {
  bool _busy = false;

  /// Reused while the bill is unchanged so a retry after a lost response
  /// cannot print twice.
  (String snapshot, String key)? _pending;

  Future<void> _print() async {
    if (_busy) return;
    final t = ref.read(translatorProvider);
    final rounds = widget.bill.snapshot;
    final snapshot = rounds.map((round) => '${round['orderId']}@${round['version']}').join(',');
    final key = _pending?.$1 == snapshot ? _pending!.$2 : newIdempotencyKey();
    _pending = (snapshot, key);
    setState(() => _busy = true);
    var icon = LucideIcons.circleAlert;
    String message;
    try {
      final result = await ref
          .read(apiClientProvider)
          .post(
            '/v1/branches/${widget.target.branchId}/tables/${widget.target.tableId}/print-bill',
            body: {'rounds': rounds},
            idempotencyKey: key,
          );
      _pending = null;
      final online = result is Map && result['hubOnline'] == true;
      icon = online ? LucideIcons.printerCheck : LucideIcons.printer;
      message = t(online ? T.printingBillSent : T.printingBillQueued);
    } on ApiProblem catch (problem) {
      _pending = null;
      if (problem.code == 'bill_changed') ref.invalidate(tableBillProvider(widget.target));
      message = problem.code == 'bill_changed' ? t(T.billChanged) : t.errorText(problem.code);
    } on NetworkFailure {
      message = t(T.billFailed);
    } on FormatException {
      message = t(T.billFailed);
    }
    if (!mounted) return;
    setState(() => _busy = false);
    _toast(context, icon, message);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    return IconButton(
      tooltip: t(T.printingPrintBill),
      onPressed: _busy ? null : () => unawaited(_print()),
      icon: _busy
          ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))
          : const Icon(LucideIcons.printer),
    );
  }
}

class _MoveMenu extends ConsumerWidget {
  const _MoveMenu({required this.target, required this.bill, required this.config});

  final BillTarget target;
  final TableBill bill;
  final AppConfig config;

  Future<void> _move(BuildContext context, Translator t, {required bool merge}) async {
    final moved = await _openSheet<TableInfo>(
      context,
      _MoveSheet(target: target, bill: bill, merge: merge),
    );
    if (moved == null || !context.mounted) return;
    _toast(
      context,
      LucideIcons.circleCheck,
      t(merge ? T.billMoveMerged : T.billMoveTransferred, {'table': moved.name}),
    );
    context.pushReplacement('/bill/${target.branchId}/${moved.id}');
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final movable = bill.payableRounds.isNotEmpty && !bill.hasPendingQr;
    final canTransfer = config.can(Perm.tableTransfer);
    final canMerge = canTransfer && config.can(Perm.orderSplitMerge);
    if (!canTransfer) return const SizedBox.shrink();
    return PopupMenuButton<bool>(
      tooltip: t(T.billMoreActions),
      icon: const Icon(LucideIcons.ellipsisVertical),
      onSelected: (merge) => unawaited(_move(context, t, merge: merge)),
      itemBuilder: (_) => [
        PopupMenuItem(
          value: false,
          enabled: movable,
          child: ListTile(
            leading: const Icon(LucideIcons.arrowRightLeft),
            title: Text(t(T.tablesTransfer)),
          ),
        ),
        if (canMerge)
          PopupMenuItem(
            value: true,
            enabled: movable,
            child: ListTile(leading: const Icon(LucideIcons.merge), title: Text(t(T.tablesMerge))),
          ),
      ],
    );
  }
}

class _BillBody extends ConsumerWidget {
  const _BillBody({required this.target, required this.bill, required this.config});

  final BillTarget target;
  final TableBill bill;
  final AppConfig config;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    if (bill.rounds.isEmpty) {
      return StateMessage(icon: LucideIcons.receiptText, title: t(T.billEmpty));
    }
    return RefreshIndicator(
      onRefresh: () => ref.refresh(tableBillProvider(target).future),
      child: ListView(
        padding: const EdgeInsets.all(FnbSpacing.s4),
        children: [
          if (bill.hasPendingQr) ...[
            Notice(tone: FnbTone.warning, icon: LucideIcons.qrCode, text: t(T.billPendingQr)),
            const SizedBox(height: FnbSpacing.s3),
          ],
          for (final round in bill.rounds) ...[
            _RoundCard(target: target, round: round, config: config),
            const SizedBox(height: FnbSpacing.s3),
          ],
        ],
      ),
    );
  }
}

class _RoundCard extends ConsumerWidget {
  const _RoundCard({required this.target, required this.round, required this.config});

  final BillTarget target;
  final BillRound round;
  final AppConfig config;

  Future<void> _void(BuildContext context, Translator t, BillLine line) async {
    final done = await _openSheet<bool>(
      context,
      _VoidSheet(target: target, round: round, line: line),
    );
    if (done == true && context.mounted) {
      _toast(context, LucideIcons.circleCheck, t(T.billVoidDone, {'name': line.name}));
    }
  }

  Future<void> _split(BuildContext context, Translator t) async {
    final done = await _openSheet<bool>(context, _SplitSheet(target: target, round: round));
    if (done == true && context.mounted) {
      _toast(context, LucideIcons.circleCheck, t(T.billSplitDone));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final (tone, icon) = _roundBadges[round.status] ?? (FnbTone.neutral, LucideIcons.receipt);
    final canVoid = round.payable && config.can(Perm.orderUpdate);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(FnbSpacing.s3),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Semantics(
                    header: true,
                    child: Text(
                      t(T.billRound, {'code': round.code}),
                      style: const TextStyle(
                        fontSize: FnbTypeScale.md,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
                StatusBadge(tone: tone, icon: icon, label: t('orders.status.${round.status}')),
              ],
            ),
            const SizedBox(height: FnbSpacing.s2),
            for (final line in round.lines)
              _LineRow(
                line: line,
                onVoid: canVoid && !line.voided ? () => unawaited(_void(context, t, line)) : null,
              ),
            if (round.discountVnd > 0)
              Padding(
                padding: const EdgeInsets.only(top: FnbSpacing.s1),
                child: Text(
                  '${t(T.ordersDiscount)}: −${formatVnd(t.locale, round.discountVnd)}',
                  style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.sm),
                ),
              ),
            if (round.canSplit && config.can(Perm.orderSplitMerge))
              Align(
                alignment: AlignmentDirectional.centerEnd,
                child: TextButton.icon(
                  onPressed: () => unawaited(_split(context, t)),
                  icon: const Icon(LucideIcons.scissors, size: 18),
                  label: Text(t(T.billSplitAction)),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _LineRow extends ConsumerWidget {
  const _LineRow({required this.line, this.onVoid});

  final BillLine line;
  final VoidCallback? onVoid;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final muted = TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.sm);
    final struck = line.voided
        ? TextStyle(color: palette.fgMuted, decoration: TextDecoration.lineThrough)
        : null;
    final voidLine = onVoid;
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: FnbTouchTarget.comfortable),
      child: Row(
        children: [
          SizedBox(
            width: 36,
            child: Text(
              '${line.quantity}×',
              style: (struck ?? const TextStyle()).copyWith(
                fontWeight: FontWeight.w700,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(line.name, style: struck),
                if (line.options.isNotEmpty) Text(kitchenOptionsText(line.options), style: muted),
                if (line.note case final note?)
                  Text(note, style: muted.copyWith(fontStyle: FontStyle.italic)),
                if (line.voided)
                  Text(
                    t(T.billVoided, {'reason': line.voidReason ?? ''}),
                    style: TextStyle(color: palette.danger, fontSize: FnbTypeScale.sm),
                  ),
              ],
            ),
          ),
          Text(
            formatVnd(t.locale, line.totalVnd),
            style: (struck ?? const TextStyle()).copyWith(
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
          if (voidLine != null)
            IconButton(
              onPressed: voidLine,
              tooltip: t(T.billVoidTitle, {'name': line.name}),
              color: palette.danger,
              icon: const Icon(LucideIcons.ban, size: 20),
            ),
        ],
      ),
    );
  }
}

class _BillFooter extends ConsumerWidget {
  const _BillFooter({required this.target, required this.bill, required this.config});

  final BillTarget target;
  final TableBill bill;
  final AppConfig config;

  Future<void> _discount(BuildContext context, Translator t) async {
    final done = await _openSheet<bool>(context, _DiscountSheet(target: target, bill: bill));
    if (done == true && context.mounted) {
      _toast(context, LucideIcons.circleCheck, t(T.billDiscountDone));
    }
  }

  Future<void> _pay(BuildContext context, Translator t) async {
    final paid = await _openSheet<_PaymentResult>(context, _PaySheet(target: target, bill: bill));
    if (paid == null || !context.mounted) return;
    _toast(
      context,
      LucideIcons.circleCheck,
      paid.tableReleased
          ? t(T.billPayReleased)
          : '${t(T.billPayDone, {'amount': formatVnd(t.locale, paid.amount), 'change': formatVnd(t.locale, paid.change)})} · '
                '${t(T.billPayRemaining, {'amount': formatVnd(t.locale, paid.remaining)})}',
    );
    if (paid.tableReleased) context.pop();
  }

  Future<void> _vietQr(BuildContext context, Translator t) async {
    final paid = await _openSheet<int>(context, VietQrSheet(target: target, bill: bill));
    if (paid == null || !context.mounted) return;
    _toast(
      context,
      LucideIcons.circleCheck,
      t(T.vietqrPaid, {'amount': formatVnd(t.locale, paid)}),
    );
  }

  Future<void> _momo(BuildContext context, Translator t) async {
    final paid = await _openSheet<int>(context, MomoSheet(target: target, bill: bill));
    if (paid == null || !context.mounted) return;
    _toast(context, LucideIcons.circleCheck, t(T.momoPaid, {'amount': formatVnd(t.locale, paid)}));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final payable = bill.payableRounds.isNotEmpty;
    final canOrder = config.can(Perm.orderCreate) && config.can(Perm.menuView);
    final canDiscount = payable && config.can(Perm.orderUpdate);
    // A bill of free items has nothing due but still needs settling to free the table.
    final canPay =
        (bill.dueVnd > 0 || payable) &&
        config.can(Perm.paymentCollect) &&
        config.can(Perm.shiftOpen);
    final canVietQr =
        config.modules.contains('vietqr') &&
        config.can(Perm.paymentCollect) &&
        vietQrRounds(bill).isNotEmpty;
    final canMomo =
        config.modules.contains('momo') &&
        config.can(Perm.paymentCollect) &&
        vietQrRounds(bill).isNotEmpty;
    return Material(
      color: palette.surface,
      elevation: 8,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.all(FnbSpacing.s4),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _SumRow(label: t(T.ordersSubtotal), amount: bill.subtotalVnd),
              if (bill.discountVnd > 0)
                _SumRow(label: t(T.ordersDiscount), amount: -bill.discountVnd),
              if (bill.paidVnd > 0) _SumRow(label: t(T.billPaid), amount: -bill.paidVnd),
              _SumRow(label: t(T.billDue), amount: bill.dueVnd, strong: true),
              const SizedBox(height: FnbSpacing.s3),
              if (canOrder || canDiscount)
                Row(
                  children: [
                    if (canOrder)
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => unawaited(
                            context.push('/order/${target.branchId}/${target.tableId}'),
                          ),
                          icon: const Icon(LucideIcons.plus),
                          label: Text(t(T.billOrderMore)),
                        ),
                      ),
                    if (canOrder && canDiscount) const SizedBox(width: FnbSpacing.s2),
                    if (canDiscount)
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => unawaited(_discount(context, t)),
                          icon: const Icon(LucideIcons.percent),
                          label: Text(t(T.ordersDiscount)),
                        ),
                      ),
                  ],
                ),
              if (canPay || canVietQr) ...[
                const SizedBox(height: FnbSpacing.s2),
                Row(
                  children: [
                    if (canPay)
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: () => unawaited(_pay(context, t)),
                          icon: const Icon(LucideIcons.wallet),
                          label: Text(t(T.billPayAction)),
                        ),
                      ),
                    if (canPay && canVietQr) const SizedBox(width: FnbSpacing.s2),
                    if (canVietQr)
                      Expanded(
                        child: FilledButton.tonalIcon(
                          onPressed: () => unawaited(_vietQr(context, t)),
                          icon: const Icon(LucideIcons.qrCode),
                          label: Text(t(T.vietqrAction)),
                        ),
                      ),
                  ],
                ),
              ],
              if (canMomo) ...[
                const SizedBox(height: FnbSpacing.s2),
                FilledButton.tonalIcon(
                  onPressed: () => unawaited(_momo(context, t)),
                  icon: const Icon(LucideIcons.wallet),
                  label: Text(t(T.momoAction)),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _SumRow extends ConsumerWidget {
  const _SumRow({required this.label, required this.amount, this.strong = false});

  final String label;
  final int amount;
  final bool strong;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final style = TextStyle(
      fontSize: strong ? FnbTypeScale.xl : FnbTypeScale.sm,
      fontWeight: strong ? FontWeight.w700 : FontWeight.w400,
      color: strong ? null : context.palette.fgMuted,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    return Row(
      children: [
        Expanded(child: Text(label, style: style)),
        Flexible(
          child: Text(
            amount < 0 ? '−${formatVnd(t.locale, -amount)}' : formatVnd(t.locale, amount),
            style: style,
            textAlign: TextAlign.end,
          ),
        ),
      ],
    );
  }
}

/// Sends one bill action. A retry of the same request reuses its key (the
/// server never applies it twice); any edit starts a new request. A bill that
/// changed elsewhere closes the sheet so the cashier sees the fresh one.
mixin _BillRequest<W extends ConsumerStatefulWidget> on ConsumerState<W> {
  BillTarget get target;

  String _key = newIdempotencyKey();
  bool busy = false;
  String? error;

  /// Call inside `setState`: the next send is a new request.
  void edited() {
    _key = newIdempotencyKey();
    error = null;
  }

  void fail(String message) => setState(() => error = message);

  Future<Object?> send(String path, Map<String, Object?> body) async {
    if (busy) return null;
    final t = ref.read(translatorProvider);
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await ref
          .read(apiClientProvider)
          .post('/v1/branches/${target.branchId}/$path', body: body, idempotencyKey: _key);
      ref
        ..invalidate(tableBillProvider(target))
        ..invalidate(tablesProvider(target.branchId));
      if (mounted) setState(() => busy = false);
      return result ?? const <String, Object?>{};
    } on ApiProblem catch (problem) {
      if (!mounted) return null;
      if (problem.code == 'bill_changed') {
        ref.invalidate(tableBillProvider(target));
        final messenger = ScaffoldMessenger.of(context);
        Navigator.of(context).pop();
        messenger.showSnackBar(SnackBar(content: Text(t(T.billChanged))));
        return null;
      }
      setState(() {
        busy = false;
        error = t.errorText(problem.code);
      });
    } on NetworkFailure {
      if (mounted) {
        setState(() {
          busy = false;
          error = t(T.billFailed);
        });
      }
    } on FormatException {
      if (mounted) {
        setState(() {
          busy = false;
          error = t(T.billFailed);
        });
      }
    }
    return null;
  }
}

/// Sheet scaffold: header, scrollable form above the keyboard, error, submit.
class _ActionSheet extends StatelessWidget {
  const _ActionSheet({
    required this.icon,
    required this.title,
    required this.busy,
    required this.error,
    required this.children,
    this.submit,
  });

  final IconData icon;
  final String title;
  final bool busy;
  final String? error;
  final List<Widget> children;
  final Widget? submit;

  @override
  Widget build(BuildContext context) {
    final submitButton = submit;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SheetHeader(
              icon: icon,
              title: title,
              onClose: busy ? null : () => Navigator.of(context).pop(),
            ),
            if (busy) const LinearProgressIndicator(),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                FnbSpacing.s5,
                FnbSpacing.s2,
                FnbSpacing.s5,
                FnbSpacing.s5,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  ...children,
                  if (error case final message?) ...[
                    const SizedBox(height: FnbSpacing.s3),
                    Notice(tone: FnbTone.danger, text: message, alert: true),
                  ],
                  if (submitButton != null) ...[
                    const SizedBox(height: FnbSpacing.s4),
                    submitButton,
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A colleague with the permission signs in here to approve. No autofill
/// hints: a shared counter device must not offer to save their password.
class _ApprovalFields extends ConsumerWidget {
  const _ApprovalFields({
    required this.username,
    required this.password,
    required this.enabled,
    required this.onChanged,
  });

  final TextEditingController username;
  final TextEditingController password;
  final bool enabled;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: FnbSpacing.s3),
        Row(
          children: [
            Icon(LucideIcons.shieldCheck, size: 18, color: palette.primary),
            const SizedBox(width: FnbSpacing.s2),
            Text(t(T.billApprovalTitle), style: const TextStyle(fontWeight: FontWeight.w700)),
          ],
        ),
        Text(
          t(T.billApprovalHint),
          style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.sm),
        ),
        const SizedBox(height: FnbSpacing.s2),
        TextField(
          controller: username,
          enabled: enabled,
          autocorrect: false,
          enableSuggestions: false,
          textInputAction: TextInputAction.next,
          maxLength: 64,
          decoration: InputDecoration(
            labelText: t(T.billApprovalUsername),
            prefixIcon: const Icon(LucideIcons.userCheck),
            counterText: '',
          ),
          onChanged: (_) => onChanged(),
        ),
        const SizedBox(height: FnbSpacing.s2),
        TextField(
          controller: password,
          enabled: enabled,
          obscureText: true,
          autocorrect: false,
          enableSuggestions: false,
          keyboardType: TextInputType.visiblePassword,
          maxLength: 128,
          decoration: InputDecoration(
            labelText: t(T.billApprovalPassword),
            prefixIcon: const Icon(LucideIcons.keyRound),
            counterText: '',
          ),
          onChanged: (_) => onChanged(),
        ),
      ],
    );
  }
}

Map<String, String> _approval(TextEditingController username, TextEditingController password) => {
  'username': username.text.trim().toLowerCase(),
  'password': password.text,
};

class _VoidSheet extends ConsumerStatefulWidget {
  const _VoidSheet({required this.target, required this.round, required this.line});

  final BillTarget target;
  final BillRound round;
  final BillLine line;

  @override
  ConsumerState<_VoidSheet> createState() => _VoidSheetState();
}

class _VoidSheetState extends ConsumerState<_VoidSheet> with _BillRequest {
  final _reason = TextEditingController();
  final _username = TextEditingController();
  final _password = TextEditingController();
  Timer? _pendingVoid;

  @override
  BillTarget get target => widget.target;

  @override
  void dispose() {
    _pendingVoid?.cancel();
    _reason.dispose();
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (busy || _pendingVoid != null) return;
    final t = ref.read(translatorProvider);
    final reason = _reason.text.trim();
    if (reason.isEmpty || _username.text.trim().isEmpty || _password.text.isEmpty) {
      fail(t(T.errorsValidationFailed));
      return;
    }
    setState(() {
      error = null;
      _pendingVoid = Timer(const Duration(seconds: 5), () {
        setState(() => _pendingVoid = null);
        unawaited(_applyVoid());
      });
    });
  }

  void _undoVoid() {
    _pendingVoid?.cancel();
    setState(() => _pendingVoid = null);
  }

  Future<void> _applyVoid() async {
    final result = await send('orders/${widget.round.id}/items/${widget.line.id}/void', {
      'version': widget.round.version,
      'reason': _reason.text.trim(),
      'approval': _approval(_username, _password),
    });
    if (result != null && mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final line = widget.line;
    final waiting = _pendingVoid != null;
    return _ActionSheet(
      icon: LucideIcons.ban,
      title: t(T.billVoidTitle, {'name': line.name}),
      busy: busy,
      error: error,
      submit: FilledButton.icon(
        style: FilledButton.styleFrom(
          backgroundColor: context.palette.danger,
          foregroundColor: context.palette.onDanger,
        ),
        onPressed: busy
            ? null
            : waiting
            ? _undoVoid
            : () => unawaited(_submit()),
        icon: Icon(waiting ? LucideIcons.undo2 : LucideIcons.ban),
        label: Text(t(waiting ? 'pos.undo.action' : T.ordersVoidItem)),
      ),
      children: [
        Text(
          '${line.quantity}× ${line.name} · ${formatVnd(t.locale, line.totalVnd)}',
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: FnbSpacing.s3),
        if (waiting) ...[
          Notice(tone: FnbTone.warning, text: t('pos.undo.voidPending')),
          const SizedBox(height: FnbSpacing.s3),
        ],
        TextField(
          controller: _reason,
          enabled: !busy && !waiting,
          maxLength: _reasonMax,
          textInputAction: TextInputAction.next,
          decoration: InputDecoration(
            labelText: t(T.ordersVoidReason),
            hintText: t(T.billVoidReasonHint),
          ),
          onChanged: (_) => setState(edited),
        ),
        _ApprovalFields(
          username: _username,
          password: _password,
          enabled: !busy && !waiting,
          onChanged: () => setState(edited),
        ),
      ],
    );
  }
}

class _DiscountSheet extends ConsumerStatefulWidget {
  const _DiscountSheet({required this.target, required this.bill});

  final BillTarget target;
  final TableBill bill;

  @override
  ConsumerState<_DiscountSheet> createState() => _DiscountSheetState();
}

class _DiscountSheetState extends ConsumerState<_DiscountSheet> with _BillRequest {
  final _value = TextEditingController();
  final _reason = TextEditingController();
  final _username = TextEditingController();
  final _password = TextEditingController();
  String _kind = 'percent';

  @override
  BillTarget get target => widget.target;

  @override
  void dispose() {
    _value.dispose();
    _reason.dispose();
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  /// The same split as the server: a percentage of each round, or an amount
  /// spread oldest first, never below what a round has already paid.
  int _preview(int value) {
    var left = value;
    var total = 0;
    for (final round in widget.bill.payableRounds) {
      final cap = round.subtotalVnd - round.paidVnd;
      final part = _kind == 'percent'
          ? (round.subtotalVnd * value) ~/ 100
          : (left < cap ? left : cap);
      left -= _kind == 'percent' ? 0 : part;
      total += part;
    }
    return total;
  }

  Future<void> _submit() async {
    final t = ref.read(translatorProvider);
    final value = int.tryParse(_value.text);
    final reason = _reason.text.trim();
    if (value == null ||
        value > (_kind == 'percent' ? 100 : _vndMax) ||
        reason.isEmpty ||
        (value > 0 && (_username.text.trim().isEmpty || _password.text.isEmpty))) {
      fail(t(T.errorsValidationFailed));
      return;
    }
    final result = await send('tables/${widget.bill.tableId}/discount', {
      'rounds': widget.bill.snapshot,
      'kind': _kind,
      'value': value,
      'reason': reason,
      if (value > 0) 'approval': _approval(_username, _password),
    });
    if (result != null && mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final value = int.tryParse(_value.text);
    final subtotal = widget.bill.payableRounds.fold(0, (sum, r) => sum + r.subtotalVnd);
    final discount = value == null ? null : _preview(value);
    return _ActionSheet(
      icon: LucideIcons.percent,
      title: t(T.billDiscountTitle),
      busy: busy,
      error: error,
      submit: FilledButton.icon(
        onPressed: busy ? null : () => unawaited(_submit()),
        icon: const Icon(LucideIcons.check),
        label: Text(t(T.commonActionsSave)),
      ),
      children: [
        SegmentedButton<String>(
          segments: [
            ButtonSegment(
              value: 'percent',
              icon: const Icon(LucideIcons.percent),
              label: Text(t(T.billDiscountPercent)),
            ),
            ButtonSegment(
              value: 'amount',
              icon: const Icon(LucideIcons.banknote),
              label: Text(t(T.billDiscountAmount)),
            ),
          ],
          selected: {_kind},
          onSelectionChanged: busy
              ? null
              : (selection) => setState(() {
                  _kind = selection.first;
                  edited();
                }),
        ),
        const SizedBox(height: FnbSpacing.s3),
        TextField(
          controller: _value,
          enabled: !busy,
          keyboardType: TextInputType.number,
          inputFormatters: _digits,
          decoration: InputDecoration(
            labelText: t(
              _kind == 'percent' ? T.billDiscountPercentLabel : T.billDiscountAmountLabel,
            ),
            helperText: t(T.billDiscountRemoveHint),
          ),
          onChanged: (_) => setState(edited),
        ),
        if (discount != null)
          Padding(
            padding: const EdgeInsets.only(top: FnbSpacing.s2),
            child: Column(
              children: [
                _SumRow(label: t(T.ordersDiscount), amount: -discount),
                _SumRow(label: t(T.ordersTotal), amount: subtotal - discount, strong: true),
              ],
            ),
          ),
        const SizedBox(height: FnbSpacing.s3),
        TextField(
          controller: _reason,
          enabled: !busy,
          maxLength: _reasonMax,
          decoration: InputDecoration(labelText: t(T.billDiscountReason)),
          onChanged: (_) => setState(edited),
        ),
        if (value != null && value > 0)
          _ApprovalFields(
            username: _username,
            password: _password,
            enabled: !busy,
            onChanged: () => setState(edited),
          ),
      ],
    );
  }
}

class _MoveSheet extends ConsumerStatefulWidget {
  const _MoveSheet({required this.target, required this.bill, required this.merge});

  final BillTarget target;
  final TableBill bill;
  final bool merge;

  @override
  ConsumerState<_MoveSheet> createState() => _MoveSheetState();
}

class _MoveSheetState extends ConsumerState<_MoveSheet> with _BillRequest {
  String? _lastTarget;

  @override
  BillTarget get target => widget.target;

  Future<void> _move(TableInfo table) async {
    // Retrying the same table reuses the request; another table is a new one.
    if (_lastTarget != table.id) edited();
    _lastTarget = table.id;
    final result = await send(
      'tables/${widget.bill.tableId}/${widget.merge ? 'merge' : 'transfer'}',
      {'rounds': widget.bill.snapshot, 'targetTableId': table.id},
    );
    if (result != null && mounted) Navigator.of(context).pop(table);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final tables = ref.watch(tablesProvider(widget.target.branchId));
    final wanted = widget.merge ? const {'occupied', 'awaiting_payment'} : const {'available'};
    return _ActionSheet(
      icon: widget.merge ? LucideIcons.merge : LucideIcons.arrowRightLeft,
      title: t(widget.merge ? T.billMoveMergeTitle : T.billMoveTransferTitle, {
        'table': widget.bill.tableName,
      }),
      busy: busy,
      error: error,
      children: [
        tables.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => Notice(tone: FnbTone.danger, text: t(T.commonStatesError)),
          data: (list) {
            final targets = [
              for (final table in list)
                if (table.id != widget.bill.tableId && wanted.contains(table.status)) table,
            ];
            if (targets.isEmpty) {
              return Notice(tone: FnbTone.warning, text: t(T.billMoveNoTargets));
            }
            return Column(
              children: [
                for (final table in targets)
                  ListTile(
                    enabled: !busy,
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(LucideIcons.armchair),
                    title: Text(table.name),
                    subtitle: Text(
                      [?table.areaName, t.plural('tables.seats', table.seats)].join(' · '),
                    ),
                    trailing: StatusBadge(
                      tone: kTableStatusTones[table.status] ?? FnbTone.neutral,
                      icon: widget.merge ? LucideIcons.utensilsCrossed : LucideIcons.circleCheck,
                      label: t('tables.status.${table.status}'),
                    ),
                    onTap: () => unawaited(_move(table)),
                  ),
              ],
            );
          },
        ),
      ],
    );
  }
}

class _SplitSheet extends ConsumerStatefulWidget {
  const _SplitSheet({required this.target, required this.round});

  final BillTarget target;
  final BillRound round;

  @override
  ConsumerState<_SplitSheet> createState() => _SplitSheetState();
}

class _SplitSheetState extends ConsumerState<_SplitSheet> with _BillRequest {
  final _picked = <String>{};

  @override
  BillTarget get target => widget.target;

  Future<void> _submit() async {
    final result = await send('orders/${widget.round.id}/split', {
      'version': widget.round.version,
      'itemIds': _picked.toList(),
    });
    if (result != null && mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final lines = widget.round.liveLines;
    final valid = _picked.isNotEmpty && _picked.length < lines.length;
    return _ActionSheet(
      icon: LucideIcons.scissors,
      title: t(T.billSplitTitle, {'code': widget.round.code}),
      busy: busy,
      error: error,
      submit: FilledButton.icon(
        onPressed: busy || !valid ? null : () => unawaited(_submit()),
        icon: const Icon(LucideIcons.scissors),
        label: Text(t(T.billSplitConfirm)),
      ),
      children: [
        Text(
          t(T.billSplitHint),
          style: TextStyle(color: context.palette.fgMuted, fontSize: FnbTypeScale.sm),
        ),
        for (final line in lines)
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            value: _picked.contains(line.id),
            onChanged: busy
                ? null
                : (on) => setState(() {
                    if (on ?? false) {
                      _picked.add(line.id);
                    } else {
                      _picked.remove(line.id);
                    }
                    edited();
                  }),
            title: Text('${line.quantity}× ${line.name}'),
            subtitle: line.options.isEmpty ? null : Text(kitchenOptionsText(line.options)),
            secondary: Text(formatVnd(t.locale, line.totalVnd)),
          ),
      ],
    );
  }
}

class _PaymentResult {
  const _PaymentResult(this.amount, this.change, this.remaining, this.tableReleased);

  factory _PaymentResult.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('payment');
    final amount = json['amountVnd'];
    final change = json['changeVnd'];
    final remaining = json['remainingVnd'];
    final released = json['tableReleased'];
    if (amount is! int || change is! int || remaining is! int || released is! bool) {
      throw const FormatException('payment fields');
    }
    return _PaymentResult(amount, change, remaining, released);
  }

  final int amount;
  final int change;
  final int remaining;
  final bool tableReleased;
}

const _methodIcons = {
  'cash': LucideIcons.banknote,
  'card': LucideIcons.creditCard,
  'other': LucideIcons.handCoins,
};

/// Notes a guest is likely to hand over: the exact amount, then the next
/// 50k / 100k / 500k up.
List<int> cashSuggestions(int amount) {
  if (amount <= 0) return const [];
  int up(int step) => ((amount + step - 1) ~/ step) * step;
  return ({amount, up(50000), up(100000), up(500000)}.toList()..sort()).take(4).toList();
}

class _PaySheet extends ConsumerStatefulWidget {
  const _PaySheet({required this.target, required this.bill});

  final BillTarget target;
  final TableBill bill;

  @override
  ConsumerState<_PaySheet> createState() => _PaySheetState();
}

class _PaySheetState extends ConsumerState<_PaySheet> with _BillRequest {
  late final _amount = TextEditingController(text: '${widget.bill.dueVnd}');
  late final _free = widget.bill.dueVnd == 0;
  late final _received = TextEditingController(text: _free ? '0' : '');
  String _method = 'cash';

  @override
  BillTarget get target => widget.target;

  @override
  void dispose() {
    _amount.dispose();
    _received.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final t = ref.read(translatorProvider);
    final amount = int.tryParse(_amount.text);
    final received = int.tryParse(_received.text);
    final cash = _method == 'cash';
    if (amount == null || (amount < 1 && !_free)) {
      fail(t(T.errorsValidationFailed));
      return;
    }
    if (amount > widget.bill.dueVnd) {
      fail(t(T.billPayTooMuch));
      return;
    }
    if (cash && (received == null || received < amount)) {
      fail(t(T.billPayNotEnough));
      return;
    }
    final result = await send('tables/${widget.bill.tableId}/payments', {
      'rounds': widget.bill.snapshot,
      'method': _method,
      'amountVnd': amount,
      if (cash) 'receivedCashVnd': received,
    });
    if (result == null || !mounted) return;
    try {
      final paid = _PaymentResult.fromJson(result);
      successFeedback();
      Navigator.of(context).pop(paid);
    } on FormatException {
      // Recorded, but the reply was unexpected: the bill reloads either way.
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final amount = int.tryParse(_amount.text);
    final received = int.tryParse(_received.text);
    final cash = _method == 'cash';
    final change = amount != null && received != null && received >= amount
        ? received - amount
        : null;
    return _ActionSheet(
      icon: LucideIcons.wallet,
      title: t(T.billPayTitle, {'table': widget.bill.tableName}),
      busy: busy,
      error: error,
      submit: FilledButton.icon(
        onPressed: busy ? null : () => unawaited(_submit()),
        icon: Icon(_methodIcons[_method]),
        label: Text(
          _free
              ? t(T.billPayFreeConfirm)
              : t(T.billPayConfirm, {'amount': formatVnd(t.locale, amount ?? 0)}),
        ),
      ),
      children: _free
          ? [Text(t(T.billPayFreeHint))]
          : [
              _SumRow(label: t(T.billDue), amount: widget.bill.dueVnd, strong: true),
              const SizedBox(height: FnbSpacing.s3),
              SegmentedButton<String>(
                segments: [
                  for (final method in _methodIcons.keys)
                    ButtonSegment(
                      value: method,
                      icon: Icon(_methodIcons[method]),
                      label: Text(t('bill.pay.method.$method')),
                    ),
                ],
                selected: {_method},
                onSelectionChanged: busy
                    ? null
                    : (selection) => setState(() {
                        _method = selection.first;
                        edited();
                      }),
              ),
              const SizedBox(height: FnbSpacing.s3),
              TextField(
                controller: _amount,
                enabled: !busy,
                keyboardType: TextInputType.number,
                inputFormatters: _digits,
                decoration: InputDecoration(
                  labelText: t(T.billPayAmount),
                  helperText: t(T.billPayAmountHint),
                  helperMaxLines: 2,
                ),
                onChanged: (_) => setState(edited),
              ),
              if (cash) ...[
                const SizedBox(height: FnbSpacing.s3),
                TextField(
                  controller: _received,
                  enabled: !busy,
                  keyboardType: TextInputType.number,
                  inputFormatters: _digits,
                  decoration: InputDecoration(labelText: t(T.billPayReceived)),
                  onChanged: (_) => setState(edited),
                ),
                const SizedBox(height: FnbSpacing.s2),
                Wrap(
                  spacing: FnbSpacing.s2,
                  runSpacing: FnbSpacing.s2,
                  children: [
                    for (final note in cashSuggestions(amount ?? 0))
                      ActionChip(
                        label: Text(formatVnd(t.locale, note)),
                        onPressed: busy
                            ? null
                            : () => setState(() {
                                _received.text = '$note';
                                edited();
                              }),
                      ),
                  ],
                ),
                if (change != null)
                  Padding(
                    padding: const EdgeInsets.only(top: FnbSpacing.s3),
                    child: _SumRow(label: t(T.billPayChange), amount: change, strong: true),
                  ),
              ],
            ],
    );
  }
}
