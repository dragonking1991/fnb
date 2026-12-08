import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/feedback/success_feedback.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/network/pending_orders.dart';
import '../../generated/i18n.g.dart';
import '../../generated/order_rules.g.dart';
import '../tables/table_bill.dart';
import '../tables/tables_screen.dart';
import 'draft_recovery.dart';
import 'frequent_items.dart';
import 'menu.dart';
import 'order_cart.dart';
import 'voice_draft.dart';

/// Why the last send or voice add did not go through.
sealed class OrderFailure {
  const OrderFailure();

  String describe(Translator t);
}

/// No answer from the API; sending again is safe (same idempotency key).
final class OfflineFailure extends OrderFailure {
  const OfflineFailure();

  @override
  String describe(Translator t) => t('pos.network.orderPending');
}

/// These dishes sold out and were taken off the order; nothing was sent.
final class SoldOutFailure extends OrderFailure {
  const SoldOutFailure(this.names);

  final List<String> names;

  @override
  String describe(Translator t) => t(T.ordersSoldOutRemoved, {'items': names.join(', ')});
}

/// Options picked for some lines sold out or changed; nothing was sent. The
/// review marks those lines.
final class OptionsChangedFailure extends OrderFailure {
  const OptionsChangedFailure();

  @override
  String describe(Translator t) => t(T.ordersOptionsChanged);
}

/// The table was removed from the floor plan meanwhile.
final class TableGoneFailure extends OrderFailure {
  const TableGoneFailure();

  @override
  String describe(Translator t) => t(T.ordersTableGone);
}

final class LinesMaxFailure extends OrderFailure {
  const LinesMaxFailure();

  @override
  String describe(Translator t) => t(T.ordersLinesMax, {'count': OrderLimits.itemsMax});
}

/// Any other refusal, explained by its error code.
final class RejectedFailure extends OrderFailure {
  const RejectedFailure(this.code);

  final String code;

  @override
  String describe(Translator t) => t.errorText(code);
}

/// The order being put together for one table, with the voice lines still
/// under review.
class OrderDraft {
  const OrderDraft({
    this.cart = OrderCart.empty,
    this.voice = const [],
    this.sending = false,
    this.failure,
    this.sentCode,
    this.awaitingRetry = false,
  });

  final OrderCart cart;
  final List<VoiceLine> voice;
  final bool sending;
  final OrderFailure? failure;

  /// Set by the state right after a send succeeded: the new order's code.
  final String? sentCode;
  final bool awaitingRetry;
  bool get locked => sending || awaitingRetry;

  /// Nothing would be lost by leaving.
  bool get isBlank => cart.isEmpty && voice.isEmpty;
}

typedef OrderTarget = ({String branchId, String tableId});

const String _soldOutPrefix = 'product_unavailable:';

/// What is wrong with the options of [line] on [menu] (see
/// [Menu.checkOptionPicks]); empty when they are fine or the dish is gone
/// (sold-out dishes are taken off on their own).
List<String> optionProblems(Menu menu, CartLine line) {
  final product = menu.product(line.productId);
  return product == null ? const [] : menu.checkOptionPicks(product, line.optionIds);
}

class OrderDraftController extends Notifier<OrderDraft> {
  OrderDraftController(this.target);

  final OrderTarget target;

  // A retried send reuses its key until the order changes, so a lost
  // response never creates the order twice.
  ({String fingerprint, String key})? _attempt;
  int _nextVoiceKey = 0;

  @override
  OrderDraft build() => const OrderDraft();

  /// Adds a dish; the same dish with the same options joins its line. False
  /// when it would be a new line beyond [OrderLimits.itemsMax] (or a send is
  /// in flight).
  bool addDish(NewLine line) {
    final draft = state;
    if (draft.locked) return false;
    final cart = draft.cart.add(line);
    if (identical(cart, draft.cart)) return false;
    state = OrderDraft(cart: cart, voice: draft.voice);
    return true;
  }

  /// New quantity for the line [key]; 0 or less removes it.
  void setQuantity(String key, int quantity) {
    final draft = state;
    if (draft.locked) return;
    final removed = draft.cart[key];
    if (quantity <= 0 && removed != null) {
      final index = draft.cart.keys.toList().indexOf(key);
      ref.read(draftRecoveryProvider(target).notifier).remember(removed.name, () {
        if (!ref.mounted || state.locked) return false;
        final restored = state.cart.restore(removed, index);
        if (identical(restored, state.cart)) return false;
        state = OrderDraft(cart: restored, voice: state.voice);
        return true;
      });
    }
    state = OrderDraft(cart: draft.cart.withQuantity(key, quantity), voice: draft.voice);
  }

  /// Other options (and quantity) for the line [key]: it keeps its place, or
  /// joins the line that already has them.
  void changeOptions(String key, List<String> optionIds, int quantity) {
    final draft = state;
    if (draft.locked) return;
    state = OrderDraft(cart: draft.cart.withOptions(key, optionIds, quantity), voice: draft.voice);
  }

