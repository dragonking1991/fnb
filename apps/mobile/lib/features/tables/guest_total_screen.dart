import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/speech/speaker.dart';
import '../../core/speech/speech_locale.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'table_bill.dart';

class GuestTotalScreen extends ConsumerStatefulWidget {
  const GuestTotalScreen({required this.target, super.key});

  final BillTarget target;

  @override
  ConsumerState<GuestTotalScreen> createState() => _GuestTotalScreenState();
}

class _GuestTotalScreenState extends ConsumerState<GuestTotalScreen> with WidgetsBindingObserver {
  late final Speaker _speaker;
  bool _starting = false;
  String? _error;
  int _reading = 0;

  @override
  void initState() {
    super.initState();
    _speaker = ref.read(speakerProvider);
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    _reading++;
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_stop());
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) unawaited(_stop());
  }

  Future<void> _stop() async {
    _reading++;
    try {
      await _speaker.stop();
      if (mounted) setState(() => _starting = false);
    } on Exception catch (error, stack) {
      if (mounted) {
        setState(() {
          _starting = false;
          _error = ref.read(translatorProvider)('pos.guestTotal.stopFailed');
        });
      } else {
        FlutterError.reportError(
          FlutterErrorDetails(
            exception: error,
            stack: stack,
            library: 'guest total speech',
            context: ErrorDescription('while stopping speech after leaving the guest display'),
          ),
        );
      }
    }
  }

  Future<void> _read(TableBill bill) async {
    if (_starting) return;
    final turn = ++_reading;
    final t = ref.read(translatorProvider);
    setState(() {
      _starting = true;
      _error = null;
    });
    bool spoken;
    try {
      spoken = await _speaker.speak(
        t('pos.guestTotal.spoken', {'amount': bill.dueVnd}),
        locale: speechLocale(t.locale),
      );
    } on Exception {
      spoken = false;
    }
    if (!mounted || turn != _reading) return;
    setState(() {
      _starting = false;
      if (!spoken) _error = t('pos.guestTotal.unavailable');
    });
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final bill = ref.watch(tableBillProvider(widget.target));
    ref.listen(tableBillProvider(widget.target), (previous, next) {
      if (next.isLoading || previous?.value?.dueVnd != next.value?.dueVnd) unawaited(_stop());
    });
    return Scaffold(
      appBar: AppBar(title: Text(t('pos.guestTotal.title'))),
      body: bill.when(
        skipLoadingOnRefresh: false,
        skipLoadingOnReload: false,
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => StateMessage(
          icon: LucideIcons.cloudOff,
          title: t(T.commonStatesError),
          action: FilledButton(
            onPressed: () => ref.invalidate(tableBillProvider(widget.target)),
            child: Text(t(T.commonActionsRetry)),
          ),
        ),
        data: (bill) => Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(bill.tableName, style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 24),
                Text(t('pos.guestTotal.due')),
                Semantics(
                  liveRegion: true,
                  child: Text(
                    formatVnd(t.locale, bill.dueVnd),
                    key: const ValueKey('guest-total-amount'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 64, fontWeight: FontWeight.w700),
                  ),
                ),
                const SizedBox(height: 24),
                ValueListenableBuilder<bool>(
                  valueListenable: _speaker.speaking,
                  builder: (context, speaking, _) => FilledButton.icon(
                    onPressed: speaking || _starting
                        ? () => unawaited(_stop())
                        : () => unawaited(_read(bill)),
                    icon: Icon(speaking || _starting ? LucideIcons.square : LucideIcons.volume2),
                    label: Text(
                      t(speaking || _starting ? 'pos.guestTotal.stop' : 'pos.guestTotal.read'),
                    ),
                  ),
                ),
                if (_error != null) ...[const SizedBox(height: 16), Text(_error!)],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
