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
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'table_bill.dart';
import 'vietqr_sheet.dart';

final _qrPattern = RegExp(r'^[\x20-\x7E]{10,2000}$');
const _statuses = {'pending', 'succeeded', 'failed', 'cancelled', 'needs_review'};

/// A MoMo wallet payment for one round's exact balance (`MomoPaymentView`).
/// The server computes the amount and talks to MoMo; the app only renders
/// the QR payload it got, after checking every field's shape.
class MomoPayment {
  const MomoPayment({
    required this.id,
    required this.status,
    required this.amountVnd,
    required this.orderVersion,
    required this.expiresAt,
    required this.qrCode,
    required this.sandbox,
  });

  factory MomoPayment.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('momo');
    final id = json['id'];
    final status = json['status'];
    final amount = json['amountVnd'];
    final version = json['orderVersion'];
    final expires = json['expiresAt'];
    final qr = json['qrCode'];
    final sandbox = json['sandbox'];
    final expiresAt = expires is String ? DateTime.tryParse(expires) : null;
    if (id is! String ||
        !isUuid(id) ||
        status is! String ||
        !_statuses.contains(status) ||
        amount is! int ||
        amount < 1 ||
        version is! int ||
        version < 1 ||
        expiresAt == null ||
        (qr != null && (qr is! String || !_qrPattern.hasMatch(qr))) ||
        sandbox is! bool) {
      throw const FormatException('momo fields');
    }
    return MomoPayment(
      id: id,
      status: status,
      amountVnd: amount,
      orderVersion: version,
      expiresAt: expiresAt,
      qrCode: qr as String?,
      sandbox: sandbox,
    );
  }

  final String id;
  final String status;
  final int amountVnd;
  final int orderVersion;
  final DateTime expiresAt;
  final String? qrCode;
  final bool sandbox;
}

/// Shows a MoMo QR for one round. Closes itself with the amount once MoMo
/// confirms (`payment.succeeded`, method momo) or a status check says paid.
class MomoSheet extends ConsumerStatefulWidget {
  const MomoSheet({required this.target, required this.bill, super.key});

  final BillTarget target;
  final TableBill bill;

  @override
  ConsumerState<MomoSheet> createState() => _MomoSheetState();
}

