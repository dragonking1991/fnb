import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import '../orders/order_cart.dart';

const kCashbookMethods = ['cash', 'bank_transfer', 'card', 'momo', 'other'];
const _kinds = {'in', 'out'};
const _statuses = ['pending', 'approved', 'rejected'];
const _reasons = {
  'cashbook_category_invalid',
  'occurred_on_out_of_range',
  'cashbook_category_taken',
  'stale_version',
};

class CashbookCategory {
  CashbookCategory.fromJson(Object? value) {
    if (value
        case {
          'id': final String id,
          'kind': final String kind,
          'name': final String name,
          'isActive': final bool isActive,
        }
        when isUuid(id) && _kinds.contains(kind)) {
      this.id = id;
      this.kind = kind;
      this.name = name;
      this.isActive = isActive;
      return;
    }
    throw const FormatException('cashbook category');
  }
  late final String id;
  late final String kind;
  late final String name;
  late final bool isActive;
}

class CashbookEntry {
  CashbookEntry.fromJson(Object? value) {
    if (value
        case {
          'id': final String id,
          'kind': final String kind,
          'categoryName': final String categoryName,
          'amountVnd': final int amount,
          'method': final String method,
          'occurredOn': final String occurredOn,
          'reason': final String reason,
          'status': final String status,
          'createdBy': final String createdBy,
        }
        when isUuid(id) &&
            _kinds.contains(kind) &&
            _statuses.contains(status) &&
            kCashbookMethods.contains(method) &&
            amount > 0) {
      this.id = id;
      this.kind = kind;
      this.categoryName = categoryName;
      this.amount = amount;
      this.method = method;
      this.occurredOn = occurredOn;
      this.reason = reason;
      this.status = status;
      this.createdBy = createdBy;
      return;
    }
    throw const FormatException('cashbook entry');
  }
  late final String id;
  late final String kind;
  late final String categoryName;
  late final int amount;
  late final String method;
  late final String occurredOn;
  late final String reason;
  late final String status;
  late final String createdBy;
}

class CashbookPage {
  CashbookPage.fromJson(Object? value) {
    if (value is! Map<String, Object?> || value['entries'] is! List<Object?>) {
      throw const FormatException('cashbook entries');
    }
    final cursor = value['nextCursor'];
    if (cursor != null && cursor is! String) throw const FormatException('cashbook cursor');
    nextCursor = cursor as String?;
    entries = [for (final item in value['entries']! as List<Object?>) CashbookEntry.fromJson(item)];
  }
  late final List<CashbookEntry> entries;
  late final String? nextCursor;
}

bool _canUseCashbook(AppConfig config) =>
    config.modules.contains('cashbook') &&
    (config.can('cashbook.create') ||
        config.can('cashbook.approve') ||
        config.can('cashbook.view'));

final cashbookCategoriesProvider = FutureProvider.autoDispose<List<CashbookCategory>>((ref) async {
  final config = await ref.watch(appConfigProvider.future);
  if (!_canUseCashbook(config)) throw const ApiProblem(403, 'forbidden');
  final body = await ref.watch(apiClientProvider).get('/v1/cashbook/categories');
  if (body case {'categories': final List<Object?> items}) {
    return [for (final item in items) CashbookCategory.fromJson(item)];
  }
  throw const FormatException('cashbook categories');
});

typedef CashbookQuery = ({String branch, String? status, String? after});
final cashbookEntriesProvider = FutureProvider.autoDispose.family<CashbookPage, CashbookQuery>((
  ref,
  query,
) async {
  final config = await ref.watch(appConfigProvider.future);
  if (!_canUseCashbook(config) || !config.branches.any((b) => b.id == query.branch)) {
    throw const ApiProblem(403, 'forbidden');
  }
  final params = {'status': ?query.status, 'after': ?query.after};
  return CashbookPage.fromJson(
    await ref
        .watch(apiClientProvider)
        .get(
          '/v1/branches/${query.branch}/cashbook/entries'
          '${params.isEmpty ? '' : '?${Uri(queryParameters: params).query}'}',
        ),
  );
});

String _today() {
  final now = DateTime.now();
  String two(int v) => v.toString().padLeft(2, '0');
  return '${now.year}-${two(now.month)}-${two(now.day)}';
}

class CashbookScreen extends ConsumerStatefulWidget {
  const CashbookScreen({super.key});
  @override
  ConsumerState<CashbookScreen> createState() => _CashbookScreenState();
}

