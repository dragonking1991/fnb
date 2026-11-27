/// RFC 9457 problem returned by the API.
class ApiProblem implements Exception {
  const ApiProblem(
    this.status,
    this.code, {
    this.detail,
    this.fieldErrors = const [],
    this.retryAfterSeconds,
  });

  factory ApiProblem.fromBody(int status, Object? body) {
    if (body is! Map<String, Object?>) return ApiProblem(status, _fallbackCode(status));
    final errors = body['errors'];
    final meta = body['meta'];
    return ApiProblem(
      status,
      body['code'] is String ? body['code']! as String : _fallbackCode(status),
      detail: body['detail'] is String ? body['detail']! as String : null,
      fieldErrors: errors is List<Object?>
          ? [
              for (final e in errors)
                if (e is Map<String, Object?> && e['message'] is String) e['message']! as String,
            ]
          : const [],
      retryAfterSeconds: meta is Map<String, Object?> && meta['retryAfter'] is int
          ? meta['retryAfter']! as int
          : null,
    );
  }

  final int status;
  final String code;
  final String? detail;
  final List<String> fieldErrors;
  final int? retryAfterSeconds;

  static String _fallbackCode(int status) => switch (status) {
        401 => 'unauthenticated',
        403 => 'forbidden',
        404 => 'not_found',
        429 => 'rate_limited',
        _ => 'internal_error',
      };

  @override
  String toString() => 'ApiProblem($status, $code)';
}

/// The API could not be reached (offline, timeout, TLS failure...).
class NetworkFailure implements Exception {
  const NetworkFailure(this.reason);

  final String reason;

  @override
  String toString() => 'NetworkFailure($reason)';
}
