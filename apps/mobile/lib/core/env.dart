import 'package:flutter/foundation.dart';

/// Build-time configuration, e.g.
/// `flutter run --dart-define=API_URL=https://api.example.com`.
/// The Android emulator reaches the host machine at 10.0.2.2.
abstract final class Env {
  static const String _apiUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://10.0.2.2:4000',
  );

  static Uri get apiBaseUrl => parseApiBaseUrl(_apiUrl, release: kReleaseMode);
}

/// Release builds only talk to the API over TLS (tokens, payments).
Uri parseApiBaseUrl(String value, {required bool release}) {
  final uri = Uri.parse(value);
  final validScheme = uri.scheme == 'https' || (!release && uri.scheme == 'http');
  if (!validScheme ||
      uri.host.isEmpty ||
      uri.hasQuery ||
      uri.hasFragment ||
      uri.userInfo.isNotEmpty) {
    throw StateError('API_URL must be an ${release ? 'https' : 'http(s)'} origin, got "$value"');
  }
  return uri.replace(path: '/');
}
