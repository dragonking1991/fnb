/// Plain-text hygiene, mirroring `sanitizePlainText` in
/// packages/contracts/src/text.ts (minus NFC: the API stores NFC already).
library;

// Bidirectional overrides/isolates (Trojan-source, spoofed names) and
// invisible zero-width characters.
final RegExp _bidiAndInvisible = RegExp(
  r'[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]',
);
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
