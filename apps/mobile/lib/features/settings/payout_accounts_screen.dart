import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/permissions.g.dart';
import '../common/widgets.dart';

const _states = <String, (FnbTone, IconData)>{
  'awaiting_device': (FnbTone.warning, LucideIcons.smartphone),
  'cooling_off': (FnbTone.info, LucideIcons.hourglass),
  'live': (FnbTone.success, LucideIcons.circleCheck),
  'expired': (FnbTone.neutral, LucideIcons.clock3),
  'disabled': (FnbTone.neutral, LucideIcons.ban),
};

final _binPattern = RegExp(r'^[0-9]{6}$');
final _accountPattern = RegExp(r'^[0-9A-Za-z]{4,30}$');

DateTime? _time(Object? value, String field) {
  if (value == null) return null;
  if (value is! String) throw FormatException(field);
  return DateTime.tryParse(value)?.toLocal() ?? (throw FormatException(field));
}

String? _name(Object? value, String field) {
  if (value == null) return null;
  if (value is! String) throw FormatException(field);
  final clean = sanitizePlainText(value);
  return clean.isEmpty ? null : clean;
}

/// One payout account as the owner sees it (`PayoutAccountView`).
class PayoutAccount {
  const PayoutAccount({
    required this.id,
    required this.bankBin,
    required this.bankName,
    required this.accountNumber,
    required this.accountName,
    required this.state,
    required this.inUse,
    required this.createdAt,
    this.createdBy,
    this.approveBefore,
    this.verifiedAt,
    this.verifiedBy,
    this.verifiedDevice,
    this.activatesAt,
    this.disabledAt,
    this.disabledBy,
  });

  factory PayoutAccount.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('payout account');
    final id = json['id'];
    final bin = json['bankBin'];
    final number = json['accountNumber'];
    final holder = json['accountName'];
    final state = json['state'];
    final inUse = json['inUse'];
    if (id is! String ||
        !isUuid(id) ||
        bin is! String ||
        !_binPattern.hasMatch(bin) ||
        number is! String ||
        !_accountPattern.hasMatch(number) ||
        holder is! String ||
        state is! String ||
        !_states.containsKey(state) ||
        inUse is! bool) {
      throw const FormatException('payout account fields');
    }
    return PayoutAccount(
      id: id,
      bankBin: bin,
      bankName: _name(json['bankName'], 'bankName'),
      accountNumber: number,
      accountName: sanitizePlainText(holder),
      state: state,
      inUse: inUse,
      createdAt:
          _time(json['createdAt'], 'createdAt') ?? (throw const FormatException('createdAt')),
      createdBy: _name(json['createdBy'], 'createdBy'),
      approveBefore: _time(json['approveBefore'], 'approveBefore'),
      verifiedAt: _time(json['verifiedAt'], 'verifiedAt'),
      verifiedBy: _name(json['verifiedBy'], 'verifiedBy'),
      verifiedDevice: _name(json['verifiedDevice'], 'verifiedDevice'),
      activatesAt: _time(json['activatesAt'], 'activatesAt'),
      disabledAt: _time(json['disabledAt'], 'disabledAt'),
      disabledBy: _name(json['disabledBy'], 'disabledBy'),
    );
  }

  final String id;
  final String bankBin;
  final String? bankName;
  final String accountNumber;
  final String accountName;
  final String state;
  final bool inUse;
  final DateTime createdAt;
  final String? createdBy;
  final DateTime? approveBefore;
  final DateTime? verifiedAt;
  final String? verifiedBy;
  final String? verifiedDevice;
  final DateTime? activatesAt;
  final DateTime? disabledAt;
  final String? disabledBy;

  String get bankLabel => bankName ?? 'BIN $bankBin';
  bool get awaitingDevice => state == 'awaiting_device';

  /// A request that never went live is cancelled rather than disabled.
  bool get isRequest => state == 'awaiting_device' || state == 'expired';
}

