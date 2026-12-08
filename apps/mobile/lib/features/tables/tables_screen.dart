import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import 'table_qr_scanner.dart';

class TableInfo {
  const TableInfo({
    required this.id,
    required this.name,
    required this.areaName,
    required this.seats,
    required this.status,
  });

  factory TableInfo.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('table');
    final id = json['id'];
    final name = json['name'];
    final seats = json['seats'];
    final status = json['status'];
    final area = json['areaName'];
    if (id is! String || name is! String || seats is! int || status is! String) {
      throw const FormatException('table fields');
    }
    return TableInfo(
      id: id,
      name: name,
      areaName: area is String ? area : null,
      seats: seats,
      status: status,
    );
  }

  final String id;
  final String name;
  final String? areaName;
  final int seats;
  final String status;
}

final _uuid = RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

final tablesProvider = FutureProvider.family<List<TableInfo>, String>((ref, branchId) async {
  if (!_uuid.hasMatch(branchId)) throw ArgumentError.value(branchId, 'branchId');
  final json = await ref.watch(apiClientProvider).get('/v1/branches/$branchId/tables');
  if (json is! List<Object?>) throw const FormatException('tables');
  return json.map(TableInfo.fromJson).toList();
});

const _busyStatuses = {'occupied', 'awaiting_payment'};

const Map<String, IconData> _statusIcons = {
  'available': LucideIcons.circleCheck,
  'occupied': LucideIcons.utensilsCrossed,
  'awaiting_payment': LucideIcons.wallet,
  'reserved': LucideIcons.armchair,
};

/// Live table map: refreshed by realtime order/payment/floor events.
class TablesScreen extends ConsumerStatefulWidget {
  const TablesScreen({super.key});

  @override
  ConsumerState<TablesScreen> createState() => _TablesScreenState();
}

class _TablesScreenState extends ConsumerState<TablesScreen> {
  String? _selectedBranch;
  // Branch on screen, refreshed by the realtime listener.
  String? _shownBranch;
  String? _area;
  StreamSubscription<RealtimeEvent>? _events;
  RealtimeClient? _client;

  static const _refreshOn = {
    'order.created',
    'order.updated',
    'qr.order_requested',
    'payment.succeeded',
    'floor.changed',
  };

  @override
  void initState() {
    super.initState();
    ref.listenManual(realtimeProvider, (_, client) => _subscribe(client), fireImmediately: true);
  }

  void _subscribe(RealtimeClient? client) {
    _client?.status.removeListener(_reconnected);
    _client = client;
    client?.status.addListener(_reconnected);
    unawaited(_events?.cancel());
    _events = client?.events.where((e) => _refreshOn.contains(e.name)).listen((event) {
      final branch = _shownBranch;
      // Staff covering several branches hear all of them; only the one on screen matters.
      final from = event.data['branchId'];
      if (branch != null && (from is! String || from == branch)) {
        ref.invalidate(tablesProvider(branch));
      }
    });
  }

  void _reconnected() {
    final branch = _shownBranch;
    if (_client?.status.value == RealtimeStatus.online && branch != null) {
      ref.invalidate(tablesProvider(branch));
    }
  }

  @override
  void dispose() {
    unawaited(_events?.cancel());
    _client?.status.removeListener(_reconnected);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).requireValue;
    if (config.branches.isEmpty) {
      return StateMessage(
        icon: LucideIcons.store,
        title: t(T.posNoAccess),
        description: t('common.guidance.noAccess'),
      );
    }
    final branchId = config.branches.any((b) => b.id == _selectedBranch)
        ? _selectedBranch!
        : config.branches.first.id;
    _shownBranch = branchId;
    final tables = ref.watch(tablesProvider(branchId));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (config.modules.contains('qr_ordering') &&
            config.can(Perm.tableView) &&
            (config.can(Perm.orderView) || config.can(Perm.orderCreate)))
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s4),
            child: TableQrScanButton(branchId: branchId),
          ),
        if (config.branches.length > 1)
          Padding(
            padding: const EdgeInsets.fromLTRB(FnbSpacing.s4, FnbSpacing.s3, FnbSpacing.s4, 0),
            child: SegmentedButton<String>(
              segments: [
                for (final branch in config.branches)
                  ButtonSegment(value: branch.id, label: Text(branch.name)),
              ],
              selected: {branchId},
              onSelectionChanged: (selection) => setState(() {
                _selectedBranch = selection.first;
                _area = null;
              }),
            ),
          ),
        Expanded(
          child: tables.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (_, _) => StateMessage(
              icon: LucideIcons.cloudOff,
              title: t(T.commonStatesError),
              description: t('common.guidance.loadFailure'),
              action: FilledButton.icon(
                onPressed: () => ref.invalidate(tablesProvider(branchId)),
                icon: const Icon(LucideIcons.refreshCw),
                label: Text(t(T.commonActionsRetry)),
              ),
            ),
            data: (list) => _TableGrid(
              branchId: branchId,
              tables: list,
              area: _area,
              onArea: (area) => setState(() => _area = area),
              onRefresh: () => ref.refresh(tablesProvider(branchId).future),
            ),
          ),
        ),
      ],
    );
  }
}

