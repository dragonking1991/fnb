import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../generated/design_tokens.g.dart';
import 'order_draft.dart';

class DraftRecovery extends Notifier<({String name, bool Function() restore})?> {
  DraftRecovery(this.target);
  final OrderTarget target;
  Timer? _timer;

  @override
  ({String name, bool Function() restore})? build() {
    ref.onDispose(() => _timer?.cancel());
    return null;
  }

  void remember(String name, bool Function() restore) {
    _timer?.cancel();
    state = (name: name, restore: restore);
    _timer = Timer(const Duration(seconds: 5), clear);
  }

  bool undo() {
    final removed = state;
    clear();
    return removed?.restore() ?? false;
  }

  void clear() {
    _timer?.cancel();
    state = null;
  }
}

final draftRecoveryProvider = NotifierProvider.autoDispose
    .family<DraftRecovery, ({String name, bool Function() restore})?, OrderTarget>(
      DraftRecovery.new,
    );

class DraftUndoBar extends ConsumerWidget {
  const DraftUndoBar({required this.target, super.key});

  final OrderTarget target;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final removed = ref.watch(draftRecoveryProvider(target));
    if (removed == null) return const SizedBox.shrink();
    final t = ref.watch(translatorProvider);
    return Material(
      color: Theme.of(context).colorScheme.secondaryContainer,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: FnbSpacing.s3),
        child: Row(
          children: [
            Expanded(child: Text(t('pos.undo.removed', {'name': removed.name}))),
            TextButton(
              onPressed: () {
                if (!ref.read(draftRecoveryProvider(target).notifier).undo()) {
                  ScaffoldMessenger.of(context)
                      .showSnackBar(SnackBar(content: Text(t('pos.undo.unavailable'))));
                }
              },
              child: Text(t('pos.undo.action')),
            ),
          ],
        ),
      ),
    );
  }
}
