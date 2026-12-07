import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/printing/escpos.dart';
import '../../core/printing/print_layout.dart';
import '../../core/printing/printer_client.dart';
import '../../core/printing/printer_settings.dart';
import '../../core/printing/printer_target.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';
import '../orders/order_cart.dart' show newIdempotencyKey;
import '../printing/print_document.dart';
import '../printing/print_hub.dart';

const _port = 9100;

const Map<PrinterRole, IconData> _roleIcons = {
  PrinterRole.cashier: LucideIcons.receiptText,
  PrinterRole.kitchen: LucideIcons.chefHat,
  PrinterRole.bar: LucideIcons.cupSoda,
};

const Map<PrintKind, IconData> _kindIcons = {
  PrintKind.kitchenTicket: LucideIcons.chefHat,
  PrintKind.bill: LucideIcons.receiptText,
  PrintKind.receipt: LucideIcons.receipt,
};

void _toast(BuildContext context, IconData icon, String text) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Row(
        children: [
          Icon(icon, size: 18),
          const SizedBox(width: FnbSpacing.s2),
          Expanded(child: Text(text)),
        ],
      ),
    ),
  );
}

/// This device's printers and print hub. Addresses are validated by
/// [PrinterTarget] (private IPv4, port 9100 only) before anything is saved
/// or sent.
class PrintersScreen extends ConsumerWidget {
  const PrintersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final settings = ref.watch(printerSettingsProvider);
    final controller = ref.read(printerSettingsProvider.notifier);
    final jobs = ref.watch(printHubLogProvider);
    return ListView(
      padding: const EdgeInsets.all(FnbSpacing.s4),
      children: [
        _SectionTitle(icon: LucideIcons.radioTower, title: t(T.printingHubTitle)),
        Card(
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              SwitchListTile(
                secondary: const Icon(LucideIcons.printerCheck),
                title: Text(t(T.printingHubEnable)),
                subtitle: Text(t(T.printingHubHint)),
                value: settings.hubEnabled,
                onChanged: (on) => unawaited(controller.setHubEnabled(enabled: on)),
              ),
              if (settings.hubEnabled)
                const Padding(
                  padding: EdgeInsets.fromLTRB(FnbSpacing.s4, 0, FnbSpacing.s4, FnbSpacing.s3),
                  child: _HubStatus(),
                ),
              const Divider(height: 1),
              SwitchListTile(
                secondary: const Icon(LucideIcons.image),
                title: Text(t(T.printingRaster)),
                subtitle: Text(t(T.printingRasterHint)),
                value: settings.raster,
                onChanged: (on) => unawaited(controller.setRaster(raster: on)),
              ),
            ],
          ),
        ),
        const SizedBox(height: FnbSpacing.s5),
        _SectionTitle(icon: LucideIcons.printer, title: t(T.printingTitle)),
        Card(
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              for (final role in PrinterRole.values) ...[
                if (role != PrinterRole.values.first) const Divider(height: 1),
                _PrinterTile(role: role, printer: settings[role]),
              ],
            ],
          ),
        ),
        const SizedBox(height: FnbSpacing.s5),
        _SectionTitle(icon: LucideIcons.history, title: t(T.printingRecentTitle)),
        if (jobs.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: FnbSpacing.s2),
            child: Text(t(T.printingRecentEmpty), style: TextStyle(color: context.palette.fgMuted)),
          )
        else
          Card(
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: [
                for (final job in jobs) ...[
                  if (job != jobs.first) const Divider(height: 1),
                  _JobTile(job: job),
                ],
              ],
            ),
          ),
      ],
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle({required this.icon, required this.title});

  final IconData icon;
  final String title;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: FnbSpacing.s2),
    child: Row(
      children: [
        Icon(icon, size: 18, color: context.palette.primary),
        const SizedBox(width: FnbSpacing.s2),
        Semantics(header: true, child: Text(title, style: Theme.of(context).textTheme.titleMedium)),
      ],
    ),
  );
}

/// Whether the hub really runs: the switch alone is not enough when the
/// signed-in user cannot take payments or the Printing module is off.
class _HubStatus extends ConsumerWidget {
  const _HubStatus();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final hub = ref.watch(printHubProvider);
    final client = ref.watch(realtimeProvider);
    if (hub == null || client == null) {
      return Notice(
        tone: FnbTone.warning,
        icon: LucideIcons.circleAlert,
        text: t(T.printingHubBlocked),
      );
    }
    return ValueListenableBuilder<RealtimeStatus>(
      valueListenable: client.status,
      builder: (context, status, _) => status == RealtimeStatus.online
          ? Notice(tone: FnbTone.success, icon: LucideIcons.wifi, text: t(T.printingHubOnline))
          : Notice(
              tone: FnbTone.warning,
              icon: LucideIcons.loaderCircle,
              text: t(T.printingHubOffline),
            ),
    );
  }
}

class _PrinterTile extends ConsumerWidget {
  const _PrinterTile({required this.role, required this.printer});

