import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart';

import 'escpos.dart';

/// Ticket content independent of the printer: rendered as ESC/POS text
/// ([renderTicketText]) or as an image ([renderTicketRaster]).
sealed class PrintLine {
  const PrintLine();
}

class PrintText extends PrintLine {
  const PrintText(this.text, {this.align = PrintAlign.left, this.bold = false, this.large = false});

  final String text;
  final PrintAlign align;
  final bool bold;
  final bool large;
}

/// Label on the left, amount on the right.
class PrintRow extends PrintLine {
  const PrintRow(this.left, this.right, {this.bold = false, this.large = false});

  final String left;
  final String right;
  final bool bold;
  final bool large;
}

class PrintDivider extends PrintLine {
  const PrintDivider();
}

/// ESC/POS text: fast and works on every printer, but accents are folded.
Uint8List renderTicketText(List<PrintLine> lines, {required int columns}) {
  final out = EscPosBuilder(lineWidth: columns);
  for (final line in lines) {
    switch (line) {
      case PrintText(:final text, :final align, :final bold, :final large):
        out.align(align).bold(on: bold).large(on: large).text(text);
      case PrintRow(:final left, :final right, :final bold, :final large):
        final width = large ? columns ~/ 2 : columns;
        out.align(PrintAlign.left).bold(on: bold).large(on: large);
        // A long name gets its own line instead of being cut off.
        if (encodePrintable(left).length + encodePrintable(right).length + 1 > width) {
          out.text(left).row('', right, width: width);
        } else {
          out.row(left, right, width: width);
        }
      case PrintDivider():
        out.align(PrintAlign.left).bold(on: false).large(on: false).divider();
    }
  }
  return out.bold(on: false).large(on: false).align(PrintAlign.left).feed(3).cut().build();
}

const double _fontSize = 22;
const double _largeFontSize = 34;
const double _padding = 6;
const double _rowGap = 12;

/// Longer tickets than this are printed as text instead (memory bound).
const int kMaxRasterRows = 8000;

/// The ticket drawn with the device's own fonts, so Vietnamese keeps its
/// accents, then sent as a bitmap. Returns null when it would be too long.
Future<Uint8List?> renderTicketRaster(List<PrintLine> lines, {required int dots}) async {
  final width = dots - 2 * _padding;
  final painters = <(double, void Function(Canvas, double))>[];
  final created = <TextPainter>[];
  var height = _padding;

  TextPainter paint(String text, {required bool bold, required bool large, TextAlign? align}) {
    final painter = TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(
          color: const Color(0xFF000000),
          fontSize: large ? _largeFontSize : _fontSize,
          fontWeight: bold ? FontWeight.w700 : FontWeight.w400,
          height: 1.25,
        ),
      ),
      textAlign: align ?? TextAlign.left,
      textDirection: TextDirection.ltr,
    );
    created.add(painter);
    return painter;
  }

  for (final line in lines) {
    switch (line) {
      case PrintText(:final text, :final align, :final bold, :final large):
        final painter = paint(
          text,
          bold: bold,
          large: large,
          align: switch (align) {
            PrintAlign.left => TextAlign.left,
            PrintAlign.center => TextAlign.center,
            PrintAlign.right => TextAlign.right,
          },
        )..layout(minWidth: width, maxWidth: width);
        painters.add((height, (canvas, y) => painter.paint(canvas, Offset(_padding, y))));
        height += painter.height;
      case PrintRow(:final left, :final right, :final bold, :final large):
        final r = paint(right, bold: bold, large: large)..layout(maxWidth: width);
        final l = paint(left, bold: bold, large: large)
          ..layout(maxWidth: (width - r.width - _rowGap).clamp(0, width));
        painters.add((
          height,
          (canvas, y) {
            l.paint(canvas, Offset(_padding, y));
            r.paint(canvas, Offset(_padding + width - r.width, y));
          },
        ));
        height += l.height > r.height ? l.height : r.height;
      case PrintDivider():
        painters.add((
          height,
          (canvas, y) => canvas.drawRect(
            Rect.fromLTWH(_padding, y + 7, width, 2),
            Paint()..color = const Color(0xFF000000),
          ),
        ));
        height += 16;
    }
  }
  final rows = (height + _padding).ceil();
  if (rows > kMaxRasterRows) {
    for (final painter in created) {
      painter.dispose();
    }
    return null;
  }

  final recorder = ui.PictureRecorder();
  final canvas = Canvas(recorder)
    ..drawRect(
      Rect.fromLTWH(0, 0, dots.toDouble(), rows.toDouble()),
      Paint()..color = const Color(0xFFFFFFFF),
    );
  for (final (y, draw) in painters) {
    draw(canvas, y);
  }
  for (final painter in created) {
    painter.dispose();
  }
  final picture = recorder.endRecording();
  final image = await picture.toImage(dots, rows);
  try {
    final data = await image.toByteData();
    if (data == null) return null;
    return EscPosBuilder()
        .raster(data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes), dots, rows)
        .feed(3)
        .cut()
        .build();
  } finally {
    image.dispose();
    picture.dispose();
  }
}
