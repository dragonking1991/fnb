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
  /// Pass [width] for double-size text (half as many characters fit).
  EscPosBuilder row(String left, String right, {int? width}) {
    final w = width ?? lineWidth;
    final r = String.fromCharCodes(encodePrintable(right));
    final maxLeft = (w - r.length - 1).clamp(0, w);
    var l = String.fromCharCodes(encodePrintable(left));
    if (l.length > maxLeft) l = l.substring(0, maxLeft);
    _bytes
      ..add('$l${' ' * (w - l.length - r.length).clamp(1, w)}$r'.codeUnits)
      ..addByte(0x0A);
    return this;
  }

  /// A black-and-white image ([rgba] pixels, [width] × [height]) as
  /// `GS v 0` raster bands; see [packRaster].
  EscPosBuilder raster(Uint8List rgba, int width, int height) {
    _bytes.add(packRaster(rgba, width, height));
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

/// Rows per `GS v 0` command: small bands fit the buffer of cheap printers.
const int kRasterBandRows = 256;

/// Packs RGBA pixels into `GS v 0` commands, one bit per dot (1 = black),
/// most significant bit first. A pixel is black when it is darker than mid
/// grey; transparent pixels count as white.
Uint8List packRaster(Uint8List rgba, int width, int height) {
  if (width <= 0 || height <= 0 || rgba.length != width * height * 4) {
    throw ArgumentError('raster size does not match the pixels');
  }
  final rowBytes = (width + 7) >> 3;
  final out = BytesBuilder(copy: false);
  for (var top = 0; top < height; top += kRasterBandRows) {
    final rows = height - top < kRasterBandRows ? height - top : kRasterBandRows;
    out.add([0x1D, 0x76, 0x30, 0x00, rowBytes & 0xFF, rowBytes >> 8, rows & 0xFF, rows >> 8]);
    final band = Uint8List(rowBytes * rows);
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < width; x++) {
        final i = ((top + y) * width + x) * 4;
        final alpha = rgba[i + 3];
        final luma = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) ~/ 1000;
        if (alpha >= 128 && luma < 128) band[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    out.add(band);
  }
  return out.toBytes();
}
