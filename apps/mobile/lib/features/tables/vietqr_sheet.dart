import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/realtime/realtime_client.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'table_bill.dart';

final _codePattern = RegExp(r'^[A-Z0-9]{4,40}$');
final _payloadPattern = RegExp(r'^[\x20-\x7E]{20,512}$');
final _binPattern = RegExp(r'^[0-9]{6}$');
final _accountPattern = RegExp(r'^[0-9A-Za-z]{4,30}$');

/// A VietQR code for one round's exact unpaid balance (`PaymentIntentView`).
/// The server computes the amount and picks the payout account; the app only
/// renders what it got, after checking every field's shape.
class PaymentIntent {
  const PaymentIntent({
    required this.id,
    required this.code,
    required this.amountVnd,
    required this.orderVersion,
    required this.expiresAt,
    required this.qrPayload,
    required this.bankBin,
    required this.bankName,
    required this.accountNumber,
    required this.accountName,
  });

  factory PaymentIntent.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('intent');
    final id = json['id'];
    final code = json['code'];
    final amount = json['amountVnd'];
    final version = json['orderVersion'];
    final expires = json['expiresAt'];
    final payload = json['qrPayload'];
    final bank = json['bank'];
    if (id is! String ||
        !isUuid(id) ||
        code is! String ||
        !_codePattern.hasMatch(code) ||
        amount is! int ||
        amount < 1 ||
        version is! int ||
        version < 1 ||
        expires is! String ||
        payload is! String ||
        !_payloadPattern.hasMatch(payload) ||
        bank is! Map<String, Object?>) {
      throw const FormatException('intent fields');
    }
    final expiresAt = DateTime.tryParse(expires);
    final bin = bank['bin'];
    final name = bank['name'];
    final number = bank['accountNumber'];
    final holder = bank['accountName'];
    if (expiresAt == null ||
        bin is! String ||
        !_binPattern.hasMatch(bin) ||
        (name != null && name is! String) ||
        number is! String ||
        !_accountPattern.hasMatch(number) ||
        holder is! String) {
      throw const FormatException('intent bank');
    }
    final cleanName = name is String ? sanitizePlainText(name) : '';
    return PaymentIntent(
      id: id,
      code: code,
      amountVnd: amount,
      orderVersion: version,
      expiresAt: expiresAt,
      qrPayload: payload,
      bankBin: bin,
      bankName: cleanName.isEmpty ? null : cleanName,
      accountNumber: number,
      accountName: sanitizePlainText(holder),
    );
  }

  final String id;
  final String code;
  final int amountVnd;
  final int orderVersion;
  final DateTime expiresAt;
  final String qrPayload;
  final String bankBin;
  final String? bankName;
  final String accountNumber;
  final String accountName;
}

/// `mm:ss` left until [until]; never negative.
String formatCountdown(DateTime now, DateTime until) {
  final left = until.difference(now).inSeconds;
  final seconds = left < 0 ? 0 : left;
  final mm = (seconds ~/ 60).toString().padLeft(2, '0');
  final ss = (seconds % 60).toString().padLeft(2, '0');
  return '$mm:$ss';
}

/// Rounds a guest can pay by VietQR: billable and not yet fully paid.
List<BillRound> vietQrRounds(TableBill bill) => [
  for (final round in bill.payableRounds)
    if (round.totalVnd > round.paidVnd) round,
];

/// Whether the code on screen still matches the live bill: the round must
/// still be billable at the version the amount was taken from.
enum IntentFreshness { fresh, changed, closed }

IntentFreshness freshnessOf(PaymentIntent intent, String roundId, TableBill? bill) =>
    roundFreshness(intent.orderVersion, roundId, bill);

/// [freshnessOf] for any code made from a round at [orderVersion] (VietQR, MoMo).
IntentFreshness roundFreshness(int orderVersion, String roundId, TableBill? bill) {
  if (bill == null) return IntentFreshness.fresh;
  for (final round in bill.payableRounds) {
    if (round.id != roundId) continue;
    return round.version == orderVersion ? IntentFreshness.fresh : IntentFreshness.changed;
  }
  return IntentFreshness.closed;
}