/// Payout accounts of the tenant, reloaded whenever any of them changes.
final payoutAccountsProvider = FutureProvider.autoDispose<List<PayoutAccount>>((ref) async {
  final client = ref.watch(realtimeProvider);
  final subscription = client?.events
      .where((event) => event.name == 'payout_account.changed')
      .listen((_) => ref.invalidateSelf());
  void reconnected() {
    if (client?.status.value == RealtimeStatus.online) ref.invalidateSelf();
  }

  client?.status.addListener(reconnected);
  ref.onDispose(() {
    unawaited(subscription?.cancel());
    client?.status.removeListener(reconnected);
  });
  final json = await ref.watch(apiClientProvider).get('/v1/payout-accounts');
  if (json is! List<Object?>) throw const FormatException('payout accounts');
  return List.unmodifiable(json.map(PayoutAccount.fromJson));
});

String _when(DateTime time) {
  final local = time.toLocal();
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(local.day)}/${two(local.month)} ${two(local.hour)}:${two(local.minute)}';
}

/// Step 2 of a payout-account change (H2): an owner approves the request on
/// this enrolled POS/owner device with their password. The API checks the
/// device again (enrolled before the request, not the requesting device).
class PayoutAccountsScreen extends ConsumerWidget {
  const PayoutAccountsScreen({super.key});

  Future<void> _open(BuildContext context, Widget sheet) async {
    final message = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => sheet,
    );
    if (message == null || !context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            const Icon(LucideIcons.circleCheck, size: 18),
            const SizedBox(width: FnbSpacing.s2),
            Expanded(child: Text(message)),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null || !config.can(Perm.payoutAccountManage)) {
      return StateMessage(icon: LucideIcons.shield, title: t(T.posNoAccess));
    }
    final accounts = ref.watch(payoutAccountsProvider);
    return accounts.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (_, _) => StateMessage(
        icon: LucideIcons.cloudOff,
        title: t(T.commonStatesError),
        action: FilledButton.icon(
          onPressed: () => ref.invalidate(payoutAccountsProvider),
          icon: const Icon(LucideIcons.refreshCw),
          label: Text(t(T.commonActionsRetry)),
        ),
      ),
      data: (list) {
        final liveCount = list.where((a) => a.state == 'live').length;
        return RefreshIndicator(
          onRefresh: () => ref.refresh(payoutAccountsProvider.future),
          child: ListView(
            padding: const EdgeInsets.all(FnbSpacing.s4),
            children: [
              Notice(
                tone: FnbTone.info,
                icon: LucideIcons.shieldCheck,
                text: t(T.vietqrApprovalIntro),
              ),
              const SizedBox(height: FnbSpacing.s3),
              if (list.isEmpty)
                StateMessage(icon: LucideIcons.landmark, title: t(T.vietqrApprovalEmpty))
              else
                for (final account in list) ...[
                  _AccountCard(
                    account: account,
                    onApprove: account.awaitingDevice
                        ? () => unawaited(_open(context, _ApproveSheet(account: account)))
                        : null,
                    onDisable: account.state == 'disabled'
                        ? null
                        : () => unawaited(
                            _open(
                              context,
                              _DisableSheet(
                                account: account,
                                lastLive: account.state == 'live' && liveCount == 1,
                              ),
                            ),
                          ),
                  ),
                  const SizedBox(height: FnbSpacing.s3),
                ],
            ],
          ),
        );
      },
    );
  }
}

class _AccountCard extends ConsumerWidget {
  const _AccountCard({required this.account, this.onApprove, this.onDisable});

