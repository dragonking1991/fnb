import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_problem.dart';
import '../../core/preferences/preferences.dart';
import '../../core/printing/print_layout.dart';
import '../../core/printing/printer_client.dart';
import '../../core/printing/printer_settings.dart';
import '../../core/realtime/realtime_client.dart';
import '../../generated/i18n.g.dart';
import '../../generated/modules.g.dart';
import '../../generated/permissions.g.dart';
import 'print_document.dart';
import 'ticket_layout.dart';

enum HubJobStatus { printing, printed, failed }

/// A job this device claimed. The server hands a job to one hub only, so a
/// failed print stays here (with its document) until it is retried.
class HubJob {
  const HubJob({
    required this.document,
    required this.branchId,
    required this.status,
    this.remaining,
    this.error,
  });

  final PrintDocument document;
  final String branchId;
  final HubJobStatus status;

  /// Printers that still have to print (null: not routed yet), so a retry
  /// does not print the kitchen part twice when only the bar failed.
  final Map<PrinterRole, Set<PrinterRole>>? remaining;

  /// i18n key of the reason it failed.
  final String? error;

  String get jobId => document.jobId;

  HubJob copyWith({
    required HubJobStatus status,
    Map<PrinterRole, Set<PrinterRole>>? remaining,
    String? error,
  }) => HubJob(
    document: document,
    branchId: branchId,
    status: status,
    remaining: remaining ?? this.remaining,
    error: error,
  );
}

const int kHubLogSize = 30;

/// Recent jobs of this device, newest first. Outlives hub restarts
/// (reconnects, settings changes) so failed jobs can still be retried.
final printHubLogProvider = NotifierProvider<PrintHubLog, List<HubJob>>(PrintHubLog.new);

class PrintHubLog extends Notifier<List<HubJob>> {
  @override
  List<HubJob> build() => const [];

  HubJob? find(String jobId) {
    for (final job in state) {
      if (job.jobId == jobId) return job;
    }
    return null;
  }

  void put(HubJob job) {
    final index = state.indexWhere((entry) => entry.jobId == job.jobId);
    state = index < 0
        ? List.unmodifiable([job, ...state.take(kHubLogSize - 1)])
        : List.unmodifiable(List.of(state)..[index] = job);
  }
}

/// Turns this POS device into the branch's print hub: on every `print.job`
/// push, on (re)connect and on a slow poll it lists the unclaimed jobs,
/// claims the ones it has a printer for and prints them one at a time.
class PrintHub {
  PrintHub({
    required this._api,
    required this.branchIds,
    required this._settings,
    required this._translator,
    required this._send,
    required this._log,
    this.retryDelays = const [Duration(seconds: 2), Duration(seconds: 5)],
    this.pollEvery = const Duration(seconds: 45),
  });

  final ApiClient _api;
  final List<String> branchIds;
  final PrinterSettings Function() _settings;
  final Translator Function() _translator;
  final PrinterSend _send;
  final PrintHubLog _log;
  final List<Duration> retryDelays;
  final Duration pollEvery;

  final Set<String> _draining = {};
  final Set<String> _again = {};
  Future<void> _tail = Future.value();
  StreamSubscription<RealtimeEvent>? _events;
  void Function()? _detachStatus;
  Timer? _poll;
  bool _disposed = false;

  void attach(RealtimeClient client) {
    _events = client.events.listen((event) {
      final branchId = event.data['branchId'];
      if (event.name == 'print.job' && branchId is String && branchIds.contains(branchId)) {
        unawaited(drain(branchId));
      }
    });
    void onStatus() {
      if (client.status.value == RealtimeStatus.online) unawaited(drainAll());
    }

    client.status.addListener(onStatus);
    _detachStatus = () => client.status.removeListener(onStatus);
    _poll = Timer.periodic(pollEvery, (_) => unawaited(drainAll()));
    if (client.status.value == RealtimeStatus.online) unawaited(drainAll());
  }

  Future<void> drainAll() => Future.wait(branchIds.map(drain)).then((_) {});

  /// One pass at a time per branch; a push during a pass triggers one more.
  Future<void> drain(String branchId) async {
    if (_disposed) return;
    if (!_draining.add(branchId)) {
      _again.add(branchId);
      return;
    }
    try {
      do {
        _again.remove(branchId);
        await _drainOnce(branchId);
      } while (_again.contains(branchId) && !_disposed);
    } finally {
      _draining.remove(branchId);
    }
  }

