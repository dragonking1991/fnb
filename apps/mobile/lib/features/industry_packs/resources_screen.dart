import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'industry_forms.dart';

final managedResourcesProvider = FutureProvider.autoDispose
    .family<({List<Map<String, Object?>> rows, String timezone}), String>((ref, branch) async {
      final config = await ref.watch(appConfigProvider.future);
      if (!config.modules.contains('appointments') ||
          !config.can('resource.view') ||
          !config.branches.any((b) => b.id == branch)) {
        throw const ApiProblem(403, 'forbidden');
      }
      final result = industryMap(
        await ref.watch(apiClientProvider).get('/v1/branches/$branch/resources'),
      );
      final rows = industryRows(result, 'resources');
      for (final row in rows) {
        industryString(row, 'id');
        industryString(row, 'name');
        industryString(row, 'kind');
        industryInt(row, 'version');
        if (row['isActive'] is! bool) throw const FormatException('Invalid resource');
      }
      return (rows: rows, timezone: industryString(result, 'timezone'));
    });

class ResourcesScreen extends ConsumerStatefulWidget {
  const ResourcesScreen({this.trainers = false, super.key});
  final bool trainers;
  @override
  ConsumerState<ResourcesScreen> createState() => _ResourcesScreenState();
}

class _ResourcesScreenState extends ConsumerState<ResourcesScreen> {
  String? _branch;
  Future<void> _edit(String branch, Map<String, Object?>? row) async {
    final saved = await editIndustry(
      context,
      title: 'terms.resource',
      path: '/v1/branches/$branch/resources${row == null ? '' : '/${row['id']}'}',
      patch: row != null,
      fields: [
        IndustryInput(
          'name',
          'industry.name',
          value: row == null ? '' : industryString(row, 'name'),
        ),
        IndustryInput(
          'kind',
          'sharedScheduling.kind',
          value: row == null ? (widget.trainers ? 'person' : 'room') : industryString(row, 'kind'),
          options: const {
            'person': 'sharedScheduling.kinds.person',
            'room': 'sharedScheduling.kinds.room',
            'chair': 'sharedScheduling.kinds.chair',
            'equipment': 'sharedScheduling.kinds.equipment',
          },
        ),
        IndustryInput(
          'isActive',
          'sharedScheduling.active',
          value: row?['isActive'] == false ? 'false' : 'true',
          options: const {'true': 'sharedScheduling.active', 'false': 'sharedScheduling.inactive'},
        ),
      ],
      body: (values) => {
        'name': values['name'],
        'kind': values['kind'],
        'isActive': values['isActive'] == 'true',
        if (row != null) 'version': row['version'],
      },
    );
    if (saved) ref.invalidate(managedResourcesProvider);
  }

  Future<void> _recurring(String branch, Map<String, Object?> row) async {
    final saved = await editIndustry(
      context,
      title: 'industry.recurring',
      path: '/v1/branches/$branch/resources/${row['id']}/recurring-availability',
      put: true,
      fields: const [
        IndustryInput('from', 'industry.from', type: IndustryInputType.date),
        IndustryInput('to', 'industry.to', type: IndustryInputType.date),
        IndustryInput('startTime', 'industry.startTime', type: IndustryInputType.time),
        IndustryInput('endTime', 'industry.endTime', type: IndustryInputType.time),
        IndustryInput('weekdays', 'industry.weekdays', type: IndustryInputType.weekdays),
      ],
      body: (values) => {
        'version': row['version'],
        'from': values['from'],
        'to': values['to'],
        'startTime': values['startTime'],
        'endTime': values['endTime'],
        'weekdays': (values['weekdays'] ?? '')
            .split(',')
            .map((day) => int.parse(day.trim()))
            .toList(),
      },
    );
    if (saved) ref.invalidate(managedResourcesProvider);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null ||
        !config.modules.contains('appointments') ||
        !config.can('resource.view') ||
        config.branches.isEmpty ||
        (widget.trainers &&
            (!config.modules.contains('trainer_shifts') || !config.can('trainer_shift.manage')))) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    final page = ref.watch(managedResourcesProvider(branch));
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(t('industry.recurringHint')),
        Text(t('industry.mobileDateHint')),
        DropdownButtonFormField<String>(
          key: ValueKey(branch),
          initialValue: branch,
          decoration: InputDecoration(labelText: t('common.labels.branch')),
          items: [
            for (final b in config.branches) DropdownMenuItem(value: b.id, child: Text(b.name)),
          ],
          onChanged: (value) => setState(() => _branch = value),
        ),
        if (config.can('resource.manage'))
          FilledButton.icon(
            onPressed: () => _edit(branch, null),
            icon: const Icon(LucideIcons.plus),
            label: Text(t('sharedScheduling.addResource')),
          ),
        IconButton(
          onPressed: () => ref.invalidate(managedResourcesProvider),
          icon: const Icon(LucideIcons.refreshCw),
          tooltip: t('common.guidance.reload'),
        ),
        ...page.when(
          data: (data) => [
            Text(t('sharedScheduling.timezone', {'timezone': data.timezone})),
            for (final row in data.rows.where((r) => !widget.trainers || r['kind'] == 'person'))
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(industryString(row, 'name')),
                      Text(t('sharedScheduling.kinds.${row['kind']}')),
                      if (config.can('resource.manage')) ...[
                        TextButton.icon(
                          onPressed: () => _edit(branch, row),
                          icon: const Icon(LucideIcons.pencil),
                          label: Text(t(T.commonActionsEdit)),
                        ),
                        TextButton.icon(
                          onPressed: () => _recurring(branch, row),
                          icon: const Icon(LucideIcons.calendarDays),
                          label: Text(t('industry.recurring')),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
          ],
          loading: () => [const Center(child: CircularProgressIndicator())],
          error: (error, _) => [
            StateMessage(
              icon: LucideIcons.circleAlert,
              title: error is ApiProblem ? t.errorText(error.code) : t(T.commonStatesError),
              action: TextButton(
                onPressed: () => ref.invalidate(managedResourcesProvider),
                child: Text(t(T.commonActionsRetry)),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
