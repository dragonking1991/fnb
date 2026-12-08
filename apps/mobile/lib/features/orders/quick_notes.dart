import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/text/plain_text.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/modules.g.dart';
import '../../generated/order_rules.g.dart';
import 'order_cart.dart';

const List<String> _defaultKeys = [
  T.ordersQuickNotesLessIce,
  T.ordersQuickNotesNoIce,
  T.ordersQuickNotesLessSugar,
  T.ordersQuickNotesNoOnion,
  T.ordersQuickNotesSpicy,
  T.ordersQuickNotesNotSpicy,
  T.ordersQuickNotesTakeaway,
];

/// The tenant's `orders.quickNotes` setting, cleaned and capped like the API
/// does; null when it is missing, empty or malformed.
List<String>? parseQuickNotes(Object? value) {
  if (value is! List) return null;
  final notes = <String>[];
  final seen = <String>{};
  for (final item in value) {
    if (item is! String) continue;
    final note = clipText(sanitizePlainText(item), QuickNoteLimits.lengthMax).trim();
    if (note.isEmpty || !seen.add(note.toLowerCase())) continue;
    notes.add(note);
    if (notes.length == QuickNoteLimits.countMax) break;
  }
  return notes.isEmpty ? null : List.unmodifiable(notes);
}

/// Note chips for order lines: the tenant's own list, or the built-in set in
/// the current language (renamable through text customization).
final quickNotesProvider = Provider<List<String>>((ref) {
  final config = ref.watch(appConfigProvider).value;
  final custom = parseQuickNotes(config?.moduleSettings[ModuleKeys.orders]?['quickNotes']);
  if (custom != null) return custom;
  final t = ref.watch(translatorProvider);
  return List.unmodifiable(_defaultKeys.map(t.call));
});

/// One tap adds a chip's text to a line note; tapping it again removes it.
class QuickNoteChips extends ConsumerWidget {
  const QuickNoteChips({required this.note, required this.onChanged, super.key});

  final String note;

  /// Null disables the chips (e.g. while sending).
  final ValueChanged<String>? onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notes = ref.watch(quickNotesProvider);
    final t = ref.watch(translatorProvider);
    final onChanged = this.onChanged;
    return Semantics(
      container: true,
      label: t(T.ordersQuickNotesLabel),
      child: Wrap(
        spacing: FnbSpacing.s2,
        runSpacing: FnbSpacing.s1,
        children: [
          for (final tag in notes)
            FilterChip(
              label: Text(tag),
              selected: noteHasTag(note, tag),
              visualDensity: VisualDensity.compact,
              onSelected: onChanged == null ? null : (_) => onChanged(toggleNoteTag(note, tag)),
            ),
        ],
      ),
    );
  }
}