class _MomoSheetState extends ConsumerState<MomoSheet> {
  BillRound? _round;
  MomoPayment? _payment;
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
    final payment = _payment;
    if (event.name != 'payment.succeeded' ||
        round == null ||
        payment == null ||
        _paidVnd != null ||
        event.data['orderId'] != round.id ||
        event.data['method'] != 'momo') {
      return;
    }
    final amount = event.data['amountVnd'];
    _markPaid(amount is int && amount > 0 ? amount : payment.amountVnd);
  }

  void _markPaid(int amount) {
    _ticker?.cancel();
    unawaited(HapticFeedback.mediumImpact());
    setState(() => _paidVnd = amount);
  }

  String get _base => '/v1/branches/${widget.target.branchId}/orders/${_round!.id}/momo-payments';

  Future<void> _create() async {
    if (_round == null || _busy) return;
    await _call(() => ref.read(apiClientProvider).post(_base, body: const <String, Object?>{}));
    if (!mounted || _payment == null) return;
    _ticker?.cancel();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _now = DateTime.now());
    });
    // The round turns "awaiting payment"; the bill shows it right away.
    ref.invalidate(tableBillProvider(widget.target));
  }

  Future<void> _check() async {
    final payment = _payment;
    if (payment == null || _busy) return;
    final t = ref.read(translatorProvider);
    await _call(
      () => ref
          .read(apiClientProvider)
          .post('$_base/${payment.id}/check', body: const <String, Object?>{}),
    );
    final fresh = _payment;
    if (!mounted || fresh == null || _error != null) return;
    if (fresh.status == 'succeeded') {
      _markPaid(fresh.amountVnd);
      ref.invalidate(tableBillProvider(widget.target));
    } else if (fresh.status == 'pending') {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t(T.momoNotYet))));
    }
  }

  Future<void> _call(Future<Object?> Function() request) async {
    final t = ref.read(translatorProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final payment = MomoPayment.fromJson(await request());
      if (!mounted) return;
      setState(() {
        _payment = payment;
        _now = DateTime.now();
        _busy = false;
      });
    } on ApiProblem catch (problem) {
      if (!mounted) return;
      if (problem.code == 'conflict') ref.invalidate(tableBillProvider(widget.target));
      setState(() {
        _busy = false;
        _error = t.errorText(problem.code);
      });
    } on NetworkFailure {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = t(T.momoCreateFailed);
        });
      }
    } on FormatException {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = t(T.momoCreateFailed);
        });
      }
    }
  }

  void _pick(BillRound round) {
    setState(() {
      _round = round;
      _payment = null;
    });
    unawaited(_create());
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final paid = _paidVnd;
    final payment = _payment;
    final round = _round;
    final live = ref.watch(tableBillProvider(widget.target)).value;
    final children = <Widget>[];
    if (paid != null) {
      children.add(_Paid(amount: paid));
    } else if (round == null) {
      children.addAll(_picker(t));
    } else if (payment == null) {
      children.addAll(_pending(t));
    } else {
      children.add(
        _Code(
          payment: payment,
          now: _now,
          freshness: roundFreshness(payment.orderVersion, round.id, live),
          busy: _busy,
          error: _error,
          onRenew: () => unawaited(_create()),
          onCheck: () => unawaited(_check()),
        ),
      );
    }
    return SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetHeader(
            icon: LucideIcons.wallet,
            title: t(T.momoTitle, {'table': widget.bill.tableName}),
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
    required this.payment,
    required this.now,
    required this.freshness,
    required this.busy,
    required this.error,
    required this.onRenew,
    required this.onCheck,
  });

  final MomoPayment payment;
  final DateTime now;
  final IntentFreshness freshness;
  final bool busy;
  final String? error;
  final VoidCallback onRenew;
  final VoidCallback onCheck;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final amount = formatVnd(t.locale, payment.amountVnd);
    final expired = !now.isBefore(payment.expiresAt);
    final qr = payment.qrCode;
    final pending = payment.status == 'pending';
    final problem = switch ((payment.status, freshness)) {
      ('needs_review', _) => t(T.momoReview),
      ('failed', _) => t(T.momoFailed),
      (_, IntentFreshness.closed) => t(T.vietqrClosed),
      (_, IntentFreshness.changed) => t(T.vietqrChanged),
      ('cancelled', _) => t(T.momoExpired),
      _ => expired ? t(T.momoExpired) : null,
    };
    final usable = problem == null && pending && qr != null;
    final canRenew = freshness != IntentFreshness.closed && payment.status != 'needs_review';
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
        if (payment.sandbox) ...[
          const SizedBox(height: FnbSpacing.s2),
          Notice(tone: FnbTone.warning, icon: LucideIcons.flaskConical, text: t(T.momoSandbox)),
        ],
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
                      data: qr,
                      size: 232,
                      padding: EdgeInsets.zero,
                      backgroundColor: const Color(0xFFFFFFFF),
                      errorCorrectionLevel: QrErrorCorrectLevel.L,
                      eyeStyle: const QrEyeStyle(
                        eyeShape: QrEyeShape.square,
                        color: Color(0xFF000000),
                      ),
                      dataModuleStyle: const QrDataModuleStyle(
                        dataModuleShape: QrDataModuleShape.square,
                        color: Color(0xFF000000),
                      ),
                      semanticsLabel: t(T.momoQrLabel, {'amount': amount}),
                    )
                  : const SizedBox.square(
                      dimension: 232,
                      child: Icon(LucideIcons.wallet, size: 96, color: Color(0xFFBDBDBD)),
                    ),
            ),
          ),
        ),
        const SizedBox(height: FnbSpacing.s3),
        if (problem != null) ...[
          Notice(tone: FnbTone.warning, text: problem, alert: true),
          if (payment.status != 'needs_review') ...[
            const SizedBox(height: FnbSpacing.s2),
            Notice(tone: FnbTone.info, icon: LucideIcons.inbox, text: t(T.momoLateNote)),
          ],
        ] else ...[
          _Waiting(countdown: formatCountdown(now, payment.expiresAt)),
          const SizedBox(height: FnbSpacing.s2),
          Text(
            t(T.momoHint),
            textAlign: TextAlign.center,
            style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.sm),
          ),
        ],
        if (error case final message?) ...[
          const SizedBox(height: FnbSpacing.s2),
          Notice(tone: FnbTone.danger, text: message, alert: true),
        ],
        const SizedBox(height: FnbSpacing.s3),
        Row(
          children: [
            if (pending || payment.status == 'cancelled')
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: busy ? null : onCheck,
                  icon: const Icon(LucideIcons.refreshCcw),
                  label: Text(t(T.momoCheck)),
                ),
              ),
            if ((pending || payment.status == 'cancelled') && problem != null && canRenew)
              const SizedBox(width: FnbSpacing.s2),
            if (problem != null && canRenew)
              Expanded(
                child: FilledButton.icon(
                  onPressed: busy ? null : onRenew,
                  icon: const Icon(LucideIcons.refreshCw),
                  label: Text(t(T.momoRenew)),
                ),
              ),
          ],
        ),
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
              child: Text(t(T.momoWaiting), style: const TextStyle(fontWeight: FontWeight.w600)),
            ),
            const SizedBox(width: FnbSpacing.s3),
            Icon(LucideIcons.timer, size: 16, color: palette.fgMuted),
            const SizedBox(width: FnbSpacing.s1),
            Text(
              t(T.momoExpiresIn, {'time': countdown}),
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
                      text: t(T.momoOffline),
                    ),
                  ),
          ),
      ],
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
            t(T.momoPaid, {'amount': formatVnd(t.locale, amount)}),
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
