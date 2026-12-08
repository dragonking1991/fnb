import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/ids.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import '../orders/order_cart.dart';

class ShiftInfo {
  const ShiftInfo(this.id, this.opening, this.expected, this.counted);

  factory ShiftInfo.fromJson(Object? value) {
    if (value is! Map<String, Object?>) throw const FormatException('shift');
    final id = value['id'];
    final opening = value['openingCashVnd'];
    final expected = value['expectedCashVnd'];
    final counted = value['countedCashVnd'];
    if (id is! String ||
        !isUuid(id) ||
        opening is! int ||
        (expected != null && expected is! int) ||
        (counted != null && counted is! int) ||
        (value['status'] != 'open' && value['status'] != 'closed') ||
        (value['status'] == 'closed' && (expected is! int || counted is! int))) {
      throw const FormatException('shift fields');
    }
    return ShiftInfo(id, opening, expected as int?, counted as int?);
  }

  final String id;
  final int opening;
  final int? expected;
  final int? counted;
}

final currentShiftProvider = FutureProvider.autoDispose.family<ShiftInfo?, String>((
  ref,
  branch,
) async {
  if (!isUuid(branch)) throw ArgumentError.value(branch, 'branch');
  final json = await ref.watch(apiClientProvider).get('/v1/branches/$branch/shifts/current');
  return json == null ? null : ShiftInfo.fromJson(json);
});

class ShiftScreen extends ConsumerStatefulWidget {
  const ShiftScreen({super.key});

  @override
  ConsumerState<ShiftScreen> createState() => _ShiftScreenState();
}

class _ShiftScreenState extends ConsumerState<ShiftScreen> {
  final _amount = TextEditingController();
  String _key = newIdempotencyKey();
  String? _branch;
  String? _error;
  bool _busy = false;
  ShiftInfo? _closed;

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _submit(String branch, ShiftInfo? shift) async {
    if (_busy) return;
    final t = ref.read(translatorProvider);
    final amount = int.tryParse(_amount.text.trim());
    if (amount == null || amount < 0 || amount > 1000000000) {
      setState(() => _error = t(T.errorsValidationFailed));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final response = await ref
          .read(apiClientProvider)
          .post(
            '/v1/branches/$branch/shifts${shift == null ? '' : '/${shift.id}/close'}',
            body: shift == null ? {'openingCashVnd': amount} : {'countedCashVnd': amount},
            idempotencyKey: _key,
          );
      final saved = ShiftInfo.fromJson(response);
      if (!mounted) return;
      setState(() {
        _busy = false;
        _closed = shift == null ? null : saved;
        _key = newIdempotencyKey();
        _amount.clear();
      });
      ref.invalidate(currentShiftProvider(branch));
    } on ApiProblem catch (problem) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = problem.detail == 'shift_pending_vouchers'
            ? t('cashVouchers.closeBlocked')
            : t(T.shiftsSaveFailed);
      });
    } on NetworkFailure {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = t(T.shiftsSaveFailed);
      });
    } on FormatException {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = t(T.shiftsSaveFailed);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).requireValue;
    if (!config.can(Perm.shiftOpen) || config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.shield, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final shift = ref.watch(currentShiftProvider(branch));
    return ListView(
      padding: const EdgeInsets.all(FnbSpacing.s4),
      children: [
        if (config.branches.length > 1)
          SegmentedButton<String>(
            segments: [
              for (final b in config.branches) ButtonSegment(value: b.id, label: Text(b.name)),
            ],
            selected: {branch},
            onSelectionChanged: _busy
                ? null
                : (values) => setState(() {
                    _branch = values.first;
                    _closed = null;
                    _error = null;
                    _amount.clear();
                    _key = newIdempotencyKey();
                  }),
          ),
        if (_error case final error?) Notice(tone: FnbTone.danger, text: error, alert: true),
        if (_closed case ShiftInfo(counted: final counted?, expected: final expected?))
          Card(
            child: Padding(
              padding: const EdgeInsets.all(FnbSpacing.s4),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(t(T.shiftsClosed)),
                  Text('${t(T.shiftsCountedCash)}: ${formatVnd(t.locale, counted)}'),
                  Text('${t(T.shiftsExpectedCash)}: ${formatVnd(t.locale, expected)}'),
                  Text('${t(T.shiftsDifference)}: ${formatVnd(t.locale, counted - expected)}'),
                ],
              ),
            ),
          ),
        shift.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => StateMessage(
            icon: LucideIcons.cloudOff,
            title: t(T.commonStatesError),
            action: FilledButton.icon(
              onPressed: () => ref.invalidate(currentShiftProvider(branch)),
              icon: const Icon(LucideIcons.refreshCw),
              label: Text(t(T.commonActionsRetry)),
            ),
          ),
          data: (current) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                current == null ? t(T.shiftsOpen) : t(T.shiftsClose),
                style: Theme.of(context).textTheme.titleLarge,
              ),
              if (current != null) ...[
                Text('${t(T.shiftsOpeningCash)}: ${formatVnd(t.locale, current.opening)}'),
                Text(t(T.shiftsBlindCountHint)),
              ],
              const SizedBox(height: FnbSpacing.s4),
              TextField(
                controller: _amount,
                enabled: !_busy,
                keyboardType: TextInputType.number,
                maxLength: 10,
                decoration: InputDecoration(
                  labelText: current == null ? t(T.shiftsOpeningCash) : t(T.shiftsCountedCash),
                ),
                onChanged: (_) => _key = newIdempotencyKey(),
              ),
              FilledButton.icon(
                onPressed: _busy || (current != null && !config.can(Perm.shiftClose))
                    ? null
                    : () => _submit(branch, current),
                icon: const Icon(LucideIcons.clock),
                label: Text(current == null ? t(T.shiftsOpen) : t(T.shiftsClose)),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
