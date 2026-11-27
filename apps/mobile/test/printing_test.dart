import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/printing/escpos.dart';
import 'package:fnb_mobile/core/printing/printer_target.dart';
import 'package:fnb_mobile/core/text/plain_text.dart';

void main() {
  group('PrinterTarget', () {
    test('accepts private IPv4 hosts on the raw printing port', () {
      for (final host in [
        '192.168.1.200',
        '10.0.0.5',
        '172.16.0.10',
        '172.31.255.254',
        ' 192.168.0.9 ',
      ]) {
        expect(PrinterTarget.tryParse(host, 9100), isNotNull, reason: host);
      }
    });

    test('refuses public, loopback, link-local, broadcast, hostnames, IPv6 and other ports', () {
      for (final host in [
        '8.8.8.8',
        '127.0.0.1',
        '169.254.1.1',
        '172.32.0.1',
        '192.168.1.0',
        '192.168.1.255',
        '192.168.001.200',
        'printer.local',
        '192.168.1.200:9100',
        '::1',
        'fd00::1',
        '',
      ]) {
        expect(PrinterTarget.tryParse(host, 9100), isNull, reason: host);
      }
      for (final port in [22, 80, 443, 9101]) {
        expect(PrinterTarget.tryParse('192.168.1.200', port), isNull, reason: '$port');
      }
    });
  });

  group('EscPosBuilder', () {
    test('text cannot smuggle printer commands', () {
      // ESC p (cash drawer), NUL, GS V (cut) and DLE embedded in a "product name".
      final bytes = EscPosBuilder().text('Cà phê\u001Bp\u0000\u001DV\u0010 đá').build();
      expect(bytes.sublist(0, 2), [0x1B, 0x40]);
      final body = bytes.sublist(2);
      expect(body.where((b) => b < 0x20 && b != 0x0A), isEmpty);
      expect(String.fromCharCodes(body), 'Ca phepV da\n');
    });

    test('folds Vietnamese for printers without a Vietnamese code page', () {
      expect(foldVietnamese('Trà sữa Đặc Biệt ỷ'), 'Tra sua Dac Biet y');
      expect(foldVietnamese('Cafe\u0301'), 'Cafe');
    });

    test('rows fit the paper width', () {
      final builder = EscPosBuilder()..row('Bạc xỉu x2 với rất nhiều chữ dài', '64.000');
      final line = String.fromCharCodes(builder.build().sublist(2)).trimRight();
      expect(line.length, 32);
      expect(line, endsWith(' 64.000'));
    });
  });
}
