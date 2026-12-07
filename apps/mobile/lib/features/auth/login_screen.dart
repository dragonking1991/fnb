import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _tenant = TextEditingController();
  final _username = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;
  bool _busy = false;
  LoginFailure? _failure;

  @override
  void dispose() {
    _tenant.dispose();
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _busy = true;
      _failure = null;
    });
    final failure = await ref
        .read(sessionProvider.notifier)
        .login(
          tenantCode: _tenant.text.trim().toLowerCase(),
          username: _username.text.trim().toLowerCase(),
          password: _password.text,
        );
    if (!mounted) return;
    // Never keep the password around after an attempt.
    if (failure == null) _password.clear();
    setState(() {
      _busy = false;
      _failure = failure;
    });
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final expired = switch (ref.watch(sessionProvider).value) {
      SignedOut(expired: true) => true,
      _ => false,
    };
    final error = switch (_failure) {
      LoginFailure.invalid => t(T.authLoginInvalid),
      LoginFailure.rateLimited => t(T.authLoginRateLimited),
      LoginFailure.unavailable => t(T.errorsInternalError),
      LoginFailure.deviceNotEnrolled => t(T.deviceEnrollRequired),
      null => expired ? t(T.authSessionExpired) : null,
    };
    String? required(String? value) =>
        value == null || value.trim().isEmpty ? t(T.errorsValidationFailed) : null;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(FnbSpacing.s6),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: AutofillGroup(
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        t(T.commonAppName),
                        style: TextStyle(color: palette.primary, fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: FnbSpacing.s2),
                      Text(
                        t(T.authLoginTitle),
                        style: Theme.of(context).textTheme.headlineSmall
                            ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: FnbSpacing.s1),
                      Text(t(T.authLoginSubtitle), style: TextStyle(color: palette.fgMuted)),
                      const SizedBox(height: FnbSpacing.s6),
                      if (error != null) ...[
                        _ErrorBanner(message: error),
                        const SizedBox(height: FnbSpacing.s4),
                      ],
                      TextFormField(
                        controller: _tenant,
                        decoration: InputDecoration(
                          labelText: t(T.authLoginTenantCode),
                          helperText: t(T.authLoginTenantCodeHint),
                        ),
                        textInputAction: TextInputAction.next,
                        autocorrect: false,
                        enableSuggestions: false,
                        maxLength: 40,
                        inputFormatters: [
                          FilteringTextInputFormatter.allow(RegExp('[a-zA-Z0-9-]')),
                        ],
                        validator: required,
                      ),
                      const SizedBox(height: FnbSpacing.s2),
                      TextFormField(
                        controller: _username,
                        decoration: InputDecoration(labelText: t(T.authLoginUsername)),
                        textInputAction: TextInputAction.next,
                        autofillHints: const [AutofillHints.username],
                        autocorrect: false,
                        enableSuggestions: false,
                        maxLength: 40,
                        validator: required,
                      ),
                      const SizedBox(height: FnbSpacing.s2),
                      TextFormField(
                        controller: _password,
                        decoration: InputDecoration(
                          labelText: t(T.authLoginPassword),
                          suffixIcon: IconButton(
                            tooltip: t(
                              _obscure ? T.authLoginShowPassword : T.authLoginHidePassword,
                            ),
                            icon: Icon(_obscure ? LucideIcons.eye : LucideIcons.eyeOff),
                            onPressed: () => setState(() => _obscure = !_obscure),
                          ),
                        ),
                        obscureText: _obscure,
                        autofillHints: const [AutofillHints.password],
                        autocorrect: false,
                        enableSuggestions: false,
                        maxLength: 128,
                        textInputAction: TextInputAction.done,
                        onFieldSubmitted: (_) => _submit(),
                        validator: (value) =>
                            value == null || value.isEmpty ? t(T.errorsValidationFailed) : null,
                      ),
                      const SizedBox(height: FnbSpacing.s4),
                      FilledButton(
                        onPressed: _busy ? null : _submit,
                        child: _busy
                            ? const SizedBox.square(
                                dimension: 20,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : Text(t(T.authLoginSubmit)),
                      ),
                      const SizedBox(height: FnbSpacing.s2),
                      TextButton.icon(
                        onPressed: _busy ? null : () => context.push('/enroll'),
                        icon: const Icon(LucideIcons.smartphone),
                        label: Text(t(T.deviceEnrollAction)),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final colors = toneColors(context.palette, FnbTone.danger);
    return Semantics(
      liveRegion: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: colors.background,
          borderRadius: BorderRadius.circular(FnbRadii.md),
        ),
        child: Padding(
          padding: const EdgeInsets.all(FnbSpacing.s3),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(LucideIcons.circleAlert, size: 20, color: colors.foreground),
              const SizedBox(width: FnbSpacing.s2),
              Expanded(
                child: Text(message, style: TextStyle(color: colors.foreground)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
