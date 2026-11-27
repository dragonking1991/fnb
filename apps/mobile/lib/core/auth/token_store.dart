import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Tokens issued by `/v1/auth/login` and `/v1/auth/refresh`.
class StoredSession {
  const StoredSession({
    required this.accessToken,
    required this.accessTokenExpiresAt,
    required this.refreshToken,
    required this.refreshTokenExpiresAt,
  });

  /// Parses an API token response; throws [FormatException] on anything unexpected.
  factory StoredSession.fromJson(Object? json) {
    if (json is! Map<String, Object?>) throw const FormatException('session');
    String text(String key) {
      final value = json[key];
      if (value is! String || value.isEmpty || value.length > 4096) {
        throw FormatException('session.$key');
      }
      return value;
    }

    return StoredSession(
      accessToken: text('accessToken'),
      accessTokenExpiresAt: DateTime.parse(text('accessTokenExpiresAt')),
      refreshToken: text('refreshToken'),
      refreshTokenExpiresAt: DateTime.parse(text('refreshTokenExpiresAt')),
    );
  }

  final String accessToken;
  final DateTime accessTokenExpiresAt;
  final String refreshToken;
  final DateTime refreshTokenExpiresAt;

  bool accessExpiresWithin(Duration margin, {DateTime? now}) =>
      accessTokenExpiresAt.isBefore((now ?? DateTime.now()).add(margin));

  Map<String, String> toJson() => {
        'accessToken': accessToken,
        'accessTokenExpiresAt': accessTokenExpiresAt.toUtc().toIso8601String(),
        'refreshToken': refreshToken,
        'refreshTokenExpiresAt': refreshTokenExpiresAt.toUtc().toIso8601String(),
      };
}

abstract interface class TokenStore {
  Future<StoredSession?> read();
  Future<void> write(StoredSession session);
  Future<void> clear();
}

/// Keychain (iOS) / Keystore-backed AES-GCM (Android). Never SharedPreferences.
class SecureTokenStore implements TokenStore {
  SecureTokenStore([FlutterSecureStorage? storage])
      : _storage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(),
              // Not restored from backups to another device, readable after first unlock
              // (POS tablets may run with the screen locked).
              iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
            );

  static const _key = 'fnb.session';
  final FlutterSecureStorage _storage;
  StoredSession? _cache;
  bool _loaded = false;

  @override
  Future<StoredSession?> read() async {
    if (_loaded) return _cache;
    final raw = await _storage.read(key: _key);
    try {
      _cache = raw == null ? null : StoredSession.fromJson(jsonDecode(raw));
    } on FormatException {
      await _storage.delete(key: _key);
      _cache = null;
    }
    _loaded = true;
    return _cache;
  }

  @override
  Future<void> write(StoredSession session) async {
    await _storage.write(key: _key, value: jsonEncode(session.toJson()));
    _cache = session;
    _loaded = true;
  }

  @override
  Future<void> clear() async {
    await _storage.delete(key: _key);
    _cache = null;
    _loaded = true;
  }
}

/// For tests and previews.
class MemoryTokenStore implements TokenStore {
  MemoryTokenStore([this._session]);

  StoredSession? _session;

  @override
  Future<StoredSession?> read() async => _session;

  @override
  Future<void> write(StoredSession session) async => _session = session;

  @override
  Future<void> clear() async => _session = null;
}
