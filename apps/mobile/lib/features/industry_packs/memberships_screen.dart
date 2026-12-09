import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'industry_forms.dart';

typedef MembershipQuery = ({String branch, String? after});
final membershipsProvider = FutureProvider.autoDispose
    .family<({List<Map<String, Object?>> rows, String? next}), MembershipQuery>((ref, query) async {
      final config = await ref.watch(appConfigProvider.future);
      if (!config.modules.contains('memberships') ||
          !config.can('membership.view') ||
          !config.branches.any((b) => b.id == query.branch)) {
        throw const ApiProblem(403, 'forbidden');
      }
      final result = industryMap(
        await ref
            .watch(apiClientProvider)
            .get(
              '/v1/branches/${query.branch}/memberships${query.after == null ? '' : '?after=${query.after}'}',
            ),
      );
      final rows = industryRows(result, 'memberships');
      for (final row in rows) {
        industryString(row, 'id');
        industryString(row, 'name');
        industryString(row, 'customerName');
        industryString(row, 'startsOn');
        industryString(row, 'endsOn');
        industryString(row, 'status');
        industryInt(row, 'version');
        industryInt(row, 'priceVnd');
        if (row['remaining'] != null && row['remaining'] is! int) {
          throw const FormatException('Invalid membership balance');
        }
      }
      if (result['nextCursor'] != null && result['nextCursor'] is! String) {
        throw const FormatException('Invalid membership cursor');
      }
      return (rows: rows, next: result['nextCursor'] as String?);
    });

class MembershipsScreen extends ConsumerStatefulWidget {
  const MembershipsScreen({super.key});
  @override
  ConsumerState<MembershipsScreen> createState() => _MembershipsScreenState();
}

class _MembershipsScreenState extends ConsumerState<MembershipsScreen> {
  String? _branch, _after, _customer;
  Future<void> _sell(String branch) async {
    if (_customer == null) return;
    final saved = await editIndustry(
      context,
      title: 'nav.memberships',
      path: '/v1/branches/$branch/memberships',
      fields: const [
        IndustryInput('name', 'industry.name'),
        IndustryInput('priceVnd', 'industry.priceVnd', number: true),
        IndustryInput(
          'kind',
          'industry.kind',
          value: 'sessions',
          options: {'sessions': 'industry.sessions', 'time': 'industry.time'},
        ),
        IndustryInput('sessions', 'industry.sessions', number: true),
        IndustryInput('startsOn', 'industry.startsOn', type: IndustryInputType.date),
        IndustryInput('endsOn', 'industry.endsOn', type: IndustryInputType.date),
      ],
      body: (values) => {
        'customerId': _customer,
        'name': values['name'],
        'kind': values['kind'],
        'sessions': values['kind'] == 'time' ? null : industryNumber(values, 'sessions'),
        'priceVnd': industryNumber(values, 'priceVnd'),
        'startsOn': values['startsOn'],
        'endsOn': values['endsOn'],
      },
    );
    if (saved) ref.invalidate(membershipsProvider);
  }

  Future<void> _freeze(String branch, Map<String, Object?> row) async {
    final saved = await editIndustry(
      context,
      title: 'industry.freeze',
      path: '/v1/branches/$branch/memberships/${row['id']}/freezes',
      fields: const [
        IndustryInput('startsOn', 'industry.startsOn', type: IndustryInputType.date),
        IndustryInput('endsOn', 'industry.endsOn', type: IndustryInputType.date),
        IndustryInput('reason', 'industry.reason'),
      ],
      body: (values) => {
        'version': row['version'],
        'startsOn': values['startsOn'],
        'endsOn': values['endsOn'],
        'reason': values['reason'],
      },
    );
    if (saved) ref.invalidate(membershipsProvider);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null ||
        !config.modules.contains('memberships') ||
        !config.can('membership.view') ||
        config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final page = ref.watch(membershipsProvider((branch: branch, after: _after)));
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(t('industry.membershipHint')),
        DropdownButtonFormField<String>(
          key: ValueKey(branch),
          initialValue: branch,
          decoration: InputDecoration(labelText: t('common.labels.branch')),
          items: [
            for (final b in config.branches) DropdownMenuItem(value: b.id, child: Text(b.name)),
          ],
          onChanged: (value) => setState(() {
            _branch = value;
            _after = null;
          }),
        ),
        if (config.can('membership.sell') && config.can('customer.view')) ...[
          IndustryCustomerPicker(onChanged: (id) => setState(() => _customer = id)),
          FilledButton.icon(
            onPressed: _customer == null ? null : () => _sell(branch),
            icon: const Icon(LucideIcons.plus),
            label: Text(t('nav.memberships')),
          ),
        ],
        IconButton(
          onPressed: () => ref.invalidate(membershipsProvider),
          icon: const Icon(LucideIcons.refreshCw),
          tooltip: t('common.guidance.reload'),
        ),
        ...page.when(
          data: (data) => [
            if (data.rows.isEmpty) Text(t('industry.empty')),
            for (final row in data.rows)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${row['name']} · ${row['customerName']}'),
                      Text(
                        '${row['startsOn']} — ${row['endsOn']} · ${row['remaining'] ?? t('industry.unlimited')}',
                      ),
                      Text(t('industry.${row['status']}')),
                      if (config.can('membership.freeze') &&
                          {'active', 'not_started'}.contains(row['status']))
                        TextButton.icon(
                          onPressed: () => _freeze(branch, row),
                          icon: const Icon(LucideIcons.pause),
                          label: Text(t('industry.freeze')),
                        ),
                    ],
                  ),
                ),
              ),
            if (data.next != null)
              TextButton(
                onPressed: () => setState(() => _after = data.next),
                child: Text(t('industry.nextPage')),
              ),
            if (_after != null)
              TextButton(
                onPressed: () => setState(() => _after = null),
                child: Text(t('industry.firstPage')),
              ),
          ],
          loading: () => [const Center(child: CircularProgressIndicator())],
          error: (error, _) => [
            StateMessage(
              icon: LucideIcons.circleAlert,
              title: error is ApiProblem ? t.errorText(error.code) : t(T.commonStatesError),
              action: TextButton(
                onPressed: () => ref.invalidate(membershipsProvider),
                child: Text(t(T.commonActionsRetry)),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
