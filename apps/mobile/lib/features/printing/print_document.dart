import '../../core/printing/printer_settings.dart';
import '../../core/text/ids.dart';
import '../../core/text/plain_text.dart';
import '../tables/table_bill.dart';

/// `PrintJobKind` of the API.
enum PrintKind {
  kitchenTicket('kitchen_ticket'),
  bill('bill'),
  receipt('receipt');

  const PrintKind(this.wire);

  final String wire;

  static PrintKind parse(Object? value) => PrintKind.values.firstWhere(
    (kind) => kind.wire == value,
    orElse: () => throw const FormatException('print kind'),
  );
}

/// `PRINT_LIMITS.copiesMax`.
const int kPrintCopiesMax = 20;

const _paymentMethods = {'cash', 'bank_transfer', 'card', 'other', 'momo'};

int _copy(Object? value) {
  if (value is! int || value < 1 || value > kPrintCopiesMax) throw const FormatException('copy');
  return value;
}

String _id(Object? value) {
  if (value is! String || !isUuid(value)) throw const FormatException('id');
  return value;
}

String _text(Object? value) {
  if (value is! String) throw const FormatException('text');
  return sanitizePlainText(value);
}

String? _optionalText(Object? value) {
  if (value == null) return null;
  final text = _text(value);
  return text.isEmpty ? null : text;
}

int _amount(Object? value) {
  if (value is! int) throw const FormatException('amount');
  return value;
}

DateTime _time(Object? value) {
  final time = value is String ? DateTime.tryParse(value) : null;
  if (time == null) throw const FormatException('time');
  return time;
}

/// A job waiting for a print hub (`PrintJobRef`).
class PrintJobRef {
  const PrintJobRef({required this.id, required this.kind, required this.copy});

  factory PrintJobRef.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('print job');
    return PrintJobRef(
      id: _id(json['id']),
      kind: PrintKind.parse(json['kind']),
      copy: _copy(json['copy']),
    );
  }

  final String id;
  final PrintKind kind;
  final int copy;
}

class PrintPayment {
  const PrintPayment({required this.method, required this.amountVnd});

  final String method;

  /// Net of refunds, so it can be negative.
  final int amountVnd;
}

/// What a claimed job prints (`PrintDocumentView`). Every string is
/// sanitised: names and notes are typed by staff and guests.
class PrintDocument {
  const PrintDocument({
    required this.jobId,
    required this.kind,
    required this.copy,
    required this.shopName,
    required this.branchName,
    required this.createdAt,
    required this.rounds,
    required this.stations,
    required this.payments,
    required this.subtotalVnd,
    required this.discountVnd,
    required this.totalVnd,
    required this.paidVnd,
    required this.dueVnd,
    this.branchAddress,
    this.tableName,
    this.staffName,
  });

  factory PrintDocument.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('print document');
    final orders = json['orders'];
    final stations = json['stations'];
    final payments = json['payments'];
    if (orders is! List<Object?> ||
        stations is! Map<String, Object?> ||
        payments is! List<Object?>) {
      throw const FormatException('print document fields');
    }
    return PrintDocument(
      jobId: _id(json['jobId']),
      kind: PrintKind.parse(json['kind']),
      copy: _copy(json['copy']),
      shopName: _text(json['shopName']),
      branchName: _text(json['branchName']),
      branchAddress: _optionalText(json['branchAddress']),
      tableName: _optionalText(json['tableName']),
      staffName: _optionalText(json['staffName']),
      createdAt: _time(json['createdAt']),
      rounds: List.unmodifiable(orders.map(BillRound.fromJson)),
      stations: Map.unmodifiable({
        for (final MapEntry(:key, :value) in stations.entries)
          _id(key): switch (value) {
            'kitchen' => PrinterRole.kitchen,
            'bar' => PrinterRole.bar,
            _ => throw const FormatException('station'),
          },
      }),
      payments: List.unmodifiable([
        for (final payment in payments)
          if (payment case {'method': final String method, 'amountVnd': final int amount}
              when _paymentMethods.contains(method))
            PrintPayment(method: method, amountVnd: amount)
          else
            throw const FormatException('payment'),
      ]),
      subtotalVnd: _amount(json['subtotalVnd']),
      discountVnd: _amount(json['discountVnd']),
      totalVnd: _amount(json['totalVnd']),
      paidVnd: _amount(json['paidVnd']),
      dueVnd: _amount(json['dueVnd']),
    );
  }

  final String jobId;
  final PrintKind kind;

  /// 1 = original; later copies are marked as reprints.
  final int copy;
  final String shopName;
  final String branchName;
  final String? branchAddress;
  final String? tableName;
  final String? staffName;
  final DateTime createdAt;
  final List<BillRound> rounds;

  /// Kitchen or bar, by line id; lines without one are made in the kitchen.
  final Map<String, PrinterRole> stations;
  final List<PrintPayment> payments;
  final int subtotalVnd;
  final int discountVnd;
  final int totalVnd;
  final int paidVnd;
  final int dueVnd;

  PrinterRole stationOf(BillLine line) => stations[line.id] ?? PrinterRole.kitchen;
}
