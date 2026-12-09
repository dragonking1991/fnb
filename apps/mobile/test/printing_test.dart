import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/i18n/translator.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/printing/escpos.dart';
import 'package:fnb_mobile/core/printing/print_layout.dart';
import 'package:fnb_mobile/core/printing/printer_settings.dart';
import 'package:fnb_mobile/core/printing/printer_target.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/text/plain_text.dart';
import 'package:fnb_mobile/features/printing/print_document.dart';
import 'package:fnb_mobile/features/printing/print_hub.dart';
import 'package:fnb_mobile/features/printing/ticket_layout.dart';
import 'package:fnb_mobile/generated/i18n.g.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const _branch = '11111111-1111-4111-8111-111111111111';
const _round = '33333333-3333-4333-8333-333333333333';
const _pho = '55555555-5555-4555-8555-555555555555';
const _tea = '66666666-6666-4666-8666-666666666666';
const _rolls = '77777777-7777-4777-8777-777777777777';
const _product = '99999999-9999-4999-8999-999999999999';
const _ticket = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const _taken = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const _bill = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const _ips = {
  PrinterRole.cashier: '192.168.1.20',
  PrinterRole.kitchen: '192.168.1.21',
  PrinterRole.bar: '192.168.1.22',
};

Map<String, Object?> _item(
  String id,
  String name,
  int price, {
  String status = 'pending',
  String? note,
  List<Object?> options = const [],
}) => {
  'id': id,
  'productId': _product,
  'name': name,
  'unitPriceVnd': price,
  'quantity': 1,
  'note': note,
  'kitchenStatus': status,
  'voidReason': status == 'voided' ? 'Sold out' : null,
  'options': options,
};

/// Pho (kitchen, with an option and a note), iced tea (bar) and voided
/// spring rolls; paid half cash, half transfer.
Map<String, Object?> _doc({String kind = 'kitchen_ticket', int copy = 1}) => {
  'jobId': _ticket,
  'kind': kind,
  'copy': copy,
  'shopName': 'Pho\u0007 Co',
  'branchName': 'Main',
  'branchAddress': null,
  'tableName': 'T5',
  'staffName': 'An',
  'createdAt': '2025-01-01T05:00:00Z',
  'orders': [
    {
      'id': _round,
      'code': 'A001',
      'status': 'open',
      'subtotalVnd': 120000,
      'discountVnd': 0,
      'totalVnd': 120000,
      'paidVnd': 0,
      'version': 1,
      'items': [
        _item(
          _pho,
          'Pho bo',
          90000,
          note: 'No onion',
          options: [
            {'name': 'L', 'groupName': 'Size', 'priceVnd': 10000},
          ],
        ),
        _item(_tea, 'Iced tea', 20000),
        _item(_rolls, 'Spring rolls', 40000, status: 'voided'),
      ],
    },
  ],
  'stations': {_tea: 'bar'},
  'payments': [
    {'method': 'cash', 'amountVnd': 50000},
    {'method': 'bank_transfer', 'amountVnd': 70000},
  ],
  'subtotalVnd': 120000,
  'discountVnd': 0,
  'totalVnd': 120000,
  'paidVnd': kind == 'receipt' ? 120000 : 0,
  'dueVnd': kind == 'receipt' ? 0 : 120000,
};

PrinterSettings _settings(Set<PrinterRole> roles) => PrinterSettings(
  raster: false,
  printers: {
    for (final role in roles)
      role: PrinterConfig(target: PrinterTarget.tryParse(_ips[role]!, 9100)!, paperMm: 80),
  },
);

