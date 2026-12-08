import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import '../../generated/modules.g.dart';
import '../auth/session.dart';
import '../config/app_config.dart';
import '../preferences/preferences.dart';
import '../printing/printer_settings.dart';

enum RealtimeStatus { offline, connecting, online }

class RealtimeEvent {
  const RealtimeEvent(this.name, this.data);

  final String name;
  final Map<String, Object?> data;
}

/// Events the API pushes (see apps/api/src/modules/realtime).
const List<String> kRealtimeEvents = [
  'config.changed',
  'access.changed',
  'session.revoked',
  'order.created',
  'order.updated',
  'qr.order_requested',
  'qr.service_requested',
  'kitchen.ticket',
  'kitchen.item_updated',
  'payment.succeeded',
  'payment.review_required',
  'print.job',
  'floor.changed',
  'menu.changed',
  'payout_account.changed',
  'appointment.changed',
];

/// Server-push only. The API assigns rooms from the access token and the
/// surface, and ignores client events, so this client never emits anything.
class RealtimeClient {
  RealtimeClient({
    required Uri baseUrl,
    required String surface,
    required Future<String?> Function() accessToken,
    bool printHub = false,
  }) : _socket = io.io(
         baseUrl.origin,
         io.OptionBuilder()
             .setPath('/realtime')
             .setTransports(['websocket'])
             .disableAutoConnect()
             .enableForceNew()
             .enableReconnection()
             .setReconnectionDelay(1000)
             .setReconnectionDelayMax(15000)
             // Re-evaluated on every (re)connect, so expired tokens are refreshed first.
             .setAuthFn((callback) {
               unawaited(
                 accessToken().then(
                   (token) => callback({
                     'token': token ?? '',
                     'surface': surface,
                     // Opt-in: only devices set up as print hubs receive print jobs.
                     if (printHub) 'printHub': true,
                   }),
                 ),
               );
             })
             .build(),
       ) {
    _socket
      ..onConnect((_) => status.value = RealtimeStatus.online)
      ..onReconnectAttempt((_) => status.value = RealtimeStatus.connecting)
      ..onDisconnect(_onDisconnect)
      ..onConnectError((_) => status.value = RealtimeStatus.offline)
      ..on('session.revoked', (_) => _revoked = true);
    for (final name in kRealtimeEvents) {
      _socket.on(name, (Object? data) {
        if (data is Map && !_events.isClosed) {
          _events.add(RealtimeEvent(name, Map<String, Object?>.from(data)));
        }
      });
    }
  }

  final io.Socket _socket;
  final ValueNotifier<RealtimeStatus> status = ValueNotifier(RealtimeStatus.offline);
  final StreamController<RealtimeEvent> _events = StreamController.broadcast();
  final Random _random = Random();
  Timer? _reconnectTimer;
  bool _revoked = false;
  bool _disposed = false;

  Stream<RealtimeEvent> get events => _events.stream;

  /// Delivers [event] as if the server had pushed it.
  @visibleForTesting
  void debugReceive(RealtimeEvent event) {
    if (!_events.isClosed) _events.add(event);
  }

  void connect() {
    if (_disposed || _revoked) return;
    status.value = RealtimeStatus.connecting;
    _socket.connect();
  }

  /// The API closes sockets when the access token expires or the user's roles
  /// or branches change (`access.changed`). socket.io never reconnects after a
  /// server-side disconnect, so do it here — the auth callback fetches a fresh
  /// token. Jitter spreads the reconnects when many devices are kicked at once.
  /// A revoked session stays closed; the app signs out on its next API call.
  void _onDisconnect(Object? reason) {
    if (_disposed) return;
    status.value = RealtimeStatus.offline;
    if (reason != 'io server disconnect' || _revoked) return;
    _reconnectTimer?.cancel();
    _reconnectTimer = Timer(Duration(milliseconds: 500 + _random.nextInt(2500)), connect);
  }

  void dispose() {
    _disposed = true;
    _reconnectTimer?.cancel();
    _socket.dispose();
    unawaited(_events.close());
    status.dispose();
  }
}

/// One connection per signed-in session and surface; closed on sign-out.
final realtimeProvider = Provider<RealtimeClient?>((ref) {
  final signedIn = ref.watch(sessionProvider).value is SignedIn;
  final surface = ref.watch(preferencesProvider.select((p) => p.surface));
  if (!signedIn || surface == null) return null;
  final printHub =
      surface == AppSurface.pos &&
      ref.watch(printerSettingsProvider.select((settings) => settings.hubEnabled));
  final api = ref.watch(apiClientProvider);
  final client = RealtimeClient(
    baseUrl: api.baseUrl,
    surface: surface.name,
    accessToken: api.freshAccessToken,
    printHub: printHub,
  )..connect();
  // Navigation and permissions are reloaded on configuration or access
  // changes; after a revocation the reload fails with 401 and signs out.
  const reloadOn = {'config.changed', 'access.changed', 'session.revoked'};
  final subscription = client.events
      .where((event) => reloadOn.contains(event.name))
      .listen((_) => ref.invalidate(appConfigProvider));
  ref.onDispose(() {
    unawaited(subscription.cancel());
    client.dispose();
  });
  return client;
});
