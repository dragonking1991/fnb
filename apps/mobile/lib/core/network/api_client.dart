import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import '../auth/token_store.dart';
import 'api_problem.dart';

/// HTTP client for the FnB API: bearer auth, silent refresh-token rotation
/// (single flight), strict timeouts, no redirects, RFC 9457 errors.
class ApiClient {
  ApiClient({
    required this.baseUrl,
    required this.tokens,
    http.Client? httpClient,
    this.onSessionEnded,
  }) : _http = httpClient ?? http.Client();

  final Uri baseUrl;
  final TokenStore tokens;
  final http.Client _http;
  final ValueNotifier<bool> offline = ValueNotifier(false);
  bool _closed = false;

  /// Called when the refresh token is rejected: the user must sign in again.
  void Function()? onSessionEnded;

  static const _timeout = Duration(seconds: 10);
  static const _refreshMargin = Duration(seconds: 60);
  // Relative API paths only: no scheme/host, no dot segments.
  static final RegExp _apiPath = RegExp(r'^/v1/[\w\-./?=&%~]*$');

  Future<bool>? _refreshing;

  Future<Object?> get(String path) => _send('GET', path);

  Future<Object?> post(
    String path, {
    Object? body,
    String? idempotencyKey,
    bool authenticated = true,
  }) =>
      _send('POST', path, body: body, idempotencyKey: idempotencyKey, authenticated: authenticated);

  Future<Object?> patch(String path, {Object? body}) => _send('PATCH', path, body: body);

  Future<Object?> put(String path, {Object? body}) => _send('PUT', path, body: body);

  /// Current access token, refreshed first when it expires within a minute.
  Future<String?> freshAccessToken() async {
    final session = await tokens.read();
    if (session == null) return null;
    if (session.accessExpiresWithin(_refreshMargin) && !await _refresh(session)) return null;
    return (await tokens.read())?.accessToken;
  }

  Future<Object?> _send(
    String method,
    String path, {
    Object? body,
    String? idempotencyKey,
    bool authenticated = true,
    bool isRetry = false,
  }) async {
    if (!_apiPath.hasMatch(path) || path.contains('..') || path.contains('//')) {
      throw ArgumentError.value(path, 'path', 'not a relative API path');
    }
    final session = authenticated ? await tokens.read() : null;
    final request = http.Request(method, baseUrl.resolve(path))
      ..followRedirects = false
      ..headers['accept'] = 'application/json';
    if (session != null) request.headers['authorization'] = 'Bearer ${session.accessToken}';
    if (idempotencyKey != null) request.headers['idempotency-key'] = idempotencyKey;
    if (body != null) {
      request.headers['content-type'] = 'application/json';
      request.body = jsonEncode(body);
    }

    final http.Response response;
    try {
      response = await _http.send(request).then(http.Response.fromStream).timeout(_timeout);
    } on TimeoutException {
      if (!_closed) offline.value = true;
      throw const NetworkFailure('timeout');
    } on http.ClientException catch (error) {
      if (!_closed) offline.value = true;
      throw NetworkFailure(error.message);
    }

    if (!_closed) offline.value = false;
    final decoded = _decode(response.body);
    if (response.statusCode >= 200 && response.statusCode < 300) return decoded;
    final problem = ApiProblem.fromBody(response.statusCode, decoded);
    if (problem.status == 401 && session != null && !isRetry && await _refresh(session)) {
      return _send(
        method,
        path,
        body: body,
        idempotencyKey: idempotencyKey,
        authenticated: authenticated,
        isRetry: true,
      );
    }
    throw problem;
  }

  /// Concurrent 401s share one refresh; refresh tokens are single-use.
  Future<bool> _refresh(StoredSession stale) =>
      _refreshing ??= _rotate(stale).whenComplete(() => _refreshing = null);

  Future<bool> _rotate(StoredSession stale) async {
    final current = await tokens.read();
    if (current == null) return false;
    if (current.accessToken != stale.accessToken) return true;
    try {
      final json = await _send(
        'POST',
        '/v1/auth/refresh',
        body: {'refreshToken': current.refreshToken},
        authenticated: false,
      );
      await tokens.write(StoredSession.fromJson(json));
      return true;
    } on ApiProblem catch (problem) {
      if (problem.status == 400 || problem.status == 401) {
        await tokens.clear();
        onSessionEnded?.call();
      }
      return false;
    } on NetworkFailure {
      return false;
    } on FormatException {
      return false;
    }
  }

  static Object? _decode(String body) {
    if (body.isEmpty) return null;
    try {
      return jsonDecode(body);
    } on FormatException {
      return null;
    }
  }

  void close() {
    _http.close();
    if (!_closed) offline.dispose();
    _closed = true;
  }
}