String _plain(List<PrintLine> lines) => lines
    .map(
      (line) => switch (line) {
        PrintText(:final text) => text,
        PrintRow(:final left, :final right) => '$left | $right',
        PrintDivider() => '---',
      },
    )
    .join('\n');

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

  group('packRaster', () {
    Uint8List pixels(int width, int height, bool Function(int x, int y) black) =>
        Uint8List.fromList([
          for (var y = 0; y < height; y++)
            for (var x = 0; x < width; x++)
              ...(black(x, y) ? [0, 0, 0, 255] : [255, 255, 255, 255]),
        ]);

    test('packs dark pixels as set bits, most significant first', () {
      final rgba = pixels(10, 2, (x, y) => y == 0 && (x == 0 || x == 9));
      rgba[4 * 10 + 3] = 0; // A transparent black pixel prints as white.
      rgba[4 * 10] = 0;
      expect(packRaster(rgba, 10, 2), [
        ...[0x1D, 0x76, 0x30, 0x00, 2, 0, 2, 0],
        ...[0x80, 0x40, 0x00, 0x00],
      ]);
    });

    test('splits tall images into bands and refuses a size mismatch', () {
      final bytes = packRaster(pixels(8, 300, (_, _) => true), 8, 300);
      expect(bytes.sublist(0, 8), [0x1D, 0x76, 0x30, 0x00, 1, 0, 0, 1]);
      final second = 8 + kRasterBandRows;
      expect(bytes.sublist(second, second + 8), [0x1D, 0x76, 0x30, 0x00, 1, 0, 44, 0]);
      expect(bytes, hasLength(16 + 300));
      expect(() => packRaster(Uint8List(12), 2, 2), throwsArgumentError);
    });
  });

  group('PrintDocument', () {
    test('parses a claimed job, sanitising every name', () {
      final doc = PrintDocument.fromJson(_doc());
      expect(doc.shopName, isNot(contains('\u0007')));
      expect(doc.stationOf(doc.rounds.single.lines[1]), PrinterRole.bar);
      expect(doc.stationOf(doc.rounds.single.lines[0]), PrinterRole.kitchen);
      expect(doc.payments.map((p) => (p.method, p.amountVnd)), [
        ('cash', 50000),
        ('bank_transfer', 70000),
      ]);
    });

    test('refuses anything a hub should not print', () {
      for (final broken in <Map<String, Object?>>[
        {..._doc(), 'copy': kPrintCopiesMax + 1},
        {..._doc(), 'kind': 'invoice'},
        {..._doc(), 'jobId': 'job-1'},
        {..._doc(), 'createdAt': null},
        {
          ..._doc(),
          'stations': {_tea: 'grill'},
        },
        {
          ..._doc(),
          'payments': [
            {'method': 'crypto', 'amountVnd': 1},
          ],
        },
      ]) {
        expect(() => PrintDocument.fromJson(broken), throwsFormatException, reason: '$broken');
      }
    });
  });

  group('routeDocument', () {
    const kitchen = PrinterRole.kitchen;
    const bar = PrinterRole.bar;
    const cashier = PrinterRole.cashier;

    test('sends each station to its printer, falling back bar → kitchen → cashier', () {
      final ticket = PrintDocument.fromJson(_doc());
      expect(routeDocument(ticket, _settings({kitchen, bar, cashier})), {
        kitchen: {kitchen},
        bar: {bar},
      });
      expect(routeDocument(ticket, _settings({kitchen, cashier})), {
        kitchen: {kitchen, bar},
      });
      expect(routeDocument(ticket, _settings({cashier})), {
        cashier: {kitchen, bar},
      });
      expect(routeDocument(ticket, _settings({bar})), isNull, reason: 'no printer for the kitchen');
    });

    test('bills and receipts print only at the cashier', () {
      final bill = PrintDocument.fromJson(_doc(kind: 'bill'));
      expect(routeDocument(bill, _settings({kitchen, cashier})), {cashier: <PrinterRole>{}});
      expect(routeDocument(bill, _settings({kitchen, bar})), isNull);
      expect(canPrintKind(PrintKind.receipt, _settings({kitchen})), isFalse);
      expect(canPrintKind(PrintKind.kitchenTicket, _settings({bar})), isTrue);
      expect(canPrintKind(PrintKind.kitchenTicket, _settings({})), isFalse);
    });
  });

  group('layoutDocument', () {
    final t = Translator('en');

    test('a kitchen ticket holds only its stations\' lines and marks reprints', () {
      final doc = PrintDocument.fromJson(_doc(copy: 2));
      final barTicket = _plain(layoutDocument(doc, t, stations: {PrinterRole.bar}));
      expect(barTicket, startsWith('REPRINT #1\nBAR\nTable: T5'));
      expect(barTicket, contains('1 x Iced tea'));
      expect(barTicket, isNot(contains('Pho bo')));

      final kitchenTicket = _plain(layoutDocument(doc, t, stations: {PrinterRole.kitchen}));
      expect(kitchenTicket, contains('1 x Pho bo\n  + Size: L\n  Note: No onion'));
      expect(kitchenTicket, contains('1 x Spring rolls\n  ** VOIDED **'));
      expect(kitchenTicket, isNot(contains('Iced tea')));

      final both = _plain(layoutDocument(doc, t, stations: {PrinterRole.kitchen, PrinterRole.bar}));
      expect(both, contains('KITCHEN + BAR'));
      expect(both, contains('[BAR]\n1 x Iced tea'));

      final allBar = PrintDocument.fromJson({
        ..._doc(),
        'stations': {_pho: 'bar', _tea: 'bar', _rolls: 'bar'},
      });
      expect(layoutDocument(allBar, t, stations: {PrinterRole.kitchen}), isEmpty);
    });

    test('a receipt lists live lines and each payment; a bill says it is not one', () {
      final receipt = _plain(layoutDocument(PrintDocument.fromJson(_doc(kind: 'receipt')), t));
      expect(receipt, isNot(contains('REPRINT')));
      expect(receipt, contains('RECEIPT'));
      expect(receipt, contains('1 x Pho bo | 100,000'));
      expect(receipt, isNot(contains('Spring rolls')));
      expect(receipt, contains('Cash | 50,000\nBank transfer | 70,000'));
      expect(receipt, isNot(contains('Due')));
      expect(receipt, endsWith(t(T.printingDocThanks)));

      final bill = _plain(layoutDocument(PrintDocument.fromJson(_doc(kind: 'bill')), t));
      expect(bill, contains('PROVISIONAL BILL'));
      expect(bill, isNot(contains('Cash |')));
      expect(bill, endsWith(t(T.printingDocNotReceipt)));
    });
  });

  group('PrintHub', () {
    late ProviderContainer container;
    late List<String> claims;
    late List<String> confirmed;
    late List<(String, String)> sent;

    setUp(() {
      container = ProviderContainer();
      addTearDown(container.dispose);
      claims = [];
      confirmed = [];
      sent = [];
    });

    PrintHub hub(
      PrinterSettings settings, {
      required List<Map<String, Object?>> pending,
      required Map<String, Map<String, Object?>> documents,
      bool Function(String host)? fails,
    }) {
      final client = MockClient((request) async {
        final path = request.url.path;
        if (request.method == 'GET' && path == '/v1/branches/$_branch/print-jobs/pending') {
          return http.Response(jsonEncode(pending), 200);
        }
        final id = path.split('/')[5];
        if (path.endsWith('/printed')) {
          confirmed.add(id);
          return http.Response('', 204);
        }
        claims.add(id);
        final document = documents[id];
        return document == null
            ? http.Response(jsonEncode({'code': 'print_job_claimed'}), 409)
            : http.Response(jsonEncode(document), 200);
      });
      final created = PrintHub(
        api: ApiClient(
          baseUrl: Uri.parse('http://api.test'),
          tokens: MemoryTokenStore(),
          httpClient: client,
        ),
        branchIds: const [_branch],
        settings: () => settings,
        translator: () => Translator('en'),
        send: (target, ticket) async {
          sent.add((target.host, latin1.decode(ticket)));
          if (fails?.call(target.host) ?? false) throw Exception('printer off');
        },
        log: container.read(printHubLogProvider.notifier),
        retryDelays: const [],
      );
      addTearDown(created.dispose);
      return created;
    }

    Future<List<HubJob>> settled() async {
      for (var i = 0; i < 500; i++) {
        final log = container.read(printHubLogProvider);
        if (log.isNotEmpty && log.every((job) => job.status != HubJobStatus.printing)) return log;
        await Future<void>.delayed(Duration.zero);
      }
      fail('the hub never finished');
    }

    test('a push makes it claim only what it can print; another hub keeps the rest', () async {
      final realtime = RealtimeClient(
        baseUrl: Uri.parse('http://api.test'),
        surface: 'pos',
        accessToken: () async => null,
      );
      addTearDown(realtime.dispose);
      hub(
        _settings({PrinterRole.kitchen}),
        pending: [
          {'id': _ticket, 'kind': 'kitchen_ticket', 'copy': 1},
          {'id': _bill, 'kind': 'bill', 'copy': 1},
          {'id': _taken, 'kind': 'kitchen_ticket', 'copy': 1},
        ],
        documents: {_ticket: _doc()},
      ).attach(realtime);
      realtime.debugReceive(const RealtimeEvent('print.job', {'branchId': _branch}));

      final log = await settled();
      expect(claims, [_ticket, _taken], reason: 'no cashier printer here for the bill');
      expect(log.map((job) => (job.jobId, job.status)), [(_ticket, HubJobStatus.printed)]);
      expect(sent, hasLength(1));
      expect(sent.single.$1, _ips[PrinterRole.kitchen]);
      expect(sent.single.$2, contains('KITCHEN + BAR'));
      await pumpEventQueue();
      expect(confirmed, [_ticket], reason: 'the server stops offering it to other hubs');
    });

    test('a failed printer is retried alone, and only once per tap', () async {
      var barOff = true;
      final printHub = hub(
        _settings({PrinterRole.kitchen, PrinterRole.bar}),
        pending: [
          {'id': _ticket, 'kind': 'kitchen_ticket', 'copy': 1},
        ],
        documents: {_ticket: _doc()},
        fails: (host) => barOff && host == _ips[PrinterRole.bar],
      );
      await printHub.drain(_branch);
      final failed = (await settled()).single;
      expect(failed.status, HubJobStatus.failed);
      expect(failed.error, T.printingUnreachable);
      expect(sent.map((s) => s.$1), [_ips[PrinterRole.kitchen], _ips[PrinterRole.bar]]);
      await pumpEventQueue();
      expect(confirmed, isEmpty, reason: 'a failed print is not confirmed');

      barOff = false;
      await printHub.retry(failed);
      await printHub.retry(failed);
      expect(container.read(printHubLogProvider).single.status, HubJobStatus.printed);
      expect(sent.map((s) => s.$1), [
        _ips[PrinterRole.kitchen],
        _ips[PrinterRole.bar],
        _ips[PrinterRole.bar],
      ]);
      expect(sent.last.$2, contains('Iced tea'));
      expect(sent.last.$2, isNot(contains('Pho bo')));
      await pumpEventQueue();
      expect(confirmed, [_ticket]);
    });
  });
}
