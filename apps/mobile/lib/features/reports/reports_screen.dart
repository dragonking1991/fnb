import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/network/api_problem.dart';
import '../../core/realtime/realtime_client.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';

Map<String, Object?> _map(Object? value) =>
    value is Map<String, Object?> ? value : throw const FormatException('report object');
String _text(Object? value) => value is String ? value : throw const FormatException('report text');
int _number(Object? value) => value is int ? value : throw const FormatException('report number');
List<Map<String, Object?>> _rows(Object? value) =>
    value is List<Object?> ? value.map(_map).toList() : throw const FormatException('report rows');

class OwnerData {
  OwnerData.fromJson(Object? value, {required bool overview}) {
    final json = _map(value);
    if (overview) {
      day = _text(json['day']);
      timezone = _text(json['timezone']);
      generatedAt = _text(json['generatedAt']);
      receipts = _number(json['netReceiptsVnd']);
      orders = _number(json['paidOrders']);
      tables = _number(json['openTables']);
    } else {
      _text(json['from']);
      _text(json['to']);
      collections = [
        for (final row in _rows(json['collections']))
          (day: _text(row['day']), method: _text(row['method']), amount: _number(row['amountVnd'])),
      ];
      shifts = [
        for (final row in _rows(json['shifts']))
          (id: _text(row['shiftId']), amount: _number(row['amountVnd'])),
      ];
      products = [
        for (final row in _rows(json['topProducts']))
          (name: _text(row['name']), quantity: _number(row['quantity'])),
      ];
      receipts = collections.fold(0, (total, row) => total + row.amount);
    }
  }

  String? day;
  String? timezone;
  String? generatedAt;
  late final int receipts;
  int? orders;
  int? tables;
  List<({String day, String method, int amount})> collections = [];
  List<({String id, int amount})> shifts = [];
  List<({String name, int quantity})> products = [];
}