/// Shows a VietQR code for one round. Closes itself with the amount once the
/// bank confirms the transfer (`payment.succeeded`, method bank_transfer).
class VietQrSheet extends ConsumerStatefulWidget {
  const VietQrSheet({required this.target, required this.bill, super.key});

  final BillTarget target;
  final TableBill bill;

  @override
  ConsumerState<VietQrSheet> createState() => _VietQrSheetState();
}

class _VietQrSheetState extends ConsumerState<VietQrSheet> {
  BillRound? _round;
  PaymentIntent? _intent;
  bool _busy = false;
  String? _error;
  int? _paidVnd;
  DateTime _now = DateTime.now();
  Timer? _ticker;
  StreamSubscription<RealtimeEvent>? _events;

  @override
  void initState() {
    super.initState();
    _events = ref.read(realtimeProvider)?.events.listen(_onEvent);
    final rounds = vietQrRounds(widget.bill);
    if (rounds.length == 1) {
      _round = rounds.single;
      WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_create()));
    }
  }

  @override
  void dispose() {
    _ticker?.cancel();
    unawaited(_events?.cancel());
    super.dispose();
  }

  void _onEvent(RealtimeEvent event) {
    final round = _round;
    final intent = _intent;
    if (event.name != 'payment.succeeded' ||
        round == null ||
        intent == null ||
        _paidVnd != null ||
        event.data['orderId'] != round.id ||
        event.data['method'] != 'bank_transfer') {
      return;
    }
    final amount = event.data['amountVnd'];
    _ticker?.cancel();
    unawaited(HapticFeedback.mediumImpact());
    setState(() => _paidVnd = amount is int && amount > 0 ? amount : intent.amountVnd);
  }

  Future<void> _create() async {
    final round = _round;
    if (round == null || _busy) return;
    final t = ref.read(translatorProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final json = await ref
          .read(apiClientProvider)
          .post(
            '/v1/branches/${widget.target.branchId}/orders/${round.id}/payment-intents',
            body: const <String, Object?>{},
          );
      final intent = PaymentIntent.fromJson(json);
      if (!mounted) return;
      _ticker?.cancel();
      _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
        if (mounted) setState(() => _now = DateTime.now());
      });
      setState(() {
        _intent = intent;
        _now = DateTime.now();
        _busy = false;
      });
      // The round turns "awaiting payment"; the bill shows it right away.
      ref.invalidate(tableBillProvider(widget.target));
    } on ApiProblem catch (problem) {
      if (!mounted) return;
      final noAccount = problem.fieldErrors.contains('no_active_payout_account');
      if (problem.code == 'conflict') ref.invalidate(tableBillProvider(widget.target));
      setState(() {
        _busy = false;
        _error = noAccount ? t(T.vietqrNoAccount) : t.errorText(problem.code);
      });
    } on NetworkFailure {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = t(T.vietqrFailed);
        });
      }
    } on FormatException {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = t(T.vietqrFailed);
        });
      }
    }
  }

  void _pick(BillRound round) {
    setState(() {
      _round = round;
      _intent = null;
    });
    unawaited(_create());
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final paid = _paidVnd;
    final intent = _intent;
    final round = _round;
    final live = ref.watch(tableBillProvider(widget.target)).value;
    final children = <Widget>[];
    if (paid != null) {
      children.add(_Paid(amount: paid));
    } else if (round == null) {
      children.addAll(_picker(t));
    } else if (intent == null) {
      children.addAll(_pending(t));
    } else {
      final freshness = freshnessOf(intent, round.id, live);
      final expired = !_now.isBefore(intent.expiresAt);
      children.add(
        _Code(
          intent: intent,
          now: _now,
          freshness: freshness,
          expired: expired,
          busy: _busy,
          error: _error,
          onRenew: freshness == IntentFreshness.closed ? null : () => unawaited(_create()),
        ),
      );
    }
    return SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetHeader(
            icon: LucideIcons.qrCode,
            title: t(T.vietqrTitle, {'table': widget.bill.tableName}),
            onClose: () => Navigator.of(context).pop(paid),
          ),
          if (_busy) const LinearProgressIndicator(),
          Padding(
            padding: const EdgeInsets.fromLTRB(
              FnbSpacing.s5,
              FnbSpacing.s2,
              FnbSpacing.s5,
              FnbSpacing.s5,
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
          ),
        ],
      ),
    );
  }

  List<Widget> _picker(Translator t) => [
    Text(t(T.vietqrPickRound), style: const TextStyle(fontWeight: FontWeight.w700)),
    const SizedBox(height: FnbSpacing.s2),
    for (final round in vietQrRounds(widget.bill))
      Card(
        child: ListTile(
          minTileHeight: FnbTouchTarget.pos,
          leading: const Icon(LucideIcons.receiptText),
          title: Text(
            t(T.vietqrRoundDue, {
              'code': round.code,
              'amount': formatVnd(t.locale, round.totalVnd - round.paidVnd),
            }),
          ),
          trailing: const Icon(LucideIcons.chevronRight),
          onTap: () => _pick(round),
        ),
      ),
  ];

  List<Widget> _pending(Translator t) => [
    if (_error case final message?) ...[
      Notice(tone: FnbTone.danger, text: message, alert: true),
      const SizedBox(height: FnbSpacing.s4),
      FilledButton.icon(
        onPressed: _busy ? null : () => unawaited(_create()),
        icon: const Icon(LucideIcons.refreshCw),
        label: Text(t(T.commonActionsRetry)),
      ),
    ] else
      const Padding(
        padding: EdgeInsets.all(FnbSpacing.s10),
        child: Center(child: CircularProgressIndicator()),
      ),
  ];
}

