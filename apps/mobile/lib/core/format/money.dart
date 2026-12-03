import 'package:intl/intl.dart';

/// VND the way the web apps show it (`formatVnd` in packages/web-kit).
String formatVnd(String locale, int amount) => NumberFormat.currency(
  locale: locale == 'vi' ? 'vi_VN' : 'en_US',
  symbol: '₫',
  decimalDigits: 0,
).format(amount);
