import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/ids.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';

final _token = RegExp(r'^[A-Za-z0-9_-]{22,64}$');

/// Never navigates to, or fetches, a URL obtained from a camera.
String? tableQrToken(String value) {
  final text = value.trim();
  if (text.length > 2048) return null;
  if (_token.hasMatch(text)) return text;
  final uri = Uri.tryParse(text);
  if (uri == null ||
      !{'http', 'https'}.contains(uri.scheme) ||
      uri.host.isEmpty ||
      uri.userInfo.isNotEmpty ||
      uri.hasQuery ||
      uri.hasFragment) {
    return null;
  }
  final parts = uri.pathSegments;
  return parts.length == 2 && parts.first == 't' && _token.hasMatch(parts.last) ? parts.last : null;
}

class TableQrScanButton extends ConsumerStatefulWidget {
  const TableQrScanButton({required this.branchId, super.key});

  final String branchId;

  @override
  ConsumerState<TableQrScanButton> createState() => _TableQrScanButtonState();
}

class _TableQrScanButtonState extends ConsumerState<TableQrScanButton> {
  bool _busy = false;

  Future<void> _scan() async {
    if (_busy) return;
    final branchId = widget.branchId;
    final t = ref.read(translatorProvider);
    setState(() => _busy = true);
    try {
      final token = await Navigator.of(context)
          .push<String>(MaterialPageRoute(builder: (_) => const _ScanPage()));
      if (!mounted || token == null) return;
      final json = await ref
          .read(apiClientProvider)
          .post('/v1/branches/$branchId/tables/resolve-qr', body: {'token': token});
      if (!mounted || widget.branchId != branchId) return;
      if (json is! Map<String, Object?> || json['branchId'] != branchId) {
        throw const FormatException('table QR response');
      }
      final tableId = json['tableId'];
      final tableName = json['tableName'];
      final branchName = json['branchName'];
      if (tableId is! String || !isUuid(tableId) || tableName is! String || branchName is! String) {
        throw const FormatException('table QR fields');
      }
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          scrollable: true,
          title: Text(t('tableScan.confirmTitle')),
          content: Text(t('tableScan.confirmHint', {'table': tableName, 'branch': branchName})),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(t('common.actions.cancel')),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: Text(t('tableScan.open')),
            ),
          ],
        ),
      );
      if (!mounted || confirmed != true || widget.branchId != branchId) return;
      final config = ref.read(appConfigProvider).value;
      if (config == null ||
          !config.modules.contains('qr_ordering') ||
          !config.can(Perm.tableView) ||
          !config.branches.any((branch) => branch.id == branchId)) {
        _error(t('tableScan.notFound'));
        return;
      }
      if (config.can(Perm.orderView)) {
        await context.push('/bill/$branchId/$tableId');
      } else if (config.can(Perm.orderCreate)) {
        await context.push('/order/$branchId/$tableId');
      } else {
        _error(t('tableScan.notFound'));
      }
    } on ApiProblem catch (problem) {
      if (mounted) {
        _error(problem.status == 404 ? t('tableScan.notFound') : t.errorText(problem.code));
      }
    } on NetworkFailure {
      if (mounted) _error(t('tableScan.failed'));
    } on FormatException {
      if (mounted) _error(t('tableScan.failed'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _error(String message) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    return OutlinedButton.icon(
      onPressed: _busy ? null : _scan,
      icon: const Icon(LucideIcons.scanLine),
      label: Text(t(_busy ? 'common.states.loading' : 'tableScan.action')),
    );
  }
}

class _ScanPage extends ConsumerStatefulWidget {
  const _ScanPage();

  @override
  ConsumerState<_ScanPage> createState() => _ScanPageState();
}

class _ScanPageState extends ConsumerState<_ScanPage> {
  final _text = TextEditingController();
  bool _done = false;
  bool _invalid = false;
  bool _camera = true;

  void _accept(String value) {
    if (_done) return;
    final token = tableQrToken(value);
    if (token == null) {
      if (!_invalid) setState(() => _invalid = true);
      return;
    }
    _done = true;
    Navigator.pop(context, token);
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    return Scaffold(
      appBar: AppBar(title: Text(t('tableScan.action'))),
      body: SafeArea(
        child: Column(
          children: [
            SwitchListTile(
              title: Text(t('tableScan.camera')),
              subtitle: Text(t('tableScan.privacy')),
              value: _camera,
              onChanged: (value) => setState(() => _camera = value),
            ),
            if (_camera)
              Expanded(
                child: MobileScanner(
                  onDetect: (capture) {
                    for (final code in capture.barcodes) {
                      if (code.rawValue case final value?) {
                        _accept(value);
                        return;
                      }
                    }
                  },
                  onDetectError: (_, _) {
                    if (mounted && !_invalid) setState(() => _invalid = true);
                  },
                  errorBuilder: (_, _) => StateMessage(
                    icon: LucideIcons.cameraOff,
                    title: t('tableScan.cameraFailed'),
                    description: t('tableScan.pasteHint'),
                  ),
                ),
              )
            else
              const Spacer(),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextField(
                    controller: _text,
                    maxLength: 2048,
                    onSubmitted: _accept,
                    decoration: InputDecoration(
                      labelText: t('tableScan.pasteHint'),
                      counterText: '',
                      errorText: _invalid ? t('tableScan.invalid') : null,
                    ),
                  ),
                  const SizedBox(height: 8),
                  FilledButton.icon(
                    onPressed: () => _accept(_text.text),
                    icon: const Icon(LucideIcons.search),
                    label: Text(t('tableScan.lookup')),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