  final PrinterRole role;
  final PrinterConfig? printer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final current = printer;
    return ListTile(
      leading: Icon(_roleIcons[role]),
      title: Text(t('printing.station.${role.name}')),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(t('printing.stationHint.${role.name}')),
          const SizedBox(height: FnbSpacing.s1),
          Text(
            current == null
                ? t(T.printingNotSet)
                : '${current.target.host} · ${t(T.printingPaperMm, {'mm': current.paperMm})}',
            style: TextStyle(
              color: current == null ? palette.fgMuted : palette.fg,
              fontWeight: FontWeight.w600,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
      isThreeLine: true,
      trailing: const Icon(LucideIcons.chevronRight),
      onTap: () => unawaited(_edit(context, t)),
    );
  }

  Future<void> _edit(BuildContext context, Translator t) async {
    final result = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => _PrinterSheet(role: role, printer: printer),
    );
    if (result != null && context.mounted) _toast(context, LucideIcons.circleCheck, t(result));
  }
}

/// Edits one printer. Test print uses what is typed, so a wrong address can
/// be fixed before it is saved.
class _PrinterSheet extends ConsumerStatefulWidget {
  const _PrinterSheet({required this.role, required this.printer});

  final PrinterRole role;
  final PrinterConfig? printer;

  @override
  ConsumerState<_PrinterSheet> createState() => _PrinterSheetState();
}

class _PrinterSheetState extends ConsumerState<_PrinterSheet> {
  late final TextEditingController _host = TextEditingController(
    text: widget.printer?.target.host ?? '',
  );
  late int _paper = widget.printer?.paperMm ?? _shopPaper();
  final _formKey = GlobalKey<FormState>();
  bool _busy = false;

  /// The Printing module's paper width (set in the admin) for new printers.
  int _shopPaper() {
    final paper = ref.read(appConfigProvider).value?.moduleSettings['printing']?['paperWidthMm'];
    return paper is int && kPaperWidthsMm.contains(paper) ? paper : 80;
  }

  @override
  void dispose() {
    _host.dispose();
    super.dispose();
  }

  PrinterConfig? _validated() {
    if (!(_formKey.currentState?.validate() ?? false)) return null;
    return PrinterConfig(target: PrinterTarget.tryParse(_host.text, _port)!, paperMm: _paper);
  }

