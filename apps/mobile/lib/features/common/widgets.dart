import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';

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
