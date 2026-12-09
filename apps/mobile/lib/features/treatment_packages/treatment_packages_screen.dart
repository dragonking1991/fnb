import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/plain_text.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import '../customers/customers.dart';
import '../orders/order_cart.dart';

class TreatmentPackage {
  TreatmentPackage.fromJson(Object? value) {
    if (value
        case {
          'id': final String id,
          'name': final String name,
          'customerName': final String customerName,
          'sessions': final int sessions,
          'sessionsRemaining': final int remaining,
          'priceVnd': final int price,
          'status': final String status,
          'expiresOn': final Object? expires,
        }
        when sessions > 0 &&
            remaining >= 0 &&
            remaining <= sessions &&
            price > 0 &&
            {'active', 'exhausted', 'expired'}.contains(status) &&
            (expires == null || expires is String)) {
      this.id = id;
      this.name = name;
      this.customerName = customerName;
      this.sessions = sessions;
      this.remaining = remaining;
      this.price = price;
      this.status = status;
      expiresOn = expires as String?;
      return;
    }
    throw const FormatException('Invalid treatment package');
  }
  late final String id;
  late final String name;
  late final String customerName;
  late final int sessions;
  late final int remaining;
  late final int price;
  late final String status;
  late final String? expiresOn;
}

class TreatmentPackagesPage {
  TreatmentPackagesPage.fromJson(Object? value) {
    if (value case {'packages': final List<Object?> rows, 'nextCursor': final Object? cursor}
        when cursor == null || cursor is String) {
      packages = rows.map(TreatmentPackage.fromJson).toList(growable: false);
      nextCursor = cursor as String?;
      return;
    }
    throw const FormatException('Invalid treatment package list');
  }
  late final List<TreatmentPackage> packages;
  late final String? nextCursor;
}

typedef PackagesQuery = ({String branch, String? after});
final treatmentPackagesProvider = FutureProvider.autoDispose
    .family<TreatmentPackagesPage, PackagesQuery>((ref, query) async {
      final config = await ref.watch(appConfigProvider.future);
      if (!config.modules.contains('treatment_packages') ||
          !config.can('treatment_package.view') ||
          !config.branches.any((branch) => branch.id == query.branch)) {
        throw const ApiProblem(403, 'forbidden');
      }
      return TreatmentPackagesPage.fromJson(
        await ref
            .watch(apiClientProvider)
            .get(
              '/v1/branches/${query.branch}/treatment-packages'
              '${query.after == null ? '' : '?after=${query.after}'}',
            ),
      );
    });

class TreatmentPackagesScreen extends ConsumerStatefulWidget {
  const TreatmentPackagesScreen({super.key});
  @override
  ConsumerState<TreatmentPackagesScreen> createState() => _TreatmentPackagesScreenState();
}

