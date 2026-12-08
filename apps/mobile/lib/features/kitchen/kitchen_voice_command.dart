import '../../core/text/plain_text.dart';
import 'kitchen_tickets.dart';

String? parseKitchenReadyCommand(String transcript) {
  final spoken = _normalise(transcript);
  final match =
      RegExp(r'^(?:xong ban|bao xong ban|done table|finish table)\s+(.+)$').firstMatch(spoken) ??
      RegExp(r'^mark table\s+(.+?)\s+ready$').firstMatch(spoken);
  if (match == null) return null;
  final table = _tableKey(match.group(1)!);
  return table.isEmpty ? null : table;
}

List<KitchenGroup> matchKitchenTableCommand(String target, Iterable<KitchenGroup> groups) {
  final key = _tableKey(target);
  return [
    for (final group in groups)
      if (!group.takeaway && _tableKey(group.tickets.first.tableName ?? '') == key) group,
  ];
}

String _tableKey(String value) =>
    _normalise(value).replaceFirst(RegExp(r'^(?:ban|table)\s+'), '').trim();

String _normalise(String value) =>
    foldVietnamese(sanitizePlainText(value))
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9]+'), ' ')
        .trim();
