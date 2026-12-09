import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/plain_text.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import '../customers/customers.dart';
import '../industry_packs/industry_forms.dart';
import 'appointments.dart';

const _knownErrors = {
  'stale_version',
  'resource_inactive',
  'outside_resource_availability',
  'appointment_overlap',
  'appointment_not_booked',
  'invalid_appointment_transition',
  'appointment_not_started',
  'treatment_package_unavailable',
};

String _message(Translator t, Object error) => switch (error) {
  ApiProblem(:final detail?) when _knownErrors.contains(detail) => t(
    'sharedScheduling.errors.$detail',
  ),
  ApiProblem(:final code) => t.errorText(code),
  NetworkFailure() => t(T.commonStatesOffline),
  _ => t(T.commonStatesError),
};

String _time(DateTime at) => DateFormat('HH:mm').format(at.toLocal());
String _formatDay(DateTime at) => DateFormat('dd/MM/yyyy').format(at);
DateTime _midnight(DateTime at) => DateTime(at.year, at.month, at.day);

class AppointmentsScreen extends ConsumerStatefulWidget {
  const AppointmentsScreen({super.key});

  @override
  ConsumerState<AppointmentsScreen> createState() => _AppointmentsScreenState();
}

class _AppointmentsScreenState extends ConsumerState<AppointmentsScreen>
    with WidgetsBindingObserver {
  String? _branch;
  String? _resource;
  String? _after;
  DateTime _day = _midnight(DateTime.now());
  Timer? _debounce;
  StreamSubscription<RealtimeEvent>? _events;
  RealtimeClient? _client;
  bool _active = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _client?.status.removeListener(_connected);
    unawaited(_events?.cancel());
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _active = state == AppLifecycleState.resumed;
    if (_active) _refresh();
  }

  String? _currentBranch(AppConfig? config) {
    if (config == null || config.branches.isEmpty) return null;
    return config.branches.any((b) => b.id == _branch) ? _branch : config.branches.first.id;
  }

  AppointmentQuery? get _query {
    final branch = _currentBranch(ref.read(appConfigProvider).value);
    if (branch == null) return null;
    return (
      branch: branch,
      from: _day,
      to: DateTime(_day.year, _day.month, _day.day + 1),
      resource: _resource,
      after: _after,
    );
  }

  void _refresh() {
    final query = _query;
    if (!mounted || !_active || query == null) return;
    ref.invalidate(appointmentsProvider(query));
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
      if (event.name != 'appointment.changed' || event.data['branchId'] != _query?.branch) return;
      _debounce?.cancel();
      _debounce = Timer(const Duration(milliseconds: 350), _refresh);
    });
  }

  void _setDay(DateTime day) => setState(() {
    _day = _midnight(day);
    _after = null;
  });

  Future<void> _pickDay() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _day,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (picked != null && mounted) _setDay(picked);
  }

  Future<void> _openEditor(String branch, [Appointment? appointment]) async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => _BookingEditor(branch: branch, day: _day, appointment: appointment),
      ),
    );
    if (saved == true && mounted) {
      if (appointment == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(ref.read(translatorProvider)('sharedScheduling.saved'))),
        );
      }
      _refresh();
    }
  }

  Future<void> _changeStatus(
    String branch,
    Appointment appointment,
    String status, {
    String? treatmentPackageId,
    String? membershipId,
  }) async {
    final t = ref.read(translatorProvider);
    final messenger = ScaffoldMessenger.of(context);
    if (status == 'cancelled' || status == 'no_show') {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          content: Text(
            t('sharedScheduling.confirmStatus', {'status': t('sharedScheduling.statuses.$status')}),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialog).pop(false),
              child: Text(t(T.commonActionsCancel)),
            ),
            FilledButton(
              onPressed: () => Navigator.of(dialog).pop(true),
              child: Text(t(T.commonActionsConfirm)),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
    }
    try {
      Appointment.fromJson(
        await ref
            .read(apiClientProvider)
            .post(
              '/v1/branches/$branch/appointments/${appointment.id}/status',
              body: {
                'version': appointment.version,
                'status': status,
                'treatmentPackageId': ?treatmentPackageId,
                'membershipId': ?membershipId,
              },
            ),
      );
      messenger.showSnackBar(SnackBar(content: Text(t('sharedScheduling.saved'))));
    } on ApiProblem catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(_message(t, error))));
    } on NetworkFailure catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(_message(t, error))));
    } on FormatException catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(_message(t, error))));
    }
    _refresh();
  }

  Future<({String? packageId, String? membershipId})?> _chooseTreatmentPackage(
    String branch,
    Appointment appointment,
  ) async {
    final t = ref.read(translatorProvider);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final config = ref.read(appConfigProvider).value!;
      var packages = <TreatmentPackageChoice>[];
      if (config.can('treatment_package.view')) {
        final response = await ref
            .read(apiClientProvider)
            .get(
              '/v1/branches/$branch/treatment-packages?customerId=${appointment.customerId}&limit=50',
            );
        if (response case {'packages': final List<Object?> rows}) {
          packages = rows
              .where((row) => row is Map && row['status'] == 'active')
              .map(TreatmentPackageChoice.fromJson)
              .toList(growable: false);
        } else {
          throw const FormatException('Invalid treatment package list');
        }
      }
      final memberships = config.can('membership.view')
          ? industryRows(
              await ref
                  .read(apiClientProvider)
                  .get(
                    '/v1/branches/$branch/memberships?customerId=${appointment.customerId}&limit=50',
                  ),
              'memberships',
            ).where((row) => row['status'] == 'active').toList()
          : <Map<String, Object?>>[];
      if (packages.isEmpty && memberships.isEmpty) return (packageId: null, membershipId: null);
      if (!mounted) return null;
      return await showModalBottomSheet<({String? packageId, String? membershipId})>(
        context: context,
        showDragHandle: true,
        builder: (sheet) => SafeArea(
          child: ListView(
            shrinkWrap: true,
            children: [
              ListTile(title: Text(t('treatmentPackages.selectPackage'))),
              ListTile(
                leading: const Icon(LucideIcons.circleCheck),
                title: Text(t('treatmentPackages.noPackage')),
                onTap: () => Navigator.of(sheet).pop((packageId: null, membershipId: null)),
              ),
              for (final package in packages)
                ListTile(
                  leading: const Icon(LucideIcons.bookOpen),
                  title: Text(package.name),
                  subtitle: Text(
                    '${package.sessionsRemaining}/${package.sessions} ${t('treatmentPackages.sessions')}',
                  ),
                  onTap: () => Navigator.of(sheet).pop((packageId: package.id, membershipId: null)),
                ),
              for (final row in memberships)
                ListTile(
                  leading: const Icon(LucideIcons.bookOpen),
                  title: Text(industryString(row, 'name')),
                  subtitle: Text(
                    '${t('nav.memberships')} · ${row['remaining'] ?? t('industry.unlimited')}',
                  ),
                  onTap: () =>
                      Navigator.of(sheet)
                          .pop((packageId: null, membershipId: industryString(row, 'id'))),
                ),
            ],
          ),
        ),
      );
    } on ApiProblem catch (error) {
      if (mounted) messenger.showSnackBar(SnackBar(content: Text(_message(t, error))));
    } on NetworkFailure catch (error) {
      if (mounted) messenger.showSnackBar(SnackBar(content: Text(_message(t, error))));
    } on FormatException catch (error) {
      if (mounted) messenger.showSnackBar(SnackBar(content: Text(_message(t, error))));
    }
    return null;
  }

  Future<void> _actions(AppConfig config, String branch, Appointment appointment) async {
    final t = ref.read(translatorProvider);
    final statuses = config.can('appointment.edit')
        ? nextStatuses(appointment, DateTime.now())
        : const <String>[];
    final reschedule = canBook(config) && appointment.status == 'booked';
    if (statuses.isEmpty && !reschedule) return;
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (sheet) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            ListTile(
              title: Text(t('sharedScheduling.changeStatus')),
              subtitle: Text(t('sharedScheduling.statusHint')),
            ),
            for (final status in statuses)
              ListTile(
                leading: Icon(_statusIcon(status)),
                title: Text(t('sharedScheduling.statuses.$status')),
                onTap: () => Navigator.of(sheet).pop(status),
              ),
            if (reschedule)
              ListTile(
                leading: const Icon(LucideIcons.calendarClock),
                title: Text(t('sharedScheduling.reschedule')),
                onTap: () => Navigator.of(sheet).pop('reschedule'),
              ),
          ],
        ),
      ),
    );
    if (choice == null || !mounted) return;
    if (choice == 'checked_in' &&
        (config.can('treatment_package.view') || config.can('membership.view'))) {
      final packageId = await _chooseTreatmentPackage(branch, appointment);
      if (packageId == null || !mounted) return;
      await _changeStatus(
        branch,
        appointment,
        choice,
        treatmentPackageId: packageId.packageId,
        membershipId: packageId.membershipId,
      );
      return;
    }
    if (choice == 'reschedule') {
      await _openEditor(branch, appointment);
    } else {
      await _changeStatus(branch, appointment, choice);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    final branch = _currentBranch(config);
    if (config == null || branch == null || !canViewAppointments(config, branch)) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    _connect(ref.watch(realtimeProvider));
    final query = _query!;
    final page = ref.watch(appointmentsProvider(query));
    final resources = config.can('resource.view') ? ref.watch(resourcesProvider(branch)) : null;
    final names = {for (final r in resources?.value ?? const <Resource>[]) r.id: r.name};
    final today = _midnight(DateTime.now());
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(t('sharedScheduling.mobileHint')),
        if (page.value?.timezone case final timezone?)
          Text(
            t('sharedScheduling.deviceTimeWarning', {'timezone': timezone}),
            style: Theme.of(context).textTheme.bodySmall,
          ),
        const SizedBox(height: 8),
        if (config.branches.length > 1)
          DropdownButtonFormField<String>(
            key: ValueKey(branch),
            initialValue: branch,
            decoration: InputDecoration(labelText: t('sharedScheduling.branch')),
            items: [
              for (final b in config.branches) DropdownMenuItem(value: b.id, child: Text(b.name)),
            ],
            onChanged: (value) => setState(() {
              _branch = value;
              _resource = null;
              _after = null;
            }),
          ),
        Row(
          children: [
            IconButton(
              tooltip: t('sharedScheduling.previousDay'),
              onPressed: () => _setDay(DateTime(_day.year, _day.month, _day.day - 1)),
              icon: const Icon(LucideIcons.chevronLeft),
            ),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _pickDay,
                icon: const Icon(LucideIcons.calendarDays),
                label: Text(
                  _day == today
                      ? '${t('sharedScheduling.today')} · ${_formatDay(_day)}'
                      : _formatDay(_day),
                ),
              ),
            ),
            IconButton(
              tooltip: t('sharedScheduling.nextDay'),
              onPressed: () => _setDay(DateTime(_day.year, _day.month, _day.day + 1)),
              icon: const Icon(LucideIcons.chevronRight),
            ),
          ],
        ),
        if (resources?.value case final list? when list.isNotEmpty)
          DropdownButtonFormField<String?>(
            key: ValueKey('resource-$branch-$_resource'),
            initialValue: list.any((r) => r.id == _resource) ? _resource : null,
            decoration: InputDecoration(labelText: t('sharedScheduling.resource')),
            items: [
              DropdownMenuItem(value: null, child: Text(t('sharedScheduling.allResources'))),
              for (final r in list) DropdownMenuItem(value: r.id, child: Text(r.name)),
            ],
            onChanged: (value) => setState(() {
              _resource = value;
              _after = null;
            }),
          ),
        Wrap(
          spacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            if (canBook(config))
              FilledButton.icon(
                onPressed: () => _openEditor(branch),
                icon: const Icon(LucideIcons.calendarPlus),
                label: Text(t('sharedScheduling.addAppointment')),
              ),
            if (config.can('appointment.edit') && !canBook(config))
              Text(t('sharedScheduling.bookingPermissions')),
            IconButton(
              onPressed: _refresh,
              tooltip: t('sharedScheduling.refresh'),
              icon: const Icon(LucideIcons.refreshCw),
            ),
          ],
        ),
        ...page.when(
          skipLoadingOnRefresh: false,
          loading: () => const [
            Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            ),
          ],
          error: (error, _) => [
            StateMessage(
              icon: LucideIcons.cloudOff,
              title: t(T.commonStatesError),
              description: _message(t, error),
              action: FilledButton.icon(
                onPressed: _refresh,
                icon: const Icon(LucideIcons.refreshCw),
                label: Text(t(T.commonActionsRetry)),
              ),
            ),
          ],
          data: (data) => [
            if (data.appointments.isEmpty)
              StateMessage(icon: LucideIcons.calendar, title: t('sharedScheduling.noAppointments')),
            for (final appointment in data.appointments)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: Icon(_statusIcon(appointment.status)),
                title: Row(
                  children: [
                    Text('${_time(appointment.startsAt)}–${_time(appointment.endsAt)} · '),
                    Expanded(child: _CustomerName(appointment.customerId)),
                  ],
                ),
                subtitle: Text(
                  '${names[appointment.resourceId] ?? t('sharedScheduling.unknownResource')}'
                  ' · ${t('sharedScheduling.statuses.${appointment.status}')}'
                  '${appointment.online ? ' · ${t('sharedScheduling.online')}' : ''}',
                ),
                trailing: config.can('appointment.edit') ? const Icon(LucideIcons.ellipsis) : null,
                onTap: config.can('appointment.edit')
                    ? () => _actions(config, branch, appointment)
                    : null,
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

IconData _statusIcon(String status) => switch (status) {
  'checked_in' => LucideIcons.userCheck,
  'completed' => LucideIcons.circleCheck,
  'cancelled' => LucideIcons.circleX,
  'no_show' => LucideIcons.userX,
  _ => LucideIcons.clock,
};

class _CustomerName extends ConsumerWidget {
  const _CustomerName(this.id);

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    final name = config != null && config.can('customer.view')
        ? ref.watch(appointmentCustomerProvider(id)).value?.name
        : null;
    return Text(name ?? t('sharedScheduling.unknownCustomer'), overflow: TextOverflow.ellipsis);
  }
}