class _CashbookScreenState extends ConsumerState<CashbookScreen> {
  final _amount = TextEditingController();
  final _reason = TextEditingController();
  String? _branch;
  String? _status;
  String? _after;
  String _kind = 'out';
  String? _category;
  String _method = 'cash';
  String _key = newIdempotencyKey();
  Map<String, Object?>? _pending;
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _amount.dispose();
    _reason.dispose();
    super.dispose();
  }

  void _resetDraft() {
    _pending = null;
    _key = newIdempotencyKey();
    _category = null;
    _amount.clear();
    _reason.clear();
  }

  String _problemText(Translator t, ApiProblem error) {
    final reason = error.detail ?? error.fieldErrors.firstOrNull;
    return _reasons.contains(reason) ? t('cashbook.errors.$reason') : t.errorText(error.code);
  }

  Future<void> _submit(String branch) async {
    if (_busy) return;
    final t = ref.read(translatorProvider);
    final config = ref.read(appConfigProvider).value;
    if (config == null || !_canUseCashbook(config) || !config.can('cashbook.create')) {
      setState(() => _error = t(T.posNoAccess));
      return;
    }
    final amount = int.tryParse(_amount.text.trim());
    final reason = sanitizePlainText(_reason.text);
    if (_pending == null &&
        (_category == null ||
            amount == null ||
            amount < 1 ||
            amount > 1000000000 ||
            reason.length < 3)) {
      setState(() => _error = t(T.errorsValidationFailed));
      return;
    }
    _pending ??= Map.unmodifiable({
      'kind': _kind,
      'categoryId': _category,
      'amountVnd': amount,
      'method': _method,
      'occurredOn': _today(),
      'reason': reason,
    });
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      CashbookEntry.fromJson(
        await ref
            .read(apiClientProvider)
            .post('/v1/branches/$branch/cashbook/entries', body: _pending, idempotencyKey: _key),
      );
      if (!mounted) return;
      setState(() {
        _resetDraft();
        _after = null;
      });
      ref.invalidate(cashbookEntriesProvider);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t('cashbook.saved'))));
    } on ApiProblem catch (error) {
      if (mounted) {
        setState(() {
          _error = _problemText(t, error);
          // A definitive rejection frees the draft; 5xx/429 keep it so a retry replays the key.
          if (error.status < 500 && error.status != 429) {
            _pending = null;
            _key = newIdempotencyKey();
          }
        });
      }
    } on NetworkFailure {
      if (mounted) setState(() => _error = t('cashbook.unknown'));
    } on FormatException {
      if (mounted) setState(() => _error = t('cashbook.unknown'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _decide(String branch, CashbookEntry entry, String status) async {
    final t = ref.read(translatorProvider);
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(t('cashbook.${status == 'approved' ? 'approve' : 'reject'}')),
        content: Text(
          '${t('cashbook.${entry.kind}')} · ${formatVnd(t.locale, entry.amount)}\n${entry.reason}',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(t(T.commonActionsCancel)),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(t(T.commonActionsConfirm)),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(apiClientProvider)
          .post(
            '/v1/branches/$branch/cashbook/entries/${entry.id}/decision',
            body: {'status': status},
            idempotencyKey: newIdempotencyKey(),
          );
      ref.invalidate(cashbookEntriesProvider);
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t('cashbook.status.$status'))));
      }
    } on ApiProblem catch (error) {
      if (mounted) setState(() => _error = _problemText(t, error));
    } on NetworkFailure {
      if (mounted) setState(() => _error = t('cashbook.unknown'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _form(Translator t, String branch, List<CashbookCategory> all, bool locked) {
    if (!all.any((c) => c.isActive)) return Text(t('cashbook.noCategories'));
    final options = [
      for (final c in all)
        if (c.isActive && c.kind == _kind) c,
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 8),
        SegmentedButton<String>(
          segments: [
            ButtonSegment(
              value: 'out',
              icon: const Icon(LucideIcons.arrowUpRight),
              label: Text(t('cashbook.out')),
            ),
            ButtonSegment(
              value: 'in',
              icon: const Icon(LucideIcons.arrowDownLeft),
              label: Text(t('cashbook.in')),
            ),
          ],
          selected: {_kind},
          onSelectionChanged: locked
              ? null
              : (value) => setState(() {
                  _kind = value.first;
                  _category = null;
                  _key = newIdempotencyKey();
                }),
        ),
        DropdownButtonFormField<String>(
          key: ValueKey('category-$_kind'),
          initialValue: options.any((c) => c.id == _category) ? _category : null,
          decoration: InputDecoration(labelText: t('cashbook.category')),
          hint: Text(t('cashbook.chooseCategory')),
          items: [for (final c in options) DropdownMenuItem(value: c.id, child: Text(c.name))],
          onChanged: locked ? null : (value) => setState(() => _category = value),
        ),
        TextField(
          controller: _amount,
          enabled: !locked,
          maxLength: 10,
          keyboardType: TextInputType.number,
          decoration: InputDecoration(labelText: t('cashbook.amount')),
        ),
        DropdownButtonFormField<String>(
          initialValue: _method,
          decoration: InputDecoration(labelText: t('cashbook.method')),
          items: [
            for (final m in kCashbookMethods)
              DropdownMenuItem(value: m, child: Text(t('cashbook.methods.$m'))),
          ],
          onChanged: locked ? null : (value) => setState(() => _method = value!),
        ),
        TextField(
          controller: _reason,
          enabled: !locked,
          maxLength: 200,
          decoration: InputDecoration(labelText: t('cashbook.reason')),
        ),
        FilledButton.icon(
          onPressed: _busy ? null : () => _submit(branch),
          icon: const Icon(LucideIcons.send),
          label: Text(t(_pending == null ? 'cashbook.submit' : T.commonActionsRetry)),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null || config.branches.isEmpty || !_canUseCashbook(config)) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final query = (branch: branch, status: _status, after: _after);
    final page = ref.watch(cashbookEntriesProvider(query));
    final categories = config.can('cashbook.create') ? ref.watch(cashbookCategoriesProvider) : null;
    final locked = _busy || _pending != null;
    final canApprove = config.can('cashbook.approve');
    final titleStyle = Theme.of(context).textTheme.titleMedium;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(t('cashbook.hint')),
        if (!canApprove && !config.can('cashbook.view')) Text(t('cashbook.ownOnly')),
        const SizedBox(height: 8),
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
                  _resetDraft();
                }),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Semantics(
              liveRegion: true,
              child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            ),
          ),
        if (categories != null) ...[
          const SizedBox(height: 16),
          Text(t('cashbook.newEntry'), style: titleStyle),
          categories.when(
            loading: () => const LinearProgressIndicator(),
            error: (_, _) => TextButton.icon(
              onPressed: () => ref.invalidate(cashbookCategoriesProvider),
              icon: const Icon(LucideIcons.refreshCw),
              label: Text(t(T.commonActionsRetry)),
            ),
            data: (all) => _form(t, branch, all, locked),
          ),
        ],
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(child: Text(t('cashbook.entries'), style: titleStyle)),
            IconButton(
              tooltip: t('sharedScheduling.refresh'),
              onPressed: () => ref.invalidate(cashbookEntriesProvider(query)),
              icon: const Icon(LucideIcons.refreshCw),
            ),
          ],
        ),
        DropdownButtonFormField<String?>(
          initialValue: _status,
          decoration: InputDecoration(labelText: t('cashbook.statusFilter')),
          items: [
            DropdownMenuItem(child: Text(t('cashbook.all'))),
            for (final s in _statuses)
              DropdownMenuItem(value: s, child: Text(t('cashbook.status.$s'))),
          ],
          onChanged: (value) => setState(() {
            _status = value;
            _after = null;
          }),
        ),
        page.when(
          skipLoadingOnRefresh: false,
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => Text(t(T.commonStatesError)),
          data: (data) => Column(
            children: [
              if (data.entries.isEmpty) Text(t(T.commonStatesEmpty)),
              for (final entry in data.entries)
                Card(
                  child: Column(
                    children: [
                      ListTile(
                        leading: Icon(
                          entry.kind == 'in' ? LucideIcons.arrowDownLeft : LucideIcons.arrowUpRight,
                        ),
                        title: Text('${formatVnd(t.locale, entry.amount)} · ${entry.categoryName}'),
                        subtitle: Text(
                          '${entry.reason}\n${entry.occurredOn} · '
                          '${t('cashbook.methods.${entry.method}')} · '
                          '${t('cashbook.status.${entry.status}')}',
                        ),
                      ),
                      if (canApprove &&
                          entry.status == 'pending' &&
                          entry.createdBy != config.userId)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                          child: OverflowBar(
                            spacing: 8,
                            alignment: MainAxisAlignment.end,
                            children: [
                              OutlinedButton.icon(
                                onPressed: _busy ? null : () => _decide(branch, entry, 'rejected'),
                                icon: const Icon(LucideIcons.x),
                                label: Text(t('cashbook.reject')),
                              ),
                              FilledButton.icon(
                                onPressed: _busy ? null : () => _decide(branch, entry, 'approved'),
                                icon: const Icon(LucideIcons.check),
                                label: Text(t('cashbook.approve')),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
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