class _Code extends ConsumerWidget {
  const _Code({
    required this.intent,
    required this.now,
    required this.freshness,
    required this.expired,
    required this.busy,
    required this.error,
    required this.onRenew,
  });

  final PaymentIntent intent;
  final DateTime now;
  final IntentFreshness freshness;
  final bool expired;
  final bool busy;
  final String? error;
  final VoidCallback? onRenew;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final amount = formatVnd(t.locale, intent.amountVnd);
    final usable = !expired && freshness == IntentFreshness.fresh;
    final problem = switch (freshness) {
      IntentFreshness.closed => t(T.vietqrClosed),
      IntentFreshness.changed => t(T.vietqrChanged),
      IntentFreshness.fresh => expired ? t(T.vietqrExpired) : null,
    };
    final renew = onRenew;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          amount,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: FnbTypeScale.xl3,
            fontWeight: FontWeight.w800,
            fontFeatures: [FontFeature.tabularFigures()],
          ),
        ),
        const SizedBox(height: FnbSpacing.s3),
        Center(
          // Always dark modules on white with a quiet zone, in either theme.
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: const Color(0xFFFFFFFF),
              borderRadius: BorderRadius.circular(FnbRadii.lg),
              border: Border.all(color: palette.line),
            ),
            child: Padding(
              padding: const EdgeInsets.all(FnbSpacing.s4),
              child: usable
                  ? QrImageView(
                      data: intent.qrPayload,
                      size: 232,
                      padding: EdgeInsets.zero,
                      backgroundColor: const Color(0xFFFFFFFF),
                      errorCorrectionLevel: QrErrorCorrectLevel.M,
                      eyeStyle: const QrEyeStyle(
                        eyeShape: QrEyeShape.square,
                        color: Color(0xFF000000),
                      ),
                      dataModuleStyle: const QrDataModuleStyle(
                        dataModuleShape: QrDataModuleShape.square,
                        color: Color(0xFF000000),
                      ),
                      semanticsLabel: t(T.vietqrQrLabel, {'amount': amount}),
                    )
                  : const SizedBox.square(
                      dimension: 232,
                      child: Icon(LucideIcons.qrCode, size: 96, color: Color(0xFFBDBDBD)),
                    ),
            ),
          ),
        ),
        const SizedBox(height: FnbSpacing.s3),
        if (problem != null) ...[
          Notice(tone: FnbTone.warning, text: problem, alert: true),
          const SizedBox(height: FnbSpacing.s2),
          Notice(tone: FnbTone.info, icon: LucideIcons.inbox, text: t(T.vietqrLateNote)),
          if (error case final message?) ...[
            const SizedBox(height: FnbSpacing.s2),
            Notice(tone: FnbTone.danger, text: message, alert: true),
          ],
          if (renew != null) ...[
            const SizedBox(height: FnbSpacing.s3),
            FilledButton.icon(
              onPressed: busy ? null : renew,
              icon: const Icon(LucideIcons.refreshCw),
              label: Text(t(T.vietqrRenew)),
            ),
          ],
        ] else ...[
          _Waiting(countdown: formatCountdown(now, intent.expiresAt)),
          const SizedBox(height: FnbSpacing.s2),
          Text(
            t(T.vietqrHint),
            textAlign: TextAlign.center,
            style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.sm),
          ),
        ],
        const SizedBox(height: FnbSpacing.s4),
        _Detail(label: t(T.vietqrBank), value: intent.bankName ?? 'BIN ${intent.bankBin}'),
        _Detail(label: t(T.vietqrAccountNumber), value: intent.accountNumber, copy: true),
        _Detail(label: t(T.vietqrAccountName), value: intent.accountName),
        _Detail(label: t(T.vietqrContent), value: intent.code, copy: true),
      ],
    );
  }
}