  final PayoutAccount account;
  final VoidCallback? onApprove;
  final VoidCallback? onDisable;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final (tone, icon) = _states[account.state]!;
    final muted = TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.sm);
    final someone = t(T.payoutAccountsSomeone);
    final approve = onApprove;
    final disable = onDisable;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(FnbSpacing.s4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Icon(LucideIcons.landmark, color: palette.primary),
                const SizedBox(width: FnbSpacing.s2),
                Expanded(
                  child: Text(
                    account.bankLabel,
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: FnbTypeScale.md),
                  ),
                ),
                StatusBadge(
                  tone: tone,
                  icon: icon,
                  label: t('payoutAccounts.state.${account.state}'),
                ),
              ],
            ),
            const SizedBox(height: FnbSpacing.s2),
            _AccountIdentity(account: account),
            if (account.inUse) ...[
              const SizedBox(height: FnbSpacing.s2),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: StatusBadge(
                  tone: FnbTone.primary,
                  icon: LucideIcons.qrCode,
                  label: t(T.payoutAccountsInUse),
                ),
              ),
            ],
            const SizedBox(height: FnbSpacing.s2),
            Text(
              t(T.payoutAccountsRequested, {
                'name': account.createdBy ?? someone,
                'time': _when(account.createdAt),
              }),
              style: muted,
            ),
            if (account.awaitingDevice && account.approveBefore != null)
              Text(
                t(T.payoutAccountsApproveBefore, {'time': _when(account.approveBefore!)}),
                style: muted.copyWith(color: palette.onWarningSoft, fontWeight: FontWeight.w600),
              ),
            if (account.verifiedAt case final verified?)
              Text(
                t(T.payoutAccountsVerified, {
                  'name': account.verifiedBy ?? someone,
                  'device': account.verifiedDevice ?? someone,
                  'time': _when(verified),
                }),
                style: muted,
              ),
            if (account.activatesAt case final from? when account.state != 'disabled')
              Text(t(T.payoutAccountsActivatesAt, {'time': _when(from)}), style: muted),
            if (account.disabledAt case final disabled?)
              Text(
                t(T.payoutAccountsDisabledInfo, {
                  'name': account.disabledBy ?? someone,
                  'time': _when(disabled),
                }),
                style: muted,
              ),
            if (approve != null || disable != null) ...[
              const SizedBox(height: FnbSpacing.s3),
              Row(
                children: [
                  if (disable != null)
                    TextButton.icon(
                      onPressed: disable,
                      style: TextButton.styleFrom(foregroundColor: palette.danger),
                      icon: const Icon(LucideIcons.ban, size: 18),
                      label: Text(
                        t(
                          account.isRequest
                              ? T.payoutAccountsCancelRequest
                              : T.payoutAccountsDisable,
                        ),
                      ),
                    ),
                  const Spacer(),
                  if (approve != null)
                    FilledButton.icon(
                      onPressed: approve,
                      icon: const Icon(LucideIcons.shieldCheck),
                      label: Text(t(T.vietqrApprovalApprove)),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Account number large and spaced in groups of four, so it is easy to
/// compare digit by digit with a banking app.
class _AccountIdentity extends StatelessWidget {
  const _AccountIdentity({required this.account});

  final PayoutAccount account;

  static String grouped(String number) => [
    for (var i = 0; i < number.length; i += 4)
      number.substring(i, i + 4 > number.length ? number.length : i + 4),
  ].join(' ');

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SelectableText(
        grouped(account.accountNumber),
        style: const TextStyle(
          fontSize: FnbTypeScale.xl,
          fontWeight: FontWeight.w700,
          letterSpacing: 1,
          fontFeatures: [FontFeature.tabularFigures()],
        ),
      ),
      Text(account.accountName, style: const TextStyle(fontWeight: FontWeight.w600)),
    ],
  );
}

/// Password-confirmed action on one account; closes with a success message.
mixin _PasswordAction<W extends ConsumerStatefulWidget> on ConsumerState<W> {
  final password = TextEditingController();
  bool busy = false;
  String? error;

  @override
  void dispose() {
    password.dispose();
    super.dispose();
  }

  Future<void> run(String path, String Function(Object? reply) message) async {
    if (busy || password.text.isEmpty) return;
    final t = ref.read(translatorProvider);
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final reply = await ref
          .read(apiClientProvider)
          .post(path, body: {'currentPassword': password.text});
      ref.invalidate(payoutAccountsProvider);
      if (mounted) Navigator.of(context).pop(message(reply));
    } on ApiProblem catch (problem) {
      if (!mounted) return;
      password.clear();
      setState(() {
        busy = false;
        error = t.errorText(problem.code);
      });
    } on NetworkFailure {
      if (mounted) {
        setState(() {
          busy = false;
          error = t(T.billFailed);
        });
      }
    }
  }

  Widget passwordField(Translator t) => TextField(
    controller: password,
    enabled: !busy,
    obscureText: true,
    autocorrect: false,
    enableSuggestions: false,
    keyboardType: TextInputType.visiblePassword,
    maxLength: 128,
    decoration: InputDecoration(
      labelText: t(T.vietqrApprovalPassword),
      prefixIcon: const Icon(LucideIcons.keyRound),
      counterText: '',
    ),
    onChanged: (_) => setState(() => error = null),
  );

  Widget sheet({
    required Translator t,
    required IconData icon,
    required String title,
    required List<Widget> children,
    required Widget submit,
  }) => Padding(
    padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
    child: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetHeader(
            icon: icon,
            title: title,
            onClose: busy ? null : () => Navigator.of(context).pop(),
          ),
          if (busy) const LinearProgressIndicator(),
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
                ...children,
                const SizedBox(height: FnbSpacing.s3),
                passwordField(t),
                if (error case final message?) ...[
                  const SizedBox(height: FnbSpacing.s3),
                  Notice(tone: FnbTone.danger, text: message, alert: true),
                ],
                const SizedBox(height: FnbSpacing.s4),
                submit,
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class _ApproveSheet extends ConsumerStatefulWidget {
  const _ApproveSheet({required this.account});

  final PayoutAccount account;

  @override
  ConsumerState<_ApproveSheet> createState() => _ApproveSheetState();
}

class _ApproveSheetState extends ConsumerState<_ApproveSheet> with _PasswordAction {
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final account = widget.account;
    return sheet(
      t: t,
      icon: LucideIcons.shieldCheck,
      title: t(T.vietqrApprovalTitle),
      children: [
        Card(
          color: context.palette.surfaceMuted,
          child: Padding(
            padding: const EdgeInsets.all(FnbSpacing.s3),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(account.bankLabel, style: const TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: FnbSpacing.s1),
                _AccountIdentity(account: account),
              ],
            ),
          ),
        ),
        const SizedBox(height: FnbSpacing.s3),
        Notice(tone: FnbTone.warning, text: t(T.vietqrApprovalCheck)),
      ],
      submit: FilledButton.icon(
        onPressed: busy || password.text.isEmpty
            ? null
            : () => unawaited(
                run('/v1/payout-accounts/${account.id}/verify', (reply) {
                  try {
                    final from = PayoutAccount.fromJson(reply).activatesAt;
                    if (from != null) {
                      return t(T.vietqrApprovalApproved, {'time': _when(from)});
                    }
                  } on FormatException {
                    // Approved; the list reloads with the details either way.
                  }
                  return t(T.payoutAccountsStateCoolingOff);
                }),
              ),
        icon: const Icon(LucideIcons.shieldCheck),
        label: Text(t(T.vietqrApprovalApprove)),
      ),
    );
  }
}