typedef OwnerQuery = ({String branch, bool overview, String from, String to});
final ownerDataProvider = FutureProvider.autoDispose.family<OwnerData, OwnerQuery>((
  ref,
  query,
) async {
  final config = await ref.watch(appConfigProvider.future);
  if (!config.branches.any((branch) => branch.id == query.branch) ||
      !config.can(query.overview ? 'dashboard.view' : 'report.view') ||
      (!query.overview && !config.modules.contains('reports'))) {
    throw const ApiProblem(403, 'forbidden');
  }
  final suffix = query.overview ? 'dashboard' : 'reports/sales?from=${query.from}&to=${query.to}';
  return OwnerData.fromJson(
    await ref.watch(apiClientProvider).get('/v1/branches/${query.branch}/$suffix'),
    overview: query.overview,
  );
});

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({this.overview = false, super.key});

  final bool overview;

  @override
  ConsumerState<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends ConsumerState<ReportsScreen> with WidgetsBindingObserver {
  late DateTime _from;
  late DateTime _to;
  String? _branch;
  String? _rangeError;
  Timer? _timer;
  Timer? _debounce;
  StreamSubscription<RealtimeEvent>? _events;
  RealtimeClient? _client;
  bool _active = true;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now().toUtc();
    _from = _to = DateTime.utc(now.year, now.month, now.day);
    WidgetsBinding.instance.addObserver(this);
    _startTimer();
  }

  void _startTimer() {
    _timer?.cancel();
    if (_active && widget.overview) {
      _timer = Timer.periodic(const Duration(seconds: 30), (_) => _refresh());
    }
  }

  @override
  void didUpdateWidget(covariant ReportsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.overview != widget.overview) {
      _debounce?.cancel();
      _rangeError = null;
      _startTimer();
    }
  }

  OwnerQuery? get _query {
    final config = ref.read(appConfigProvider).value;
    if (config == null || config.branches.isEmpty) return null;
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    return (branch: branch, overview: widget.overview, from: _date(_from), to: _date(_to));
  }

  static String _date(DateTime date) => date.toIso8601String().substring(0, 10);

  void _refresh() {
    final query = _query;
    if (mounted && _active && query != null) ref.invalidate(ownerDataProvider(query));
  }

  void _connected() {
    if (_client?.status.value == RealtimeStatus.online) _refresh();
  }

  void _connect(RealtimeClient? client) {
    if (identical(_client, client)) return;
    _client?.status.removeListener(_connected);
    unawaited(_events?.cancel());
    _client = client;
    client?.status.addListener(_connected);
    _events = client?.events.listen((event) {
      if (!widget.overview || !_active || event.data['branchId'] != _query?.branch) return;
      if (!{
        'payment.succeeded',
        'order.created',
        'order.updated',
        'floor.changed',
      }.contains(event.name)) {
        return;
      }
      _debounce?.cancel();
      _debounce = Timer(const Duration(milliseconds: 350), _refresh);
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _active = state == AppLifecycleState.resumed;
    _startTimer();
    if (_active) _refresh();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _debounce?.cancel();
    _client?.status.removeListener(_connected);
    unawaited(_events?.cancel());
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<void> _pickRange() async {
    final range = await showDateRangePicker(
      context: context,
      initialDateRange: DateTimeRange(start: _from, end: _to),
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (!mounted || range == null) return;
    final from = DateTime.utc(range.start.year, range.start.month, range.start.day);
    final to = DateTime.utc(range.end.year, range.end.month, range.end.day);
    final days = to.difference(from).inDays;
    setState(() {
      if (days < 0 || days > 92) {
        _rangeError = ref.read(translatorProvider)('reports.invalidRange');
      } else {
        _from = from;
        _to = to;
        _rangeError = null;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    final query = _query;
    if (config == null ||
        query == null ||
        !config.can(widget.overview ? 'dashboard.view' : 'report.view') ||
        (!widget.overview && !config.modules.contains('reports'))) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    _connect(ref.watch(realtimeProvider));
    final data = ref.watch(ownerDataProvider(query));
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        DropdownButtonFormField<String>(
          initialValue: query.branch,
          key: ValueKey(query.branch),
          decoration: InputDecoration(labelText: t('sharedScheduling.branch')),
          items: [
            for (final branch in config.branches)
              DropdownMenuItem(value: branch.id, child: Text(branch.name)),
          ],
          onChanged: (value) => setState(() => _branch = value),
        ),
        const SizedBox(height: 12),
        Text(t(widget.overview ? 'ownerOverview.hint' : 'ownerOverview.reportHint')),
        Wrap(
          spacing: 8,
          children: [
            if (!widget.overview) ...[
              OutlinedButton.icon(
                onPressed: _pickRange,
                icon: const Icon(LucideIcons.calendar),
                label: Text('${t('reports.from')}: ${query.from}'),
              ),
              OutlinedButton.icon(
                onPressed: _pickRange,
                icon: const Icon(LucideIcons.calendar),
                label: Text('${t('reports.to')}: ${query.to}'),
              ),
            ],
            IconButton(
              tooltip: t('sharedScheduling.refresh'),
              onPressed: _refresh,
              icon: const Icon(LucideIcons.refreshCw),
            ),
          ],
        ),
        if (_rangeError != null) Text(_rangeError!),
        ...data.when<List<Widget>>(
          skipLoadingOnRefresh: false,
          loading: () => [const Center(child: CircularProgressIndicator())],
          error: (error, _) => [
            StateMessage(
              icon: LucideIcons.cloudOff,
              title: t(T.commonStatesError),
              description: switch (error) {
                ApiProblem(:final code) => t.errorText(code),
                NetworkFailure() => t(T.commonStatesOffline),
                _ => t(T.commonStatesError),
              },
              action: FilledButton(onPressed: _refresh, child: Text(t(T.commonActionsRetry))),
            ),
          ],
          data: (value) => [
            if (value.day != null) Text('${value.day} · ${value.timezone}'),
            Card(
              child: ListTile(
                leading: const Icon(LucideIcons.wallet),
                title: Text(t('reports.collections')),
                subtitle: Text(formatVnd(t.locale, value.receipts)),
              ),
            ),
            if (widget.overview) ...[
              ListTile(
                leading: const Icon(LucideIcons.receipt),
                title: Text(t('ownerOverview.paidOrders')),
                trailing: Text('${value.orders}'),
              ),
              ListTile(
                leading: const Icon(LucideIcons.layoutGrid),
                title: Text(t('ownerOverview.openTables')),
                trailing: Text('${value.tables}'),
              ),
              Text('${t('ownerOverview.updated')}: ${value.generatedAt}'),
            ] else ...[
              for (final row in value.collections)
                ListTile(
                  title: Text('${row.day} · ${t('payments.method.${row.method}')}'),
                  trailing: Text(formatVnd(t.locale, row.amount)),
                ),
              Text(t('reports.shifts'), style: Theme.of(context).textTheme.titleMedium),
              for (final row in value.shifts)
                ListTile(title: Text(row.id), subtitle: Text(formatVnd(t.locale, row.amount))),
              Text(t('reports.topProducts'), style: Theme.of(context).textTheme.titleMedium),
              for (final row in value.products)
                ListTile(title: Text(row.name), trailing: Text('${row.quantity}')),
              if (value.collections.isEmpty && value.shifts.isEmpty && value.products.isEmpty)
                Text(t(T.commonStatesEmpty)),
            ],
          ],
        ),
      ],
    );
  }
}
