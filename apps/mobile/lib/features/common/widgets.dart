import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/order_rules.g.dart';

/// Inline message in a tone (icon + text, never colour alone). [alert] makes
/// screen readers announce it as soon as it appears.
class Notice extends StatelessWidget {
  const Notice({required this.tone, required this.text, this.icon, this.alert = false, super.key});

  final FnbTone tone;
  final String text;
  final IconData? icon;
  final bool alert;

  static const Map<FnbTone, IconData> _icons = {
    FnbTone.warning: LucideIcons.triangleAlert,
    FnbTone.danger: LucideIcons.circleAlert,
    FnbTone.success: LucideIcons.circleCheck,
  };

  @override
  Widget build(BuildContext context) {
    final colors = toneColors(context.palette, tone);
    return Semantics(
      container: true,
      liveRegion: alert,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: colors.background,
          borderRadius: BorderRadius.circular(FnbRadii.md),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s3, vertical: FnbSpacing.s2),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Icon(
                  icon ?? _icons[tone] ?? LucideIcons.info,
                  size: 16,
                  color: colors.foreground,
                ),
              ),
              const SizedBox(width: FnbSpacing.s2),
              Expanded(
                child: Text(
                  text,
                  style: TextStyle(color: colors.foreground, fontSize: FnbTypeScale.sm),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// − quantity + with 48 px targets, capped at [OrderLimits.quantityMax].
/// When [removable], minus turns into a bin at one and reports 0; otherwise
/// it stops at one (the row has its own remove button).
class QuantityStepper extends ConsumerWidget {
  const QuantityStepper({
    required this.name,
    required this.quantity,
    required this.onChanged,
    this.removable = true,
    super.key,
  });

  final String name;
  final int quantity;
  final ValueChanged<int>? onChanged;
  final bool removable;

  static const _target = BoxConstraints.tightFor(
    width: FnbTouchTarget.comfortable,
    height: FnbTouchTarget.comfortable,
  );

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final change = onChanged;
    final removes = removable && quantity <= 1;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: palette.surface,
        border: Border.all(color: palette.line),
        borderRadius: BorderRadius.circular(FnbRadii.md),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          IconButton(
            onPressed: change == null || (!removable && quantity <= 1)
                ? null
                : () => change(quantity - 1),
            tooltip: removes
                ? t(T.ordersRemoveLine, {'name': name})
                : t(T.ordersDecrease, {'name': name}),
            constraints: _target,
            color: removes ? palette.danger : palette.fgMuted,
            icon: Icon(removes ? LucideIcons.trash2 : LucideIcons.minus, size: 18),
          ),
          ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 28),
            child: Text(
              '$quantity',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: FnbTypeScale.md,
                fontWeight: FontWeight.w700,
                fontFeatures: [FontFeature.tabularFigures()],
              ),
            ),
          ),
          IconButton(
            onPressed: change == null || quantity >= OrderLimits.quantityMax
                ? null
                : () => change(quantity + 1),
            tooltip: t(T.ordersIncrease, {'name': name}),
            constraints: _target,
            color: palette.primary,
            icon: const Icon(LucideIcons.plus, size: 18),
          ),
        ],
      ),
    );
  }
}

/// Bottom sheet title row: icon, title (a heading for screen readers) and a
/// close button, disabled when [onClose] is null.
class SheetHeader extends ConsumerWidget {
  const SheetHeader({required this.icon, required this.title, required this.onClose, super.key});

  final IconData icon;
  final String title;
  final VoidCallback? onClose;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translatorProvider);
    return Padding(
      padding: const EdgeInsets.fromLTRB(FnbSpacing.s5, 0, FnbSpacing.s2, FnbSpacing.s2),
      child: Row(
        children: [
          Icon(icon, size: 22, color: context.palette.primary),
          const SizedBox(width: FnbSpacing.s2),
          Expanded(
            child: Semantics(
              header: true,
              child: Text(
                title,
                style: const TextStyle(fontSize: FnbTypeScale.lg, fontWeight: FontWeight.w700),
              ),
            ),
          ),
          IconButton(
            onPressed: onClose,
            tooltip: t(T.commonActionsClose),
            icon: const Icon(LucideIcons.x),
          ),
        ],
      ),
    );
  }
}

/// Status chip: tone colour + icon + label (never colour alone).
class StatusBadge extends StatelessWidget {
  const StatusBadge({required this.tone, required this.icon, required this.label, super.key});

  final FnbTone tone;
  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final colors = toneColors(context.palette, tone);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colors.background,
        borderRadius: BorderRadius.circular(FnbRadii.full),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s2, vertical: FnbSpacing.s1),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: colors.foreground),
            const SizedBox(width: FnbSpacing.s1),
            Flexible(
              child: Text(
                label,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: colors.foreground,
                  fontSize: FnbTypeScale.xs,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Centred empty/error/info state with an optional action.
class StateMessage extends StatelessWidget {
  const StateMessage({
    required this.icon,
    required this.title,
    this.description,
    this.action,
    super.key,
  });

  final IconData icon;
  final String title;
  final String? description;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(FnbSpacing.s6),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DecoratedBox(
                decoration: BoxDecoration(
                  color: palette.primarySoft,
                  borderRadius: BorderRadius.circular(FnbRadii.xl),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(FnbSpacing.s4),
                  child: Icon(icon, size: 32, color: palette.onPrimarySoft),
                ),
              ),
              const SizedBox(height: FnbSpacing.s4),
              Text(
                title,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.titleLarge
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              if (description != null) ...[
                const SizedBox(height: FnbSpacing.s2),
                Text(
                  description!,
                  textAlign: TextAlign.center,
                  style: TextStyle(color: palette.fgMuted),
                ),
              ],
              if (action != null) ...[const SizedBox(height: FnbSpacing.s6), action!],
            ],
          ),
        ),
      ),
    );
  }
}
