import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'industry_forms.dart';

class RecallScreen extends ConsumerStatefulWidget {
  const RecallScreen({super.key});
  @override
  ConsumerState<RecallScreen> createState() => _RecallScreenState();
}

class _RecallScreenState extends ConsumerState<RecallScreen> {
  String? _branch, _customer, _after;
  Future<void> _edit(String branch, Map<String, Object?>? recall) async {
    final saved = await editIndustry(
      context,
      title: 'nav.recall',
      path:
          '/v1/branches/$branch/recalls${recall == null ? '' : '/${industryString(recall, 'id')}/appointment'}',
      fields: recall == null
          ? const [IndustryInput('dueOn', 'industry.dueOn')]
          : const [IndustryInput('appointmentId', 'industry.appointmentId')],
      body: (values) => recall == null
          ? {'customerId': _customer, 'dueOn': values['dueOn']}
          : {'appointmentId': values['appointmentId']},
    );
    if (saved) ref.invalidate(industryListProvider);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null ||
        !config.modules.contains('recall') ||
        !config.can('recall.manage') ||
        config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final query = (
      branch: branch,
      module: 'recall',
      permission: 'recall.manage',
      path: '/v1/branches/$branch/recalls',
      listKey: 'recalls',
      after: _after,
    );
    final page = ref.watch(industryListProvider(query));
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(t('industry.recallHint')),
        Text(t('industry.mobileDateHint')),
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
        if (config.can('customer.view')) ...[
          IndustryCustomerPicker(onChanged: (id) => setState(() => _customer = id)),
          FilledButton.icon(
            onPressed: _customer == null ? null : () => _edit(branch, null),
            icon: const Icon(LucideIcons.plus),
            label: Text(t('nav.recall')),
          ),
        ],
        TextButton.icon(
          onPressed: () => context.go('/appointments'),
          icon: const Icon(LucideIcons.calendarDays),
          label: Text(t('industry.bookRecall')),
        ),
        IconButton(
          onPressed: () => ref.invalidate(industryListProvider(query)),
          icon: const Icon(LucideIcons.refreshCw),
          tooltip: t('common.guidance.reload'),
        ),
        ...page.when(
          data: (data) => [
            if (data.rows.isEmpty) Text(t('industry.empty')),
            for (final recall in data.rows)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${industryString(recall, 'customerName')} · ${industryString(recall, 'dueOn')}',
                      ),
                      recall['appointmentId'] == null
                          ? TextButton.icon(
                              onPressed: () => _edit(branch, recall),
                              icon: const Icon(LucideIcons.link),
                              label: Text(t('industry.appointmentId')),
                            )
                          : Text(t('industry.scheduled')),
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
          loading: () => [const CircularProgressIndicator()],
          error: (error, _) => [
            StateMessage(
              icon: LucideIcons.circleAlert,
              title: error is ApiProblem ? t.errorText(error.code) : t(T.commonStatesError),
              action: TextButton(
                onPressed: () => ref.invalidate(industryListProvider(query)),
                child: Text(t(T.commonActionsRetry)),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
