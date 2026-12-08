import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import '../orders/order_cart.dart';
import 'shift_screen.dart';

class VoucherPage {
  VoucherPage.fromJson(Object? value) {
    if (value is! Map<String, Object?> || value['vouchers'] is! List<Object?>) {
      throw const FormatException('vouchers');
    }
    final cursor = value['nextCursor'];
    if (cursor != null && cursor is! String) throw const FormatException('voucher cursor');
    nextCursor = cursor as String?;
    vouchers = [for (final item in value['vouchers']! as List<Object?>) Voucher.fromJson(item)];
  }
  late final List<Voucher> vouchers;
  late final String? nextCursor;
}

class Voucher {
  Voucher.fromJson(Object? value) {
    if (value case {
      'id': final String id,
      'kind': final String kind,
      'amountVnd': final int amount,
      'reason': final String reason,
      'status': final String status,
    }) {
      if (isUuid(id) &&
          {'in', 'out'}.contains(kind) &&
          {'pending', 'approved', 'rejected'}.contains(status) &&
          amount > 0) {
        this.id = id;
        this.kind = kind;
        this.amount = amount;
        this.reason = reason;
        this.status = status;
        return;
      }
    }
    throw const FormatException('voucher');
  }
  late final String id;
  late final String kind;
  late final int amount;
  late final String reason;
  late final String status;
}

typedef VoucherQuery = ({String branch, String? after});
final vouchersProvider = FutureProvider.autoDispose.family<VoucherPage, VoucherQuery>((
  ref,
  query,
) async {
  final config = await ref.watch(appConfigProvider.future);
  if (!config.modules.contains('shifts') ||
      !config.branches.any((branch) => branch.id == query.branch) ||
      (!config.can('cash_voucher.create') && !config.can('cash_voucher.approve'))) {
    throw const ApiProblem(403, 'forbidden');
  }
  return VoucherPage.fromJson(
    await ref
        .watch(apiClientProvider)
        .get(
          '/v1/branches/${query.branch}/cash-vouchers${query.after == null ? '' : '?after=${query.after}'}',
        ),
  );
});

class CashVouchersScreen extends ConsumerStatefulWidget {
  const CashVouchersScreen({super.key});
  @override
  ConsumerState<CashVouchersScreen> createState() => _CashVouchersScreenState();
}

