import '../../generated/i18n.g.dart';
import '../text/plain_text.dart';

final RegExp _placeholder = RegExp(r'\{([A-Za-z][A-Za-z0-9_]*)\}');
final RegExp _markup = RegExp('[<>]');
final RegExp _braces = RegExp('[{}]');
final RegExp _paymentDetails = RegExp(kPaymentDetailsPattern);

List<String> placeholdersOf(String message) =>
    _placeholder.allMatches(message).map((m) => m.group(1)!).toSet().toList()..sort();

bool isLockedKey(String key) => kLockedKeyPrefixes.any(key.startsWith);

/// Texts shown to customers on the QR pages.
bool isGuestFacingKey(String key) => kGuestTextPrefixes.any(key.startsWith);

/// Account/phone numbers or payment wording (same rule as packages/i18n).
bool containsPaymentDetails(String value) =>
    _paymentDetails.hasMatch(foldVietnamese(value).toLowerCase());

/// Dart twin of `validateOverride` (packages/i18n): the cleaned text, or null
/// when the override must be ignored. The API validates on write and read;
/// this is defence in depth, and texts are only ever rendered as plain [Text].
String? validateOverride(String locale, String key, String raw) {
  final base = kMessages[locale]?[key];
  if (base == null || isLockedKey(key)) return null;
  final value = sanitizePlainText(raw);
  if (value.isEmpty || value.length > kMaxOverrideLength) return null;
  if (_markup.hasMatch(value)) return null;
  if (_braces.hasMatch(value.replaceAll(_placeholder, ''))) return null;
  final expected = placeholdersOf(base);
  final actual = placeholdersOf(value);
  if (expected.length != actual.length) return null;
  for (var i = 0; i < expected.length; i++) {
    if (expected[i] != actual[i]) return null;
  }
  if (isGuestFacingKey(key) && containsPaymentDetails(value)) return null;
  return value;
}

/// Default messages for [locale] plus the tenant's validated overrides.
class Translator {
  Translator(this.locale, {String industryKey = 'fnb', Map<String, String> overrides = const {}})
    : _messages = {...?kMessages[locale] ?? kMessages[kDefaultLocale]} {
    _messages.addAll(kIndustryTerms[industryKey]?[locale] ?? const {});
    for (final entry in overrides.entries) {
      final value = validateOverride(locale, entry.key, entry.value);
      if (value != null) _messages[entry.key] = value;
    }
  }

  final String locale;
  final Map<String, String> _messages;

  /// Message for [key] with `{name}` placeholders filled; the key itself when missing.
  String call(String key, [Map<String, Object> params = const {}]) {
    final template = _messages[key] ?? key;
    if (params.isEmpty) return template;
    return template.replaceAllMapped(_placeholder, (match) {
      final value = params[match.group(1)];
      return value == null ? match.group(0)! : '$value';
    });
  }

  /// Uses `<key>.one` / `<key>.other` (same convention as `pluralKey` in
  /// @fnb/web-kit). Vietnamese has no grammatical plural.
  String plural(String key, int count, [Map<String, Object> params = const {}]) {
    final category = locale == 'en' && count == 1 ? 'one' : 'other';
    return call('$key.$category', {'count': count, ...params});
  }

  /// Message for an API problem code (`errors.<code>`); a generic one for
  /// codes this build does not know, never the raw code.
  String errorText(String code) {
    final key = 'errors.$code';
    return call(_messages.containsKey(key) ? key : T.errorsInternalError);
  }
}