class _DisableSheet extends ConsumerStatefulWidget {
  const _DisableSheet({required this.account, required this.lastLive});

  final PayoutAccount account;
  final bool lastLive;

  @override
  ConsumerState<_DisableSheet> createState() => _DisableSheetState();
}

class _DisableSheetState extends ConsumerState<_DisableSheet> with _PasswordAction {
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final account = widget.account;
    final label = t(account.isRequest ? T.payoutAccountsCancelRequest : T.payoutAccountsDisable);
    return sheet(
      t: t,
      icon: LucideIcons.ban,
      title: t(T.vietqrApprovalDisableTitle),
      children: [
        _AccountIdentity(account: account),
        const SizedBox(height: FnbSpacing.s2),
        Text(
          t(T.payoutAccountsDisableDialogDescription),
          style: TextStyle(color: context.palette.fgMuted, fontSize: FnbTypeScale.sm),
        ),
        if (widget.lastLive) ...[
          const SizedBox(height: FnbSpacing.s3),
          Notice(tone: FnbTone.danger, text: t(T.payoutAccountsDisableDialogLastLive)),
        ],
      ],
      submit: FilledButton.icon(
        style: FilledButton.styleFrom(
          backgroundColor: context.palette.danger,
          foregroundColor: context.palette.onDanger,
        ),
        onPressed: busy || password.text.isEmpty
            ? null
            : () => unawaited(
                run(
                  '/v1/payout-accounts/${account.id}/disable',
                  (_) => t(T.vietqrApprovalDisabled),
                ),
              ),
        icon: const Icon(LucideIcons.ban),
        label: Text(label),
      ),
    );
  }
}