const _durations = [15, 30, 45, 60, 90, 120, 180, 240];

class _BookingEditor extends ConsumerStatefulWidget {
  const _BookingEditor({required this.branch, required this.day, this.appointment});

  final String branch;
  final DateTime day;
  final Appointment? appointment;

  @override
  ConsumerState<_BookingEditor> createState() => _BookingEditorState();
}

class _BookingEditorState extends ConsumerState<_BookingEditor> {
  final _search = TextEditingController();
  List<Customer> _choices = const [];
  String? _customer;
  String? _resource;
  late DateTime _date;
  late TimeOfDay _start;
  int _minutes = 60;
  bool _busy = false;
  bool _searching = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    final appointment = widget.appointment;
    if (appointment == null) {
      final now = DateTime.now();
      _date = widget.day;
      _start = TimeOfDay(hour: now.hour + 1 > 23 ? 23 : now.hour + 1, minute: 0);
    } else {
      final start = appointment.startsAt.toLocal();
      _date = _midnight(start);
      _start = TimeOfDay.fromDateTime(start);
      final length = appointment.endsAt.difference(appointment.startsAt).inMinutes;
      _minutes = _durations.contains(length) ? length : 60;
      _customer = appointment.customerId;
      _resource = appointment.resourceId;
    }
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  bool get _stale => _error is ApiProblem && (_error! as ApiProblem).detail == 'stale_version';

