import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'industry_forms.dart';

enum ServiceView { quotes, projects, installments }

class ServicesScreen extends ConsumerStatefulWidget {
  const ServicesScreen({this.view = ServiceView.quotes, super.key});
  final ServiceView view;
  @override
  ConsumerState<ServicesScreen> createState() => _ServicesScreenState();
}

class _ServicesScreenState extends ConsumerState<ServicesScreen> {
  String? _branch, _customer, _quote, _after, _error;
  int _count = 1;
  bool _busy = false;
  Future<void> _quoteEditor(String branch, Map<String, Object?>? quote) async {
    if (quote == null && _customer == null) return;
    final items = quote == null ? <Map<String, Object?>>[] : industryRows(quote, 'items');
    final saved = await editIndustry(
      context,
      title: 'nav.quotes',
      path: '/v1/branches/$branch/quotes${quote == null ? '' : '/${quote['id']}'}',
      patch: quote != null,
      fields: [
        IndustryInput(
          'title',
          'industry.title',
          value: quote == null ? '' : industryString(quote, 'title'),
        ),
        for (var i = 0; i < (quote == null ? _count : items.length); i++) ...[
          IndustryInput(
            'name$i',
            'industry.name',
            value: quote == null ? '' : industryString(items[i], 'name'),
          ),
          IndustryInput(
            'quantity$i',
            'industry.quantity',
            number: true,
            value: quote == null ? '1' : '${industryInt(items[i], 'quantity')}',
          ),
          IndustryInput(
            'price$i',
            'industry.priceVnd',
            number: true,
            value: quote == null ? '' : '${industryInt(items[i], 'unitPriceVnd')}',
          ),
        ],
      ],
      body: (values) => {
        'customerId': quote?['customerId'] ?? _customer,
        'title': values['title'],
        if (quote != null) 'version': quote['version'],
        'items': [
          for (var i = 0; i < (quote == null ? _count : items.length); i++)
            {
              'name': values['name$i'],
              'quantity': industryNumber(values, 'quantity$i'),
              'unitPriceVnd': industryNumber(values, 'price$i'),
            },
        ],
      },
    );
    if (saved) ref.invalidate(industryListProvider);
  }

