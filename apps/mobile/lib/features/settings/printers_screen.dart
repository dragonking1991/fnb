import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/preferences/preferences.dart';
import '../../core/printing/escpos.dart';
import '../../core/printing/printer_client.dart';
import '../../core/printing/printer_target.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';

/// LAN printer of this device. Addresses are validated by [PrinterTarget]
/// (private IPv4, port 9100 only) before anything is saved or sent.
class PrintersScreen extends ConsumerStatefulWidget {
  const PrintersScreen({super.key});

  @override
  ConsumerState<PrintersScreen> createState() => _PrintersScreenState();
}

class _PrintersScreenState extends ConsumerState<PrintersScreen> {
  static const _port = 9100;
  late final TextEditingController _host = TextEditingController(
    text: ref.read(sharedPreferencesProvider).getString(PrefKeys.printerHost) ?? '',
  );
  final _formKey = GlobalKey<FormState>();
  bool _busy = false;

  @override
  void dispose() {
    _host.dispose();
    super.dispose();
  }

  Future<void> _saveAndTest() async {
    if (_busy || !(_formKey.currentState?.validate() ?? false)) return;
    final target = PrinterTarget.tryParse(_host.text, _port)!;
    final t = ref.read(translatorProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    await ref.read(sharedPreferencesProvider).setString(PrefKeys.printerHost, target.host);
    final ticket = EscPosBuilder()
        .align(PrintAlign.center)
        .bold(on: true)
        .text(t(T.commonAppName))
        .bold(on: false)
        .text(t(T.printingTestPrint))
        .divider()
        .text(DateTime.now().toIso8601String().substring(0, 19).replaceFirst('T', ' '))
        .feed(3)
        .cut()
        .build();
    String message;
    try {
      await sendToPrinter(target, ticket);
      message = t(T.printingTestSent);
    } on Exception {
      message = t(T.printingUnreachable);
    }
    if (!mounted) return;
    setState(() => _busy = false);
    messenger.showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    return Form(
      key: _formKey,
      child: ListView(
        padding: const EdgeInsets.all(FnbSpacing.s4),
        children: [
          Text(t(T.printingTitle), style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: FnbSpacing.s1),
          Text(t(T.printingInvalidIp), style: TextStyle(color: context.palette.fgMuted)),
          const SizedBox(height: FnbSpacing.s4),
          TextFormField(
            controller: _host,
            decoration: InputDecoration(
              labelText: t(T.printingIpAddress),
              hintText: '192.168.1.200',
            ),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            inputFormatters: [
              FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')),
              LengthLimitingTextInputFormatter(15),
            ],
            validator: (value) =>
                PrinterTarget.tryParse(value ?? '', _port) == null ? t(T.printingInvalidIp) : null,
          ),
          const SizedBox(height: FnbSpacing.s3),
          TextFormField(
            initialValue: '$_port',
            enabled: false,
            decoration: InputDecoration(
              labelText: t(T.printingPort),
              helperText: t(T.printingInvalidPort),
            ),
          ),
          const SizedBox(height: FnbSpacing.s4),
          FilledButton.icon(
            onPressed: _busy ? null : _saveAndTest,
            icon: _busy
                ? const SizedBox.square(
                    dimension: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(LucideIcons.printer),
            label: Text(t(T.printingTestPrint)),
          ),
        ],
      ),
    );
  }
}