class _CashVouchersScreenState extends ConsumerState<CashVouchersScreen> {
  final _amount = TextEditingController();
  final _category = TextEditingController();
  final _reason = TextEditingController();
  String? _branch;
  String? _after;
  String _kind = 'out';
  String _key = newIdempotencyKey();
  Map<String, Object?>? _pending;
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _amount.dispose();
    _category.dispose();
    _reason.dispose();
    super.dispose();
  }

  Future<void> _submit(String branch, ShiftInfo shift) async {
    if (_busy) return;
    final t = ref.read(translatorProvider);
    final config = ref.read(appConfigProvider).value;
    if (config == null ||
        !config.modules.contains('shifts') ||
        !config.can('cash_voucher.create') ||
        !config.branches.any((b) => b.id == branch)) {
      setState(() => _error = t(T.posNoAccess));
      return;
    }
    final amount = int.tryParse(_amount.text.trim());
    final reason = sanitizePlainText(_reason.text);
    if (_pending == null &&
        (amount == null || amount < 1 || amount > 1000000000 || reason.length < 3)) {
      setState(() => _error = t(T.errorsValidationFailed));
      return;
    }
    _pending ??= Map.unmodifiable({
      'shiftId': shift.id,
      'kind': _kind,
      'amountVnd': amount,
      'category': sanitizePlainText(_category.text),
      'reason': reason,
    });
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      Voucher.fromJson(
        await ref
            .read(apiClientProvider)
            .post('/v1/branches/$branch/cash-vouchers', body: _pending, idempotencyKey: _key),
      );
      if (!mounted) return;
      setState(() {
        _pending = null;
        _key = newIdempotencyKey();
        _after = null;
        _amount.clear();
        _reason.clear();
        _category.clear();
      });
      ref.invalidate(vouchersProvider((branch: branch, after: null)));
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t('cashVouchers.saved'))));
    } on ApiProblem catch (error) {
      if (mounted) {
        setState(() {
          _error = t.errorText(error.code);
          if (error.status < 500 && error.status != 429) {
            _pending = null;
            _key = newIdempotencyKey();
          }
        });
      }
    } on NetworkFailure {
      if (mounted) setState(() => _error = t('cashVouchers.unknown'));
    } on FormatException {
      if (mounted) setState(() => _error = t('cashVouchers.unknown'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null ||
        config.branches.isEmpty ||
        !config.modules.contains('shifts') ||
        (!config.can('cash_voucher.create') && !config.can('cash_voucher.approve'))) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final query = (branch: branch, after: _after);
    final page = ref.watch(vouchersProvider(query));
    final shift = config.can('shift.open') ? ref.watch(currentShiftProvider(branch)) : null;
    final locked = _busy || _pending != null;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(t('cashVouchers.hint')),
        DropdownButtonFormField<String>(
          key: ValueKey(branch),
          initialValue: branch,
          decoration: InputDecoration(labelText: t('sharedScheduling.branch')),
          items: [
            for (final b in config.branches) DropdownMenuItem(value: b.id, child: Text(b.name)),
          ],
          onChanged: locked
              ? null
              : (value) => setState(() {
                  _branch = value;
                  _after = null;
                  _error = null;
                  _amount.clear();
                  _category.clear();
                  _reason.clear();
                  _key = newIdempotencyKey();
                }),
        ),
        if (_error != null) Semantics(liveRegion: true, child: Text(_error!)),
        if (config.can('cash_voucher.create')) ...[
          if (shift?.isLoading == true) const LinearProgressIndicator(),
          if (shift?.hasError == true)
            FilledButton(
              onPressed: () => ref.invalidate(currentShiftProvider(branch)),
              child: Text(t(T.commonActionsRetry)),
            ),
          if (shift != null && !shift.isLoading && !shift.hasError && shift.value == null)
            Text(t('cashVouchers.openShift')),
          if (shift?.value case final current?) ...[
            DropdownButtonFormField<String>(
              initialValue: _kind,
              decoration: InputDecoration(labelText: t('cashVouchers.title')),
              items: [
                for (final kind in ['in', 'out'])
                  DropdownMenuItem(value: kind, child: Text(t('cashVouchers.$kind'))),
              ],
              onChanged: locked ? null : (value) => setState(() => _kind = value!),
            ),
            TextField(
              controller: _amount,
              enabled: !locked,
              maxLength: 10,
              keyboardType: TextInputType.number,
              decoration: InputDecoration(labelText: t('cashVouchers.amount')),
            ),
            TextField(
              controller: _category,
              enabled: !locked,
              maxLength: 40,
              decoration: InputDecoration(labelText: t('cashVouchers.category')),
            ),
            TextField(
              controller: _reason,
              enabled: !locked,
              maxLength: 200,
              decoration: InputDecoration(labelText: t('cashVouchers.reason')),
            ),
            FilledButton.icon(
              onPressed: _busy ? null : () => _submit(branch, current),
              icon: const Icon(LucideIcons.send),
              label: Text(t(_pending == null ? 'cashVouchers.create' : T.commonActionsRetry)),
            ),
          ],
        ],
        OutlinedButton.icon(
          onPressed: () => ref.invalidate(vouchersProvider(query)),
          icon: const Icon(LucideIcons.refreshCw),
          label: Text(t('sharedScheduling.refresh')),
        ),
        page.when(
          skipLoadingOnRefresh: false,
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => Text(t(T.commonStatesError)),
          data: (data) => Column(
            children: [
              if (data.vouchers.isEmpty) Text(t(T.commonStatesEmpty)),
              for (final voucher in data.vouchers)
                ListTile(
                  leading: Icon(
                    voucher.kind == 'in' ? LucideIcons.arrowDownLeft : LucideIcons.arrowUpRight,
                  ),
                  title: Text(
                    '${t('cashVouchers.${voucher.kind}')} · ${formatVnd(t.locale, voucher.amount)}',
                  ),
                  subtitle: Text('${voucher.reason}\n${t('cashVouchers.${voucher.status}')}'),
                ),
              if (_after != null)
                OutlinedButton(
                  onPressed: () => setState(() => _after = null),
                  child: Text(t('sharedScheduling.firstPage')),
                ),
              if (data.nextCursor != null)
                OutlinedButton(
                  onPressed: () => setState(() => _after = data.nextCursor),
                  child: Text(t('sharedScheduling.nextPage')),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