  Future<void> _publish(String branch, Map<String, Object?> quote) async {
    final t = ref.read(translatorProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = industryMap(
        await ref
            .read(apiClientProvider)
            .post(
              '/v1/branches/$branch/quotes/${quote['id']}/link',
              body: {'version': quote['version'], 'validDays': 7},
            ),
      );
      final token = industryString(result, 'token');
      const origin = String.fromEnvironment('ORDER_WEB_URL', defaultValue: 'http://localhost:3001');
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: Text(t('industry.customerLink')),
          content: SelectableText('$origin/q/$token'),
          actions: [
            TextButton(
              onPressed: () async {
                try {
                  await Clipboard.setData(ClipboardData(text: '$origin/q/$token'));
                } on PlatformException {
                  if (mounted) setState(() => _error = t(T.commonStatesError));
                }
              },
              child: Text(t('industry.copyLink')),
            ),
            TextButton(
              onPressed: () => Navigator.of(dialog).pop(),
              child: Text(t(T.commonActionsClose)),
            ),
          ],
        ),
      );
      ref.invalidate(industryListProvider);
    } on ApiProblem catch (error) {
      if (mounted) setState(() => _error = t.errorText(error.code));
    } on NetworkFailure {
      if (mounted) setState(() => _error = t('industry.uncertain'));
    } on FormatException {
      if (mounted) setState(() => _error = t(T.commonStatesError));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _milestone(String branch, Map<String, Object?>? milestone) async {
    final saved = await editIndustry(
      context,
      title: 'nav.project_milestones',
      path:
          '/v1/branches/$branch/quotes/$_quote/milestones${milestone == null ? '' : '/${milestone['id']}/complete'}',
      fields: milestone == null
          ? const [IndustryInput('name', 'industry.name'), IndustryInput('dueOn', 'industry.dueOn')]
          : const [],
      body: (values) => milestone == null
          ? {'name': values['name'], 'dueOn': values['dueOn']}
          : {'version': milestone['version']},
    );
    if (saved) ref.invalidate(industryListProvider);
  }

  Future<void> _installment(String branch, Map<String, Object?>? installment) async {
    final saved = await editIndustry(
      context,
      title: 'nav.installment_billing',
      path:
          '/v1/branches/$branch/quotes/$_quote/installments${installment == null ? '' : '/${installment['id']}/receipts'}',
      fields: installment == null
          ? [
              for (var i = 0; i < _count; i++) ...[
                IndustryInput('name$i', 'industry.name'),
                IndustryInput('amount$i', 'industry.amountVnd', number: true),
                IndustryInput('due$i', 'industry.dueOn'),
              ],
            ]
          : const [
              IndustryInput('bankTransactionId', 'industry.bankTransactionId'),
              IndustryInput('reason', 'industry.reason'),
            ],
      body: (values) => installment == null
          ? {
              'installments': [
                for (var i = 0; i < _count; i++)
                  {
                    'name': values['name$i'],
                    'amountVnd': industryNumber(values, 'amount$i'),
                    'dueOn': values['due$i'],
                  },
              ],
            }
          : {'bankTransactionId': values['bankTransactionId'], 'reason': values['reason']},
    );
    if (saved) ref.invalidate(industryListProvider);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    final module = switch (widget.view) {
      ServiceView.quotes => 'quotes',
      ServiceView.projects => 'project_milestones',
      ServiceView.installments => 'installment_billing',
    };
    final permission = switch (widget.view) {
      ServiceView.quotes => 'quote.view',
      ServiceView.projects => 'project.manage',
      ServiceView.installments => 'installment.view',
    };
    if (config == null ||
        !config.modules.contains(module) ||
        !config.can(permission) ||
        config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final quoteQuery = (
      branch: branch,
      module: 'quotes',
      permission: 'quote.view',
      path: '/v1/branches/$branch/quotes',
      listKey: 'quotes',
      after: _after,
    );
    final quotes = config.can('quote.view') ? ref.watch(industryListProvider(quoteQuery)) : null;
    final children = <Widget>[
      Text(
        t(switch (widget.view) {
          ServiceView.quotes => 'industry.quoteHint',
          ServiceView.projects => 'industry.projectHint',
          ServiceView.installments => 'industry.installmentHint',
        }),
      ),
      Text(t('industry.mobileDateHint')),
      DropdownButtonFormField<String>(
        key: ValueKey(branch),
        initialValue: branch,
        decoration: InputDecoration(labelText: t('common.labels.branch')),
        items: [
          for (final b in config.branches) DropdownMenuItem(value: b.id, child: Text(b.name)),
        ],
        onChanged: _busy
            ? null
            : (value) => setState(() {
                _branch = value;
                _quote = null;
                _after = null;
              }),
      ),
      if (_error != null) Text(_error!),
      IconButton(
        onPressed: _busy ? null : () => ref.invalidate(industryListProvider),
        icon: const Icon(LucideIcons.refreshCw),
        tooltip: t('common.guidance.reload'),
      ),
    ];
    if (widget.view == ServiceView.quotes &&
        config.can('quote.manage') &&
        config.can('customer.view')) {
      children.addAll([
        IndustryCustomerPicker(onChanged: (id) => setState(() => _customer = id)),
        Row(
          children: [
            IconButton(
              onPressed: _count <= 1 ? null : () => setState(() => _count--),
              icon: const Icon(LucideIcons.minus),
              tooltip: t('industry.removeRow'),
            ),
            Text('$_count'),
            IconButton(
              onPressed: _count >= 50 ? null : () => setState(() => _count++),
              icon: const Icon(LucideIcons.plus),
              tooltip: t('industry.addRow'),
            ),
          ],
        ),
        FilledButton.icon(
          onPressed: _customer == null ? null : () => _quoteEditor(branch, null),
          icon: const Icon(LucideIcons.plus),
          label: Text(t('nav.quotes')),
        ),
      ]);
    }
    if (quotes != null) {
      children.addAll(
        quotes.when(
          data: (data) => [
            if (widget.view != ServiceView.quotes)
              DropdownButtonFormField<String>(
                key: ValueKey((_quote, data.rows)),
                initialValue: _quote,
                decoration: InputDecoration(labelText: t('industry.selectAcceptedQuote')),
                items: [
                  for (final q in data.rows.where((q) => q['acceptedVersion'] != null))
                    DropdownMenuItem(
                      value: industryString(q, 'id'),
                      child: Text('${q['title']} · ${q['customerName']}'),
                    ),
                ],
                onChanged: (value) => setState(() => _quote = value),
              ),
            if (widget.view == ServiceView.quotes)
              for (final q in data.rows)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${industryString(q, 'title')} · ${industryString(q, 'customerName')}',
                        ),
                        Text(
                          '${industryInt(q, 'totalVnd')} VND · ${t('industry.version')} ${industryInt(q, 'version')}',
                        ),
                        for (final item in industryRows(q, 'items'))
                          Text(
                            '${item['name']} × ${item['quantity']} · ${item['unitPriceVnd']} VND',
                          ),
                        Text(
                          t(q['acceptedVersion'] == null ? 'industry.draft' : 'industry.accepted'),
                        ),
                        if (config.can('quote.manage') && q['acceptedVersion'] == null) ...[
                          TextButton.icon(
                            onPressed: _busy ? null : () => _quoteEditor(branch, q),
                            icon: const Icon(LucideIcons.pencil),
                            label: Text(t('industry.revise')),
                          ),
                          TextButton.icon(
                            onPressed: _busy ? null : () => _publish(branch, q),
                            icon: const Icon(LucideIcons.link),
                            label: Text(t('industry.issueLink')),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
            if (data.next != null)
              TextButton(
                onPressed: () => setState(() {
                  _quote = null;
                  _after = data.next;
                }),
                child: Text(t('industry.nextPage')),
              ),
            if (_after != null)
              TextButton(
                onPressed: () => setState(() {
                  _quote = null;
                  _after = null;
                }),
                child: Text(t('industry.firstPage')),
              ),
          ],
          loading: () => [const CircularProgressIndicator()],
          error: (error, _) => [
            Text(error is ApiProblem ? t.errorText(error.code) : t(T.commonStatesError)),
          ],
        ),
      );
    }
    if (_quote != null && widget.view != ServiceView.quotes) {
      final listKey = widget.view == ServiceView.projects ? 'milestones' : 'installments';
      final query = (
        branch: branch,
        module: module,
        permission: permission,
        path: '/v1/branches/$branch/quotes/$_quote/$listKey',
        listKey: listKey,
        after: null,
      );
      final page = ref.watch(industryListProvider(query));
      children.addAll(
        page.when(
          data: (data) => [
            if (widget.view == ServiceView.projects)
              FilledButton.icon(
                onPressed: () => _milestone(branch, null),
                icon: const Icon(LucideIcons.plus),
                label: Text(t('nav.project_milestones')),
              ),
            if (widget.view == ServiceView.installments &&
                data.rows.isEmpty &&
                config.can('installment.reconcile')) ...[
              Row(
                children: [
                  IconButton(
                    onPressed: _count <= 1 ? null : () => setState(() => _count--),
                    icon: const Icon(LucideIcons.minus),
                    tooltip: t('industry.removeRow'),
                  ),
                  Text('$_count'),
                  IconButton(
                    onPressed: _count >= 24 ? null : () => setState(() => _count++),
                    icon: const Icon(LucideIcons.plus),
                    tooltip: t('industry.addRow'),
                  ),
                ],
              ),
              FilledButton.icon(
                onPressed: () => _installment(branch, null),
                icon: const Icon(LucideIcons.plus),
                label: Text(t('nav.installment_billing')),
              ),
            ],
            for (final row in data.rows)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${industryString(row, 'name')} · ${industryString(row, 'dueOn')}'),
                      if (widget.view == ServiceView.projects)
                        row['done'] == true
                            ? Text(t('industry.completed'))
                            : TextButton.icon(
                                onPressed: () => _milestone(branch, row),
                                icon: const Icon(LucideIcons.check),
                                label: Text(t('industry.complete')),
                              ),
                      if (widget.view == ServiceView.installments) ...[
                        Text(
                          '${t('industry.received')} ${industryInt(row, 'paidVnd')} / ${industryInt(row, 'amountVnd')} VND',
                        ),
                        if (config.can('installment.reconcile') &&
                            industryInt(row, 'paidVnd') < industryInt(row, 'amountVnd'))
                          TextButton.icon(
                            onPressed: () => _installment(branch, row),
                            icon: const Icon(LucideIcons.landmark),
                            label: Text(t('industry.bankTransactionId')),
                          ),
                      ],
                    ],
                  ),
                ),
              ),
          ],
          loading: () => [const CircularProgressIndicator()],
          error: (error, _) => [
            Text(error is ApiProblem ? t.errorText(error.code) : t(T.commonStatesError)),
          ],
        ),
      );
    }
    return ListView(padding: const EdgeInsets.all(16), children: children);
  }
}
