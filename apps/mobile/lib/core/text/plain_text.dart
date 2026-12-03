/// Plain-text hygiene, mirroring `sanitizePlainText` in
/// packages/contracts/src/text.ts (minus NFC: the API stores NFC already).
library;

import 'package:flutter/widgets.dart' show StringCharacters;

// Bidirectional overrides/isolates (Trojan-source, spoofed names) and
// invisible zero-width characters.
final RegExp _bidiAndInvisible = RegExp(r'[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]');
// C0 + DEL + C1 control characters; ESC/GS/DLE introduce ESC/POS commands.
final RegExp _control = RegExp(r'[\u0000-\u001F\u007F-\u009F]');
final RegExp _lineBreaks = RegExp(r'[\r\n\t]+');
final RegExp _spaces = RegExp(r'[ \u00A0]+');

/// Single-line text safe to display, print or store.
String sanitizePlainText(String input) => input
    .replaceAll(_bidiAndInvisible, '')
    .replaceAll(_lineBreaks, ' ')
    .replaceAll(_control, '')
    .replaceAll(_spaces, ' ')
    .trim();

/// [value] cut to [maxUnits] UTF-16 code units (how the API's `plainText`
/// limits count) without splitting an emoji or a letter from its accent.
String clipText(String value, int maxUnits) {
  if (value.length <= maxUnits) return value;
  final kept = StringBuffer();
  for (final character in value.characters) {
    if (kept.length + character.length > maxUnits) break;
    kept.write(character);
  }
  return kept.toString();
}

const Map<String, String> _vietnameseGroups = {
  'a': 'àáạảãâầấậẩẫăằắặẳẵ',
  'e': 'èéẹẻẽêềếệểễ',
  'i': 'ìíịỉĩ',
  'o': 'òóọỏõôồốộổỗơờớợởỡ',
  'u': 'ùúụủũưừứựửữ',
  'y': 'ỳýỵỷỹ',
  'd': 'đ',
  'A': 'ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ',
  'E': 'ÈÉẸẺẼÊỀẾỆỂỄ',
  'I': 'ÌÍỊỈĨ',
  'O': 'ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ',
  'U': 'ÙÚỤỦŨƯỪỨỰỬỮ',
  'Y': 'ỲÝỴỶỸ',
  'D': 'Đ',
};

final Map<int, int> _foldTable = {
  for (final MapEntry(key: base, value: letters) in _vietnameseGroups.entries)
    for (final rune in letters.runes) rune: base.codeUnitAt(0),
};
final RegExp _combiningMarks = RegExp(r'[\u0300-\u036F]');

/// Vietnamese letters without diacritics ("Cà phê sữa đá" → "Ca phe sua da"),
/// for printers without a Vietnamese code page and for keyword matching.
String foldVietnamese(String value) => String.fromCharCodes(
  value.replaceAll(_combiningMarks, '').runes.map((rune) => _foldTable[rune] ?? rune),
);
