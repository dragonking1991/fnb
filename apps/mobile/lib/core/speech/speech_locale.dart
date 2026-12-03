const Map<String, String> _speechLocales = {'vi': 'vi-VN', 'en': 'en-US'};

/// Locale (BCP 47) the device listens and speaks in for an app [language].
String speechLocale(String language) => _speechLocales[language] ?? 'vi-VN';
