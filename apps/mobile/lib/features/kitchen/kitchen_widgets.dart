import 'dart:async';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';

const Map<String, IconData> kKitchenStatusIcons = {
  'pending': LucideIcons.hourglass,
  'preparing': LucideIcons.flame,
  'ready': LucideIcons.bellRing,
  'served': LucideIcons.handPlatter,
  'voided': LucideIcons.ban,
};

/// Kitchen status of a line or a table: tone + icon + label.
class KitchenStatusBadge extends ConsumerWidget {
  const KitchenStatusBadge(this.status, {super.key});

  final String status;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    return StatusBadge(
      tone: kKitchenStatusTones[status] ?? FnbTone.neutral,
      icon: kKitchenStatusIcons[status] ?? LucideIcons.circleQuestionMark,
      label: t('kitchen.status.$status'),
    );
  }
}

/// How long a table has waited: amber from [lateAfter], red from [overdueAfter].
class TicketAgeBadge extends ConsumerWidget {
  const TicketAgeBadge({required this.since, required this.now, super.key});

  static const Duration lateAfter = Duration(minutes: 10);
  static const Duration overdueAfter = Duration(minutes: 20);

  final DateTime since;
  final DateTime now;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    // A device clock slightly behind the server's must not show negative ages.
    final waited = Duration(microseconds: max(0, now.difference(since).inMicroseconds));
    final overdue = waited >= overdueAfter;
    return StatusBadge(
      tone: overdue
          ? FnbTone.danger
          : waited >= lateAfter
          ? FnbTone.warning
          : FnbTone.neutral,
      icon: overdue ? LucideIcons.alarmClock : LucideIcons.clock,
      label: waited.inMinutes < 1
          ? t(T.kitchenJustNow)
          : t(T.kitchenTicketAge, {'minutes': waited.inMinutes}),
    );
  }
}

/// Rebuilds [builder] every half minute so waiting times stay current.
class KitchenClock extends StatefulWidget {
  const KitchenClock({required this.builder, super.key});

  final Widget Function(BuildContext context, DateTime now) builder;

  @override
  State<KitchenClock> createState() => _KitchenClockState();
}

class _KitchenClockState extends State<KitchenClock> {
  late final Timer _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 30), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(context, DateTime.now());
}
