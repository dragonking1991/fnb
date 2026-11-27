// Plain-text hygiene for any user/tenant supplied string that is stored,
// displayed, printed (ESC/POS) or exported.

// C0 + DEL + C1 control characters. ESC (0x1B), GS (0x1D), DLE (0x10) are the
// ESC/POS command introducers — e.g. "ESC p" kicks the cash drawer.
// eslint-disable-next-line no-control-regex
const CONTROL_ALL = /[\u0000-\u001F\u007F-\u009F]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_EXCEPT_NEWLINE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;
// Bidirectional overrides/isolates (Trojan-source / spoofed text) and
// invisible zero-width characters (homograph tricks in names and notes).
const BIDI_AND_INVISIBLE = /[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

export interface SanitizeOptions {
  /** Keep line breaks (normalised to \n). Default: false (single line). */
  readonly multiline?: boolean;
}

/**
 * Normalises to NFC (Vietnamese diacritics compose consistently), strips
 * control, bidi and invisible characters, collapses whitespace and trims.
 * Does NOT HTML-escape: rendering layers must treat the result as text.
 */
export function sanitizePlainText(input: string, options: SanitizeOptions = {}): string {
  let s = input.normalize('NFC').replace(BIDI_AND_INVISIBLE, '');
  if (options.multiline) {
    s = s.replace(/\r\n?/g, '\n').replace(CONTROL_EXCEPT_NEWLINE, '');
    s = s
      .split('\n')
      .map((line) => line.replace(/[ \t\u00A0]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n');
  } else {
    s = s
      .replace(/[\r\n\t]+/g, ' ')
      .replace(CONTROL_ALL, '')
      .replace(/[ \u00A0]+/g, ' ');
  }
  return s.trim();
}

/**
 * Neutralises spreadsheet formula injection for CSV/XLSX exports
 * (cells starting with = + - @ TAB CR are executed by Excel/Sheets).
 */
export function escapeSpreadsheetCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