class _TreatmentPackagesScreenState extends ConsumerState<TreatmentPackagesScreen> {
  final _search = TextEditingController();
  final _name = TextEditingController();
  final _sessions = TextEditingController();
  final _price = TextEditingController();
  final _expiry = TextEditingController();
  String? _branch;
  String? _after;
  String? _customer;
  List<Customer> _customers = [];
  Map<String, Object?>? _pending;
  String _key = newIdempotencyKey();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final controller in [_search, _name, _sessions, _price, _expiry]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _find() async {
    final t = ref.read(translatorProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final page = await ref.read(
        customersProvider((search: _search.text.trim(), after: null)).future,
      );
      if (mounted) {
        setState(() {
          _customers = page.customers;
          _customer = null;
          if (_customers.isEmpty) _error = t('sharedScheduling.noCustomers');
        });
      }
    } on ApiProblem catch (error) {
      if (mounted) setState(() => _error = t.errorText(error.code));
    } on NetworkFailure {
      if (mounted) setState(() => _error = t(T.commonStatesOffline));
    } on FormatException {
      if (mounted) setState(() => _error = t(T.commonStatesError));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sell(String branch) async {
    if (_busy) return;
    final t = ref.read(translatorProvider);
    final sessions = int.tryParse(_sessions.text);
    final price = int.tryParse(_price.text);
    final expiry = _expiry.text.trim();
    if (_pending == null &&
        (_customer == null ||
            _name.text.trim().isEmpty ||
            sanitizePlainText(_name.text).isEmpty ||
            sessions == null ||
            sessions < 1 ||
            sessions > 100 ||
            price == null ||
            price < 1 ||
            price > 1000000000 ||
            (expiry.isNotEmpty &&
                (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(expiry) ||
                    DateTime.tryParse(expiry)?.toIso8601String().substring(0, 10) != expiry)))) {
      setState(() => _error = t('treatmentPackages.invalid'));
      return;
    }
    _pending ??= Map.unmodifiable({
      'customerId': _customer,
      'name': sanitizePlainText(_name.text),
      'sessions': sessions,
      'priceVnd': price,
      'expiresOn': expiry.isEmpty ? null : expiry,
    });
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      TreatmentPackage.fromJson(
        await ref
            .read(apiClientProvider)
            .post('/v1/branches/$branch/treatment-packages', body: _pending, idempotencyKey: _key),
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _pending = null;
        _key = newIdempotencyKey();
        _after = null;
        for (final controller in [_name, _sessions, _price, _expiry]) {
          controller.clear();
        }
      });
      ref.invalidate(treatmentPackagesProvider);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(t('treatmentPackages.saved'))));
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
      if (mounted) setState(() => _error = t('treatmentPackages.unknown'));
    } on FormatException {
      if (mounted) setState(() => _error = t('treatmentPackages.unknown'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null ||
        !config.modules.contains('treatment_packages') ||
        !config.can('treatment_package.view') ||
        config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((item) => item.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final page = ref.watch(treatmentPackagesProvider((branch: branch, after: _after)));
    final locked = _busy || _pending != null;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(t('treatmentPackages.hint')),
        if (config.branches.length > 1)
          DropdownButtonFormField<String>(
            key: ValueKey(branch),
            initialValue: branch,
            decoration: InputDecoration(labelText: t('common.labels.branch')),
            items: [
              for (final item in config.branches)
                DropdownMenuItem(value: item.id, child: Text(item.name)),
            ],
            onChanged: locked
                ? null
                : (value) => setState(() {
                    _branch = value;
                    _after = null;
                  }),
          ),
        if (config.can('treatment_package.sell') && config.can('customer.view')) ...[
          TextField(
            controller: _search,
            enabled: !locked,
            maxLength: 120,
            decoration: InputDecoration(labelText: t('treatmentPackages.searchCustomer')),
          ),
          OutlinedButton.icon(
            onPressed: locked ? null : _find,
            icon: const Icon(LucideIcons.search),
            label: Text(t('sharedScheduling.search')),
          ),
          if (_customers.isNotEmpty)
            DropdownButtonFormField<String>(
              key: ValueKey(_customers),
              initialValue: _customer,
              decoration: InputDecoration(labelText: t('sharedScheduling.customer')),
              items: [
                for (final item in _customers)
                  DropdownMenuItem(value: item.id, child: Text('${item.name} · ${item.phone}')),
              ],
              onChanged: locked ? null : (value) => setState(() => _customer = value),
            ),
          TextField(
            controller: _name,
            enabled: !locked,
            maxLength: 80,
            decoration: InputDecoration(labelText: t('treatmentPackages.name')),
          ),
          TextField(
            controller: _sessions,
            enabled: !locked,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(labelText: t('treatmentPackages.sessions')),
          ),
          TextField(
            controller: _price,
            enabled: !locked,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(labelText: t('treatmentPackages.price')),
          ),
          TextField(
            controller: _expiry,
            enabled: !locked,
            maxLength: 10,
            decoration: InputDecoration(
              labelText: t('treatmentPackages.expiresOn'),
              hintText: 'YYYY-MM-DD',
            ),
          ),
          FilledButton.icon(
            onPressed: _busy ? null : () => _sell(branch),
            icon: const Icon(LucideIcons.shoppingBag),
            label: Text(t(_pending == null ? 'treatmentPackages.sell' : T.commonActionsRetry)),
          ),
        ],
        if (_error != null)
          Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
        OutlinedButton.icon(
          onPressed: () => ref.invalidate(treatmentPackagesProvider),
          icon: const Icon(LucideIcons.refreshCw),
          label: Text(t('sharedScheduling.refresh')),
        ),
        ...page.when(
          loading: () => [const Center(child: CircularProgressIndicator())],
          error: (error, _) => [
            StateMessage(
              icon: LucideIcons.triangleAlert,
              title: error is ApiProblem ? t.errorText(error.code) : t(T.commonStatesError),
            ),
          ],
          data: (data) => [
            if (data.packages.isEmpty) Text(t('treatmentPackages.empty')),
            for (final item in data.packages)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(LucideIcons.bookOpen),
                title: Text('${item.name} · ${item.customerName}'),
                subtitle: Text(
                  '${item.remaining}/${item.sessions} ${t('treatmentPackages.sessions')}'
                  ' · ${formatVnd(t.locale, item.price)}'
                  '${item.expiresOn == null ? '' : '\n${t('treatmentPackages.expiresOn')}: ${item.expiresOn}'}',
                ),
                trailing: Text(t('treatmentPackages.status.${item.status}')),
              ),
            Wrap(
              spacing: 8,
              children: [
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
          ],
        ),
      ],
    );
  }
}