  Future<void> _drainOnce(String branchId) async {
    final List<PrintJobRef> jobs;
    try {
      final json = await _api.get('/v1/branches/$branchId/print-jobs/pending');
      if (json is! List<Object?>) return;
      jobs = json.map(PrintJobRef.fromJson).toList();
    } on ApiProblem {
      return;
    } on NetworkFailure {
      return;
    } on FormatException {
      return;
    }
    for (final job in jobs) {
      if (_disposed) return;
      if (!canPrintKind(job.kind, _settings())) continue;
      final Object? json;
      try {
        json = await _api.post('/v1/branches/$branchId/print-jobs/${job.id}/claim');
      } on ApiProblem {
        continue; // Another hub was faster (409) or the job is gone.
      } on NetworkFailure {
        return;
      }
      final PrintDocument document;
      try {
        document = PrintDocument.fromJson(json);
      } on FormatException {
        continue;
      }
      final entry = HubJob(document: document, branchId: branchId, status: HubJobStatus.printing);
      _log.put(entry);
      unawaited(_enqueue(() => _deliver(entry, retryDelays)));
    }
  }

  /// Prints a failed job again on the printers that have not printed it.
  /// Checks the log, not [job], so two taps cannot print it twice.
  Future<void> retry(HubJob job) {
    final current = _log.find(job.jobId);
    if (_disposed || current == null || current.status != HubJobStatus.failed) {
      return Future.value();
    }
    final next = current.copyWith(status: HubJobStatus.printing);
    _log.put(next);
    return _enqueue(() => _deliver(next, const []));
  }

  Future<void> _enqueue(Future<void> Function() task) {
    final next = _tail.then((_) => task());
    _tail = next.catchError((Object _) {});
    return next;
  }

  Future<void> _deliver(HubJob job, List<Duration> delays) async {
    var current = job;
    for (var attempt = 0; ; attempt++) {
      if (_disposed) {
        _log.put(current.copyWith(status: HubJobStatus.failed, error: T.printingHubOffline));
        return;
      }
      final settings = _settings();
      final t = _translator();
      final routes = current.remaining ?? routeDocument(current.document, settings);
      if (routes == null) {
        _log.put(current.copyWith(status: HubJobStatus.failed, error: T.printingNoPrinter));
        return;
      }
      final left = Map.of(routes);
      var error = T.printingUnreachable;
      for (final MapEntry(key: role, value: stations) in routes.entries) {
        final printer = settings[role];
        if (printer == null) {
          error = T.printingNoPrinter;
          break;
        }
        try {
          final lines = layoutDocument(current.document, t, stations: stations);
          if (lines.isNotEmpty) {
            final ticket =
                (settings.raster ? await renderTicketRaster(lines, dots: printer.dots) : null) ??
                renderTicketText(lines, columns: printer.columns);
            await _send(printer.target, ticket);
          }
          left.remove(role);
        } on Exception {
          break;
        }
      }
      if (left.isEmpty) {
        _log.put(current.copyWith(status: HubJobStatus.printed, remaining: const {}));
        unawaited(_confirm(current));
        return;
      }
      current = current.copyWith(status: HubJobStatus.printing, remaining: left);
      if (attempt >= delays.length || error == T.printingNoPrinter) {
        _log.put(current.copyWith(status: HubJobStatus.failed, error: error));
        return;
      }
      await Future<void>.delayed(delays[attempt]);
    }
  }

  /// Tells the server the paper is out, so the job is not offered to another
  /// hub when this claim's lease runs out. Best effort: a lost confirmation
  /// only risks one duplicate ticket.
  Future<void> _confirm(HubJob job) async {
    for (var attempt = 0; attempt < 2; attempt++) {
      try {
        await _api.post('/v1/branches/${job.branchId}/print-jobs/${job.jobId}/printed');
        return;
      } on ApiProblem {
        return;
      } on NetworkFailure {
        if (attempt == 0) await Future<void>.delayed(const Duration(seconds: 2));
      }
    }
  }

  void dispose() {
    _disposed = true;
    _poll?.cancel();
    _detachStatus?.call();
    unawaited(_events?.cancel());
  }
}

/// Branch ids (joined, so the selection compares by value) when this user
/// may run a hub here: printing module on and allowed to take payments.
String? _hubBranches(AppConfig? config) =>
    config != null &&
        config.modules.contains('printing') &&
        config.can(Perm.paymentCollect) &&
        config.branches.isNotEmpty
    ? config.branches.map((branch) => branch.id).join(',')
    : null;

/// The running hub, or null when this device is not one right now.
final printHubProvider = Provider<PrintHub?>((ref) {
  final enabled = ref.watch(printerSettingsProvider.select((s) => s.hubEnabled));
  final surface = ref.watch(preferencesProvider.select((p) => p.surface));
  if (!enabled || surface != AppSurface.pos) return null;
  final client = ref.watch(realtimeProvider);
  if (client == null) return null;
  final branches = ref.watch(appConfigProvider.select((config) => _hubBranches(config.value)));
  if (branches == null) return null;
  final hub = PrintHub(
    api: ref.watch(apiClientProvider),
    branchIds: branches.split(','),
    settings: () => ref.read(printerSettingsProvider),
    translator: () => ref.read(translatorProvider),
    send: ref.watch(printerSendProvider),
    log: ref.read(printHubLogProvider.notifier),
  )..attach(client);
  ref.onDispose(hub.dispose);
  return hub;
});
