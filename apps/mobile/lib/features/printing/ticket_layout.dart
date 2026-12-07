import 'package:intl/intl.dart';

import '../../core/i18n/translator.dart';
import '../../core/printing/escpos.dart';
import '../../core/printing/print_layout.dart';
import '../../core/printing/printer_settings.dart';
import '../../generated/i18n.g.dart';
import '../tables/table_bill.dart';
import 'print_document.dart';

/// Where each station's lines print when its own printer is missing.
const Map<PrinterRole, List<PrinterRole>> _fallbacks = {
  PrinterRole.kitchen: [PrinterRole.kitchen, PrinterRole.cashier],
  PrinterRole.bar: [PrinterRole.bar, PrinterRole.kitchen, PrinterRole.cashier],
};

/// Whether this device has a printer for [kind] at all. A hub only claims
/// what it can print and leaves the rest to another hub.
bool canPrintKind(PrintKind kind, PrinterSettings settings) => kind == PrintKind.kitchenTicket
    ? settings.printers.isNotEmpty
    : settings[PrinterRole.cashier] != null;

/// Printer → the stations whose lines it prints. Bills and receipts carry
/// payment details and go only to the cashier printer. Null when a part of
/// the document has no printer.
Map<PrinterRole, Set<PrinterRole>>? routeDocument(PrintDocument doc, PrinterSettings settings) {
  if (doc.kind != PrintKind.kitchenTicket) {
    return settings[PrinterRole.cashier] == null ? null : {PrinterRole.cashier: const {}};
  }
  final routes = <PrinterRole, Set<PrinterRole>>{};
  final needed = {
    for (final round in doc.rounds)
      for (final line in round.lines) doc.stationOf(line),
  };
  for (final station in needed) {
    PrinterRole? target;
    for (final role in _fallbacks[station]!) {
      if (settings[role] != null) {
        target = role;
        break;
      }
    }
    if (target == null) return null;
    (routes[target] ??= {}).add(station);
  }
  return routes;
}

String _money(Translator t, int amount) =>
    NumberFormat.decimalPattern(t.locale == 'vi' ? 'vi_VN' : 'en_US').format(amount);

String _time(DateTime at) => DateFormat('HH:mm dd/MM/yyyy').format(at.toLocal());

String _option(({String name, String? groupName}) option) =>
    option.groupName == null ? option.name : '${option.groupName}: ${option.name}';

/// The ticket for one printer. Kitchen tickets keep only [stations]' lines
/// (empty when none); bills and receipts list every live line with prices.
List<PrintLine> layoutDocument(
  PrintDocument doc,
  Translator t, {
  Set<PrinterRole> stations = const {},
}) {
  final reprint = [
    if (doc.copy > 1)
      PrintText(
        t(T.printingReprintMark, {'count': doc.copy - 1}),
        align: PrintAlign.center,
        bold: true,
        large: true,
      ),
  ];
  return doc.kind == PrintKind.kitchenTicket
      ? _kitchenTicket(doc, t, stations, reprint)
      : _bill(doc, t, reprint);
}

List<PrintLine> _kitchenTicket(
  PrintDocument doc,
  Translator t,
  Set<PrinterRole> stations,
  List<PrintLine> reprint,
) {
  final ordered = [
    for (final station in PrinterRole.values)
      if (stations.contains(station)) station,
  ];
  final groups = {
    for (final station in ordered)
      station: [
        for (final round in doc.rounds)
          for (final line in round.lines)
            if (doc.stationOf(line) == station) line,
      ],
  }..removeWhere((_, lines) => lines.isEmpty);
  if (groups.isEmpty) return const [];
  String stationName(PrinterRole station) => t('printing.station.${station.name}').toUpperCase();
  return [
    ...reprint,
    PrintText(
      groups.keys.map(stationName).join(' + '),
      align: PrintAlign.center,
      bold: true,
      large: true,
    ),
    if (doc.tableName case final table?)
      PrintText(
        t(T.printingDocTable, {'table': table}),
        align: PrintAlign.center,
        bold: true,
        large: true,
      ),
    PrintText(
      doc.rounds.map((round) => t(T.billRound, {'code': round.code})).join(', '),
      align: PrintAlign.center,
    ),
    PrintText(t(T.printingDocTime, {'time': _time(doc.createdAt)})),
    if (doc.staffName case final staff?) PrintText(t(T.printingDocStaff, {'name': staff})),
    const PrintDivider(),
    for (final MapEntry(key: station, value: lines) in groups.entries) ...[
      if (groups.length > 1) PrintText('[${stationName(station)}]', bold: true),
      for (final line in lines) ..._kitchenLine(line, t),
    ],
    const PrintDivider(),
  ];
}

List<PrintLine> _kitchenLine(BillLine line, Translator t) => [
  PrintText('${line.quantity} x ${line.name}', bold: true, large: !line.voided),
  if (line.voided) PrintText('  ** ${t(T.printingDocVoided)} **', bold: true),
  for (final option in line.options) PrintText('  + ${_option(option)}'),
  if (line.note case final note?)
    PrintText('  ${t(T.printingDocNote, {'note': note})}', bold: true),
];

List<PrintLine> _bill(PrintDocument doc, Translator t, List<PrintLine> reprint) {
  final receipt = doc.kind == PrintKind.receipt;
  return [
    ...reprint,
    PrintText(doc.shopName, align: PrintAlign.center, bold: true, large: true),
    PrintText(doc.branchName, align: PrintAlign.center),
    if (doc.branchAddress case final address?) PrintText(address, align: PrintAlign.center),
    const PrintDivider(),
    PrintText(
      t(receipt ? T.printingDocReceipt : T.printingDocBill),
      align: PrintAlign.center,
      bold: true,
    ),
    if (doc.tableName case final table?) PrintText(t(T.printingDocTable, {'table': table})),
    PrintText(t(T.printingDocTime, {'time': _time(doc.createdAt)})),
    if (doc.staffName case final staff?) PrintText(t(T.printingDocStaff, {'name': staff})),
    const PrintDivider(),
    for (final round in doc.rounds)
      for (final line in round.liveLines) ...[
        PrintRow('${line.quantity} x ${line.name}', _money(t, line.totalVnd)),
        for (final option in line.options) PrintText('   + ${_option(option)}'),
      ],
    const PrintDivider(),
    PrintRow(t(T.ordersSubtotal), _money(t, doc.subtotalVnd)),
    if (doc.discountVnd > 0) PrintRow(t(T.ordersDiscount), '-${_money(t, doc.discountVnd)}'),
    PrintRow(t(T.printingDocTotal), _money(t, doc.totalVnd), bold: true, large: true),
    if (receipt)
      for (final payment in doc.payments)
        PrintRow(t('printing.doc.method.${payment.method}'), _money(t, payment.amountVnd)),
    if (!receipt && doc.paidVnd > 0) PrintRow(t(T.billPaid), _money(t, doc.paidVnd)),
    if (!receipt || doc.dueVnd > 0) PrintRow(t(T.billDue), _money(t, doc.dueVnd), bold: true),
    const PrintDivider(),
    PrintText(t(receipt ? T.printingDocThanks : T.printingDocNotReceipt), align: PrintAlign.center),
  ];
}
