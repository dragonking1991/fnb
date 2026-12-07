import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class DeviceIdentity {
  const DeviceIdentity({required this.id, required this.secret, required this.kind});

  factory DeviceIdentity.fromJson(Object? value) {
    if (value is! Map<String, Object?>) throw const FormatException('device');
    final id = value['deviceId'];
    final secret = value['deviceSecret'];
    final kind = value['kind'];
    if (id is! String ||
        !RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$').hasMatch(id) ||
        secret is! String ||
        !RegExp(r'^[A-Za-z0-9_-]{43}$').hasMatch(secret) ||
        kind is! String ||
        !const {'pos', 'waiter', 'kds', 'hub', 'owner'}.contains(kind)) {
      throw const FormatException('device');
    }
    return DeviceIdentity(id: id, secret: secret, kind: kind);
  }

  final String id;
  final String secret;
  final String kind;

  Map<String, String> toJson() => {'deviceId': id, 'deviceSecret': secret, 'kind': kind};
}

abstract interface class DeviceIdentityStore {
  Future<DeviceIdentity?> read();
  Future<void> write(DeviceIdentity identity);
  Future<void> clear();
}

final deviceIdentityStoreProvider = Provider<DeviceIdentityStore>(
  (ref) => SecureDeviceIdentityStore(),
);
final deviceIdentityProvider = FutureProvider<DeviceIdentity?>(
  (ref) => ref.watch(deviceIdentityStoreProvider).read(),
);

class SecureDeviceIdentityStore implements DeviceIdentityStore {
  SecureDeviceIdentityStore([FlutterSecureStorage? storage])
    : _storage =
          storage ??
          const FlutterSecureStorage(
            aOptions: AndroidOptions(),
            iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
          );

  static const _key = 'fnb.device';
  final FlutterSecureStorage _storage;

  @override
  Future<DeviceIdentity?> read() async {
    final raw = await _storage.read(key: _key);
    if (raw == null) return null;
    try {
      return DeviceIdentity.fromJson(jsonDecode(raw));
    } on FormatException {
      await clear();
      return null;
    }
  }

  @override
  Future<void> write(DeviceIdentity identity) =>
      _storage.write(key: _key, value: jsonEncode(identity.toJson()));

  @override
  Future<void> clear() => _storage.delete(key: _key);
}

class MemoryDeviceIdentityStore implements DeviceIdentityStore {
  MemoryDeviceIdentityStore([this.identity]);

  DeviceIdentity? identity;

  @override
  Future<DeviceIdentity?> read() async => identity;

  @override
  Future<void> write(DeviceIdentity value) async => identity = value;

  @override
  Future<void> clear() async => identity = null;
}
