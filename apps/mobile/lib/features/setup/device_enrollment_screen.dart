import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/device_identity.dart';
import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';

class DeviceEnrollmentScreen extends ConsumerStatefulWidget {
  const DeviceEnrollmentScreen({super.key});

  @override
  ConsumerState<DeviceEnrollmentScreen> createState() => _DeviceEnrollmentScreenState();
}

class _DeviceEnrollmentScreenState extends ConsumerState<DeviceEnrollmentScreen> {
  final _formKey = GlobalKey<FormState>();
  final _tenantCode = TextEditingController();
  final _code = TextEditingController();
  bool _busy = false;
  bool _done = false;
  String? _error;

  @override
  void dispose() {
    _tenantCode.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final t = ref.read(translatorProvider);
    try {
      final response = await ref
          .read(apiClientProvider)
          .post(
            '/v1/devices/enroll',
            body: {'tenantCode': _tenantCode.text.trim().toLowerCase(), 'code': _code.text},
            authenticated: false,
          );
      final identity = DeviceIdentity.fromJson(response);
      await ref.read(deviceIdentityStoreProvider).write(identity);
      if (!mounted) return;
      _code.clear();
      setState(() {
        _busy = false;
        _done = true;
      });
    } on ApiProblem catch (problem) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = problem.status == 429 || problem.status >= 500
            ? t(T.deviceEnrollUnavailable)
            : t(T.deviceEnrollInvalid);
      });
    } on NetworkFailure {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = t(T.deviceEnrollUnavailable);
      });
    } on FormatException {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = t(T.deviceEnrollUnavailable);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    String? required(String? value) =>
        value == null || value.trim().isEmpty ? t(T.errorsValidationFailed) : null;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(FnbSpacing.s6),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Icon(LucideIcons.smartphone, size: 36, color: palette.primary),
                    const SizedBox(height: FnbSpacing.s3),
                    Text(
                      t(T.deviceEnrollTitle),
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.headlineSmall
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: FnbSpacing.s2),
                    Text(
                      t(T.deviceEnrollDescription),
                      textAlign: TextAlign.center,
                      style: TextStyle(color: palette.fgMuted),
                    ),
                    const SizedBox(height: FnbSpacing.s6),
                    if (_error case final error?) ...[
                      Text(error, style: TextStyle(color: palette.danger)),
                      const SizedBox(height: FnbSpacing.s3),
                    ],
                    if (_done) ...[
                      Text(
                        t(T.deviceEnrollSuccess),
                        textAlign: TextAlign.center,
                        style: TextStyle(color: palette.success),
                      ),
                      const SizedBox(height: FnbSpacing.s4),
                      FilledButton.icon(
                        onPressed: () => context.go('/login'),
                        icon: const Icon(LucideIcons.logIn),
                        label: Text(t(T.deviceEnrollBack)),
                      ),
                    ] else ...[
                      TextFormField(
                        controller: _tenantCode,
                        decoration: InputDecoration(labelText: t(T.deviceEnrollTenantCode)),
                        textInputAction: TextInputAction.next,
                        autocorrect: false,
                        enableSuggestions: false,
                        maxLength: 40,
                        validator: required,
                      ),
                      const SizedBox(height: FnbSpacing.s3),
                      TextFormField(
                        controller: _code,
                        decoration: InputDecoration(labelText: t(T.deviceEnrollCode)),
                        keyboardType: TextInputType.number,
                        textInputAction: TextInputAction.done,
                        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                        maxLength: 10,
                        validator: (value) =>
                            value?.length == 10 ? null : t(T.errorsValidationFailed),
                        onFieldSubmitted: (_) => _submit(),
                      ),
                      const SizedBox(height: FnbSpacing.s4),
                      FilledButton(
                        onPressed: _busy ? null : _submit,
                        child: _busy
                            ? const SizedBox.square(
                                dimension: 20,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : Text(t(T.deviceEnrollSubmit)),
                      ),
                      const SizedBox(height: FnbSpacing.s2),
                      TextButton(
                        onPressed: _busy ? null : () => context.go('/login'),
                        child: Text(t(T.deviceEnrollBack)),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