  void setNote(String key, String note) {
    final draft = state;
    if (draft.locked) return;
    state = OrderDraft(
      cart: draft.cart.withNote(key, note),
      voice: draft.voice,
      failure: draft.failure,
    );
  }

  void clearFailure() {
    final draft = state;
    if (draft.failure == null || draft.awaitingRetry) return;
    state = OrderDraft(cart: draft.cart, voice: draft.voice, sending: draft.sending);
  }

  /// Adds what the API made of a transcript to the lines under review. Dishes
  /// sold out on [menu] are left out; [unsure] marks every line for checking.
  /// False when the review list was already full and lines were dropped.
  bool appendVoice(Iterable<VoiceDraftLine> lines, {required bool unsure, required Menu menu}) {
    final draft = state;
    if (draft.locked) return false;
    final found = [
      for (final line in lines)
        if (menu.isAvailable(line.product.productId))
          VoiceLine(
            key: _nextVoiceKey++,
            product: line.product,
            quantity: line.quantity,
            note: line.note,
            heard: line.heard,
            check: unsure || line.lowConfidence,
            alternatives: [
              for (final other in line.alternatives)
                if (menu.isAvailable(other.productId)) other,
            ],
          ),
    ];
    final voice = [...draft.voice, ...found];
    state = OrderDraft(
      cart: draft.cart,
      voice: voice.take(OrderLimits.itemsMax).toList(),
      sending: draft.sending,
      failure: draft.failure,
    );
    return voice.length <= OrderLimits.itemsMax;
  }

  void updateVoice(int key, VoiceLine Function(VoiceLine line) change) {
    final draft = state;
    if (draft.locked) return;
    state = OrderDraft(
      cart: draft.cart,
      voice: [for (final line in draft.voice) line.key == key ? change(line) : line],
      sending: draft.sending,
      failure: draft.failure,
    );
  }

  void removeVoice(int key) {
    final draft = state;
    if (draft.locked) return;
    final index = draft.voice.indexWhere((line) => line.key == key);
    if (index < 0) return;
    final removed = draft.voice[index];
    ref.read(draftRecoveryProvider(target).notifier).remember(removed.product.name, () {
      if (!ref.mounted || state.locked || state.voice.length >= OrderLimits.itemsMax) return false;
      final voice = [...state.voice];
      voice.insert(index.clamp(0, voice.length), removed);
      state = OrderDraft(cart: state.cart, voice: voice);
      return true;
    });
    state = OrderDraft(
      cart: draft.cart,
      voice: [
        for (final line in draft.voice)
          if (line.key != key) line,
      ],
      sending: draft.sending,
      failure: draft.failure,
    );
  }

  /// Moves the reviewed voice lines into the order, with the default options
  /// of each dish ([Menu.defaultOptionIds], changeable in the review):
  /// quantities add up and new notes are appended. Returns the number of
  /// dishes added, or why none were.
  ({int added, OrderFailure? failure}) addVoice(Menu menu) {
    final draft = state;
    if (draft.locked || draft.voice.isEmpty) return (added: 0, failure: null);
    final onMenu = [
      for (final line in draft.voice)
        if (menu.product(line.product.productId) case final product? when product.available)
          (line: line, product: product),
    ];
    if (onMenu.isEmpty) {
      return (
        added: 0,
        failure: SoldOutFailure([for (final line in draft.voice) line.product.name]),
      );
    }
    final cart = draft.cart.plus([
      for (final (:line, :product) in onMenu)
        NewLine(
          productId: product.id,
          name: line.product.name,
          quantity: line.quantity,
          note: line.note,
          optionIds: menu.defaultOptionIds(product) ?? const [],
        ),
    ]);
    final added = cart.count - draft.cart.count;
    if (added == 0) return (added: 0, failure: const LinesMaxFailure());
    state = OrderDraft(cart: cart);
    return (added: added, failure: null);
  }

  /// Copies the live lines of an earlier round (dish, quantity, options,
  /// note) into the order; dishes no longer available on [menu] are left out.
  /// Options that changed meanwhile hold the send until picked again.
  ({int added, OrderFailure? failure}) repeatRound(BillRound round, Menu menu) {
    final draft = state;
    final lines = round.liveLines;
    if (draft.locked || lines.isEmpty) return (added: 0, failure: null);
    final onMenu = [
      for (final line in lines)
        if (line.productId case final id?)
          if (menu.product(id) case final product? when product.available)
            NewLine(
              productId: product.id,
              name: product.name,
              quantity: line.quantity,
              note: line.note ?? '',
              optionIds: line.optionIds,
            ),
    ];
    if (onMenu.isEmpty) {
      return (added: 0, failure: SoldOutFailure([for (final line in lines) line.name]));
    }
    final cart = draft.cart.plus(onMenu);
    final added = cart.count - draft.cart.count;
    if (added == 0) return (added: 0, failure: const LinesMaxFailure());
    state = OrderDraft(cart: cart, voice: draft.voice);
    return (added: added, failure: null);
  }

