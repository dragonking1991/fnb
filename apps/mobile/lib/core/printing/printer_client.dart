import 'dart:io';

import 'printer_target.dart';

/// Sends a finished ESC/POS ticket to a validated LAN printer (raw TCP 9100).
Future<void> sendToPrinter(
  PrinterTarget target,
  List<int> ticket, {
  Duration timeout = const Duration(seconds: 4),
}) async {
  final socket = await Socket.connect(target.host, target.port, timeout: timeout);
  try {
    socket.add(ticket);
    await socket.flush().timeout(timeout);
  } finally {
    socket.destroy();
  }
}
