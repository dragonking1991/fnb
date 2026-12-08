import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/env.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/network/api_problem.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

StoredSession session(String access, String refresh) => StoredSession(
  accessToken: access,
  accessTokenExpiresAt: DateTime.now().add(const Duration(minutes: 15)),
  refreshToken: refresh,
  refreshTokenExpiresAt: DateTime.now().add(const Duration(days: 30)),
);

http.Response json(int status, Object body) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

Map<String, String> tokens(String access, String refresh) => session(access, refresh).toJson();

void main() {
  final base = Uri.parse('http://api.test/');

  test('refuses anything but relative API paths', () async {
    final client = ApiClient(
      baseUrl: base,
      tokens: MemoryTokenStore(),
      httpClient: MockClient((_) async => json(200, {})),
    );
    for (final path in [
      'http://evil.test/v1/x',
      '//evil.test/v1',
      '/v1/../admin',
      '/internal',
      '/v1/a b',
    ]) {
      expect(() => client.get(path), throwsArgumentError, reason: path);
    }
  });

  test('maps RFC 9457 problems', () async {
    final client = ApiClient(
      baseUrl: base,
      tokens: MemoryTokenStore(),
      httpClient: MockClient(
        (_) async => json(429, {
          'code': 'rate_limited',
          'meta': {'retryAfter': 30},
        }),
      ),
    );
    await expectLater(
      client.get('/v1/orders'),
      throwsA(
        isA<ApiProblem>()
            .having((p) => p.code, 'code', 'rate_limited')
            .having((p) => p.retryAfterSeconds, 'retryAfter', 30),
      ),
    );
  });

  test('concurrent 401s share one refresh, then retry with the new token', () async {
    final store = MemoryTokenStore(session('old', 'rt-old'));
    var refreshes = 0;
    final client = ApiClient(
      baseUrl: base,
      tokens: store,
      httpClient: MockClient((request) async {
        if (request.url.path == '/v1/auth/refresh') {
          refreshes++;
          expect(jsonDecode(request.body), {'refreshToken': 'rt-old'});
          await Future<void>.delayed(const Duration(milliseconds: 20));
          return json(200, tokens('new', 'rt-new'));
        }
        return request.headers['authorization'] == 'Bearer new'
            ? json(200, {'ok': true})
            : json(401, {'code': 'token_expired'});
      }),
    );
    final results = await Future.wait([
      client.get('/v1/a'),
      client.get('/v1/b'),
      client.get('/v1/c'),
    ]);
    expect(results, everyElement({'ok': true}));
    expect(refreshes, 1);
    expect((await store.read())!.refreshToken, 'rt-new');
  });

  test('a rejected refresh token ends the session', () async {
    final store = MemoryTokenStore(session('old', 'rt-old'));
    var ended = false;
    final client = ApiClient(
      baseUrl: base,
      tokens: store,
      httpClient: MockClient((request) async => json(401, {'code': 'token_revoked'})),
      onSessionEnded: () => ended = true,
    );
    await expectLater(client.get('/v1/a'), throwsA(isA<ApiProblem>()));
    expect(ended, isTrue);
    expect(await store.read(), isNull);
  });

  test('network failures and timeouts surface as NetworkFailure', () async {
    var reachable = false;
    final client = ApiClient(
      baseUrl: base,
      tokens: MemoryTokenStore(),
      httpClient: MockClient((_) async {
        if (!reachable) throw http.ClientException('offline');
        return json(403, {'code': 'forbidden'});
      }),
    );
    await expectLater(client.get('/v1/a'), throwsA(isA<NetworkFailure>()));
    expect(client.offline.value, isTrue);
    reachable = true;
    await expectLater(client.get('/v1/a'), throwsA(isA<ApiProblem>()));
    expect(client.offline.value, isFalse);
  });

  test('release builds require an https API origin', () {
    expect(
      parseApiBaseUrl('https://api.example.com', release: true).toString(),
      'https://api.example.com/',
    );
    expect(() => parseApiBaseUrl('http://api.example.com', release: true), throwsStateError);
    expect(
      () => parseApiBaseUrl('https://user:pw@api.example.com', release: true),
      throwsStateError,
    );
    expect(parseApiBaseUrl('http://10.0.2.2:4000', release: false).port, 4000);
  });
}
