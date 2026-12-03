final RegExp _uuid = RegExp(
  r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
  caseSensitive: false,
);

/// Ids go into API paths and request bodies: anything but a UUID is refused.
bool isUuid(String value) => _uuid.hasMatch(value);
