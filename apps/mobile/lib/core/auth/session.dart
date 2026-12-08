import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../env.dart';
import '../network/api_client.dart';
import '../network/api_problem.dart';
import '../network/pending_orders.dart';
import 'device_identity.dart';
import 'token_store.dart';

sealed class SessionState {
  const SessionState();
}

final class SignedIn extends SessionState {
  const SignedIn();
}

final class SignedOut extends SessionState {
  const SignedOut({this.expired = false});

  /// The server ended the session (revoked, expired): explain why on sign-in.
  final bool expired;
}

enum LoginFailure { invalid, rateLimited, unavailable, deviceNotEnrolled }

final tokenStoreProvider = Provider<TokenStore>((ref) => SecureTokenStore());

final apiClientProvider = Provider<ApiClient>((ref) {
  final client = ApiClient(baseUrl: Env.apiBaseUrl, tokens: ref.watch(tokenStoreProvider));
  client.onSessionEnded = () => ref.read(sessionProvider.notifier).sessionEnded();
  ref.onDispose(client.close);
  return client;
});

final sessionProvider = AsyncNotifierProvider<SessionController, SessionState>(
  SessionController.new,
);

class SessionController extends AsyncNotifier<SessionState> {
  @override
  Future<SessionState> build() async {
    final tokens = ref.read(tokenStoreProvider);
    if (await tokens.read() == null) return const SignedOut();
    if (await ref.read(deviceIdentityStoreProvider).read() == null) {
      await tokens.clear();
      return const SignedOut();
    }
    return const SignedIn();
  }

  Future<LoginFailure?> login({
    required String tenantCode,
    required String username,
    required String password,
  }) async {
    try {
      final device = await ref.read(deviceIdentityStoreProvider).read();
      if (device == null) return LoginFailure.deviceNotEnrolled;
      final json = await ref
          .read(apiClientProvider)
          .post(
            '/v1/auth/login',
            body: {
              'tenantCode': tenantCode,
              'username': username,
              'password': password,
              'deviceId': device.id,
              'deviceSecret': device.secret,
            },
            authenticated: false,
          );
      await ref.read(tokenStoreProvider).write(StoredSession.fromJson(json));
      state = const AsyncData(SignedIn());
      return null;
    } on ApiProblem catch (problem) {
      if (problem.status == 429) return LoginFailure.rateLimited;
      return problem.status >= 500 ? LoginFailure.unavailable : LoginFailure.invalid;
    } on NetworkFailure {
      return LoginFailure.unavailable;
    } on FormatException {
      return LoginFailure.unavailable;
    }
  }

  Future<void> logout() async {
    try {
      await ref.read(apiClientProvider).post('/v1/auth/logout', body: const <String, Object>{});
    } on Exception {
      // Already revoked or offline: forgetting the tokens locally is enough.
    }
    await ref.read(tokenStoreProvider).clear();
    ref.read(pendingOrdersProvider.notifier).clear();
    state = const AsyncData(SignedOut());
  }

  void sessionEnded() {
    ref.read(pendingOrdersProvider.notifier).clear();
    state = const AsyncData(SignedOut(expired: true));
  }
}