  /// Sends the order to the kitchen: its code (also in [OrderDraft.sentCode]),
  /// or null with the reason in [OrderDraft.failure]. Dishes sold out on
  /// [menu] are taken off first; lines whose options no longer fit [menu]
  /// stop the send until they are chosen again.
  Future<String?> send(Menu menu) async {
    final draft = state;
    if (draft.sending || draft.cart.isEmpty) return null;
    final gone = [
      for (final id in draft.cart.productIds)
        if (!menu.isAvailable(id)) id,
    ];
    if (!draft.awaitingRetry && gone.isNotEmpty) {
      state = OrderDraft(
        cart: draft.cart.withoutProducts(gone),
        voice: draft.voice,
        failure: SoldOutFailure([for (final id in gone) draft.cart.nameOf(id)!]),
      );
      return null;
    }
    if (!draft.awaitingRetry &&
        draft.cart.lines.any((entry) => optionProblems(menu, entry.value).isNotEmpty)) {
      state = OrderDraft(
        cart: draft.cart,
        voice: draft.voice,
        failure: const OptionsChangedFailure(),
      );
      return null;
    }

    final body = {'tableId': target.tableId, 'items': draft.cart.toRequestItems()};
    final fingerprint = jsonEncode(body);
    final previous = _attempt;
    final attempt = previous != null && previous.fingerprint == fingerprint
        ? previous
        : (fingerprint: fingerprint, key: newIdempotencyKey());
    _attempt = attempt;
    ref.read(draftRecoveryProvider(target).notifier).clear();
    state = OrderDraft(cart: draft.cart, voice: draft.voice, sending: true);

    try {
      final json = await ref
          .read(apiClientProvider)
          .post('/v1/branches/${target.branchId}/orders', body: body, idempotencyKey: attempt.key);
      if (!ref.mounted) return null;
      _attempt = null;
      ref.read(pendingOrdersProvider.notifier).remove(target.branchId, target.tableId);
      ref
        ..invalidate(tablesProvider(target.branchId))
        ..invalidate(tableBillProvider(target));
      successFeedback();
      ref.read(frequentItemsProvider.notifier).record(draft.cart.productIds);
      final code = json is Map<String, Object?> ? json['code'] : null;
      final sent = code is String ? code : '';
      state = OrderDraft(voice: state.voice, sentCode: sent);
      return sent;
    } on ApiProblem catch (problem) {
      if (!ref.mounted) return null;
      if (problem.status >= 500 || problem.code == 'idempotency_conflict') {
        _holdForRetry();
      } else {
        ref.read(pendingOrdersProvider.notifier).remove(target.branchId, target.tableId);
        state = _rejected(problem);
      }
    } on NetworkFailure {
      if (!ref.mounted) return null;
      _holdForRetry();
    } finally {
      // Anything unexpected still ends the send, so the order can be retried.
      if (ref.mounted && state.sending) {
        state = OrderDraft(
          cart: state.cart,
          voice: state.voice,
          failure: const RejectedFailure('internal_error'),
        );
      }
    }
    return null;
  }

  void _holdForRetry() {
    final link = ref.keepAlive();
    final queue = ref.read(pendingOrdersProvider.notifier);
    if (queue.contains(target.branchId, target.tableId)) {
      link.close();
    } else {
      queue.add(
        PendingOrder(
          branchId: target.branchId,
          tableId: target.tableId,
          release: link.close,
          discard: () {
            _attempt = null;
            link.close();
            if (ref.mounted) ref.invalidateSelf();
          },
        ),
      );
    }
    state = OrderDraft(
      cart: state.cart,
      voice: state.voice,
      failure: const OfflineFailure(),
      awaitingRetry: true,
    );
  }

  OrderDraft _rejected(ApiProblem problem) {
    final draft = state;
    final soldOut = [
      for (final message in problem.fieldErrors)
        if (message.startsWith(_soldOutPrefix)) message.substring(_soldOutPrefix.length),
    ];
    if (soldOut.isNotEmpty) {
      ref.invalidate(menuProvider(target.branchId));
      return OrderDraft(
        cart: draft.cart.withoutProducts(soldOut),
        voice: draft.voice,
        failure: SoldOutFailure([for (final id in soldOut) ?draft.cart.nameOf(id)]),
      );
    }
    // Options sold out or changed meanwhile: the reloaded menu marks the lines.
    if (problem.fieldErrors.any((message) => message.startsWith('option_'))) {
      ref.invalidate(menuProvider(target.branchId));
      return OrderDraft(
        cart: draft.cart,
        voice: draft.voice,
        failure: const OptionsChangedFailure(),
      );
    }
    final failure = problem.fieldErrors.contains('table_not_found')
        ? const TableGoneFailure()
        : RejectedFailure(problem.code);
    return OrderDraft(cart: draft.cart, voice: draft.voice, failure: failure);
  }
}

/// One draft per table; failed sends remain until resolved or sign-out.
final orderDraftProvider = NotifierProvider.autoDispose
    .family<OrderDraftController, OrderDraft, OrderTarget>(OrderDraftController.new);
