import 'dart:typed_data';

import '../text/plain_text.dart';

enum PrintAlign { left, center, right }

/// Minimal ESC/POS ticket builder (58/80 mm thermal printers).
///
/// Commands are only emitted by the builder methods. Every piece of text goes
/// through [encodePrintable], which strips control bytes, so a product name,
/// table name or guest note can never smuggle printer commands
/// (e.g. `ESC p` opens the cash drawer, `ESC @` resets the printer).
class EscPosBuilder {
  EscPosBuilder({this.lineWidth = 32}) {
    _bytes.add(const [0x1B, 0x40]); // ESC @: initialise
  }

  /// Characters per line: 32 for 58 mm, 48 for 80 mm paper.
  final int lineWidth;
  final BytesBuilder _bytes = BytesBuilder(copy: false);

  EscPosBuilder align(PrintAlign value) {
    _bytes.add([0x1B, 0x61, value.index]);
    return this;
  }

  EscPosBuilder bold({required bool on}) {
    _bytes.add([0x1B, 0x45, on ? 1 : 0]);
    return this;
  }

  EscPosBuilder large({required bool on}) {
    _bytes.add([0x1D, 0x21, on ? 0x11 : 0x00]);
    return this;
  }

  EscPosBuilder text(String value) {
    _bytes
      ..add(encodePrintable(value))
      ..addByte(0x0A);
    return this;
  }

  /// "Cà phê sữa x2 ........ 58.000" style row, truncated to the line width.
  EscPosBuilder row(String left, String right) {
    final r = String.fromCharCodes(encodePrintable(right));
    final maxLeft = (lineWidth - r.length - 1).clamp(0, lineWidth);
    var l = String.fromCharCodes(encodePrintable(left));
    if (l.length > maxLeft) l = l.substring(0, maxLeft);
    _bytes
      ..add('$l${' ' * (lineWidth - l.length - r.length).clamp(1, lineWidth)}$r'.codeUnits)
      ..addByte(0x0A);
    return this;
  }

  EscPosBuilder divider() => text('-' * lineWidth);

  EscPosBuilder feed([int lines = 1]) {
    _bytes.add([0x1B, 0x64, lines.clamp(0, 10)]);
    return this;
  }

  /// Partial cut after feeding the paper past the cutter.
  EscPosBuilder cut() {
    _bytes.add(const [0x1D, 0x56, 0x42, 0x00]);
    return this;
  }

  Uint8List build() => _bytes.toBytes();
}

/// Printable ASCII only. Vietnamese diacritics are folded ("Cà phê" → "Ca phe")
/// because most thermal printers have no Vietnamese code page; raster
/// (bitmap) printing is the upgrade path. Anything else becomes '?'.
List<int> encodePrintable(String value) => [
      for (final unit in foldVietnamese(sanitizePlainText(value)).codeUnits)
        unit >= 0x20 && unit < 0x7F ? unit : 0x3F,
    ];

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

String foldVietnamese(String value) => String.fromCharCodes(
      value.replaceAll(_combiningMarks, '').runes.map((rune) => _foldTable[rune] ?? rune),
    );