class _TableGrid extends ConsumerWidget {
  const _TableGrid({
    required this.branchId,
    required this.tables,
    required this.area,
    required this.onArea,
    required this.onRefresh,
  });

  final String branchId;
  final List<TableInfo> tables;
  final String? area;
  final ValueChanged<String?> onArea;
  final Future<Object?> Function() onRefresh;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    if (tables.isEmpty) {
      return StateMessage(
        icon: LucideIcons.layoutGrid,
        title: t(T.tablesEmpty),
        description: t('common.guidance.noTables'),
        action: FilledButton.icon(
          onPressed: () => ref.invalidate(tablesProvider(branchId)),
          icon: const Icon(LucideIcons.refreshCw),
          label: Text(t('common.guidance.reload')),
        ),
      );
    }
    final areas = {for (final table in tables) table.areaName}.whereType<String>().toList();
    // A renamed or deleted area (live floor changes) falls back to all tables.
    final selected = areas.contains(area) ? area : null;
    final visible = selected == null
        ? tables
        : tables.where((table) => table.areaName == selected).toList();
    return RefreshIndicator(
      onRefresh: onRefresh,
      child: CustomScrollView(
        slivers: [
          if (areas.length > 1)
            SliverToBoxAdapter(
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(FnbSpacing.s4, FnbSpacing.s3, FnbSpacing.s4, 0),
                child: Row(
                  children: [
                    ChoiceChip(
                      label: Text(t(T.tablesAllAreas)),
                      selected: selected == null,
                      onSelected: (_) => onArea(null),
                    ),
                    for (final name in areas) ...[
                      const SizedBox(width: FnbSpacing.s2),
                      ChoiceChip(
                        label: Text(name),
                        selected: selected == name,
                        onSelected: (_) => onArea(name),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          SliverPadding(
            padding: const EdgeInsets.all(FnbSpacing.s4),
            sliver: SliverGrid.builder(
              gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                maxCrossAxisExtent: 200,
                mainAxisExtent: 128,
                crossAxisSpacing: FnbSpacing.s3,
                mainAxisSpacing: FnbSpacing.s3,
              ),
              itemCount: visible.length,
              itemBuilder: (context, index) =>
                  _TableCard(branchId: branchId, table: visible[index]),
            ),
          ),
        ],
      ),
    );
  }
}

class _TableCard extends ConsumerWidget {
  const _TableCard({required this.branchId, required this.table});

  final String branchId;
  final TableInfo table;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final statusLabel = t('tables.status.${table.status}');
    final config = ref.watch(appConfigProvider).value;
    final canOrder = config != null && config.can(Perm.orderCreate) && config.can(Perm.menuView);
    final canBill = config != null && config.can(Perm.orderView);
    // A busy table opens its bill (order more from there); a free one the composer.
    final route = canBill && _busyStatuses.contains(table.status)
        ? '/bill/$branchId/${table.id}'
        : canOrder
        ? '/order/$branchId/${table.id}'
        : null;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: route != null
            ? () => unawaited(context.push(route))
            : () =>
                  ScaffoldMessenger.of(context)
                      .showSnackBar(SnackBar(content: Text(t('common.guidance.noAccess')))),
        child: Padding(
          padding: const EdgeInsets.all(FnbSpacing.s3),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                table.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: FnbTypeScale.xl2, fontWeight: FontWeight.w700),
              ),
              Text(t.plural('tables.seats', table.seats), style: TextStyle(color: palette.fgMuted)),
              const Spacer(),
              StatusBadge(
                tone: kTableStatusTones[table.status] ?? FnbTone.neutral,
                icon: _statusIcons[table.status] ?? LucideIcons.circleQuestionMark,
                label: statusLabel,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