class _Waiting extends ConsumerWidget {
  const _Waiting({required this.countdown});

  final String countdown;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final realtime = ref.watch(realtimeProvider);
    final palette = context.palette;
    final status = realtime?.status;
    return Column(
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            SizedBox.square(
              dimension: 16,
              child: CircularProgressIndicator(strokeWidth: 2, color: palette.primary),
            ),
            const SizedBox(width: FnbSpacing.s2),
            Flexible(
              child: Text(t(T.vietqrWaiting), style: const TextStyle(fontWeight: FontWeight.w600)),
            ),
            const SizedBox(width: FnbSpacing.s3),
            Icon(LucideIcons.timer, size: 16, color: palette.fgMuted),
            const SizedBox(width: FnbSpacing.s1),
            Text(
              t(T.vietqrExpiresIn, {'time': countdown}),
              style: TextStyle(
                color: palette.fgMuted,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
          ],
        ),
        if (status != null)
          ValueListenableBuilder<RealtimeStatus>(
            valueListenable: status,
            builder: (_, value, _) => value == RealtimeStatus.online
                ? const SizedBox.shrink()
                : Padding(
                    padding: const EdgeInsets.only(top: FnbSpacing.s2),
                    child: Notice(
                      tone: FnbTone.warning,
                      icon: LucideIcons.wifiOff,
                      text: t(T.vietqrOffline),
                    ),
                  ),
          ),
      ],
    );
  }
}

class _Detail extends ConsumerWidget {
  const _Detail({required this.label, required this.value, this.copy = false});

  final String label;
  final String value;
  final bool copy;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: FnbTouchTarget.comfortable),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.xs),
                ),
                SelectableText(value, style: const TextStyle(fontWeight: FontWeight.w600)),
              ],
            ),
          ),
          if (copy)
            IconButton(
              tooltip: t(T.vietqrCopy, {'field': label}),
              icon: const Icon(LucideIcons.copy, size: 20),
              onPressed: () {
                unawaited(Clipboard.setData(ClipboardData(text: value)));
                ScaffoldMessenger.of(context)
                    .showSnackBar(SnackBar(content: Text(t(T.vietqrCopied, {'field': label}))));
              },
            ),
        ],
      ),
    );
  }
}

class _Paid extends ConsumerWidget {
  const _Paid({required this.amount});

  final int amount;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    return Semantics(
      liveRegion: true,
      child: Column(
        children: [
          const SizedBox(height: FnbSpacing.s4),
          DecoratedBox(
            decoration: BoxDecoration(color: palette.successSoft, shape: BoxShape.circle),
            child: Padding(
              padding: const EdgeInsets.all(FnbSpacing.s4),
              child: Icon(LucideIcons.circleCheck, size: 48, color: palette.onSuccessSoft),
            ),
          ),
          const SizedBox(height: FnbSpacing.s3),
          Text(
            t(T.vietqrPaid, {'amount': formatVnd(t.locale, amount)}),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: FnbTypeScale.lg, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: FnbSpacing.s5),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: () => Navigator.of(context).pop(amount),
              icon: const Icon(LucideIcons.check),
              label: Text(t(T.commonActionsClose)),
            ),
          ),
        ],
      ),
    );
  }
}