  Future<void> _testPrint() async {
    final printer = _validated();
    if (_busy || printer == null) return;
    final t = ref.read(translatorProvider);
    final raster = ref.read(printerSettingsProvider).raster;
    final send = ref.read(printerSendProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    final lines = [
      PrintText(t(T.commonAppName), align: PrintAlign.center, bold: true, large: true),
      PrintText(t('printing.station.${widget.role.name}'), align: PrintAlign.center),
      PrintText(t(T.printingTestPrint), align: PrintAlign.center, bold: true),
      const PrintDivider(),
      PrintText(t(T.printingTestSample)),
      const PrintRow('2 x Cà phê sữa đá', '58.000'),
      const PrintDivider(),
      PrintText(DateFormat('HH:mm dd/MM/yyyy').format(DateTime.now())),
    ];
    String message;
    try {
      final ticket =
          (raster ? await renderTicketRaster(lines, dots: printer.dots) : null) ??
          renderTicketText(lines, columns: printer.columns);
      await send(printer.target, ticket);
      message = t(T.printingTestSent);
    } on Exception {
      message = t(T.printingUnreachable);
    }
    if (!mounted) return;
    setState(() => _busy = false);
    messenger.showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _save() async {
    final printer = _validated();
    if (_busy || printer == null) return;
    await ref.read(printerSettingsProvider.notifier).setPrinter(widget.role, printer);
    if (mounted) Navigator.of(context).pop(T.printingSaved);
  }

  Future<void> _remove() async {
    if (_busy) return;
    await ref.read(printerSettingsProvider.notifier).removePrinter(widget.role);
    if (mounted) Navigator.of(context).pop(T.printingRemoved);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SheetHeader(
                icon: _roleIcons[widget.role]!,
                title: t('printing.station.${widget.role.name}'),
                onClose: _busy ? null : () => Navigator.of(context).pop(),
              ),
              if (_busy) const LinearProgressIndicator(),
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  FnbSpacing.s5,
                  FnbSpacing.s2,
                  FnbSpacing.s5,
                  FnbSpacing.s5,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      t('printing.stationHint.${widget.role.name}'),
                      style: TextStyle(color: palette.fgMuted),
                    ),
                    const SizedBox(height: FnbSpacing.s4),
                    TextFormField(
                      controller: _host,
                      enabled: !_busy,
                      decoration: InputDecoration(
                        labelText: t(T.printingIpAddress),
                        hintText: '192.168.1.200',
                        helperText: '${t(T.printingPort)} $_port',
                        prefixIcon: const Icon(LucideIcons.network),
                      ),
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      inputFormatters: [
                        FilteringTextInputFormatter.allow(RegExp('[0-9.]')),
                        LengthLimitingTextInputFormatter(15),
                      ],
                      validator: (value) => PrinterTarget.tryParse(value ?? '', _port) == null
                          ? t(T.printingInvalidIp)
                          : null,
                    ),
                    const SizedBox(height: FnbSpacing.s4),
                    Text(
                      t(T.printingPaperWidth),
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: FnbSpacing.s2),
                    SegmentedButton<int>(
                      segments: [
                        for (final mm in kPaperWidthsMm)
                          ButtonSegment(value: mm, label: Text(t(T.printingPaperMm, {'mm': mm}))),
                      ],
                      selected: {_paper},
                      onSelectionChanged: _busy
                          ? null
                          : (picked) => setState(() => _paper = picked.single),
                    ),
                    const SizedBox(height: FnbSpacing.s5),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _busy ? null : () => unawaited(_testPrint()),
                            icon: const Icon(LucideIcons.printer),
                            label: Text(t(T.printingTestPrint)),
                          ),
                        ),
                        const SizedBox(width: FnbSpacing.s2),
                        Expanded(
                          child: FilledButton.icon(
                            onPressed: _busy ? null : () => unawaited(_save()),
                            icon: const Icon(LucideIcons.check),
                            label: Text(t(T.commonActionsSave)),
                          ),
                        ),
                      ],
                    ),
                    if (widget.printer != null) ...[
                      const SizedBox(height: FnbSpacing.s2),
                      TextButton.icon(
                        onPressed: _busy ? null : () => unawaited(_remove()),
                        style: TextButton.styleFrom(foregroundColor: palette.danger),
                        icon: const Icon(LucideIcons.trash2),
                        label: Text(t(T.printingRemove)),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A job this device printed (or failed to): retry a failure locally, or
/// ask the server for a numbered, audited reprint.
class _JobTile extends ConsumerStatefulWidget {
  const _JobTile({required this.job});

  final HubJob job;

  @override
  ConsumerState<_JobTile> createState() => _JobTileState();
}

class _JobTileState extends ConsumerState<_JobTile> {
  bool _busy = false;

  /// Kept after a network failure so tapping again cannot queue two reprints.
  String? _reprintKey;

  Future<void> _reprint() async {
    if (_busy) return;
    final job = widget.job;
    final t = ref.read(translatorProvider);
    final key = _reprintKey ??= newIdempotencyKey();
    setState(() => _busy = true);
    String message;
    try {
      await ref
          .read(apiClientProvider)
          .post(
            '/v1/branches/${job.branchId}/print-jobs/${job.jobId}/reprint',
            idempotencyKey: key,
          );
      _reprintKey = null;
      message = t(T.printingRecentReprintQueued);
    } on ApiProblem catch (problem) {
      _reprintKey = null;
      message = t.errorText(problem.code);
    } on NetworkFailure {
      message = t(T.commonStatesOffline);
    }
    if (!mounted) return;
    setState(() => _busy = false);
    _toast(context, LucideIcons.printer, message);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final job = widget.job;
    final doc = job.document;
    final hub = ref.watch(printHubProvider);
    final canReprint =
        ref.watch(appConfigProvider).value?.can(Perm.paymentCollect) == true &&
        doc.copy < kPrintCopiesMax;
    final (tone, icon, label) = switch (job.status) {
      HubJobStatus.printing => (FnbTone.info, LucideIcons.loaderCircle, T.printingRecentPrinting),
      HubJobStatus.printed => (FnbTone.success, LucideIcons.circleCheck, T.printingRecentPrinted),
      HubJobStatus.failed => (FnbTone.danger, LucideIcons.printerX, T.printingRecentFailed),
    };
    final title = [
      t('printing.kind.${doc.kind.wire}'),
      ?doc.tableName,
      if (doc.copy > 1) t(T.printingReprintMark, {'count': doc.copy - 1}),
    ].join(' · ');
    return ListTile(
      leading: Icon(_kindIcons[doc.kind]),
      title: Text(title),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SizedBox(height: FnbSpacing.s1),
          Wrap(
            spacing: FnbSpacing.s2,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              StatusBadge(tone: tone, icon: icon, label: t(label)),
              Text(DateFormat('HH:mm').format(doc.createdAt.toLocal())),
            ],
          ),
          if (job.status == HubJobStatus.failed && job.error != null)
            Padding(
              padding: const EdgeInsets.only(top: FnbSpacing.s1),
              child: Text(t(job.error!), style: TextStyle(color: context.palette.danger)),
            ),
        ],
      ),
      trailing: switch (job.status) {
        HubJobStatus.failed when hub != null => IconButton(
          tooltip: t(T.commonActionsRetry),
          onPressed: () => unawaited(hub.retry(job)),
          icon: const Icon(LucideIcons.refreshCw),
        ),
        HubJobStatus.printed when canReprint => IconButton(
          tooltip: t(T.printingRecentReprint),
          onPressed: _busy ? null : () => unawaited(_reprint()),
          icon: const Icon(LucideIcons.copy),
        ),
        _ => null,
      },
    );
  }
}