  Future<void> _find() async {
    final q = sanitizePlainText(_search.text);
    setState(() => _searching = true);
    try {
      final params = Uri(queryParameters: {'q': q, 'limit': '20'}).query.replaceAll('+', '%20');
      final page = CustomerPage.fromJson(
        await ref.read(apiClientProvider).get('/v1/customers?$params'),
      );
      if (mounted) {
        setState(() {
          _choices = page.customers;
          _error = null;
        });
      }
    } on ApiProblem catch (error) {
      if (mounted) setState(() => _error = error);
    } on NetworkFailure catch (error) {
      if (mounted) setState(() => _error = error);
    } on FormatException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _searching = false);
    }
  }

  Future<void> _save() async {
    final t = ref.read(translatorProvider);
    final config = ref.read(appConfigProvider).value;
    if (_busy) return;
    if (config == null || !canBook(config) || !canViewAppointments(config, widget.branch)) {
      setState(() => _error = const ApiProblem(403, 'forbidden'));
      return;
    }
    if (_customer == null || _resource == null) {
      setState(() => _error = t(T.errorsValidationFailed));
      return;
    }
    final start = DateTime(_date.year, _date.month, _date.day, _start.hour, _start.minute);
    final appointment = widget.appointment;
    final body = {
      'customerId': _customer,
      'resourceId': _resource,
      'startsAt': start.toUtc().toIso8601String(),
      'endsAt': start.add(Duration(minutes: _minutes)).toUtc().toIso8601String(),
      if (appointment != null) 'version': appointment.version,
    };
    setState(() {
      _busy = true;
      _error = null;
    });
    final api = ref.read(apiClientProvider);
    final base = '/v1/branches/${widget.branch}/appointments';
    try {
      Appointment.fromJson(
        appointment == null
            ? await api.post(base, body: body)
            : await api.patch('$base/${appointment.id}', body: body),
      );
      if (mounted) Navigator.of(context).pop(true);
    } on ApiProblem catch (error) {
      if (mounted) setState(() => _error = error);
    } on NetworkFailure {
      if (mounted) setState(() => _error = t('sharedScheduling.unknownOutcome'));
    } on FormatException {
      if (mounted) setState(() => _error = t('sharedScheduling.unknownOutcome'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    final allowed = config != null && canBook(config) && canViewAppointments(config, widget.branch);
    final resources = allowed ? ref.watch(resourcesProvider(widget.branch)) : null;
    final active = [
      for (final r in resources?.value ?? const <Resource>[])
        if (r.isActive || r.id == _resource) r,
    ];
    final selected = _customer;
    final editable = allowed && !_busy && !_stale;
    return PopScope(
      canPop: !_busy,
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            t(
              widget.appointment == null
                  ? 'sharedScheduling.addAppointment'
                  : 'sharedScheduling.reschedule',
            ),
          ),
        ),
        body: !allowed
            ? StateMessage(icon: LucideIcons.lock, title: t('sharedScheduling.bookingPermissions'))
            : SingleChildScrollView(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (_error != null)
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          _error is String ? _error! as String : _message(t, _error!),
                          style: TextStyle(color: Theme.of(context).colorScheme.error),
                        ),
                      ),
                    Text(
                      t('sharedScheduling.selectCustomer'),
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                    if (selected != null)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: const Icon(LucideIcons.userCheck),
                        title: _choices.any((c) => c.id == selected)
                            ? Text(_choices.firstWhere((c) => c.id == selected).name)
                            : _CustomerName(selected),
                      ),
                    TextField(
                      controller: _search,
                      enabled: editable,
                      maxLength: 120,
                      textInputAction: TextInputAction.search,
                      decoration: InputDecoration(
                        labelText: t('sharedScheduling.searchCustomer'),
                        helperText: t('sharedScheduling.customerSearchHint'),
                        helperMaxLines: 3,
                        prefixIcon: const Icon(LucideIcons.search),
                        counterText: '',
                      ),
                      onSubmitted: editable ? (_) => _find() : null,
                    ),
                    Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: OutlinedButton.icon(
                        onPressed: editable && !_searching ? _find : null,
                        icon: const Icon(LucideIcons.search),
                        label: Text(t('sharedScheduling.search')),
                      ),
                    ),
                    RadioGroup<String>(
                      groupValue: selected,
                      onChanged: (value) {
                        if (editable) setState(() => _customer = value);
                      },
                      child: Column(
                        children: [
                          for (final customer in _choices)
                            RadioListTile<String>(
                              contentPadding: EdgeInsets.zero,
                              value: customer.id,
                              enabled: editable,
                              title: Text(customer.name),
                              subtitle: Text(customer.phone),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (resources?.isLoading == true) const LinearProgressIndicator(),
                    if (resources?.hasError == true) Text(_message(t, resources!.error!)),
                    if (resources?.value != null && active.isEmpty)
                      Text(t('sharedScheduling.noActiveResources')),
                    if (active.isNotEmpty)
                      DropdownButtonFormField<String>(
                        initialValue: active.any((r) => r.id == _resource) ? _resource : null,
                        decoration: InputDecoration(
                          labelText: t('sharedScheduling.selectResource'),
                        ),
                        items: [
                          for (final r in active)
                            DropdownMenuItem(value: r.id, enabled: r.isActive, child: Text(r.name)),
                        ],
                        onChanged: editable ? (value) => setState(() => _resource = value) : null,
                      ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        OutlinedButton.icon(
                          onPressed: editable
                              ? () async {
                                  final picked = await showDatePicker(
                                    context: context,
                                    initialDate: _date,
                                    firstDate: DateTime(2000),
                                    lastDate: DateTime(2100),
                                  );
                                  if (picked != null && mounted) {
                                    setState(() => _date = _midnight(picked));
                                  }
                                }
                              : null,
                          icon: const Icon(LucideIcons.calendarDays),
                          label: Text('${t('sharedScheduling.day')}: ${_formatDay(_date)}'),
                        ),
                        OutlinedButton.icon(
                          onPressed: editable
                              ? () async {
                                  final picked = await showTimePicker(
                                    context: context,
                                    initialTime: _start,
                                  );
                                  if (picked != null && mounted) setState(() => _start = picked);
                                }
                              : null,
                          icon: const Icon(LucideIcons.clock),
                          label: Text(
                            '${t('sharedScheduling.startTime')}: '
                            '${_start.hour.toString().padLeft(2, '0')}:'
                            '${_start.minute.toString().padLeft(2, '0')}',
                          ),
                        ),
                      ],
                    ),
                    DropdownButtonFormField<int>(
                      initialValue: _minutes,
                      decoration: InputDecoration(labelText: t('sharedScheduling.duration')),
                      items: [
                        for (final m in _durations)
                          DropdownMenuItem(
                            value: m,
                            child: Text(t('sharedScheduling.minutes', {'count': m})),
                          ),
                      ],
                      onChanged: editable ? (value) => setState(() => _minutes = value!) : null,
                    ),
                    const SizedBox(height: 16),
                    if (_stale)
                      OutlinedButton.icon(
                        onPressed: () => Navigator.of(context).pop(true),
                        icon: const Icon(LucideIcons.refreshCw),
                        label: Text(t('sharedScheduling.reloadDiscard')),
                      ),
                    FilledButton.icon(
                      onPressed: editable ? _save : null,
                      icon: _busy
                          ? const SizedBox.square(
                              dimension: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(LucideIcons.save),
                      label: Text(t(T.commonActionsSave)),
                    ),
                  ],
                ),
              ),
      ),
    );
  }
}
