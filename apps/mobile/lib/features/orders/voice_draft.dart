import '../../core/network/api_client.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../../generated/order_rules.g.dart';

class VoiceProductRef {
  const VoiceProductRef({required this.productId, required this.name});

  final String productId;
  final String name;
}

/// One line the API made of the transcript (`VoiceDraftLine`).
class VoiceDraftLine {
  const VoiceDraftLine({
    required this.product,
    required this.quantity,
    required this.note,
    required this.heard,
    required this.lowConfidence,
    required this.alternatives,
  });

  final VoiceProductRef product;
  final int quantity;
  final String note;

  /// The words this line was built from.
  final String heard;

  /// A guess (partial or near match, capped quantity) to check.
  final bool lowConfidence;
  final List<VoiceProductRef> alternatives;
}

/// What the API made of a transcript (`VoiceDraftView`). Nothing is ordered
/// until the reviewed lines are sent through the normal order endpoint.
class VoiceDraft {
  const VoiceDraft({
    required this.lines,
    required this.unmatched,
    required this.unavailable,
    required this.truncated,
  });

  /// Defensive parsing: unexpected shapes throw [FormatException]; lists are
  /// capped at the contract's limits.
  factory VoiceDraft.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('voice draft');
    final lines = json['lines'];
    final unmatched = json['unmatched'];
    final unavailable = json['unavailable'];
    final truncated = json['truncated'];
    if (lines is! List<Object?> ||
        unmatched is! List<Object?> ||
        unavailable is! List<Object?> ||
        truncated is! bool) {
      throw const FormatException('voice draft fields');
    }
    return VoiceDraft(
      lines: [for (final line in lines.take(OrderLimits.itemsMax)) _line(line)],
      unmatched: [
        for (final phrase in unmatched.take(VoiceLimits.unmatchedMax))
          phrase is String ? phrase : throw const FormatException('unmatched'),
      ],
      unavailable: [for (final ref in unavailable.take(OrderLimits.itemsMax)) _ref(ref)],
      truncated: truncated,
    );
  }

  final List<VoiceDraftLine> lines;

  /// Phrases that looked like a dish but match nothing on the menu.
  final List<String> unmatched;

  /// Recognised dishes that are sold out.
  final List<VoiceProductRef> unavailable;

  /// More lines were heard than one order allows; the rest were dropped.
  final bool truncated;
}

VoiceProductRef _ref(Object? json) {
  if (json is! Map<String, Object?>) throw const FormatException('product ref');
  final id = json['productId'];
  final name = json['name'];
  if (id is! String || !isUuid(id) || name is! String) {
    throw const FormatException('product ref fields');
  }
  return VoiceProductRef(productId: id, name: name);
}

VoiceDraftLine _line(Object? json) {
  if (json is! Map<String, Object?>) throw const FormatException('voice line');
  final quantity = json['quantity'];
  final note = json['note'];
  final heard = json['heard'];
  final confidence = json['confidence'];
  final alternatives = json['alternatives'];
  if (quantity is! int ||
      quantity < 1 ||
      (note != null && note is! String) ||
      heard is! String ||
      (confidence != 'high' && confidence != 'low') ||
      alternatives is! List<Object?>) {
    throw const FormatException('voice line fields');
  }
  return VoiceDraftLine(
    product: _ref(json),
    quantity: quantity.clamp(1, OrderLimits.quantityMax),
    note: clipText(note is String ? note : '', OrderLimits.noteMax),
    heard: heard,
    lowConfidence: confidence == 'low',
    alternatives: [for (final ref in alternatives.take(VoiceLimits.alternativesPerLine)) _ref(ref)],
  );
}

/// Cleans [input] the way the API will and cuts it to the transcript limit.
String transcriptOf(String input) =>
    clipText(sanitizePlainText(input), VoiceLimits.transcriptMaxChars).trim();

/// Matches a transcript against the branch menu (no side effects on the server).
Future<VoiceDraft> fetchVoiceDraft(ApiClient api, String branchId, String transcript) async {
  final json = await api.post(
    '/v1/branches/$branchId/voice-drafts',
    body: {'transcript': transcript},
  );
  return VoiceDraft.fromJson(json);
}

/// A draft line under review: the person fixes quantity, note or dish first.
class VoiceLine {
  const VoiceLine({
    required this.key,
    required this.product,
    required this.quantity,
    required this.note,
    required this.heard,
    required this.check,
    required this.alternatives,
  });

  /// Stable across edits (a line may be swapped to another dish).
  final int key;
  final VoiceProductRef product;
  final int quantity;
  final String note;
  final String heard;

  /// The recogniser or the matcher was unsure: shown with what was heard.
  final bool check;
  final List<VoiceProductRef> alternatives;

  VoiceLine copyWith({int? quantity, String? note}) => VoiceLine(
    key: key,
    product: product,
    quantity: quantity ?? this.quantity,
    note: note ?? this.note,
    heard: heard,
    check: check,
    alternatives: alternatives,
  );

  /// Swaps in [choice]; the dish it replaces takes the choice's place among
  /// the alternatives, so the same chip swaps back.
  VoiceLine swappedTo(VoiceProductRef choice) => VoiceLine(
    key: key,
    product: choice,
    quantity: quantity,
    note: note,
    heard: heard,
    check: false,
    alternatives: [
      for (final other in alternatives) other.productId == choice.productId ? product : other,
    ],
  );
}
