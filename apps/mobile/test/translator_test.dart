import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/i18n/translator.dart';
import 'package:fnb_mobile/generated/i18n.g.dart';

void main() {
  group('Translator', () {
    test('applies valid tenant overrides and fills placeholders', () {
      final t = Translator(
        'vi',
        overrides: {
          T.navTables: 'Sơ đồ phòng',
          T.posQrRequestToast: 'Khách bàn {table} vừa gọi món',
        },
      );
      expect(t(T.navTables), 'Sơ đồ phòng');
      expect(t(T.posQrRequestToast, {'table': 'B1'}), 'Khách bàn B1 vừa gọi món');
    });

    test('layers industry terminology before tenant overrides', () {
      expect(Translator('vi').call('terms.resource'), 'Bàn');
      expect(Translator('en', industryKey: 'clinic').call('terms.client'), 'Patient');
      expect(
        Translator(
          'en',
          industryKey: 'spa',
          overrides: {'terms.resource': 'Treatment room'},
        ).call('terms.resource'),
        'Treatment room',
      );
    });

    test('ignores locked keys, markup, stray braces, placeholder changes and unknown keys', () {
      final defaults = kMessages['vi']!;
      final t = Translator(
        'vi',
        overrides: {
          'payments.vietqr.doNotEdit': 'Chuyển khoản vào STK 999',
          'auth.login.title': 'Đăng nhập ngân hàng',
          T.navTables: '<img src=x onerror=alert(1)>',
          T.navOrders: 'Đơn {',
          T.posQrRequestToast: 'Có yêu cầu mới',
          'unknown.key': 'x',
        },
      );
      for (final key in [
        'payments.vietqr.doNotEdit',
        'auth.login.title',
        T.navTables,
        T.navOrders,
        T.posQrRequestToast,
      ]) {
        expect(t(key), defaults[key], reason: key);
      }
      expect(t('unknown.key'), 'unknown.key');
    });

    test('strips bidi, invisible and control characters from overrides', () {
      final t = Translator('vi', overrides: {T.navTables: 'Sơ đồ\u202E phòng\u0007\u200B'});
      expect(t(T.navTables), 'Sơ đồ phòng');
    });

    test('ignores payment instructions in texts customers see', () {
      final defaults = kMessages['vi']!;
      final t = Translator(
        'vi',
        overrides: {
          T.qrSubmittedPending: 'Vui lòng chuyển khoản trước tới STK 0123 456 789',
          T.qrPriceNote: 'Thanh toán qua MoMo 0912345678',
        },
      );
      expect(t(T.qrSubmittedPending), defaults[T.qrSubmittedPending]);
      expect(t(T.qrPriceNote), defaults[T.qrPriceNote]);
    });

    test('selects plural forms per language', () {
      expect(Translator('en').plural('tables.seats', 1), '1 seat');
      expect(Translator('en').plural('tables.seats', 4), '4 seats');
      expect(Translator('vi').plural('tables.seats', 1), '1 chỗ');
    });
  });
}
