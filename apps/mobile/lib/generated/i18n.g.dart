// GENERATED CODE - DO NOT MODIFY BY HAND.
// Source: packages/i18n/src/locales/*/*.json
// Regenerate with `pnpm codegen` (CI runs `pnpm codegen:check`).
// coverage:ignore-file
// ignore_for_file: type=lint

/// Supported locales; Vietnamese is the default and the source of truth.
const List<String> kSupportedLocales = ['vi', 'en'];
const String kDefaultLocale = 'vi';

/// Keys tenants may not override (sign-in, errors, payments: anti-phishing).
const List<String> kLockedKeyPrefixes = ['auth.', 'errors.', 'payments.', 'vietqr.', 'paymentReview.', 'payoutAccounts.', 'momo.', 'momoSettings.'];
const int kMaxOverrideLength = 200;

/// Keys shown to customers on the QR pages; they may not carry payment details.
const List<String> kGuestTextPrefixes = ['qr.', 'booking.', 'common.'];

/// Account/phone numbers and payment wording (matched on folded lower-case text).
const String kPaymentDetailsPattern = '\\d(?:[\\s.\\-]?\\d){5,}|\\b(?:stk|so tk|tai khoan|chuyen khoan|ngan hang|bank(?:ing)?|account|transfer|iban|swift|momo|zalo ?pay|vnpay|viettel ?(?:pay|money)|shopee ?pay)\\b';

/// Default messages: locale → key → text with `{placeholder}` variables.
const Map<String, Map<String, String>> kMessages = {
  'vi': {
    'account.description': 'Thông tin đăng nhập và bảo mật của bạn.',
    'account.open': 'Mở tài khoản của tôi',
    'account.password.confirm': 'Nhập lại mật khẩu mới',
    'account.password.current': 'Mật khẩu hiện tại',
    'account.password.description': 'Sau khi đổi, mọi thiết bị khác đang đăng nhập tài khoản này sẽ bị đăng xuất.',
    'account.password.done': 'Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.',
    'account.password.mismatch': 'Hai mật khẩu mới không khớp.',
    'account.password.new': 'Mật khẩu mới',
    'account.password.newHint': 'Tối thiểu 10 ký tự. Nên dùng một cụm từ dài, dễ nhớ với bạn nhưng khó đoán với người khác.',
    'account.password.submit': 'Đổi mật khẩu',
    'account.password.title': 'Đổi mật khẩu',
    'account.password.unchanged': 'Mật khẩu mới phải khác mật khẩu hiện tại.',
    'account.roles': 'Vai trò',
    'account.title': 'Tài khoản của tôi',
    'account.username': 'Tên đăng nhập',
    'auditLog.action': 'Thao tác',
    'auditLog.actions.area.created': 'Thêm khu vực',
    'auditLog.actions.area.deleted': 'Xoá khu vực',
    'auditLog.actions.area.updated': 'Sửa khu vực',
    'auditLog.actions.auth.login': 'Đăng nhập',
    'auditLog.actions.auth.login_failed': 'Đăng nhập thất bại',
    'auditLog.actions.auth.logout': 'Đăng xuất',
    'auditLog.actions.auth.password_change_failed': 'Đổi mật khẩu thất bại',
    'auditLog.actions.auth.password_changed': 'Đổi mật khẩu',
    'auditLog.actions.auth.reauth_failed': 'Nhập lại mật khẩu sai',
    'auditLog.actions.auth.reauthenticated': 'Nhập lại mật khẩu để xác nhận',
    'auditLog.actions.auth.refresh_reuse_detected': 'Phiên bị dùng lại — đã đăng xuất mọi thiết bị',
    'auditLog.actions.branch.created': 'Thêm chi nhánh',
    'auditLog.actions.branch.updated': 'Sửa chi nhánh',
    'auditLog.actions.device.enrolled': 'Ghép thiết bị',
    'auditLog.actions.device.enrollment_created': 'Tạo mã ghép thiết bị',
    'auditLog.actions.device.revoked': 'Thu hồi thiết bị',
    'auditLog.actions.menu.availability_updated': 'Báo hết / còn món',
    'auditLog.actions.menu.branch_prices_updated': 'Đổi giá theo chi nhánh',
    'auditLog.actions.menu.category_created': 'Thêm danh mục',
    'auditLog.actions.menu.category_deleted': 'Xoá danh mục',
    'auditLog.actions.menu.category_updated': 'Sửa danh mục',
    'auditLog.actions.menu.option_created': 'Thêm tuỳ chọn',
    'auditLog.actions.menu.option_group_created': 'Thêm nhóm tuỳ chọn',
    'auditLog.actions.menu.option_group_updated': 'Sửa nhóm tuỳ chọn',
    'auditLog.actions.menu.option_updated': 'Sửa tuỳ chọn',
    'auditLog.actions.menu.product_created': 'Thêm món',
    'auditLog.actions.menu.product_updated': 'Sửa món',
    'auditLog.actions.menu.reordered': 'Sắp xếp thực đơn',
    'auditLog.actions.order.created': 'Tạo đơn',
    'auditLog.actions.order.discounted': 'Giảm giá (có duyệt)',
    'auditLog.actions.order.item_voided': 'Huỷ món (có duyệt)',
    'auditLog.actions.order.qr_confirmed': 'Xác nhận đơn QR',
    'auditLog.actions.order.qr_submitted': 'Khách gọi món qua QR',
    'auditLog.actions.order.reprinted': 'In lại phiếu',
    'auditLog.actions.order.split': 'Tách hoá đơn',
    'auditLog.actions.payment.cash_collected': 'Thu tiền mặt',
    'auditLog.actions.payment.collected': 'Thu tiền',
    'auditLog.actions.payment.intent_created': 'Tạo mã VietQR',
    'auditLog.actions.payment.momo_created': 'Tạo mã MoMo',
    'auditLog.actions.payment.review_dismissed': 'Bỏ qua giao dịch',
    'auditLog.actions.payment.review_matched': 'Duyệt giao dịch vào đơn',
    'auditLog.actions.payment.review_required': 'Giao dịch cần duyệt',
    'auditLog.actions.payment.succeeded': 'Thanh toán tự xác nhận',
    'auditLog.actions.payout_account.created': 'Thêm tài khoản nhận tiền',
    'auditLog.actions.payout_account.disabled': 'Tắt tài khoản nhận tiền',
    'auditLog.actions.payout_account.momo_disabled': 'Tắt tài khoản MoMo',
    'auditLog.actions.payout_account.momo_requested': 'Lưu thông tin MoMo',
    'auditLog.actions.payout_account.verified': 'Xác minh tài khoản nhận tiền',
    'auditLog.actions.print.bill_requested': 'In phiếu tạm tính',
    'auditLog.actions.print.reprinted': 'In lại',
    'auditLog.actions.report.exported': 'Xuất báo cáo CSV',
    'auditLog.actions.role.created': 'Tạo vai trò',
    'auditLog.actions.role.deleted': 'Xoá vai trò',
    'auditLog.actions.role.updated': 'Sửa vai trò',
    'auditLog.actions.settings.module_updated': 'Bật/tắt tính năng',
    'auditLog.actions.settings.texts_updated': 'Sửa văn bản tuỳ chỉnh',
    'auditLog.actions.shift.closed': 'Đóng ca',
    'auditLog.actions.shift.opened': 'Mở ca',
    'auditLog.actions.staff.created': 'Thêm nhân viên',
    'auditLog.actions.staff.password_reset': 'Đặt lại mật khẩu nhân viên',
    'auditLog.actions.staff.updated': 'Sửa nhân viên',
    'auditLog.actions.table.created': 'Thêm bàn',
    'auditLog.actions.table.merged': 'Gộp bàn',
    'auditLog.actions.table.qr_exported': 'Xuất mã QR bàn',
    'auditLog.actions.table.qr_rotated': 'Đổi mã QR bàn',
    'auditLog.actions.table.transferred': 'Chuyển bàn',
    'auditLog.actions.table.updated': 'Sửa bàn',
    'auditLog.actor': 'Người thực hiện',
    'auditLog.actors.guest': 'Khách gọi món QR',
    'auditLog.actors.platform': 'Quản trị nền tảng',
    'auditLog.actors.system': 'Hệ thống',
    'auditLog.actors.unknown': 'Nhân viên đã bị xoá',
    'auditLog.actors.webhook': 'Ngân hàng (webhook)',
    'auditLog.allDomains': 'Tất cả thao tác',
    'auditLog.apply': 'Lọc',
    'auditLog.description': 'Mọi thao tác quan trọng được ghi lại và không ai sửa hay xoá được. Bạn chỉ thấy hoạt động của chi nhánh mình phụ trách.',
    'auditLog.details': 'Chi tiết',
    'auditLog.domain': 'Nhóm thao tác',
    'auditLog.domains.area': 'Khu vực',
    'auditLog.domains.auth': 'Đăng nhập & bảo mật',
    'auditLog.domains.branch': 'Chi nhánh',
    'auditLog.domains.device': 'Thiết bị',
    'auditLog.domains.menu': 'Thực đơn',
    'auditLog.domains.order': 'Đơn hàng',
    'auditLog.domains.payment': 'Thanh toán',
    'auditLog.domains.payout_account': 'Tài khoản nhận tiền',
    'auditLog.domains.print': 'In ấn',
    'auditLog.domains.report': 'Báo cáo',
    'auditLog.domains.role': 'Vai trò',
    'auditLog.domains.settings': 'Cài đặt',
    'auditLog.domains.shift': 'Ca làm việc',
    'auditLog.domains.staff': 'Nhân viên',
    'auditLog.domains.table': 'Bàn & mã QR',
    'auditLog.empty': 'Chưa có hoạt động nào khớp bộ lọc.',
    'auditLog.ip': 'IP',
    'auditLog.loadFailed': 'Không tải được nhật ký. Kiểm tra quyền truy cập và kết nối rồi thử lại.',
    'auditLog.newest': 'Về mới nhất',
    'auditLog.older': 'Xem cũ hơn',
    'auditLog.reset': 'Bỏ lọc',
    'auditLog.storeWide': 'Toàn cửa hàng',
    'auditLog.target': 'Đối tượng',
    'auditLog.time': 'Thời gian',
    'auditLog.title': 'Nhật ký hoạt động',
    'auth.login.hidePassword': 'Ẩn mật khẩu',
    'auth.login.invalid': 'Mã cửa hàng, tên đăng nhập hoặc mật khẩu không đúng.',
    'auth.login.password': 'Mật khẩu',
    'auth.login.rateLimited': 'Bạn thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.',
    'auth.login.showPassword': 'Hiện mật khẩu',
    'auth.login.submit': 'Đăng nhập',
    'auth.login.subtitle': 'Nhập mã cửa hàng do chủ quán cung cấp',
    'auth.login.tenantCode': 'Mã cửa hàng',
    'auth.login.tenantCodeHint': 'VD: pho-ha-noi',
    'auth.login.title': 'Đăng nhập',
    'auth.login.username': 'Tên đăng nhập',
    'auth.session.expired': 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    'auth.signedInAs': 'Đang đăng nhập: {name}',
    'auth.stepUp.confirm': 'Xác nhận',
    'auth.stepUp.description': 'Đây là thao tác nhạy cảm. Nhập mật khẩu của bạn để tiếp tục — trong 5 phút tới bạn không cần nhập lại.',
    'auth.stepUp.password': 'Mật khẩu của bạn',
    'auth.stepUp.title': 'Xác nhận mật khẩu của bạn',
    'bill.approval.hint': 'Quản lý nhập tài khoản của mình trên máy này để duyệt. Không thể tự duyệt yêu cầu của chính mình.',
    'bill.approval.password': 'Mật khẩu người duyệt',
    'bill.approval.title': 'Người duyệt',
    'bill.approval.username': 'Tên đăng nhập người duyệt',
    'bill.changed': 'Hoá đơn vừa thay đổi trên thiết bị khác và đã được tải lại. Kiểm tra rồi thử lại.',
    'bill.discount.amount': 'Số tiền',
    'bill.discount.amountLabel': 'Số tiền giảm (đ)',
    'bill.discount.done': 'Đã cập nhật giảm giá',
    'bill.discount.percent': 'Phần trăm',
    'bill.discount.percentLabel': 'Phần trăm giảm (0–100)',
    'bill.discount.reason': 'Lý do giảm giá',
    'bill.discount.removeHint': 'Nhập 0 để bỏ giảm giá (không cần người duyệt).',
    'bill.discount.title': 'Giảm giá cả hoá đơn',
    'bill.due': 'Còn phải trả',
    'bill.empty': 'Bàn chưa có món nào cần thanh toán.',
    'bill.failed': 'Chưa lưu được. Kiểm tra kết nối rồi thử lại — cùng yêu cầu sẽ không bị ghi hai lần.',
    'bill.lineActions': 'Thao tác cho {name}',
    'bill.moreActions': 'Thao tác khác',
    'bill.move.mergeTitle': 'Gộp {table} vào bàn đang phục vụ',
    'bill.move.merged': 'Đã gộp vào {table}',
    'bill.move.noTargets': 'Không có bàn phù hợp lúc này.',
    'bill.move.transferTitle': 'Chuyển {table} sang bàn trống',
    'bill.move.transferred': 'Đã chuyển sang {table}',
    'bill.open': 'Xem hoá đơn',
    'bill.orderMore': 'Gọi thêm',
    'bill.paid': 'Đã trả',
    'bill.pay.action': 'Thanh toán',
    'bill.pay.amount': 'Số tiền thu lần này',
    'bill.pay.amountHint': 'Có thể thu nhiều lần bằng nhiều hình thức khác nhau.',
    'bill.pay.change': 'Tiền thối',
    'bill.pay.confirm': 'Xác nhận thu {amount}',
    'bill.pay.done': 'Đã thu {amount} · tiền thối {change}',
    'bill.pay.freeConfirm': 'Đóng bàn (0 đồng)',
    'bill.pay.freeHint': 'Bàn chỉ có món 0 đồng, không cần thu tiền. Xác nhận để đóng bàn và in biên lai.',
    'bill.pay.method.card': 'Thẻ',
    'bill.pay.method.cash': 'Tiền mặt',
    'bill.pay.method.other': 'Khác',
    'bill.pay.notEnough': 'Số tiền khách đưa chưa đủ.',
    'bill.pay.received': 'Khách đưa',
    'bill.pay.released': 'Đã thanh toán đủ — bàn đã trống.',
    'bill.pay.remaining': 'Còn lại {amount}',
    'bill.pay.title': 'Thanh toán · {table}',
    'bill.pay.tooMuch': 'Vượt quá số còn phải trả.',
    'bill.pendingQr': 'Khách vừa gọi qua QR — chờ xác nhận, chưa tính tiền.',
    'bill.round': 'Lượt {code}',
    'bill.split.action': 'Tách hoá đơn',
    'bill.split.confirm': 'Tách món đã chọn',
    'bill.split.done': 'Đã tách thành hoá đơn mới',
    'bill.split.hint': 'Chọn món chuyển sang hoá đơn riêng trên cùng bàn. Phải giữ lại ít nhất một món.',
    'bill.split.title': 'Tách hoá đơn · {code}',
    'bill.title': 'Hoá đơn · {table}',
    'bill.void.done': 'Đã huỷ {name}',
    'bill.void.reasonHint': 'VD: khách đổi ý, làm sai món',
    'bill.void.title': 'Huỷ món · {name}',
    'bill.voided': 'Đã huỷ · {reason}',
    'booking.busy': 'Đang có nhiều lượt truy cập. Vui lòng thử lại sau ít phút.',
    'booking.chooseTime': 'Chọn giờ để tiếp tục',
    'booking.consent': 'Tôi đồng ý nhận tin xác nhận và nhắc lịch',
    'booking.date': 'Ngày',
    'booking.details': 'Thông tin liên hệ',
    'booking.done.again': 'Đặt thêm lịch khác',
    'booking.done.description': '{resource} · {time}. Nếu cần đổi hoặc huỷ, vui lòng liên hệ trực tiếp.',
    'booking.done.title': 'Đã đặt lịch',
    'booking.duration': 'Mỗi lượt {minutes} phút',
    'booking.errors.booking_limit_reached': 'Số điện thoại này đã có đủ lịch hẹn sắp tới. Vui lòng liên hệ trực tiếp nếu cần thêm.',
    'booking.errors.daily_limit': 'Hôm nay đã nhận đủ lượt đặt online. Vui lòng liên hệ trực tiếp.',
    'booking.errors.failed': 'Không đặt được lịch. Vui lòng thử lại.',
    'booking.errors.invalid': 'Vui lòng kiểm tra lại họ tên và số điện thoại.',
    'booking.errors.slot_unavailable': 'Giờ này vừa có người đặt. Vui lòng chọn giờ khác.',
    'booking.errors.slots_failed': 'Không tải được giờ trống. Vui lòng thử lại.',
    'booking.errors.too_many': 'Bạn thao tác hơi nhanh. Vui lòng đợi một chút rồi thử lại.',
    'booking.invalidLink.description': 'Vui lòng xin liên kết mới.',
    'booking.invalidLink.title': 'Liên kết đặt lịch không còn hiệu lực',
    'booking.loadingSlots': 'Đang tải giờ trống…',
    'booking.name': 'Họ tên',
    'booking.noResources': 'Hiện chưa có lịch để đặt online. Vui lòng liên hệ trực tiếp.',
    'booking.noSlots': 'Ngày này đã kín lịch hoặc không mở lịch. Vui lòng chọn ngày khác.',
    'booking.phone': 'Số điện thoại',
    'booking.phoneHint': 'Dùng để xác nhận lịch hẹn của bạn.',
    'booking.privacy': 'Thông tin của bạn chỉ dùng để liên hệ về lịch hẹn này.',
    'booking.resource': 'Đặt với',
    'booking.sending': 'Đang đặt lịch…',
    'booking.submit': 'Đặt lịch lúc {time}',
    'booking.time': 'Giờ còn trống',
    'booking.timezone': 'Giờ hiển thị theo {timezone}',
    'booking.title': 'Đặt lịch hẹn',
    'booking.unavailable.description': 'Vui lòng liên hệ trực tiếp để đặt lịch.',
    'booking.unavailable.title': 'Tạm ngưng nhận đặt lịch online',
    'bookingLink.copied': 'Đã sao chép liên kết.',
    'bookingLink.copy': 'Sao chép',
    'bookingLink.create': 'Tạo liên kết',
    'bookingLink.disabled': 'Đang tạm ngưng',
    'bookingLink.enable': 'Nhận đặt lịch',
    'bookingLink.enabled': 'Đang nhận đặt lịch',
    'bookingLink.errors.stale_version': 'Liên kết vừa được người khác thay đổi. Tải lại trang rồi thử lại.',
    'bookingLink.hint': 'Chia sẻ liên kết để khách tự đặt vào giờ trống của chi nhánh. Lịch khách đặt hiện ngay trong Lịch hẹn.',
    'bookingLink.link': 'Liên kết đặt lịch',
    'bookingLink.needsResources': 'Khách chỉ thấy giờ trống của tài nguyên đang hoạt động và có khung giờ mở lịch.',
    'bookingLink.noOrigin': 'Chưa cấu hình ORDER_WEB_ORIGIN nên chưa hiển thị được địa chỉ trang đặt lịch.',
    'bookingLink.none': 'Chi nhánh này chưa có liên kết đặt lịch.',
    'bookingLink.open': 'Mở trang đặt lịch',
    'bookingLink.rotate': 'Đổi liên kết',
    'bookingLink.rotateConfirm': 'Liên kết cũ sẽ ngừng hoạt động ngay. Ai đang giữ liên kết cũ sẽ không đặt được lịch nữa.',
    'bookingLink.rotatedAt': 'Tạo lúc {time}',
    'bookingLink.settings.dailyLimit': 'Lượt đặt online tối đa mỗi ngày (mỗi chi nhánh)',
    'bookingLink.settings.daysAhead': 'Cho đặt trước tối đa (ngày)',
    'bookingLink.settings.hint': 'Áp dụng cho mọi chi nhánh. Máy chủ kiểm tra lại từng lượt đặt.',
    'bookingLink.settings.maxActivePerPhone': 'Lịch sắp tới tối đa mỗi số điện thoại',
    'bookingLink.settings.minNoticeMinutes': 'Đặt trước ít nhất (phút)',
    'bookingLink.settings.save': 'Lưu quy tắc',
    'bookingLink.settings.saved': 'Đã lưu quy tắc đặt lịch.',
    'bookingLink.settings.slotMinutes': 'Thời lượng mỗi lượt (phút)',
    'bookingLink.settings.title': 'Quy tắc đặt lịch',
    'bookingLink.title': 'Đặt lịch online',
    'bookingLink.unreadable': 'Không đọc được liên kết hiện tại vì khoá mã hoá đã đổi. Hãy đổi liên kết để tạo địa chỉ mới.',
    'branches.actions.close': 'Tạm đóng',
    'branches.actions.edit': 'Sửa',
    'branches.actions.reopen': 'Mở lại',
    'branches.add': 'Thêm chi nhánh',
    'branches.close.confirm': 'Tạm đóng',
    'branches.close.description': 'Nhân viên sẽ không chọn được chi nhánh này và mã QR tại bàn ngừng nhận đơn. Dữ liệu được giữ nguyên, bạn có thể mở lại bất cứ lúc nào.',
    'branches.close.done': 'Đã tạm đóng chi nhánh {name}.',
    'branches.close.title': 'Tạm đóng chi nhánh {name}?',
    'branches.description': 'Các điểm bán của quán. Chi nhánh tạm đóng vẫn giữ nguyên dữ liệu và có thể mở lại bất cứ lúc nào.',
    'branches.form.address': 'Địa chỉ',
    'branches.form.addressHint': 'Không bắt buộc. Giúp phân biệt các chi nhánh có tên gần giống nhau.',
    'branches.form.create': 'Tạo chi nhánh',
    'branches.form.createTitle': 'Thêm chi nhánh',
    'branches.form.created': 'Đã tạo chi nhánh {name}.',
    'branches.form.editTitle': 'Sửa chi nhánh {name}',
    'branches.form.limit': 'Quán đã có tối đa {limit} chi nhánh.',
    'branches.form.name': 'Tên chi nhánh',
    'branches.form.nameHint': 'Tên nhân viên thấy khi chọn chi nhánh, VD: “Quận 1”, “Nguyễn Huệ”.',
    'branches.form.nameRequired': 'Vui lòng nhập tên chi nhánh.',
    'branches.form.save': 'Lưu thay đổi',
    'branches.form.updated': 'Đã lưu chi nhánh {name}.',
    'branches.noAddress': 'Chưa có địa chỉ',
    'branches.openFloor': 'Sơ đồ bàn',
    'branches.readOnly': 'Thay đổi chi nhánh ảnh hưởng toàn bộ quán nên chỉ người quản lý tất cả chi nhánh mới thực hiện được. Bạn đang ở chế độ chỉ xem.',
    'branches.reopen.confirm': 'Mở lại',
    'branches.reopen.description': 'Nhân viên được phân công sẽ dùng lại chi nhánh này và mã QR tại bàn nhận đơn trở lại.',
    'branches.reopen.done': 'Đã mở lại chi nhánh {name}.',
    'branches.reopen.title': 'Mở lại chi nhánh {name}?',
    'branches.stats.staff': 'Nhân viên',
    'branches.stats.staffHint': 'Nhân viên được phân công riêng cho chi nhánh này (không tính người quản lý tất cả chi nhánh).',
    'branches.stats.tables': 'Bàn',
    'branches.status.active': 'Đang hoạt động',
    'branches.status.inactive': 'Tạm đóng',
    'branches.summary': 'Chi nhánh đang hoạt động: {active}/{total}',
    'branches.title': 'Chi nhánh',
    'bulkResult.failedItems': 'Không lưu được nhóm mục: {names}. Kiểm tra danh sách hiện tại trước khi thử lại.',
    'bulkResult.partial': 'Đã lưu {completed}/{total} mục. Chưa thực hiện các thay đổi còn lại.',
    'cashVouchers.amount': 'Số tiền (VND)',
    'cashVouchers.approve': 'Duyệt',
    'cashVouchers.approved': 'Đã duyệt',
    'cashVouchers.category': 'Danh mục',
    'cashVouchers.closeBlocked': 'Ca còn phiếu thu/chi chờ duyệt. Nhờ người khác có quyền duyệt hoặc từ chối, sau đó đóng ca lại.',
    'cashVouchers.confirm': 'Kiểm tra số tiền và lý do trước khi xác nhận. Quyết định không thể hoàn tác.',
    'cashVouchers.create': 'Gửi duyệt',
    'cashVouchers.hint': 'Ghi nhận tiền vào/ra két, không phải bán hàng. Người khác có quyền phải duyệt hoặc từ chối trước khi đóng ca.',
    'cashVouchers.in': 'Thu vào két',
    'cashVouchers.openShift': 'Mở ca của bạn trên POS trước khi lập phiếu.',
    'cashVouchers.out': 'Chi khỏi két',
    'cashVouchers.pending': 'Chờ duyệt',
    'cashVouchers.reason': 'Lý do',
    'cashVouchers.reject': 'Từ chối',
    'cashVouchers.rejected': 'Đã từ chối',
    'cashVouchers.saved': 'Đã gửi phiếu. Chỉ tính vào tiền két sau khi được duyệt.',
    'cashVouchers.title': 'Phiếu thu/chi',
    'cashVouchers.unknown': 'Chưa rõ kết quả. Thử lại đúng yêu cầu, không đổi nội dung, hoặc tải lại danh sách trước khi lập phiếu mới.',
    'cashbook.add': 'Thêm',
    'cashbook.all': 'Tất cả',
    'cashbook.amount': 'Số tiền (VND)',
    'cashbook.approve': 'Duyệt',
    'cashbook.byCategory': 'Theo danh mục',
    'cashbook.categories': 'Danh mục',
    'cashbook.categoriesHint': 'Danh mục dùng chung cho mọi chi nhánh. Tạm ẩn thay vì xoá để giữ lịch sử.',
    'cashbook.category': 'Danh mục',
    'cashbook.categoryName': 'Tên danh mục',
    'cashbook.chooseCategory': 'Chọn danh mục',
    'cashbook.confirm': 'Kiểm tra số tiền và nội dung trước khi xác nhận. Quyết định không thể hoàn tác.',
    'cashbook.entries': 'Phiếu thu/chi',
    'cashbook.errors.cashbook_category_invalid': 'Danh mục không hợp lệ hoặc không đúng loại thu/chi.',
    'cashbook.errors.cashbook_category_taken': 'Tên danh mục đã tồn tại cho loại này.',
    'cashbook.errors.occurred_on_out_of_range': 'Ngày phát sinh phải trong vòng 1 năm và không ở tương lai.',
    'cashbook.errors.stale_version': 'Danh mục vừa được người khác sửa. Tải lại rồi thử lại.',
    'cashbook.from': 'Từ ngày',
    'cashbook.hidden': 'Đang ẩn',
    'cashbook.hide': 'Tạm ẩn',
    'cashbook.hint': 'Ghi các khoản thu/chi ngoài bán hàng (tiền nhà, điện nước, nhập hàng…). Phiếu chỉ được tính sau khi một người khác duyệt.',
    'cashbook.in': 'Thu',
    'cashbook.kind': 'Loại',
    'cashbook.method': 'Hình thức',
    'cashbook.methods.bank_transfer': 'Chuyển khoản',
    'cashbook.methods.card': 'Thẻ',
    'cashbook.methods.cash': 'Tiền mặt',
    'cashbook.methods.momo': 'MoMo',
    'cashbook.methods.other': 'Khác',
    'cashbook.net': 'Chênh lệch',
    'cashbook.netHint': 'Thu bán hàng + các khoản thu đã duyệt − các khoản chi đã duyệt. Ngày theo múi giờ chi nhánh.',
    'cashbook.newCategory': 'Thêm danh mục',
    'cashbook.newEntry': 'Lập phiếu',
    'cashbook.noApproved': 'Chưa có phiếu nào được duyệt trong khoảng này.',
    'cashbook.noCategories': 'Chưa có danh mục. Người quản lý cần tạo danh mục thu/chi trước.',
    'cashbook.occurredOn': 'Ngày phát sinh',
    'cashbook.otherIn': 'Thu khác',
    'cashbook.otherOut': 'Chi',
    'cashbook.out': 'Chi',
    'cashbook.ownOnly': 'Bạn chỉ thấy các phiếu do mình lập.',
    'cashbook.pendingCount': '{count} phiếu chờ duyệt (chưa tính)',
    'cashbook.range': 'Khoảng ngày',
    'cashbook.reason': 'Nội dung',
    'cashbook.reject': 'Từ chối',
    'cashbook.sales': 'Thu bán hàng',
    'cashbook.saved': 'Đã gửi phiếu. Chỉ tính vào sổ sau khi người khác duyệt.',
    'cashbook.shiftIn': 'Thu trong ca',
    'cashbook.shiftOut': 'Chi trong ca',
    'cashbook.show': 'Dùng lại',
    'cashbook.status.approved': 'Đã duyệt',
    'cashbook.status.pending': 'Chờ duyệt',
    'cashbook.status.rejected': 'Đã từ chối',
    'cashbook.statusFilter': 'Trạng thái',
    'cashbook.submit': 'Gửi duyệt',
    'cashbook.summary': 'Tổng hợp đã duyệt',
    'cashbook.title': 'Sổ thu chi',
    'cashbook.to': 'Đến ngày',
    'cashbook.unknown': 'Chưa rõ kết quả. Tải lại danh sách để kiểm tra trước khi lập phiếu mới.',
    'commandPalette.empty': 'Không tìm thấy màn hình phù hợp.',
    'commandPalette.hint': 'Tìm kiếm, dùng ↑/↓ để chọn, Enter để mở hoặc Esc để đóng.',
    'commandPalette.open': 'Điều hướng nhanh',
    'commandPalette.results': 'Màn hình được phép truy cập',
    'commandPalette.search': 'Tìm màn hình',
    'commandPalette.title': 'Mở màn hình',
    'common.a11y.closeMenu': 'Đóng menu',
    'common.a11y.mainNavigation': 'Điều hướng chính',
    'common.a11y.openMenu': 'Mở menu',
    'common.a11y.skipToContent': 'Bỏ qua tới nội dung chính',
    'common.actions.add': 'Thêm',
    'common.actions.apply': 'Áp dụng',
    'common.actions.back': 'Quay lại',
    'common.actions.cancel': 'Huỷ',
    'common.actions.close': 'Đóng',
    'common.actions.confirm': 'Xác nhận',
    'common.actions.continue': 'Tiếp tục',
    'common.actions.delete': 'Xoá',
    'common.actions.edit': 'Sửa',
    'common.actions.reset': 'Khôi phục mặc định',
    'common.actions.retry': 'Thử lại',
    'common.actions.save': 'Lưu',
    'common.actions.search': 'Tìm kiếm',
    'common.actions.signOut': 'Đăng xuất',
    'common.appName': 'FnB Cloud',
    'common.comingSoon.description': 'Tính năng đã bật nhưng màn hình này đang được xây dựng.',
    'common.comingSoon.title': 'Sắp ra mắt',
    'common.guidance.loadFailure': 'Kiểm tra kết nối rồi tải lại màn hình. Trước khi lặp thao tác đã gửi, hãy kiểm tra kết quả.',
    'common.guidance.noAccess': 'Nhờ quản lý kiểm tra vai trò và quyền chi nhánh, hoặc đổi đúng chế độ thiết bị trong Cài đặt.',
    'common.guidance.noTables': 'Chi nhánh chưa có bàn hoạt động. Nhờ quản lý thêm hoặc bật lại bàn trên sơ đồ bàn admin, sau đó tải lại.',
    'common.guidance.notFound': 'Trang có thể đã đổi hoặc bạn chưa có quyền truy cập. Chọn màn hình được phép trong menu.',
    'common.guidance.reload': 'Tải lại màn hình',
    'common.guidance.return': 'Mở màn hình được phép',
    'common.labels.allBranches': 'Tất cả chi nhánh',
    'common.labels.branch': 'Chi nhánh',
    'common.labels.name': 'Tên',
    'common.labels.note': 'Ghi chú',
    'common.labels.plan': 'Gói dịch vụ',
    'common.labels.price': 'Đơn giá',
    'common.labels.quantity': 'SL',
    'common.labels.status': 'Trạng thái',
    'common.labels.total': 'Tổng cộng',
    'common.language.en': 'English',
    'common.language.label': 'Ngôn ngữ',
    'common.language.vi': 'Tiếng Việt',
    'common.states.empty': 'Chưa có dữ liệu',
    'common.states.error': 'Đã có lỗi xảy ra',
    'common.states.loading': 'Đang tải…',
    'common.states.offline': 'Mất kết nối',
    'common.states.online': 'Đã kết nối',
    'common.states.saved': 'Đã lưu',
    'common.states.saving': 'Đang lưu…',
    'common.states.syncing': 'Đang đồng bộ…',
    'common.tagline': 'Quản lý nhà hàng & quán cà phê',
    'common.theme.dark': 'Tối',
    'common.theme.label': 'Giao diện',
    'common.theme.light': 'Sáng',
    'common.theme.system': 'Theo hệ thống',
    'common.voice.alternatives': 'Hay là:',
    'common.voice.check': 'Cần kiểm tra',
    'common.voice.error': 'Chưa tìm được món lúc này. Vui lòng thử lại hoặc chọn trên thực đơn.',
    'common.voice.example': 'VD: “{example}”',
    'common.voice.heard': 'Nghe được: “{text}”',
    'common.voice.hint': 'Nói tên món như trên thực đơn, kèm số lượng và ghi chú.',
    'common.voice.language': 'Ngôn ngữ nói',
    'common.voice.listening': 'Đang nghe…',
    'common.voice.match': 'Tìm món',
    'common.voice.matching': 'Đang tìm món…',
    'common.voice.noMatch': 'Chưa nhận ra món nào. Hãy nói rõ tên món như trên thực đơn.',
    'common.voice.noSpeech': 'Chưa nghe rõ. Hãy nói gần micro hơn rồi thử lại.',
    'common.voice.noisyTip': 'Chỗ ồn? Để micro gần miệng và nói rõ từng món.',
    'common.voice.placeholder': 'Hoặc gõ món vào đây',
    'common.voice.removeLine': 'Bỏ {name}',
    'common.voice.speakAgain': 'Nói lại',
    'common.voice.start': 'Nhấn để nói',
    'common.voice.stop': 'Dừng nghe',
    'common.voice.title': 'Gọi món bằng giọng nói',
    'common.voice.transcript': 'Câu đã nghe — có thể sửa',
    'common.voice.truncated': 'Đơn quá dài — chỉ giữ các món đầu tiên.',
    'common.voice.unavailable': 'Hết món: {items}',
    'common.voice.unclear': 'Nghe chưa rõ (có thể do ồn) — hãy kiểm tra lại từng món.',
    'common.voice.unmatched': 'Chưa nhận ra: {items}',
    'dashboard.customizeTexts': 'Tuỳ chỉnh văn bản',
    'dashboard.featuresCard': 'Tính năng đang dùng',
    'dashboard.greeting': 'Xin chào, {name}',
    'dashboard.kpi.avgTicket': 'Giá trị TB/đơn',
    'dashboard.kpi.openTables': 'Bàn đang phục vụ',
    'dashboard.kpi.orders': 'Số đơn',
    'dashboard.kpi.revenue': 'Doanh thu',
    'dashboard.loadFailed': 'Không tải được số liệu hôm nay. Vui lòng thử lại sau.',
    'dashboard.manageFeatures': 'Quản lý tính năng',
    'dashboard.quickActions': 'Thao tác nhanh',
    'dashboard.refresh': 'Làm mới',
    'dashboard.title': 'Tổng quan',
    'dashboard.today': 'Hôm nay',
    'dashboard.updatedAt': 'Ngày {day} · cập nhật lúc {time} ({timezone})',
    'device.enroll.action': 'Kích hoạt thiết bị',
    'device.enroll.back': 'Quay lại đăng nhập',
    'device.enroll.code': 'Mã kích hoạt 10 chữ số',
    'device.enroll.description': 'Nhập mã quán và mã kích hoạt 10 chữ số do quản lý cung cấp.',
    'device.enroll.invalid': 'Mã không hợp lệ, đã hết hạn hoặc đã được sử dụng.',
    'device.enroll.required': 'Hãy kích hoạt thiết bị trước khi đăng nhập.',
    'device.enroll.submit': 'Kích hoạt',
    'device.enroll.success': 'Thiết bị đã được kích hoạt. Hãy đăng nhập bằng tài khoản nhân viên.',
    'device.enroll.tenantCode': 'Mã quán',
    'device.enroll.title': 'Kích hoạt thiết bị',
    'device.enroll.unavailable': 'Không thể kích hoạt thiết bị. Kiểm tra kết nối rồi thử lại.',
    'deviceSettings.about': 'Thông tin ứng dụng',
    'deviceSettings.appearance': 'Giao diện',
    'deviceSettings.language': 'Ngôn ngữ',
    'deviceSettings.title': 'Cài đặt thiết bị',
    'deviceSettings.version': 'Phiên bản {version}',
    'devices.add': 'Thêm thiết bị',
    'devices.branch': 'Chi nhánh',
    'devices.code.dismiss': 'Ẩn mã',
    'devices.code.expires': 'Hết hạn lúc {time}',
    'devices.code.hint': 'Nhập mã này trên thiết bị cùng mã quán. Không thể xem lại mã sau khi đóng.',
    'devices.code.title': 'Mã kích hoạt — chỉ hiển thị một lần',
    'devices.create.description': 'Chọn chi nhánh và vai trò. Mã kích hoạt chỉ hiển thị một lần và hết hạn sau 10 phút.',
    'devices.create.submit': 'Tạo mã kích hoạt',
    'devices.create.title': 'Đăng ký thiết bị',
    'devices.createdAt': 'Tạo lúc {time}',
    'devices.description': 'Kích hoạt điện thoại và máy tính bảng của nhân viên bằng mã dùng một lần. Thu hồi thiết bị sẽ kết thúc phiên ngay lập tức.',
    'devices.empty': 'Chưa có thiết bị nào.',
    'devices.enrolledAt': 'Kích hoạt lúc {time}',
    'devices.kind.kds': 'Màn hình bếp',
    'devices.kind.label': 'Vai trò thiết bị',
    'devices.kind.owner': 'Chủ quán',
    'devices.kind.pos': 'Thu ngân',
    'devices.kind.waiter': 'Phục vụ',
    'devices.name': 'Tên thiết bị',
    'devices.revoke': 'Thu hồi thiết bị',
    'devices.revokeDescription': '{name} sẽ bị đăng xuất ngay lập tức và cần kích hoạt lại.',
    'devices.revokeTitle': 'Thu hồi thiết bị?',
    'devices.revoked': 'Đã thu hồi thiết bị và kết thúc các phiên.',
    'devices.status.active': 'Đang hoạt động',
    'devices.status.pending': 'Đang chờ kích hoạt',
    'devices.status.revoked': 'Đã thu hồi',
    'devices.title': 'Thiết bị',
    'errors.amount_exceeds_due': 'Số tiền vượt quá số còn phải trả.',
    'errors.approval_invalid': 'Tên đăng nhập hoặc mật khẩu của người duyệt không đúng.',
    'errors.approval_not_allowed': 'Người duyệt không có quyền này ở chi nhánh hiện tại.',
    'errors.approval_self': 'Người duyệt phải là một người khác, không phải người đang yêu cầu.',
    'errors.area_name_taken': 'Chi nhánh đã có khu vực cùng tên.',
    'errors.area_not_empty': 'Khu vực vẫn còn bàn đang sử dụng. Hãy chuyển sang khu vực khác hoặc ẩn các bàn đó trước.',
    'errors.bill_changed': 'Hoá đơn của bàn vừa thay đổi (thêm món, thanh toán hoặc chuyển bàn). Hãy xem lại rồi thử lại.',
    'errors.branch_busy': 'Chi nhánh còn đơn chưa thanh toán, bàn đang có khách hoặc ca làm việc chưa đóng. Hãy hoàn tất trước khi tạm đóng.',
    'errors.branch_forbidden': 'Bạn không có quyền với chi nhánh này.',
    'errors.branch_name_taken': 'Đã có chi nhánh cùng tên, hãy đặt tên khác để tránh nhầm lẫn.',
    'errors.category_name_taken': 'Thực đơn đã có danh mục cùng tên.',
    'errors.category_not_empty': 'Danh mục vẫn còn món (kể cả món đã ẩn). Hãy chuyển các món sang danh mục khác trước khi xoá.',
    'errors.conflict': 'Dữ liệu vừa được người khác thay đổi. Tải lại và thử lại.',
    'errors.device_approval_required': 'Hãy duyệt trên một thiết bị đã ghép (POS hoặc app chủ quán), khác thiết bị đã gửi yêu cầu.',
    'errors.device_surface_forbidden': 'Thiết bị này được đăng ký cho vai trò khác.',
    'errors.discount_too_large': 'Giảm giá vượt quá số tiền của hoá đơn. Hãy chỉnh lại hoặc bỏ giảm giá trước.',
    'errors.forbidden': 'Bạn không có quyền thực hiện thao tác này.',
    'errors.idempotency_conflict': 'Yêu cầu này đã được xử lý.',
    'errors.internal_error': 'Hệ thống gặp sự cố. Vui lòng thử lại.',
    'errors.invalid_credentials': 'Mã cửa hàng, tên đăng nhập hoặc mật khẩu không đúng.',
    'errors.invalid_enrollment': 'Mã không hợp lệ, đã hết hạn hoặc đã được sử dụng.',
    'errors.kitchen_move_not_allowed': 'Món vừa được cập nhật ở máy khác hoặc không thể chuyển sang trạng thái này. Hãy tải lại danh sách.',
    'errors.last_branch': 'Quán phải luôn còn ít nhất một chi nhánh đang hoạt động.',
    'errors.last_owner': 'Quán phải luôn còn ít nhất một chủ quán đang hoạt động.',
    'errors.limit_reached': 'Đã đạt số lượng tối đa cho phép.',
    'errors.module_cannot_disable': 'Tính năng này luôn bật.',
    'errors.module_disabled': 'Tính năng này đang tắt.',
    'errors.module_has_dependents': 'Có tính năng khác đang phụ thuộc vào tính năng này.',
    'errors.module_missing_dependencies': 'Hãy bật các tính năng bắt buộc trước.',
    'errors.momo_amount_out_of_range': 'MoMo chỉ nhận từ 1.000 ₫ đến 50.000.000 ₫ mỗi giao dịch.',
    'errors.momo_change_pending': 'Đang có một thay đổi MoMo chờ kích hoạt. Đợi xong hoặc tắt nó trước.',
    'errors.momo_not_configured': 'Chưa thiết lập MoMo. Chủ quán cài đặt ở mục Ví MoMo.',
    'errors.not_found': 'Không tìm thấy dữ liệu.',
    'errors.option_group_name_taken': 'Đã có nhóm tuỳ chọn cùng tên.',
    'errors.option_name_taken': 'Nhóm đã có tuỳ chọn cùng tên.',
    'errors.payload_too_large': 'Dữ liệu gửi lên quá lớn.',
    'errors.payment_provider_unavailable': 'Cổng thanh toán đang không phản hồi. Thử lại sau ít phút hoặc chọn cách thu khác.',
    'errors.payout_account_exists': 'Tài khoản này đã có trong danh sách.',
    'errors.payout_request_expired': 'Yêu cầu đã quá hạn duyệt. Hãy tạo lại yêu cầu mới.',
    'errors.plan_upgrade_required': 'Nâng cấp gói dịch vụ để dùng tính năng này.',
    'errors.print_job_claimed': 'Một máy in hub khác đã in phiếu này.',
    'errors.product_name_taken': 'Thực đơn đã có món cùng tên.',
    'errors.qr_round_pending': 'Bàn còn đơn QR chờ xác nhận. Hãy xác nhận hoặc từ chối đơn đó trước.',
    'errors.rate_limited': 'Thao tác quá nhanh. Vui lòng thử lại sau.',
    'errors.realtime_unavailable': 'Hiện không có thiết bị nhân viên kết nối. Vui lòng nhờ người gần đó hỗ trợ.',
    'errors.reauth_required': 'Vui lòng nhập đúng mật khẩu của bạn để xác nhận thao tác quan trọng này.',
    'errors.refund_required': 'Phần này đã được thu tiền nên không huỷ được. Hãy hoàn tiền thay vì huỷ món.',
    'errors.review_settled': 'Giao dịch này đã được xử lý.',
    'errors.role_holders_out_of_reach': 'Vai trò này đang được gán cho người ngoài phạm vi quản lý của bạn (chi nhánh khác hoặc nhiều quyền hơn).',
    'errors.role_in_use': 'Vai trò đang được gán cho nhân viên, hãy gỡ trước khi xoá.',
    'errors.role_name_taken': 'Đã có vai trò cùng tên, hãy đặt tên khác để tránh nhầm lẫn.',
    'errors.role_not_assignable': 'Vai trò này có quyền vượt quá quyền của bạn.',
    'errors.role_read_only': 'Vai trò mẫu của hệ thống không sửa được — hãy sao chép để tuỳ chỉnh.',
    'errors.round_locked': 'Không tách được đợt gọi món đã thu tiền hoặc đang giảm giá. Hãy bỏ giảm giá trước.',
    'errors.shift_required': 'Hãy mở ca trước khi thu tiền.',
    'errors.stale_version': 'Đơn hàng đã thay đổi. Vui lòng kiểm tra lại.',
    'errors.table_busy': 'Bàn đang có khách hoặc còn đơn chưa thanh toán nên chưa thể ẩn.',
    'errors.table_name_taken': 'Chi nhánh đã có bàn cùng tên.',
    'errors.table_unavailable': 'Bàn đích không phù hợp: chuyển bàn cần bàn trống, gộp bàn cần bàn đang có khách.',
    'errors.text_invalid': 'Văn bản không hợp lệ: giữ nguyên biến và không dùng các ký tự đặc biệt như ngoặc nhọn.',
    'errors.text_key_locked': 'Văn bản này đã bị khoá để đảm bảo an toàn.',
    'errors.text_key_unknown': 'Khoá văn bản không tồn tại.',
    'errors.text_payment_details': 'Trang của khách không được chứa số tài khoản, số điện thoại hay hướng dẫn chuyển khoản.',
    'errors.token_expired': 'Phiên đăng nhập đã hết hạn.',
    'errors.token_revoked': 'Bạn đã bị đăng xuất khỏi thiết bị này.',
    'errors.unauthenticated': 'Vui lòng đăng nhập.',
    'errors.username_taken': 'Tên đăng nhập này đã có người dùng.',
    'errors.validation_failed': 'Một số trường chưa hợp lệ.',
    'floor.addArea': 'Thêm khu vực',
    'floor.addForm.area': 'Khu vực',
    'floor.addForm.created.one': 'Đã thêm {count} bàn.',
    'floor.addForm.created.other': 'Đã thêm {count} bàn.',
    'floor.addForm.defaultPrefix': 'B',
    'floor.addForm.description': 'Bàn mới được thêm vào chi nhánh {branch}.',
    'floor.addForm.from': 'Từ số',
    'floor.addForm.limit': 'Chi nhánh đã có tối đa {limit} bàn (tính cả bàn đã ẩn).',
    'floor.addForm.mode': 'Cách thêm',
    'floor.addForm.name': 'Tên bàn',
    'floor.addForm.nameHint': 'Ngắn gọn, dễ gọi, VD: B5, VIP 2.',
    'floor.addForm.nameRequired': 'Vui lòng nhập tên bàn.',
    'floor.addForm.prefix': 'Tiền tố',
    'floor.addForm.prefixHint': 'Đặt trước số bàn, có thể để trống.',
    'floor.addForm.preview.one': 'Sẽ tạo {count} bàn: {names}',
    'floor.addForm.preview.other': 'Sẽ tạo {count} bàn: {names}',
    'floor.addForm.rangeInvalid': 'Nhập số nguyên, “Từ số” không được lớn hơn “Đến số”.',
    'floor.addForm.remaining.one': 'Chi nhánh còn thêm được {count} bàn (tối đa {limit}).',
    'floor.addForm.remaining.other': 'Chi nhánh còn thêm được {count} bàn (tối đa {limit}).',
    'floor.addForm.seats': 'Số chỗ ngồi',
    'floor.addForm.seatsHint': 'Từ 1 đến 100.',
    'floor.addForm.seatsInvalid': 'Số chỗ ngồi phải từ 1 đến 100.',
    'floor.addForm.series': 'Nhiều bàn',
    'floor.addForm.single': 'Một bàn',
    'floor.addForm.submit.one': 'Thêm {count} bàn',
    'floor.addForm.submit.other': 'Thêm {count} bàn',
    'floor.addForm.taken': 'Tên đã được dùng: {names}',
    'floor.addForm.title': 'Thêm bàn',
    'floor.addForm.to': 'Đến số',
    'floor.addForm.tooMany': 'Dãy quá dài: lần này chỉ thêm được tối đa {max} bàn.',
    'floor.addTables': 'Thêm bàn',
    'floor.area.add': 'Thêm bàn',
    'floor.area.addTo': 'Thêm bàn vào {name}',
    'floor.area.all': 'Tất cả bàn',
    'floor.area.count.one': '{count} bàn',
    'floor.area.count.other': '{count} bàn',
    'floor.area.delete': 'Xoá khu vực {name}',
    'floor.area.empty': 'Chưa có bàn nào trong khu vực này.',
    'floor.area.moveDown': 'Đưa {name} xuống dưới',
    'floor.area.moveUp': 'Đưa {name} lên trên',
    'floor.area.none': 'Chưa xếp khu vực',
    'floor.area.rename': 'Đổi tên khu vực {name}',
    'floor.areaForm.create': 'Tạo khu vực',
    'floor.areaForm.createTitle': 'Thêm khu vực',
    'floor.areaForm.created': 'Đã tạo khu vực {name}.',
    'floor.areaForm.limit': 'Mỗi chi nhánh có tối đa {limit} khu vực.',
    'floor.areaForm.name': 'Tên khu vực',
    'floor.areaForm.nameHint': 'VD: Tầng 1, Sân vườn, Phòng VIP.',
    'floor.areaForm.nameRequired': 'Vui lòng nhập tên khu vực.',
    'floor.areaForm.renameTitle': 'Đổi tên khu vực {name}',
    'floor.areaForm.renamed': 'Đã đổi tên khu vực thành {name}.',
    'floor.arrange.hint': 'Dùng các nút mũi tên để đổi thứ tự khu vực và bàn, sau đó bấm “Lưu thứ tự”.',
    'floor.arrange.save': 'Lưu thứ tự',
    'floor.arrange.saved': 'Đã lưu thứ tự mới.',
    'floor.arrange.start': 'Sắp xếp',
    'floor.deleteArea.blocked.one': 'Khu vực còn {count} bàn đang sử dụng. Hãy chuyển bàn sang khu vực khác hoặc ẩn bàn trước khi xoá.',
    'floor.deleteArea.blocked.other': 'Khu vực còn {count} bàn đang sử dụng. Hãy chuyển bàn sang khu vực khác hoặc ẩn bàn trước khi xoá.',
    'floor.deleteArea.confirm': 'Xoá khu vực',
    'floor.deleteArea.description': 'Bàn đã ẩn trong khu vực sẽ chuyển sang “Chưa xếp khu vực”. Không thể hoàn tác thao tác này.',
    'floor.deleteArea.done': 'Đã xoá khu vực {name}.',
    'floor.deleteArea.title': 'Xoá khu vực {name}?',
    'floor.description': 'Chia khu vực, thêm bàn và sắp xếp giống mặt bằng thực tế. Nhân viên thấy đúng thứ tự này trên ứng dụng.',
    'floor.empty.description': 'Tạo khu vực (VD: Tầng 1, Sân vườn) rồi thêm bàn. Có thể thêm cả dãy B1–B10 trong một lần.',
    'floor.empty.title': 'Chưa có bàn nào',
    'floor.noBranch.action': 'Quản lý chi nhánh',
    'floor.noBranch.description': 'Sơ đồ bàn được quản lý theo từng chi nhánh, nhưng chưa có chi nhánh nào trong phạm vi của bạn đang hoạt động.',
    'floor.noBranch.title': 'Chưa có chi nhánh đang hoạt động',
    'floor.printAll': 'In mã QR',
    'floor.rotate.confirm': 'Tạo mã mới',
    'floor.rotate.description': 'Mã cũ đã in (nếu có) sẽ ngừng hoạt động ngay. Hãy in mã mới và thay lên bàn.',
    'floor.rotate.done.one': 'Đã tạo mã QR mới cho {count} bàn. Hãy in và thay lên bàn.',
    'floor.rotate.done.other': 'Đã tạo mã QR mới cho {count} bàn. Hãy in và thay lên bàn.',
    'floor.rotate.list': 'Các bàn sẽ được tạo mã mới',
    'floor.rotate.print': 'In ngay',
    'floor.rotate.titleMany': 'Tạo mã QR mới cho {count} bàn?',
    'floor.rotate.titleOne': 'Tạo mã QR mới cho bàn {name}?',
    'floor.showHidden.one': 'Hiện {count} bàn đã ẩn',
    'floor.showHidden.other': 'Hiện {count} bàn đã ẩn',
    'floor.stats.areas.one': '{count} khu vực',
    'floor.stats.areas.other': '{count} khu vực',
    'floor.stats.seats.one': '{count} chỗ ngồi',
    'floor.stats.seats.other': '{count} chỗ ngồi',
    'floor.stats.tables.one': '{count} bàn',
    'floor.stats.tables.other': '{count} bàn',
    'floor.table.edit': 'Sửa bàn {name}',
    'floor.table.hidden': 'Đã ẩn',
    'floor.table.moveEarlier': 'Đưa {name} lên trước',
    'floor.table.moveLater': 'Đưa {name} ra sau',
    'floor.table.noQr': 'Chưa có mã QR để in',
    'floor.tableForm.active': 'Đang sử dụng',
    'floor.tableForm.activeHint': 'Tắt để ẩn bàn khỏi ứng dụng nhân viên và ngừng nhận đơn qua mã QR. Lịch sử đơn vẫn được giữ.',
    'floor.tableForm.busyHint': 'Bàn đang có khách hoặc còn đơn chưa thanh toán nên chưa thể ẩn.',
    'floor.tableForm.qr.inactive': 'Bàn đang ẩn nên mã QR không nhận đơn.',
    'floor.tableForm.qr.missing': 'Bàn chưa có mã QR để in. Hãy tạo mã mới rồi in và dán lên bàn.',
    'floor.tableForm.qr.print': 'In mã QR',
    'floor.tableForm.qr.ready': 'Mã QR đã sẵn sàng để in.',
    'floor.tableForm.qr.rotate': 'Tạo mã mới',
    'floor.tableForm.qr.title': 'Mã QR gọi món',
    'floor.tableForm.qr.updated': 'Mã hiện tại được tạo ngày {date}.',
    'floor.tableForm.seats': 'Số chỗ ngồi',
    'floor.tableForm.title': 'Sửa bàn {name}',
    'floor.tableForm.updated': 'Đã lưu bàn {name}.',
    'floor.title': 'Sơ đồ bàn',
    'floor.unprintable.action': 'Tạo mã QR',
    'floor.unprintable.text.one': '{count} bàn chưa có mã QR để in.',
    'floor.unprintable.text.other': '{count} bàn chưa có mã QR để in.',
    'industry.accepted': 'Đã chấp nhận',
    'industry.active': 'Còn hiệu lực',
    'industry.addRow': 'Thêm hạng mục',
    'industry.amountVnd': 'Số tiền (VND)',
    'industry.appointmentId': 'ID lịch hẹn',
    'industry.bankTransactionId': 'ID giao dịch ngân hàng đã xác minh',
    'industry.bookRecall': 'Tạo lịch tái khám',
    'industry.bookSeries': 'Đặt chuỗi lịch hằng tuần',
    'industry.clinicHint': 'Ghi chú y tế nhạy cảm: đồng ý rõ ràng, quyền riêng, mã hoá khi lưu và audit lượt đọc. Không tự chẩn đoán, kê đơn hoặc đính kèm.',
    'industry.complete': 'Đánh dấu hoàn thành',
    'industry.completed': 'Hoàn thành',
    'industry.consent': 'Đồng ý xử lý dữ liệu y tế',
    'industry.consentGranted': 'Đã đồng ý rõ ràng',
    'industry.consentRequired': 'Cần đồng ý xử lý dữ liệu y tế',
    'industry.consentRevoked': 'Chưa đồng ý / đã rút lại',
    'industry.copyLink': 'Sao chép link',
    'industry.customerId': 'ID khách',
    'industry.customerLink': 'Link khách chấp nhận',
    'industry.draft': 'Chưa chấp nhận',
    'industry.dueOn': 'Ngày đến hạn',
    'industry.empty': 'Chưa có dữ liệu',
    'industry.endTime': 'Giờ kết thúc tại chi nhánh',
    'industry.endsOn': 'Ngày kết thúc (tính cả ngày này)',
    'industry.evidence': 'Tham chiếu đồng ý (không nhập chi tiết y tế)',
    'industry.exhausted': 'Hết buổi',
    'industry.expired': 'Hết hạn',
    'industry.firstPage': 'Trang đầu',
    'industry.freeze': 'Bảo lưu gói tập',
    'industry.from': 'Từ ngày',
    'industry.frozen': 'Đang bảo lưu',
    'industry.hiddenForPrivacy': 'Đã ẩn bản nháp sau khi chuyển ứng dụng. Chỉ mở lại ở nơi riêng tư.',
    'industry.installmentHint': 'Tổng đợt thu phải bằng báo giá đã chấp nhận. Chỉ đối soát giao dịch ngân hàng nhận tiền đã xác minh, chưa phân bổ. Mỗi giao dịch gán toàn bộ cho một đợt; bấm xác nhận không tạo tiền.',
    'industry.issueLink': 'Tạo / đổi link',
    'industry.kind': 'Loại gói tập',
    'industry.membershipHint': 'Gói theo buổi hoặc thời hạn. Check-in chỉ trừ buổi với gói theo buổi. Bảo lưu gia hạn bằng số ngày tính cả đầu/cuối: tối đa 91 ngày/lần, tổng 180 ngày.',
    'industry.method': 'Hình thức đồng ý',
    'industry.mobileDateHint': 'Chọn ngày và giờ bằng bộ chọn. Khung giờ làm việc dùng múi giờ chi nhánh.',
    'industry.name': 'Tên',
    'industry.nextPage': 'Trang tiếp',
    'industry.not_started': 'Chưa bắt đầu',
    'industry.note': 'Ghi chú y tế',
    'industry.notesHint': 'Ghi chú chỉ được thêm. Thêm ghi chú mới để đính chính; nội dung y tế không lưu trong audit hoặc phản hồi thử lại.',
    'industry.priceVnd': 'Giá (VND)',
    'industry.projectHint': 'Báo giá đã chấp nhận là dự án. Hoàn thành hạng mục không ghi nhận thanh toán.',
    'industry.quantity': 'Số lượng',
    'industry.quoteHint': 'Báo giá có phiên bản. Link mới vô hiệu link cũ; sửa báo giá vô hiệu mọi link cũ. Khách chấp nhận không đồng nghĩa đã trả tiền.',
    'industry.reason': 'Lý do / mã tham chiếu đối soát',
    'industry.recallHint': 'Lưu ngày tái khám, tạo lịch rồi liên kết ID lịch. Nhắc lịch cần đồng ý nhận tin riêng; tái khám không gửi chi tiết y tế.',
    'industry.received': 'Đã nhận',
    'industry.recurring': 'Khung giờ làm hằng tuần',
    'industry.recurringHint': 'Thay toàn bộ khung giờ trong khoảng ngày giới hạn (tối đa 90 ngày). Dùng giờ chi nhánh; từ chối giờ thiếu/trùng do DST. Phải giữ đủ khung giờ cho lịch đã đặt.',
    'industry.removeRow': 'Bỏ hạng mục cuối',
    'industry.retry': 'Thử lại cùng yêu cầu',
    'industry.revise': 'Tạo phiên bản tiếp',
    'industry.save': 'Lưu',
    'industry.saved': 'Đã lưu và tải lại danh sách hiện tại.',
    'industry.scheduled': 'Đã liên kết lịch',
    'industry.searchCustomer': 'Tìm khách',
    'industry.selectAcceptedQuote': 'Chọn báo giá đã chấp nhận',
    'industry.seriesHint': '1–52 lần theo giờ chi nhánh, trong 90 ngày. Cả chuỗi thành công hoặc hoàn tác. Sau đó chỉnh từng lịch riêng.',
    'industry.sessions': 'Số buổi',
    'industry.showDraft': 'Hiện bản nháp',
    'industry.startTime': 'Giờ bắt đầu tại chi nhánh',
    'industry.startsOn': 'Ngày bắt đầu',
    'industry.time': 'Theo thời hạn (không giới hạn lượt)',
    'industry.title': 'Tiêu đề',
    'industry.to': 'Đến hết ngày',
    'industry.uncertain': 'Chưa xác định kết quả. Đã khoá nội dung; thử lại cùng yêu cầu hoặc tải lại để kiểm tra trước khi sửa.',
    'industry.unlimited': 'Không giới hạn lượt',
    'industry.validDays': 'Link có hiệu lực (ngày)',
    'industry.verbal': 'Lời nói',
    'industry.version': 'Phiên bản',
    'industry.weekday0': 'Chủ nhật',
    'industry.weekday1': 'Thứ hai',
    'industry.weekday2': 'Thứ ba',
    'industry.weekday3': 'Thứ tư',
    'industry.weekday4': 'Thứ năm',
    'industry.weekday5': 'Thứ sáu',
    'industry.weekday6': 'Thứ bảy',
    'industry.weekdays': 'Ngày trong tuần',
    'industry.written': 'Văn bản',
    'industrySettings.apply': 'Xác nhận ngành',
    'industrySettings.disable': 'Module sẽ ẩn',
    'industrySettings.enable': 'Module sẽ bật',
    'industrySettings.hint': 'Chọn gói ngành, xem trước thay đổi rồi xác nhận. Giữ nguyên dữ liệu và văn bản đã tuỳ chỉnh.',
    'industrySettings.none': 'Không thay đổi',
    'industrySettings.notAvailable': 'Gói ngành này chưa sẵn sàng. Chỉ xem trước, chưa thể kích hoạt.',
    'industrySettings.planned': 'Đang phát triển',
    'industrySettings.preserved': 'Giữ nguyên dữ liệu nghiệp vụ, vai trò, cài đặt module và văn bản tuỳ chỉnh.',
    'industrySettings.preview': 'Xem trước thay đổi',
    'industrySettings.saved': 'Đã cập nhật ngành kinh doanh.',
    'industrySettings.select': 'Ngành kinh doanh',
    'industrySettings.staleHint': 'Nếu cài đặt đổi trên máy khác, đóng và tải lại bản xem trước trước khi áp dụng.',
    'industrySettings.terms': 'Thay đổi thuật ngữ',
    'industrySettings.title': 'Ngành kinh doanh',
    'insights.close': 'Đóng chi tiết',
    'insights.connections': 'Liên kết ({count})',
    'insights.description': 'Sơ đồ trực tiếp gói ngành, tính năng, chi nhánh và vai trò. Bấm vào nút để xem chi tiết; màu cho biết loại đối tượng, biểu tượng cho biết trạng thái.',
    'insights.facts.active': 'Đang mở',
    'insights.facts.availability': 'Tình trạng',
    'insights.facts.branches': 'Chi nhánh',
    'insights.facts.canDisable': 'Có thể tắt',
    'insights.facts.current': 'Gói đang dùng',
    'insights.facts.dependsOn': 'Cần có',
    'insights.facts.industry': 'Ngành',
    'insights.facts.layer': 'Lớp',
    'insights.facts.localDay': 'Ngày tại chi nhánh',
    'insights.facts.missingDependency': 'Đang bật nhưng thiếu tính năng bắt buộc',
    'insights.facts.modulesOn': 'Tính năng đang bật',
    'insights.facts.plan': 'Gói cước',
    'insights.facts.presetModules': 'Số tính năng ngành trong gói',
    'insights.facts.system': 'Vai trò hệ thống',
    'insights.facts.tier': 'Gói cước',
    'insights.facts.timezone': 'Múi giờ',
    'insights.filter': 'Hiện loại đối tượng',
    'insights.fit': 'Vừa màn hình',
    'insights.graphLabel': 'Bản đồ kinh doanh tương tác',
    'insights.help': 'Kéo nền để di chuyển, cuộn chuột hoặc +/− để phóng to, 0 để vừa màn hình. Kéo một nút để ghim; bấm đúp để thả. Dùng Tab tới nút rồi Enter để xem chi tiết.',
    'insights.kinds.branch': 'Chi nhánh',
    'insights.kinds.industry': 'Gói ngành',
    'insights.kinds.module': 'Tính năng',
    'insights.kinds.role': 'Vai trò',
    'insights.kinds.tenant': 'Doanh nghiệp',
    'insights.layers.core': 'Tính năng lõi',
    'insights.layers.shared': 'Tính năng dùng chung',
    'insights.layers.vertical': 'Tính năng theo ngành',
    'insights.legend': 'Chú giải',
    'insights.metrics.acceptedQuotes': 'Báo giá đã chấp nhận',
    'insights.metrics.activeDevices': 'Thiết bị hoạt động',
    'insights.metrics.activeMemberships': 'Gói tập còn hiệu lực',
    'insights.metrics.activePackages': 'Gói liệu trình còn buổi',
    'insights.metrics.appointmentsToday': 'Lịch hẹn hôm nay',
    'insights.metrics.checkedInToday': 'Đã check-in hôm nay',
    'insights.metrics.customers': 'Khách hàng',
    'insights.metrics.failedMessages': 'Tin gửi lỗi',
    'insights.metrics.noShowToday': 'Vắng mặt hôm nay',
    'insights.metrics.openQuotes': 'Báo giá chờ phản hồi',
    'insights.metrics.openTables': 'Bàn đang dùng',
    'insights.metrics.outstandingInstallmentsVnd': 'Đợt thu còn lại',
    'insights.metrics.overdueRecalls': 'Tái khám quá hạn',
    'insights.metrics.paidOrdersToday': 'Đơn đã thanh toán hôm nay',
    'insights.metrics.pendingCashbook': 'Phiếu chờ duyệt',
    'insights.metrics.permissions': 'Số quyền',
    'insights.metrics.queuedMessages': 'Tin chờ gửi',
    'insights.metrics.receiptsTodayVnd': 'Đã thu hôm nay',
    'insights.metrics.staff': 'Nhân viên đang hoạt động',
    'insights.metrics.transfersToReview': 'Chuyển khoản chờ đối soát',
    'insights.metrics.users': 'Người dùng hoạt động',
    'insights.noMetrics': 'Không có số liệu cho đối tượng này, hoặc bạn không có quyền xem.',
    'insights.open': 'Mở trang này',
    'insights.pause': 'Dừng chuyển động và tự làm mới',
    'insights.pickNode': 'Chọn một nút để xem chi tiết.',
    'insights.plans.core': 'Core',
    'insights.plans.pro': 'Pro',
    'insights.plans.standard': 'Standard',
    'insights.refresh': 'Làm mới ngay',
    'insights.resume': 'Tiếp tục chuyển động và tự làm mới',
    'insights.search': 'Tìm nút',
    'insights.showInactive': 'Hiện mục đang tắt',
    'insights.status.attention': 'Cần chú ý',
    'insights.status.critical': 'Khẩn cấp',
    'insights.status.locked': 'Ngoài gói cước',
    'insights.status.off': 'Tắt / không dùng',
    'insights.status.ok': 'Đang chạy',
    'insights.summary.branches': 'Chi nhánh bạn quản lý',
    'insights.summary.issues': 'Cần chú ý',
    'insights.summary.modules': 'Tính năng bật / tổng',
    'insights.summary.updated': 'Cập nhật (tự động mỗi phút)',
    'insights.tableView': 'Dạng danh sách (mọi đối tượng)',
    'insights.title': 'Bản đồ kinh doanh',
    'insights.values.available': 'Sẵn sàng',
    'insights.values.core': 'Lõi',
    'insights.values.false': 'Không',
    'insights.values.planned': 'Dự kiến',
    'insights.values.pro': 'Pro',
    'insights.values.shared': 'Dùng chung',
    'insights.values.standard': 'Standard',
    'insights.values.true': 'Có',
    'insights.values.vertical': 'Theo ngành',
    'insights.zoomIn': 'Phóng to',
    'insights.zoomOut': 'Thu nhỏ',
    'kitchen.allReady': 'Báo xong cả phiếu',
    'kitchen.autoRead': 'Tự đọc phiếu mới',
    'kitchen.autoReadHint': 'Chỉ áp dụng cho thiết bị này.',
    'kitchen.command.action': 'Lệnh bằng giọng nói',
    'kitchen.command.ambiguous': 'Có nhiều bàn khớp với “{table}”. Chưa có thay đổi.',
    'kitchen.command.blocked': 'Micro đang bị chặn. Hãy cho phép trong cài đặt thiết bị.',
    'kitchen.command.confirm': 'Đánh dấu đã xong',
    'kitchen.command.confirmHint': 'Thao tác sẽ đánh dấu {count} món sẵn sàng phục vụ. Hãy xem lại danh sách trước khi xác nhận.',
    'kitchen.command.confirmTitle': 'Đánh dấu {table} đã xong?',
    'kitchen.command.done': 'Bàn {table} đã được đánh dấu xong',
    'kitchen.command.failed': 'Nhận giọng nói không thành công. Vui lòng thử lại.',
    'kitchen.command.heard': 'Đã nghe: {text}',
    'kitchen.command.listening': 'Đang nghe… nói “xong bàn 5”',
    'kitchen.command.noItems': 'Bàn này không có món cần cập nhật trạng thái bếp.',
    'kitchen.command.noSpeech': 'Chưa nghe rõ lời nói. Vui lòng thử lại.',
    'kitchen.command.notFound': 'Không tìm thấy bàn đang chờ khớp với “{table}”. Chưa có thay đổi.',
    'kitchen.command.notRecognised': 'Chưa nhận ra câu lệnh. Hãy nói “xong bàn 5”.',
    'kitchen.command.stop': 'Dừng nghe',
    'kitchen.command.unclear': 'Có thể đã nghe chưa rõ. Hãy kiểm tra câu lệnh trước khi xác nhận.',
    'kitchen.command.unsupported': 'Thiết bị chưa hỗ trợ nhận giọng nói cho ngôn ngữ này.',
    'kitchen.empty': 'Chưa có phiếu nào.',
    'kitchen.fromGuest': 'Khách tự gọi',
    'kitchen.items.one': '{count} món',
    'kitchen.items.other': '{count} món',
    'kitchen.justNow': 'Vừa xong',
    'kitchen.markReady': 'Báo xong',
    'kitchen.markServed': 'Đã ra món',
    'kitchen.newTicket': 'Phiếu mới · {table}',
    'kitchen.noVoice': 'Thiết bị chưa có giọng đọc cho ngôn ngữ này.',
    'kitchen.readAloud': 'Đọc to',
    'kitchen.speech.item': '{quantity} {name}',
    'kitchen.speech.note': 'ghi chú: {note}',
    'kitchen.speech.option': '{group} {option}',
    'kitchen.speech.table': 'Bàn {table}',
    'kitchen.speech.takeaway': 'Đơn mang về {code}',
    'kitchen.stale': 'Chưa tải lại được phiếu, đang hiện dữ liệu cũ. Kéo xuống để thử lại.',
    'kitchen.start': 'Bắt đầu làm',
    'kitchen.status.pending': 'Chờ làm',
    'kitchen.status.preparing': 'Đang làm',
    'kitchen.status.ready': 'Đã xong',
    'kitchen.status.served': 'Đã ra món',
    'kitchen.status.voided': 'Đã huỷ',
    'kitchen.stopReading': 'Dừng đọc',
    'kitchen.takeaway': 'Mang về {code}',
    'kitchen.ticketAge': '{minutes} phút trước',
    'kitchen.undo': 'Hoàn tác',
    'kitchen.updateFailed': 'Chưa cập nhật được món. Kiểm tra kết nối rồi thử lại.',
    'menu.addCategory': 'Thêm danh mục',
    'menu.addGroup': 'Thêm nhóm tuỳ chọn',
    'menu.addProduct': 'Thêm món',
    'menu.allHidden': 'Mọi mục ở đây đều đang ẩn. Bật công tắc hiện mục đã ẩn ở phía trên để xem.',
    'menu.arrange.hint': 'Dùng các nút mũi tên để đổi thứ tự, sau đó bấm “Lưu thứ tự”.',
    'menu.arrange.save': 'Lưu thứ tự',
    'menu.arrange.saved': 'Đã lưu thứ tự mới.',
    'menu.arrange.start': 'Sắp xếp',
    'menu.branchPrices.description': 'Giá chung: {price}. Để trống ô của chi nhánh nào thì chi nhánh đó bán theo giá chung.',
    'menu.branchPrices.invalid': 'Nhập giá là số đồng chẵn, từ 0 đến {max}.',
    'menu.branchPrices.saved': 'Đã lưu giá chi nhánh của {name}.',
    'menu.branchPrices.storePrice': 'Theo giá chung',
    'menu.branchPrices.title': 'Giá chi nhánh: {name}',
    'menu.branchPrices.useStore': 'Dùng giá chung cho {branch}',
    'menu.category.addTo': 'Thêm món vào {name}',
    'menu.category.count.one': '{count} món',
    'menu.category.count.other': '{count} món',
    'menu.category.delete': 'Xoá danh mục {name}',
    'menu.category.edit': 'Sửa danh mục {name}',
    'menu.category.empty': 'Chưa có món nào trong danh mục này.',
    'menu.category.moveDown': 'Đưa {name} xuống dưới',
    'menu.category.moveUp': 'Đưa {name} lên trên',
    'menu.category.station': 'Nơi chế biến: {station}',
    'menu.categoryForm.active': 'Hiện trên thực đơn',
    'menu.categoryForm.activeHint': 'Tắt để ẩn cả danh mục và các món bên trong khỏi thực đơn bán hàng.',
    'menu.categoryForm.create': 'Tạo danh mục',
    'menu.categoryForm.createTitle': 'Thêm danh mục',
    'menu.categoryForm.created': 'Đã tạo danh mục {name}.',
    'menu.categoryForm.editTitle': 'Sửa danh mục {name}',
    'menu.categoryForm.limit': 'Thực đơn có tối đa {limit} danh mục.',
    'menu.categoryForm.name': 'Tên danh mục',
    'menu.categoryForm.nameHint': 'VD: Cà phê, Trà sữa, Món chính.',
    'menu.categoryForm.nameRequired': 'Vui lòng nhập tên danh mục.',
    'menu.categoryForm.saved': 'Đã lưu danh mục {name}.',
    'menu.categoryForm.station': 'Nơi chế biến',
    'menu.categoryForm.stationHint': 'Phiếu bếp của các món này sẽ in tại đây.',
    'menu.categoryForm.stationHints.bar': 'Đồ uống, tráng miệng',
    'menu.categoryForm.stationHints.kitchen': 'Món ăn, món nóng',
    'menu.categoryForm.stations.bar': 'Quầy bar',
    'menu.categoryForm.stations.kitchen': 'Bếp',
    'menu.deleteCategory.blocked.one': 'Danh mục còn {count} món (kể cả món đã ẩn). Hãy chuyển các món sang danh mục khác trước khi xoá.',
    'menu.deleteCategory.blocked.other': 'Danh mục còn {count} món (kể cả món đã ẩn). Hãy chuyển các món sang danh mục khác trước khi xoá.',
    'menu.deleteCategory.confirm': 'Xoá danh mục',
    'menu.deleteCategory.description': 'Không thể hoàn tác thao tác này.',
    'menu.deleteCategory.done': 'Đã xoá danh mục {name}.',
    'menu.deleteCategory.title': 'Xoá danh mục {name}?',
    'menu.description': 'Danh mục, món, giá và tuỳ chọn dùng chung cho mọi chi nhánh. Nhân viên và khách thấy thực đơn theo đúng thứ tự ở đây.',
    'menu.empty.description': 'Tạo danh mục (VD: Cà phê, Trà, Bánh ngọt) rồi thêm món vào từng danh mục.',
    'menu.empty.readOnly': 'Chưa có món nào. Người quản lý toàn cửa hàng sẽ tạo thực đơn.',
    'menu.empty.title': 'Thực đơn đang trống',
    'menu.groupForm.active': 'Đang dùng',
    'menu.groupForm.activeHint': 'Tắt để ẩn cả nhóm khỏi các món đang gắn nhóm này.',
    'menu.groupForm.addRow': 'Thêm tuỳ chọn',
    'menu.groupForm.create': 'Tạo nhóm',
    'menu.groupForm.createTitle': 'Thêm nhóm tuỳ chọn',
    'menu.groupForm.created': 'Đã tạo nhóm {name}.',
    'menu.groupForm.duplicateNames': 'Các tuỳ chọn trong một nhóm phải khác tên nhau.',
    'menu.groupForm.editTitle': 'Sửa nhóm {name}',
    'menu.groupForm.limit': 'Có tối đa {limit} nhóm tuỳ chọn.',
    'menu.groupForm.max': 'Được chọn tối đa',
    'menu.groupForm.min': 'Phải chọn ít nhất',
    'menu.groupForm.minAboveOptions': 'Nhóm chỉ có {count} tuỳ chọn đang dùng — chưa đủ để bắt khách chọn {min}.',
    'menu.groupForm.minHint': '0 = không bắt buộc.',
    'menu.groupForm.name': 'Tên nhóm',
    'menu.groupForm.nameHint': 'Khách sẽ thấy tên này khi gọi món, VD: Size, Mức đường, Topping.',
    'menu.groupForm.nameRequired': 'Vui lòng nhập tên nhóm.',
    'menu.groupForm.optionName': 'Tên tuỳ chọn {index}',
    'menu.groupForm.optionPlaceholder': 'VD: Size L',
    'menu.groupForm.optionPrice': 'Giá thêm của tuỳ chọn {index}',
    'menu.groupForm.options': 'Các tuỳ chọn',
    'menu.groupForm.optionsHint': 'Giá thêm được cộng vào giá món; để 0 nếu không tính thêm.',
    'menu.groupForm.optionsRequired': 'Nhập ít nhất một tuỳ chọn.',
    'menu.groupForm.rangeInvalid': 'Nhập số từ 0 đến {max}; số “ít nhất” không được lớn hơn “tối đa”.',
    'menu.groupForm.removeRow': 'Bỏ tuỳ chọn {index}',
    'menu.groupForm.rowNameRequired': 'Nhập tên tuỳ chọn.',
    'menu.groupForm.rowPriceInvalid': 'Giá thêm từ 0 đến {max}.',
    'menu.groupForm.rowsLimit': 'Mỗi nhóm có tối đa {limit} tuỳ chọn.',
    'menu.groupForm.saved': 'Đã lưu nhóm {name}.',
    'menu.groupForm.summary': 'Khách sẽ thấy: {rule}',
    'menu.groupForm.tooManyRequired': 'Một số món dùng nhóm này sẽ phải chọn quá nhiều tuỳ chọn. Hãy giảm số bắt buộc.',
    'menu.groups.addOption': 'Thêm tuỳ chọn',
    'menu.groups.addOptionTo': 'Thêm tuỳ chọn vào {name}',
    'menu.groups.edit': 'Sửa nhóm {name}',
    'menu.groups.editOption': 'Sửa tuỳ chọn {name}',
    'menu.groups.empty.description': 'Nhóm tuỳ chọn giúp khách chọn size, mức đường, đá hay topping. Tạo một lần rồi gắn vào nhiều món.',
    'menu.groups.empty.readOnly': 'Chưa có nhóm tuỳ chọn nào.',
    'menu.groups.empty.title': 'Chưa có nhóm tuỳ chọn',
    'menu.groups.extra': '+{price}',
    'menu.groups.free': 'Không tính thêm',
    'menu.groups.moveDown': 'Đưa {name} xuống dưới',
    'menu.groups.moveUp': 'Đưa {name} lên trên',
    'menu.groups.noOptions': 'Nhóm chưa có tuỳ chọn nào đang dùng.',
    'menu.groups.searchPlaceholder': 'Tìm nhóm hoặc tuỳ chọn',
    'menu.groups.unused': 'Chưa gắn vào món nào',
    'menu.groups.usedBy.one': 'Dùng cho {count} món',
    'menu.groups.usedBy.other': 'Dùng cho {count} món',
    'menu.hidden': 'Đã ẩn',
    'menu.noResults': 'Không tìm thấy kết quả nào cho “{query}”.',
    'menu.optionForm.active': 'Đang dùng',
    'menu.optionForm.activeHint': 'Tắt để ẩn tuỳ chọn. Nếu chỉ tạm hết, hãy dùng thẻ “Hết món”.',
    'menu.optionForm.create': 'Thêm tuỳ chọn',
    'menu.optionForm.createTitle': 'Thêm tuỳ chọn vào {group}',
    'menu.optionForm.created': 'Đã thêm tuỳ chọn {name}.',
    'menu.optionForm.editTitle': 'Sửa tuỳ chọn {name}',
    'menu.optionForm.lastActive': 'Chưa thể ẩn: nhóm sẽ còn ít tuỳ chọn hơn số khách bắt buộc phải chọn. Hãy giảm số bắt buộc của nhóm trước.',
    'menu.optionForm.limit': 'Mỗi nhóm có tối đa {limit} tuỳ chọn.',
    'menu.optionForm.name': 'Tên tuỳ chọn',
    'menu.optionForm.nameHint': 'VD: Size L, Ít đường, Trân châu.',
    'menu.optionForm.nameRequired': 'Vui lòng nhập tên tuỳ chọn.',
    'menu.optionForm.price': 'Giá cộng thêm',
    'menu.optionForm.priceHint': 'Để 0 nếu không tính thêm tiền.',
    'menu.optionForm.priceInvalid': 'Nhập giá là số đồng chẵn, từ 0 đến {max}.',
    'menu.optionForm.saved': 'Đã lưu tuỳ chọn {name}.',
    'menu.product.branchPrices': 'Giá chi nhánh',
    'menu.product.branchPricesOf': 'Giá chi nhánh của {name}',
    'menu.product.edit': 'Sửa món {name}',
    'menu.product.hiddenGroup': '{name} (đã ẩn)',
    'menu.product.moveDown': 'Đưa {name} xuống dưới',
    'menu.product.moveUp': 'Đưa {name} lên trên',
    'menu.product.ownPrices.one': 'Giá riêng ở {count} chi nhánh',
    'menu.product.ownPrices.other': 'Giá riêng ở {count} chi nhánh',
    'menu.productForm.active': 'Đang bán',
    'menu.productForm.activeHint': 'Tắt để gỡ món khỏi mọi thực đơn (lịch sử đơn vẫn giữ). Nếu món chỉ tạm hết, hãy dùng thẻ “Hết món”.',
    'menu.productForm.category': 'Danh mục',
    'menu.productForm.create': 'Thêm món',
    'menu.productForm.createTitle': 'Thêm món',
    'menu.productForm.created': 'Đã thêm món {name}.',
    'menu.productForm.editTitle': 'Sửa món {name}',
    'menu.productForm.groups': 'Nhóm tuỳ chọn',
    'menu.productForm.groupsCount': 'Đã chọn {count}/{max}',
    'menu.productForm.groupsHint': 'Khách chọn thêm khi gọi món, VD: Size, Mức đường, Topping. Hiển thị theo thứ tự ở thẻ “Tuỳ chọn món”.',
    'menu.productForm.groupsNone': 'Chưa có nhóm tuỳ chọn nào. Hãy tạo ở thẻ “Tuỳ chọn món”.',
    'menu.productForm.groupsTooMany': 'Mỗi món có tối đa {max} nhóm tuỳ chọn.',
    'menu.productForm.groupsTooManyRequired': 'Các nhóm bắt buộc đã chọn cần quá nhiều lựa chọn cho một món. Hãy bỏ bớt nhóm.',
    'menu.productForm.hiddenCategory': '{name} (đã ẩn)',
    'menu.productForm.limit': 'Thực đơn có tối đa {limit} món.',
    'menu.productForm.name': 'Tên món',
    'menu.productForm.nameHint': 'Đặt đúng như khách và nhân viên hay gọi, VD: Cà phê sữa đá.',
    'menu.productForm.nameRequired': 'Vui lòng nhập tên món.',
    'menu.productForm.price': 'Giá bán',
    'menu.productForm.priceHint': 'Giá chung cho mọi chi nhánh. Có thể đặt giá riêng cho từng chi nhánh sau.',
    'menu.productForm.priceInvalid': 'Nhập giá là số đồng chẵn, từ 0 đến {max}.',
    'menu.productForm.saved': 'Đã lưu món {name}.',
    'menu.readOnly': 'Thực đơn dùng chung cho mọi chi nhánh nên chỉ người quản lý toàn cửa hàng mới sửa được món và danh mục. Bạn vẫn có thể đặt giá riêng cho chi nhánh của mình và báo hết món.',
    'menu.rule.exactly': 'Bắt buộc · chọn {min}',
    'menu.rule.optional': 'Không bắt buộc · tối đa {max}',
    'menu.rule.optionalOne': 'Không bắt buộc · tối đa 1',
    'menu.rule.range': 'Bắt buộc · chọn {min}–{max}',
    'menu.searchPlaceholder': 'Tìm món hoặc danh mục',
    'menu.showHidden.one': 'Hiện {count} mục đã ẩn',
    'menu.showHidden.other': 'Hiện {count} mục đã ẩn',
    'menu.soldOut.available': '{name} còn bán',
    'menu.soldOut.blocked': 'Không gọi được: nhóm tuỳ chọn bắt buộc đã hết',
    'menu.soldOut.count.one': '{count} mục đang hết',
    'menu.soldOut.count.other': '{count} mục đang hết',
    'menu.soldOut.description': 'Tắt món hoặc tuỳ chọn đã hết ở chi nhánh này. Khách và nhân viên sẽ không gọi được cho tới khi bạn bật bán lại.',
    'menu.soldOut.empty': 'Chi nhánh này chưa có món nào đang bán.',
    'menu.soldOut.filterAll': 'Tất cả',
    'menu.soldOut.filterLabel': 'Hiển thị',
    'menu.soldOut.filterSoldOut': 'Đang hết',
    'menu.soldOut.markedBack': 'Đã mở bán lại {name}.',
    'menu.soldOut.markedOut': 'Đã báo hết {name}.',
    'menu.soldOut.noBranch.action': 'Quản lý chi nhánh',
    'menu.soldOut.noBranch.description': 'Món hết được báo theo từng chi nhánh, nhưng chưa có chi nhánh nào trong phạm vi của bạn đang hoạt động.',
    'menu.soldOut.noBranch.title': 'Chưa có chi nhánh đang hoạt động',
    'menu.soldOut.none': 'Mọi món đang bán bình thường.',
    'menu.soldOut.options': 'Tuỳ chọn',
    'menu.soldOut.out': 'Hết',
    'menu.soldOut.products': 'Món',
    'menu.soldOut.refresh': 'Tải lại',
    'menu.soldOut.restoreAll': 'Bán lại tất cả',
    'menu.soldOut.restoreConfirm.description': 'Các món và tuỳ chọn dưới đây sẽ gọi được trở lại ngay tại {branch}.',
    'menu.soldOut.restoreConfirm.title.one': 'Mở bán lại {count} mục đang hết?',
    'menu.soldOut.restoreConfirm.title.other': 'Mở bán lại {count} mục đang hết?',
    'menu.soldOut.restored.one': 'Đã mở bán lại {count} mục.',
    'menu.soldOut.restored.other': 'Đã mở bán lại {count} mục.',
    'menu.soldOut.saveFailed': 'Chưa lưu được thay đổi. Kiểm tra kết nối rồi thử lại.',
    'menu.soldOut.searchPlaceholder': 'Tìm món hoặc tuỳ chọn',
    'menu.soldOut.stale': 'Chưa tải lại được thực đơn, đang hiện dữ liệu cũ. Kéo xuống để thử lại.',
    'menu.stats.categories.one': '{count} danh mục',
    'menu.stats.categories.other': '{count} danh mục',
    'menu.stats.groups.one': '{count} nhóm tuỳ chọn',
    'menu.stats.groups.other': '{count} nhóm tuỳ chọn',
    'menu.stats.products.one': '{count} món đang bán',
    'menu.stats.products.other': '{count} món đang bán',
    'menu.tabs.label': 'Các phần của thực đơn',
    'menu.tabs.options': 'Tuỳ chọn món',
    'menu.tabs.products': 'Món & danh mục',
    'menu.tabs.soldOut': 'Hết món',
    'menu.title': 'Thực đơn',
    'messages.all': 'Tất cả',
    'messages.attempts': 'Lần thử',
    'messages.cancel': 'Huỷ tin',
    'messages.cancelled': 'Đã huỷ tin',
    'messages.confirmCancel': 'Huỷ tin này? Khách sẽ không nhận được.',
    'messages.customer': 'Khách',
    'messages.hint': 'Tin tự tạo khi đặt, dời hoặc huỷ lịch hẹn. Chỉ gửi cho khách đã đồng ý nhận tin.',
    'messages.reasons.appointment_changed': 'Lịch hẹn đã đổi',
    'messages.reasons.expired': 'Quá hạn gửi',
    'messages.reasons.no_consent': 'Khách đã rút đồng ý',
    'messages.reasons.provider_error': 'Kênh gửi lỗi',
    'messages.sendAfter': 'Gửi lúc',
    'messages.sentAt': 'Đã gửi lúc',
    'messages.settings.hint': 'Giờ yên lặng: không gửi tin trong khoảng này (giờ chi nhánh). Nhắc lịch sẽ gửi sớm hơn để tránh giờ yên lặng.',
    'messages.settings.hourlyLimit': 'Tối đa tin mỗi giờ',
    'messages.settings.leadHours': 'Nhắc trước (giờ)',
    'messages.settings.noQuiet': 'Đặt hai giờ bằng nhau để tắt giờ yên lặng.',
    'messages.settings.quietEnd': 'Kết thúc yên lặng (giờ)',
    'messages.settings.quietStart': 'Bắt đầu yên lặng (giờ)',
    'messages.settings.save': 'Lưu cài đặt',
    'messages.settings.saved': 'Đã lưu cài đặt',
    'messages.settings.title': 'Cài đặt nhắc hẹn',
    'messages.statusFilter': 'Trạng thái',
    'messages.statuses.cancelled': 'Đã huỷ',
    'messages.statuses.failed': 'Gửi lỗi',
    'messages.statuses.queued': 'Chờ gửi',
    'messages.statuses.sending': 'Đang gửi',
    'messages.statuses.sent': 'Đã gửi',
    'messages.statuses.skipped': 'Bỏ qua',
    'messages.template': 'Loại tin',
    'messages.templates.appointment_cancelled': 'Báo huỷ',
    'messages.templates.appointment_confirmed': 'Xác nhận lịch',
    'messages.templates.appointment_reminder': 'Nhắc lịch',
    'messages.title': 'Tin nhắn khách',
    'modules.appointments.description': 'Tài nguyên, khung giờ làm và đặt lịch chống trùng theo chi nhánh',
    'modules.appointments.name': 'Lịch hẹn',
    'modules.cashbook.description': 'Ghi thu/chi ngoài bán hàng theo danh mục, có người duyệt và báo cáo',
    'modules.cashbook.name': 'Sổ thu chi',
    'modules.core.description': 'Nhân viên, chi nhánh, thiết bị và cài đặt chung',
    'modules.core.name': 'Nền tảng',
    'modules.customers.description': 'Hồ sơ khách, nhãn, ghi chú và đồng ý nhận tin',
    'modules.customers.name': 'Khách hàng',
    'modules.einvoice.description': 'Xuất hoá đơn qua Viettel, VNPT, MISA…',
    'modules.einvoice.name': 'Hoá đơn điện tử',
    'modules.installment_billing.description': 'Đối soát đợt thu với giao dịch ngân hàng đã xác minh',
    'modules.installment_billing.name': 'Đợt thu',
    'modules.inventory.description': 'Sổ kho, tự trừ nguyên liệu theo công thức món',
    'modules.inventory.name': 'Kho & định lượng',
    'modules.kitchen.description': 'Phiếu bếp/bar và trạng thái chế biến theo thời gian thực',
    'modules.kitchen.name': 'Màn hình bếp',
    'modules.memberships.description': 'Gói theo buổi/thời hạn và bảo lưu theo ngày',
    'modules.memberships.name': 'Gói tập',
    'modules.menu.description': 'Món, danh mục, tuỳ chọn (size, topping) và giá bán',
    'modules.menu.name': 'Thực đơn',
    'modules.momo.description': 'Khách quét QR MoMo đúng số tiền, tự xác nhận khi thanh toán xong',
    'modules.momo.name': 'Thanh toán ví MoMo',
    'modules.online_booking.description': 'Trang công khai để khách tự chọn giờ trống và đặt lịch hẹn',
    'modules.online_booking.name': 'Đặt lịch online',
    'modules.orders.description': 'Gọi món, ghi chú, tách và gộp hoá đơn',
    'modules.orders.name': 'Bán hàng',
    'modules.orders.quickNotes.add': 'Thêm',
    'modules.orders.quickNotes.duplicate': 'Ghi chú này đã có trong danh sách.',
    'modules.orders.quickNotes.full': 'Đã đủ {count} mục.',
    'modules.orders.quickNotes.hint': 'Nhân viên chạm để thêm vào ghi chú món. Để trống sẽ dùng bộ mặc định (ít đá, không hành, mang về…). Tối đa {count} mục, mỗi mục {length} ký tự.',
    'modules.orders.quickNotes.placeholder': 'VD: Ít đá',
    'modules.orders.quickNotes.remove': 'Xoá “{note}”',
    'modules.orders.quickNotes.save': 'Lưu',
    'modules.orders.quickNotes.saved': 'Đã lưu ghi chú nhanh',
    'modules.orders.quickNotes.title': 'Ghi chú nhanh khi gọi món',
    'modules.orders.quickNotes.usingDefaults': 'Đang dùng bộ mặc định',
    'modules.page.alwaysOn': 'Luôn bật',
    'modules.page.dependsOn': 'Cần bật: {modules}',
    'modules.page.description': 'Bật/tắt tính năng theo nhu cầu của quán. Thay đổi áp dụng cho mọi thiết bị trong vòng 1 phút.',
    'modules.page.disable': 'Tắt tính năng',
    'modules.page.displayName': 'Tên hiển thị ({locale})',
    'modules.page.enable': 'Bật tính năng',
    'modules.page.hasDependents': 'Hãy tắt {modules} trước.',
    'modules.page.missingDependencies': 'Hãy bật {modules} trước.',
    'modules.page.off': 'Đang tắt',
    'modules.page.on': 'Đang bật',
    'modules.page.optionSaved': 'Đã lưu tuỳ chọn',
    'modules.page.options': 'Tuỳ chọn',
    'modules.page.optionsLocked': 'Bật tính năng để thay đổi tuỳ chọn.',
    'modules.page.rename': 'Đổi tên hiển thị',
    'modules.page.renameHint': 'Tên mới hiển thị trên menu của mọi thiết bị. Để trống để dùng tên mặc định.',
    'modules.page.requiresPlan': 'Cần gói {plan}',
    'modules.page.summary': 'Đang bật {enabled}/{total} tính năng',
    'modules.page.title': 'Tính năng',
    'modules.page.usedBy': 'Đang được dùng bởi: {modules}',
    'modules.patient_records.description': 'Ghi chú mã hoá, đồng ý rõ ràng và audit đọc/ghi',
    'modules.patient_records.name': 'Hồ sơ y tế',
    'modules.payments.description': 'Tiền mặt và thanh toán nhiều hình thức',
    'modules.payments.name': 'Thanh toán',
    'modules.plans.core': 'Cơ bản',
    'modules.plans.pro': 'Chuyên nghiệp',
    'modules.plans.standard': 'Tiêu chuẩn',
    'modules.printing.description': 'In phiếu bếp và hoá đơn qua máy in LAN',
    'modules.printing.name': 'In ấn',
    'modules.printing.settings.printKitchenTicketOnSend': 'In phiếu bếp khi gửi món',
    'modules.printing.settings.printReceiptOnPayment': 'In hoá đơn khi thanh toán xong',
    'modules.project_milestones.description': 'Theo dõi hạng mục của báo giá đã chấp nhận',
    'modules.project_milestones.name': 'Hạng mục dự án',
    'modules.qr_ordering.description': 'Khách tự gọi món bằng điện thoại, nhân viên xác nhận',
    'modules.qr_ordering.name': 'Gọi món QR tại bàn',
    'modules.qr_ordering.settings.autoConfirm': 'Tự xác nhận đơn của khách (gửi thẳng xuống bếp)',
    'modules.qr_ordering.settings.requireStaffOpenedSession': 'Chỉ nhận đơn khi nhân viên đã mở bàn',
    'modules.quotes.description': 'Báo giá có phiên bản, khách chấp nhận qua link hết hạn',
    'modules.quotes.name': 'Báo giá',
    'modules.recall.description': 'Ngày tái khám liên kết lịch hẹn',
    'modules.recall.name': 'Tái khám',
    'modules.reminders.description': 'Tự gửi xác nhận, nhắc lịch và báo huỷ cho khách đã đồng ý nhận tin',
    'modules.reminders.name': 'Nhắc hẹn & tin nhắn',
    'modules.reports.description': 'Doanh thu, món bán chạy, phương thức thanh toán',
    'modules.reports.name': 'Báo cáo',
    'modules.shifts.description': 'Mở/đóng ca, kiểm két, phiếu thu chi',
    'modules.shifts.name': 'Ca & thu chi',
    'modules.tables.description': 'Khu vực, sơ đồ bàn, chuyển và gộp bàn',
    'modules.tables.name': 'Sơ đồ bàn',
    'modules.trainer_shifts.description': 'Tài nguyên huấn luyện viên và khung giờ theo múi giờ chi nhánh',
    'modules.trainer_shifts.name': 'Ca huấn luyện viên',
    'modules.treatment_packages.description': 'Bán trước số buổi và theo dõi buổi còn lại khi khách đến',
    'modules.treatment_packages.name': 'Gói liệu trình',
    'modules.vietqr.description': 'QR động đúng số tiền, tự xác nhận khi khách chuyển khoản',
    'modules.vietqr.name': 'Thanh toán VietQR',
    'modules.voice_ordering.description': 'Đọc tên món để lên đơn nhanh, kiểm tra rồi gửi; bếp nghe máy đọc đơn',
    'modules.voice_ordering.name': 'Gọi món bằng giọng nói',
    'modules.voice_ordering.settings.guestVoice': 'Khách được gọi món bằng giọng nói trên menu QR',
    'momo.action': 'MoMo',
    'momo.check': 'Kiểm tra trạng thái',
    'momo.createFailed': 'Không tạo được mã MoMo. Kiểm tra kết nối rồi thử lại.',
    'momo.expired': 'Mã đã hết hạn. Tạo mã mới nếu khách chưa trả.',
    'momo.expiresIn': 'Hết hạn sau {time}',
    'momo.failed': 'Khách huỷ hoặc thanh toán không thành công. Tạo mã mới nếu khách muốn thử lại.',
    'momo.hint': 'Đưa khách quét mã bằng app MoMo. Mã có sẵn đúng số tiền và tự xác nhận khi khách trả xong.',
    'momo.lateNote': 'Nếu khách đã trả, tiền sẽ được chuyển cho chủ quán kiểm tra — đừng thu lại lần nữa.',
    'momo.notYet': 'MoMo chưa ghi nhận thanh toán.',
    'momo.offline': 'Mất kết nối — xác nhận sẽ hiện khi app kết nối lại.',
    'momo.paid': 'Đã nhận {amount} qua MoMo',
    'momo.qrLabel': 'Mã MoMo {amount}',
    'momo.renew': 'Tạo mã mới',
    'momo.review': 'MoMo đã nhận tiền nhưng lượt đã thay đổi. Giao dịch được chuyển cho chủ quán kiểm tra — đừng thu lại.',
    'momo.sandbox': 'Tài khoản thử nghiệm — không phải tiền thật',
    'momo.title': 'MoMo · {table}',
    'momo.waiting': 'Đang chờ khách thanh toán…',
    'momoSettings.activatesAt': 'Dùng từ {time}',
    'momoSettings.add': 'Kết nối MoMo',
    'momoSettings.description': 'Nhận tiền qua MoMo bằng tài khoản MoMo Business của quán. Khoá bí mật được mã hoá và không ai xem lại được; đổi tài khoản thật phải chờ 24 giờ để không ai lén chuyển hướng tiền.',
    'momoSettings.disable': 'Tắt',
    'momoSettings.disableDialog.description': 'Mã MoMo đang chờ sẽ bị huỷ và nhân viên không tạo được mã mới cho tới khi có tài khoản khác.',
    'momoSettings.disableDialog.title': 'Tắt tài khoản MoMo {code}?',
    'momoSettings.disabledNotice': 'Đã tắt tài khoản MoMo. Các mã đang chờ bị huỷ.',
    'momoSettings.empty': 'Chưa kết nối MoMo. Nhân viên chưa thể thu tiền qua MoMo.',
    'momoSettings.env.production': 'Thật',
    'momoSettings.env.sandbox': 'Thử nghiệm (sandbox)',
    'momoSettings.form.accessKey': 'Access key',
    'momoSettings.form.description': 'Sao chép đúng từ trang MoMo Business. Không chia sẻ Secret key cho ai.',
    'momoSettings.form.environment': 'Môi trường',
    'momoSettings.form.partnerCode': 'Partner code',
    'momoSettings.form.productionNote': 'Tài khoản thật chỉ bắt đầu dùng sau 24 giờ. Trong thời gian đó tài khoản cũ (nếu có) vẫn hoạt động.',
    'momoSettings.form.sandboxDisabled': 'Máy chủ này chỉ cho phép tài khoản thật.',
    'momoSettings.form.secretHelp': 'Chỉ dùng để ký giao dịch; sau khi lưu không ai xem lại được.',
    'momoSettings.form.secretKey': 'Secret key',
    'momoSettings.form.submit': 'Lưu',
    'momoSettings.form.title': 'Kết nối MoMo Business',
    'momoSettings.inUse': 'Đang dùng cho mã MoMo',
    'momoSettings.lastIpn': 'MoMo báo kết quả gần nhất: {time}',
    'momoSettings.noIpn': 'Chưa nhận kết quả nào từ MoMo',
    'momoSettings.replace': 'Đổi tài khoản',
    'momoSettings.saved': 'Đã lưu. Tài khoản thật sẽ được dùng sau 24 giờ.',
    'momoSettings.savedBy': 'Lưu bởi {name} lúc {time}',
    'momoSettings.savedSandbox': 'Đã lưu tài khoản thử nghiệm — dùng được ngay.',
    'momoSettings.secretHint': 'Secret key ••••{hint}',
    'momoSettings.serverNotReady': 'Máy chủ chưa có địa chỉ công khai (PUBLIC_API_URL) nên MoMo không gửi được kết quả thanh toán về. Liên hệ người quản trị hệ thống.',
    'momoSettings.someone': 'không rõ',
    'momoSettings.state.cooling_off': 'Sắp kích hoạt',
    'momoSettings.state.disabled': 'Đã tắt',
    'momoSettings.state.live': 'Đang dùng được',
    'momoSettings.steps.cooling': 'Tài khoản thật được dùng sau 24 giờ. Mọi thay đổi đều báo cho các chủ quán và ghi nhật ký.',
    'momoSettings.steps.portal': 'Lấy Partner code, Access key và Secret key trong trang MoMo Business của quán.',
    'momoSettings.steps.save': 'Nhập ở đây kèm mật khẩu của bạn. Secret key được mã hoá ngay, chỉ hiện 4 ký tự cuối.',
    'momoSettings.steps.title': 'Cách kết nối an toàn',
    'momoSettings.title': 'Ví MoMo',
    'nav.audit': 'Nhật ký hoạt động',
    'nav.bankAccounts': 'Tài khoản nhận tiền',
    'nav.booking': 'Đặt lịch online',
    'nav.branches': 'Chi nhánh',
    'nav.cashVouchers': 'Phiếu thu/chi',
    'nav.cashbook': 'Sổ thu chi',
    'nav.dashboard': 'Tổng quan',
    'nav.deviceSettings': 'Cài đặt',
    'nav.devices': 'Thiết bị',
    'nav.einvoices': 'Hoá đơn điện tử',
    'nav.insights': 'Bản đồ kinh doanh',
    'nav.installment_billing': 'Đợt thu',
    'nav.inventory': 'Kho',
    'nav.kitchen': 'Bếp & Bar',
    'nav.memberships': 'Gói tập',
    'nav.menu': 'Thực đơn',
    'nav.messages': 'Tin nhắn khách',
    'nav.modules': 'Tính năng',
    'nav.momo': 'Ví MoMo',
    'nav.orders': 'Đơn hàng',
    'nav.patient_records': 'Hồ sơ y tế',
    'nav.paymentReview': 'Chuyển khoản cần xử lý',
    'nav.pos': 'Bán hàng',
    'nav.printers': 'Máy in',
    'nav.project_milestones': 'Hạng mục dự án',
    'nav.qrOrdering': 'Gọi món QR',
    'nav.qrRequests': 'Yêu cầu từ QR',
    'nav.quotes': 'Báo giá',
    'nav.recall': 'Tái khám',
    'nav.reports': 'Báo cáo',
    'nav.roles': 'Vai trò & quyền',
    'nav.sections.management': 'Quản lý',
    'nav.sections.settings': 'Thiết lập',
    'nav.shift': 'Ca của tôi',
    'nav.shifts': 'Ca làm việc',
    'nav.soldOut': 'Hết món',
    'nav.staff': 'Nhân viên',
    'nav.tables': 'Sơ đồ bàn',
    'nav.texts': 'Tuỳ chỉnh văn bản',
    'nav.trainer_shifts': 'Ca HLV',
    'nav.treatmentPackages': 'Gói liệu trình',
    'orders.addNote': 'Thêm ghi chú',
    'orders.allCategories': 'Tất cả',
    'orders.composer': 'Gọi món · {table}',
    'orders.decrease': 'Bớt một {name}',
    'orders.discard': 'Bỏ đơn',
    'orders.discardBody': 'Các món đã chọn chưa được gửi và sẽ mất.',
    'orders.discardTitle': 'Bỏ đơn đang soạn?',
    'orders.discount': 'Giảm giá',
    'orders.empty': 'Chưa có món nào. Chọn món từ thực đơn.',
    'orders.emptyMenu': 'Thực đơn chưa có món nào.',
    'orders.frequent.add': 'Thêm nhanh {name}',
    'orders.frequent.title': 'Hay gọi trên máy này',
    'orders.increase': 'Thêm một {name}',
    'orders.itemCount.one': '{count} món',
    'orders.itemCount.other': '{count} món',
    'orders.items': 'Món',
    'orders.linesMax': 'Mỗi đơn tối đa {count} món khác nhau.',
    'orders.list.empty': 'Hôm nay chưa có đơn nào.',
    'orders.list.emptyFilter': 'Không có đơn nào khớp bộ lọc.',
    'orders.list.filters.active': 'Đang phục vụ',
    'orders.list.filters.all': 'Tất cả',
    'orders.list.filters.cancelled': 'Đã huỷ',
    'orders.list.filters.paid': 'Đã thanh toán',
    'orders.list.hint': 'Đơn hôm nay tại chi nhánh này. Chạm vào đơn để xem món.',
    'orders.list.noTable': 'Không có bàn',
    'orders.list.paid': 'Đã thu {amount}',
    'orders.list.summary': '{count} đơn · đã thu {paid}',
    'orders.list.truncated': 'Đang hiện {limit} đơn mới nhất. Xem đầy đủ trên web quản trị.',
    'orders.list.voided': 'Đã huỷ món',
    'orders.newOrder': 'Tạo đơn',
    'orders.noResults': 'Không có món nào khớp “{query}”.',
    'orders.noteFor': 'Ghi chú cho {name}',
    'orders.notePlaceholder': 'VD: ít đá, không hành',
    'orders.options.add': 'Thêm',
    'orders.options.change': 'Đổi tuỳ chọn cho {name}',
    'orders.options.empty': 'Món này hiện không có tuỳ chọn.',
    'orders.options.inOrder': 'Đã chọn {count}',
    'orders.options.invalid': 'Tuỳ chọn này vừa hết hoặc đã thay đổi — chạm để chọn lại.',
    'orders.options.label': 'Tuỳ chọn',
    'orders.options.none': 'Không chọn',
    'orders.options.noneChosen': 'Chưa chọn tuỳ chọn',
    'orders.options.quantity': 'Số lượng',
    'orders.options.soldOut': 'Đã hết',
    'orders.options.update': 'Cập nhật',
    'orders.optionsChanged': 'Một số tuỳ chọn vừa hết hoặc đã thay đổi. Hãy chọn lại cho món được đánh dấu.',
    'orders.qrChanged': 'Đơn đã thay đổi hoặc đã được xác nhận. Hãy kiểm tra thông tin mới nhất.',
    'orders.qrConfirm': 'Xác nhận và gửi bếp',
    'orders.qrConfirmFailed': 'Không thể xác nhận. Thử lại; cùng yêu cầu sẽ không bị gửi hai lần.',
    'orders.qrRequestsEmpty': 'Không có đơn đang chờ xác nhận.',
    'orders.qrRequestsHint': 'Kiểm tra món, tuỳ chọn và ghi chú của khách trước khi gửi bếp. Hiển thị tối đa 50 yêu cầu, cũ nhất trước.',
    'orders.quickNotes.label': 'Ghi chú nhanh',
    'orders.quickNotes.lessIce': 'Ít đá',
    'orders.quickNotes.lessSugar': 'Ít ngọt',
    'orders.quickNotes.noIce': 'Không đá',
    'orders.quickNotes.noOnion': 'Không hành',
    'orders.quickNotes.notSpicy': 'Không cay',
    'orders.quickNotes.spicy': 'Cay',
    'orders.quickNotes.takeaway': 'Mang về',
    'orders.removeLine': 'Bỏ {name}',
    'orders.repeat.action': 'Gọi lại như lượt trước',
    'orders.repeat.added.one': 'Đã chép {count} món từ lượt {code} — kiểm tra rồi gửi',
    'orders.repeat.added.other': 'Đã chép {count} món từ lượt {code} — kiểm tra rồi gửi',
    'orders.requiresApproval': 'Cần quản lý duyệt',
    'orders.review': 'Xem lại & gửi',
    'orders.searchMenu': 'Tìm món',
    'orders.sendFailed': 'Chưa gửi được đơn. Kiểm tra kết nối rồi thử lại.',
    'orders.sendToKitchen': 'Gửi bếp',
    'orders.sent': 'Đã gửi bếp đơn {code}',
    'orders.soldOut': 'Hết món',
    'orders.soldOutRemoved': 'Vừa hết món, đã bỏ khỏi đơn: {items}',
    'orders.status.awaiting_payment': 'Chờ thanh toán',
    'orders.status.cancelled': 'Đã huỷ',
    'orders.status.open': 'Đang mở',
    'orders.status.paid': 'Đã thanh toán',
    'orders.status.pending_confirmation': 'Chờ xác nhận',
    'orders.subtotal': 'Tạm tính',
    'orders.tableGone': 'Bàn này không còn trên sơ đồ. Hãy quay lại chọn bàn khác.',
    'orders.takeaway': 'Mang về',
    'orders.total': 'Tổng tiền',
    'orders.voice.addToOrder': 'Thêm vào đơn',
    'orders.voice.added.one': 'Đã thêm {count} món',
    'orders.voice.added.other': 'Đã thêm {count} món',
    'orders.voice.blocked': 'Ứng dụng chưa được dùng micro. Hãy cho phép trong cài đặt của điện thoại, hoặc gõ món bên dưới.',
    'orders.voice.failed': 'Chưa nhận được giọng nói lúc này. Hãy thử lại, hoặc gõ món bên dưới.',
    'orders.voice.optionsHint': 'Tuỳ chọn được chọn sẵn — có thể đổi khi xem lại đơn.',
    'orders.voice.privacy': 'Điện thoại chuyển giọng nói thành chữ (có thể qua dịch vụ trực tuyến của hãng). Chỉ phần chữ được gửi lên để tìm món và không được lưu lại.',
    'orders.voice.unsupported': 'Thiết bị này chưa hỗ trợ nhận giọng nói — bạn có thể gõ món vào ô bên dưới.',
    'orders.voidItem': 'Huỷ món',
    'orders.voidReason': 'Lý do huỷ',
    'ordersPage.all': 'Tất cả',
    'ordersPage.close': 'Đóng',
    'ordersPage.columns.by': 'Người tạo',
    'ordersPage.columns.code': 'Đơn',
    'ordersPage.columns.items': 'Số món',
    'ordersPage.columns.paid': 'Đã trả',
    'ordersPage.columns.table': 'Bàn',
    'ordersPage.columns.time': 'Giờ',
    'ordersPage.columns.total': 'Tổng',
    'ordersPage.day': 'Ngày',
    'ordersPage.detail': 'Đơn {code}',
    'ordersPage.empty': 'Không có đơn nào khớp ngày và bộ lọc.',
    'ordersPage.hint': 'Tất cả đơn trong ngày đã chọn tại chi nhánh, mới nhất ở trên. Bấm vào đơn để xem món.',
    'ordersPage.loadFailed': 'Không tải được danh sách đơn. Vui lòng thử lại sau.',
    'ordersPage.noTable': 'Mang đi',
    'ordersPage.source': 'Nguồn',
    'ordersPage.sources.pos': 'Thu ngân',
    'ordersPage.sources.qr': 'Khách quét QR',
    'ordersPage.sources.waiter': 'Phục vụ',
    'ordersPage.status': 'Trạng thái',
    'ordersPage.summary': '{count} đơn · {total} tổng · {paid} đã trả',
    'ordersPage.title': 'Đơn hàng',
    'ordersPage.truncated': 'Chỉ hiện {limit} đơn mới nhất. Lọc theo trạng thái hoặc nguồn để xem phần còn lại.',
    'ordersPage.voided': 'Đã huỷ: {reason}',
    'ownerOverview.hint': 'Ngày theo chi nhánh; thực thu là tiền nhận được, không phải doanh thu kế toán. Cập nhật theo sự kiện, nối lại mạng và mỗi 30 giây khi đang xem màn này.',
    'ownerOverview.openTables': 'Bàn đang có khách',
    'ownerOverview.paidOrders': 'Đơn đã thanh toán đủ hôm nay',
    'ownerOverview.reportHint': 'Ngày tính theo múi giờ chi nhánh đã chọn; lựa chọn ban đầu là hôm nay theo UTC. Xuất CSV trên web quản trị.',
    'ownerOverview.title': 'Tổng quan trực tiếp',
    'ownerOverview.updated': 'Thời điểm chụp dữ liệu (UTC)',
    'paymentReview.account': 'TK ••{tail}',
    'paymentReview.book': 'Ghi vào đơn…',
    'paymentReview.bookSuggested': 'Ghi vào đơn gợi ý',
    'paymentReview.booked': 'Đã ghi {amount} vào {table}.',
    'paymentReview.bookedPaid': 'Đã ghi {amount} vào {table} — đơn đã thanh toán đủ.',
    'paymentReview.content': 'Nội dung chuyển khoản',
    'paymentReview.description': 'Tiền đã vào tài khoản nhưng hệ thống không tự khớp được với đơn. Ghi vào đúng đơn hoặc đánh dấu bỏ qua — mỗi quyết định là cuối cùng và được ghi nhật ký.',
    'paymentReview.dismiss': 'Bỏ qua',
    'paymentReview.dismissDialog.description': 'Giao dịch sẽ không được ghi vào đơn nào. Không thể hoàn tác.',
    'paymentReview.dismissDialog.note': 'Ghi chú (không bắt buộc)',
    'paymentReview.dismissDialog.reason': 'Lý do',
    'paymentReview.dismissDialog.reasons.duplicate': 'Trùng với khoản đã ghi',
    'paymentReview.dismissDialog.reasons.not_a_sale': 'Không phải tiền bán hàng',
    'paymentReview.dismissDialog.reasons.other': 'Lý do khác',
    'paymentReview.dismissDialog.reasons.refunded': 'Đã hoàn tiền cho khách',
    'paymentReview.dismissDialog.submit': 'Bỏ qua giao dịch',
    'paymentReview.dismissDialog.title': 'Bỏ qua chuyển khoản',
    'paymentReview.dismissed': 'Đã đánh dấu bỏ qua.',
    'paymentReview.empty': 'Không có chuyển khoản nào cần xử lý.',
    'paymentReview.match.accountWarning': 'Tiền được chuyển vào tài khoản khác với tài khoản trên mã QR. Hãy kiểm tra sao kê ngân hàng trước khi ghi.',
    'paymentReview.match.description': 'Chọn đơn đang chờ thu ở chi nhánh của bạn. Chỉ hiện các đơn còn phải thu từ {amount} trở lên.',
    'paymentReview.match.exact': 'Khớp đúng',
    'paymentReview.match.loading': 'Đang tải danh sách đơn…',
    'paymentReview.match.none': 'Không có đơn nào phù hợp. Kiểm tra lại số tiền hoặc bỏ qua giao dịch này.',
    'paymentReview.match.opened': 'Mở lúc {time}',
    'paymentReview.match.remaining': 'Còn phải thu {balance} / {total}',
    'paymentReview.match.submit': 'Ghi vào đơn',
    'paymentReview.match.title': 'Ghi chuyển khoản vào đơn',
    'paymentReview.noContent': '(không có nội dung)',
    'paymentReview.noTable': 'Mang đi',
    'paymentReview.reason.account_mismatch': 'Sai tài khoản nhận',
    'paymentReview.reason.amount_mismatch': 'Sai số tiền',
    'paymentReview.reason.intent_expired': 'Mã đã hết hạn',
    'paymentReview.reason.intent_not_found': 'Mã không tồn tại',
    'paymentReview.reason.intent_not_pending': 'Mã đã dùng hoặc đã huỷ',
    'paymentReview.reason.no_code': 'Thiếu mã thanh toán',
    'paymentReview.reason.order_changed': 'Đơn đã thay đổi sau khi tạo mã',
    'paymentReview.reason.order_not_payable': 'Đơn không còn chờ thu',
    'paymentReview.reason.unknown': 'Cần kiểm tra',
    'paymentReview.received': 'Nhận lúc {time}',
    'paymentReview.refresh': 'Tải lại',
    'paymentReview.suggestion': 'Gợi ý: {table} · {branch} — còn phải thu {balance}',
    'paymentReview.suggestionExact': 'Khớp đúng số còn phải thu',
    'paymentReview.title': 'Chuyển khoản cần xử lý',
    'payments.method.bank_transfer': 'Chuyển khoản',
    'payments.method.card': 'Thẻ',
    'payments.method.cash': 'Tiền mặt',
    'payments.method.momo': 'Ví MoMo',
    'payments.method.other': 'Khác',
    'payments.vietqr.doNotEdit': 'Không sửa nội dung chuyển khoản để hệ thống tự xác nhận.',
    'payments.vietqr.expiresIn': 'Mã hết hạn sau {minutes} phút',
    'payments.vietqr.review': 'Giao dịch cần kiểm tra thủ công',
    'payments.vietqr.scanToPay': 'Quét mã để thanh toán {amount}',
    'payments.vietqr.success': 'Đã nhận tiền',
    'payments.vietqr.waiting': 'Đang chờ ngân hàng xác nhận…',
    'payoutAccounts.activatesAt': 'Bắt đầu dùng từ {time}',
    'payoutAccounts.add': 'Thêm tài khoản',
    'payoutAccounts.approveBefore': 'Cần duyệt trước {time}',
    'payoutAccounts.cancelRequest': 'Huỷ yêu cầu',
    'payoutAccounts.created': 'Đã gửi yêu cầu. Hãy duyệt trên thiết bị POS hoặc ứng dụng chủ quán trong 24 giờ.',
    'payoutAccounts.description': 'Tài khoản ngân hàng nhận tiền qua mã VietQR. Đổi tài khoản cần chủ quán xác nhận trên thiết bị đã đăng ký và chờ 24 giờ, để kẻ gian không thể chuyển hướng dòng tiền.',
    'payoutAccounts.disable': 'Tắt tài khoản',
    'payoutAccounts.disableDialog.description': 'Mã VietQR mới sẽ không dùng tài khoản này nữa. Muốn dùng lại phải gửi yêu cầu và duyệt lại từ đầu.',
    'payoutAccounts.disableDialog.lastLive': 'Đây là tài khoản duy nhất đang hoạt động — khách sẽ không thanh toán VietQR được cho tới khi có tài khoản mới.',
    'payoutAccounts.disableDialog.title': 'Tắt tài khoản {account}?',
    'payoutAccounts.disabledInfo': 'Tắt bởi {name} lúc {time}',
    'payoutAccounts.disabledNotice': 'Đã tắt tài khoản.',
    'payoutAccounts.empty': 'Chưa có tài khoản nhận tiền. Khách chưa thể thanh toán bằng VietQR.',
    'payoutAccounts.form.accountName': 'Tên chủ tài khoản',
    'payoutAccounts.form.accountNumber': 'Số tài khoản',
    'payoutAccounts.form.bank': 'Ngân hàng',
    'payoutAccounts.form.bin': 'Mã BIN ngân hàng (6 số)',
    'payoutAccounts.form.description': 'Nhập đúng thông tin như trên ứng dụng ngân hàng. Tên chủ tài khoản được viết hoa, bỏ dấu.',
    'payoutAccounts.form.otherBank': 'Ngân hàng khác (nhập mã BIN)',
    'payoutAccounts.form.preview': 'Sẽ hiển thị: {name}',
    'payoutAccounts.form.submit': 'Gửi yêu cầu',
    'payoutAccounts.form.title': 'Thêm tài khoản nhận tiền',
    'payoutAccounts.inUse': 'Đang dùng cho mã QR',
    'payoutAccounts.requested': 'Yêu cầu bởi {name} lúc {time}',
    'payoutAccounts.someone': 'không rõ',
    'payoutAccounts.state.awaiting_device': 'Chờ duyệt trên thiết bị',
    'payoutAccounts.state.cooling_off': 'Chờ kích hoạt',
    'payoutAccounts.state.disabled': 'Đã tắt',
    'payoutAccounts.state.expired': 'Yêu cầu hết hạn',
    'payoutAccounts.state.live': 'Đang hoạt động',
    'payoutAccounts.steps.approve': 'Trong 24 giờ, mở ứng dụng thu ngân (POS) hoặc ứng dụng chủ quán trên thiết bị đã đăng ký, vào “Tài khoản nhận tiền” và duyệt bằng mật khẩu.',
    'payoutAccounts.steps.cooling': 'Sau khi duyệt, tài khoản chờ thêm 24 giờ rồi mới được dùng cho mã QR. Mọi bước đều được báo cho các chủ quán và ghi nhật ký.',
    'payoutAccounts.steps.request': 'Gửi yêu cầu tại đây bằng mật khẩu của bạn.',
    'payoutAccounts.steps.title': 'Quy trình đổi tài khoản an toàn',
    'payoutAccounts.title': 'Tài khoản nhận tiền',
    'payoutAccounts.verified': 'Duyệt bởi {name} trên {device} lúc {time}',
    'permissions.appointment.edit': 'Đặt, dời và cập nhật lịch hẹn',
    'permissions.appointment.view': 'Xem lịch hẹn',
    'permissions.audit.view': 'Xem nhật ký hoạt động',
    'permissions.booking.manage': 'Quản lý liên kết và quy tắc đặt lịch online',
    'permissions.branch.manage': 'Quản lý chi nhánh',
    'permissions.cash_voucher.approve': 'Duyệt phiếu thu/chi',
    'permissions.cash_voucher.create': 'Lập phiếu thu/chi',
    'permissions.cashbook.approve': 'Duyệt phiếu thu/chi',
    'permissions.cashbook.create': 'Lập phiếu thu/chi',
    'permissions.cashbook.manage': 'Quản lý danh mục thu/chi',
    'permissions.cashbook.view': 'Xem sổ thu chi và báo cáo',
    'permissions.customer.edit': 'Tạo và sửa khách hàng',
    'permissions.customer.export': 'Xuất dữ liệu khách hàng',
    'permissions.customer.view': 'Xem khách hàng',
    'permissions.dashboard.view': 'Xem tổng quan',
    'permissions.device.manage': 'Quản lý thiết bị',
    'permissions.einvoice.configure': 'Cấu hình hoá đơn điện tử',
    'permissions.einvoice.issue': 'Xuất hoá đơn điện tử',
    'permissions.insight.view': 'Xem bản đồ kinh doanh',
    'permissions.installment.reconcile': 'Lập và đối soát đợt thu',
    'permissions.installment.view': 'Xem số dư đợt thu',
    'permissions.inventory.adjust': 'Điều chỉnh tồn kho',
    'permissions.inventory.manage': 'Quản lý kho',
    'permissions.inventory.view': 'Xem kho',
    'permissions.kitchen.update_status': 'Cập nhật trạng thái món',
    'permissions.kitchen.view': 'Xem màn hình bếp',
    'permissions.membership.freeze': 'Bảo lưu gói tập',
    'permissions.membership.sell': 'Bán gói tập',
    'permissions.membership.view': 'Xem gói tập',
    'permissions.menu.manage': 'Quản lý thực đơn',
    'permissions.menu.toggle_availability': 'Báo hết/còn món',
    'permissions.menu.view': 'Xem thực đơn',
    'permissions.message.manage': 'Xem và huỷ tin chờ gửi',
    'permissions.message.view': 'Xem hàng đợi tin nhắn khách',
    'permissions.module.configure': 'Bật/tắt tính năng',
    'permissions.momo.manage': 'Quản lý tài khoản MoMo',
    'permissions.order.create': 'Tạo đơn',
    'permissions.order.discount': 'Giảm giá',
    'permissions.order.split_merge': 'Tách/gộp hoá đơn',
    'permissions.order.update': 'Sửa đơn',
    'permissions.order.view': 'Xem đơn hàng',
    'permissions.order.void_item': 'Huỷ món đã gửi bếp',
    'permissions.patient_record.consent': 'Ghi nhận đồng ý xử lý dữ liệu y tế',
    'permissions.patient_record.edit': 'Thêm ghi chú y tế',
    'permissions.patient_record.view': 'Đọc ghi chú y tế',
    'permissions.payment.collect': 'Thu tiền',
    'permissions.payment.confirm_manual_transfer': 'Xác nhận chuyển khoản thủ công',
    'permissions.payment.refund': 'Hoàn tiền',
    'permissions.payout_account.manage': 'Quản lý tài khoản nhận tiền',
    'permissions.printer.manage': 'Quản lý máy in',
    'permissions.project.manage': 'Quản lý hạng mục dự án',
    'permissions.qr_ordering.confirm': 'Xác nhận đơn QR',
    'permissions.qr_ordering.manage': 'Quản lý gọi món QR',
    'permissions.quote.manage': 'Tạo, sửa và phát hành báo giá',
    'permissions.quote.view': 'Xem báo giá',
    'permissions.recall.manage': 'Quản lý tái khám',
    'permissions.report.export': 'Xuất báo cáo',
    'permissions.report.view': 'Xem báo cáo',
    'permissions.resource.manage': 'Quản lý tài nguyên và khung giờ làm',
    'permissions.resource.view': 'Xem tài nguyên và khung giờ làm',
    'permissions.role.manage': 'Quản lý vai trò & quyền',
    'permissions.settings.manage': 'Quản lý cài đặt chung',
    'permissions.shift.close': 'Đóng ca',
    'permissions.shift.open': 'Mở ca',
    'permissions.shift.view_all': 'Xem mọi ca',
    'permissions.staff.manage': 'Quản lý nhân viên',
    'permissions.table.manage': 'Quản lý sơ đồ bàn',
    'permissions.table.transfer': 'Chuyển/gộp bàn',
    'permissions.table.view': 'Xem sơ đồ bàn',
    'permissions.text.customize': 'Tuỳ chỉnh văn bản',
    'permissions.trainer_shift.manage': 'Quản lý ca HLV (cần thêm quyền tài nguyên)',
    'permissions.treatment_package.refund_approve': 'Duyệt hoàn buổi',
    'permissions.treatment_package.refund_request': 'Yêu cầu hoàn buổi',
    'permissions.treatment_package.sell': 'Bán gói liệu trình',
    'permissions.treatment_package.view': 'Xem gói liệu trình',
    'pinned.customize': 'Chọn màn hình ghim',
    'pinned.failed': 'Trình duyệt không lưu được màn hình ghim. Kiểm tra quyền lưu trữ rồi thử lại.',
    'pinned.hint': 'Lưu trên trình duyệt này cho tài khoản hiện tại. Mục mất quyền sẽ tự ẩn.',
    'pinned.invalid': 'Dữ liệu ghim đã hỏng. Đặt lại để chọn màn hình mới.',
    'pinned.reset': 'Đặt lại ghim',
    'pinned.title': 'Màn hình đã ghim',
    'pos.accessibility.largeText': 'Chữ lớn',
    'pos.accessibility.largeTextHint': 'Cỡ chữ tối thiểu 130%. Giữ nguyên nếu chữ hệ thống đã lớn hơn.',
    'pos.accessibility.oneHand': 'Chế độ một tay',
    'pos.accessibility.oneHandHint': 'Hạ vùng làm việc trên điện thoại xuống trong tầm ngón tay. Dùng toàn màn hình khi nhập.',
    'pos.accessibility.title': 'Hỗ trợ sử dụng trên máy này',
    'pos.chooseSurface': 'Thiết bị này dùng để làm gì?',
    'pos.chooseSurfaceHint': 'Có thể đổi lại bất cứ lúc nào trong Cài đặt thiết bị.',
    'pos.guestTotal.due': 'Số tiền cần trả',
    'pos.guestTotal.read': 'Đọc tổng tiền',
    'pos.guestTotal.spoken': 'Số tiền cần thanh toán là {amount} đồng.',
    'pos.guestTotal.stop': 'Dừng đọc',
    'pos.guestTotal.stopFailed': 'Chưa dừng được giọng đọc trên máy. Hãy tắt âm lượng rồi thử lại.',
    'pos.guestTotal.title': 'Hiện tổng tiền cho khách',
    'pos.guestTotal.unavailable': 'Không đọc được. Hãy kiểm tra máy đã có giọng đọc cho ngôn ngữ này.',
    'pos.more': 'Thêm',
    'pos.network.offline': 'Không kết nối được máy chủ',
    'pos.network.orderPending': 'Chưa xác định được kết quả. Lần gửi bếp được giữ trên máy đến khi đăng xuất hoặc khởi động lại. Thử lại dùng cùng yêu cầu, không tạo đơn thứ hai. Tạm khoá sửa đơn đến khi biết kết quả.',
    'pos.network.pending': '{count} lần gửi bếp đang chờ thử lại',
    'pos.network.queueHint': 'Giữ đến khi đăng xuất hoặc khởi động lại ứng dụng. Không tự gửi lại. Không xếp hàng thanh toán.',
    'pos.network.reviewRetry': 'Mở đơn để thử lại',
    'pos.noAccess': 'Tài khoản của bạn chưa được cấp quyền cho chế độ này.',
    'pos.offlineBanner': 'Không kết nối được máy chủ. Hãy thử lại thao tác lỗi khi có mạng.',
    'pos.pins.pin': 'Ghim màn hình này',
    'pos.pins.title': 'Lối tắt đã ghim',
    'pos.pins.unpin': 'Bỏ ghim màn hình này',
    'pos.printHubActive': 'Trạm in đang hoạt động',
    'pos.qrBillToast': 'Bàn {table} vừa xin hoá đơn',
    'pos.qrCallStaffToast': 'Bàn {table}: khách đang gọi nhân viên',
    'pos.qrRequestToast': 'Bàn {table} vừa gửi yêu cầu gọi món',
    'pos.surface.admin': 'Quản trị',
    'pos.surface.kds': 'Bếp & Bar',
    'pos.surface.owner': 'Chủ quán',
    'pos.surface.pos': 'Thu ngân',
    'pos.surface.waiter': 'Phục vụ',
    'pos.surfaceHint.kds': 'Hiển thị phiếu bếp/bar theo thời gian thực',
    'pos.surfaceHint.owner': 'Theo dõi doanh thu và báo cáo mọi lúc',
    'pos.surfaceHint.pos': 'Gọi món, thanh toán và in hoá đơn tại quầy',
    'pos.surfaceHint.waiter': 'Gọi món tại bàn và nhận yêu cầu từ mã QR',
    'pos.switchSurface': 'Đổi chế độ làm việc',
    'pos.undo.action': 'Hoàn tác',
    'pos.undo.removed': 'Đã xoá {name} · hoàn tác trong 5 giây',
    'pos.undo.unavailable': 'Không khôi phục được dòng món. Đơn đã đầy hoặc đã thay đổi.',
    'pos.undo.voidPending': 'Yêu cầu huỷ sẽ được gửi sau 5 giây. Hoàn tác hoặc đóng bảng để dừng. Vẫn cần người quản lý duyệt.',
    'printersPage.auto': 'Tự động',
    'printersPage.columns.by': 'Người yêu cầu',
    'printersPage.columns.kind': 'Loại phiếu',
    'printersPage.columns.orders': 'Đơn',
    'printersPage.columns.printed': 'Đã in',
    'printersPage.columns.table': 'Bàn',
    'printersPage.columns.time': 'Giờ',
    'printersPage.copy': 'In lại lần {n}',
    'printersPage.empty': 'Không có gì được in trong 24 giờ qua.',
    'printersPage.hint': 'Máy in kết nối qua một thiết bị trạm in (app thu ngân). Trang này cho biết trạm in có đang hoạt động và những gì đã in trong 24 giờ qua.',
    'printersPage.hubOffline': 'Không có trạm in nào hoạt động',
    'printersPage.hubOfflineHint': 'Mở app thu ngân trên thiết bị nối với máy in và bật “Dùng thiết bị này làm trạm in” trong mục Máy in.',
    'printersPage.hubOnline': 'Trạm in đang hoạt động',
    'printersPage.noneWaiting': 'Không có phiếu chờ',
    'printersPage.notPrinted': 'Chưa in',
    'printersPage.openMenu': 'Mở thực đơn',
    'printersPage.printedOn': '{device} · {time}',
    'printersPage.settings': 'Cài đặt in',
    'printersPage.stations': 'Bếp/quầy bar được chọn theo từng danh mục thực đơn.',
    'printersPage.title': 'Máy in',
    'printersPage.waiting': '{count} phiếu chờ in',
    'printing.add': 'Thêm máy in',
    'printing.billQueued': 'Chưa có trạm in nào hoạt động. Phiếu sẽ in khi trạm in kết nối.',
    'printing.billSent': 'Đã gửi phiếu tạm tính tới máy in',
    'printing.doc.bill': 'PHIẾU TẠM TÍNH',
    'printing.doc.method.bank_transfer': 'Chuyển khoản',
    'printing.doc.method.card': 'Thẻ',
    'printing.doc.method.cash': 'Tiền mặt',
    'printing.doc.method.momo': 'Ví MoMo',
    'printing.doc.method.other': 'Khác',
    'printing.doc.notReceipt': 'Phiếu tạm tính - chưa phải hoá đơn thanh toán',
    'printing.doc.note': 'Ghi chú: {note}',
    'printing.doc.receipt': 'HOÁ ĐƠN THANH TOÁN',
    'printing.doc.staff': 'Nhân viên: {name}',
    'printing.doc.table': 'Bàn: {table}',
    'printing.doc.thanks': 'Cảm ơn quý khách, hẹn gặp lại!',
    'printing.doc.time': 'Giờ: {time}',
    'printing.doc.total': 'TỔNG CỘNG (VNĐ)',
    'printing.doc.voided': 'ĐÃ HUỶ',
    'printing.failedToast': '{kind} cho {table} chưa in được.',
    'printing.hub.blocked': 'Chỉ in khi người có quyền thu tiền đang đăng nhập trên thiết bị này và mô-đun Máy in đang bật.',
    'printing.hub.enable': 'Dùng thiết bị này làm trạm in',
    'printing.hub.hint': 'Thiết bị này in phiếu bếp, phiếu tạm tính và hoá đơn của chi nhánh. Hãy cắm sạc và kết nối Wi-Fi của quán.',
    'printing.hub.offline': 'Trạm in đang chờ kết nối…',
    'printing.hub.online': 'Trạm in đang bật và chờ lệnh in.',
    'printing.hub.title': 'Trạm in',
    'printing.invalidIp': 'Chỉ cho phép máy in trong mạng nội bộ (VD: 192.168.1.200).',
    'printing.invalidPort': 'Chỉ cho phép cổng máy in 9100.',
    'printing.ipAddress': 'Địa chỉ IP',
    'printing.kind.bill': 'Phiếu tạm tính',
    'printing.kind.kitchen_ticket': 'Phiếu bếp',
    'printing.kind.receipt': 'Hoá đơn',
    'printing.noPrinter': 'Chưa cài máy in cho loại phiếu này.',
    'printing.notSet': 'Chưa cài đặt',
    'printing.paperMm': '{mm} mm',
    'printing.paperWidth': 'Khổ giấy',
    'printing.port': 'Cổng',
    'printing.printBill': 'In tạm tính',
    'printing.raster': 'In dạng ảnh',
    'printing.rasterHint': 'Giữ dấu tiếng Việt. Tắt nếu máy in chỉ in được chữ thường.',
    'printing.recent.empty': 'Thiết bị này chưa in phiếu nào.',
    'printing.recent.failed': 'Lỗi in',
    'printing.recent.printed': 'Đã in',
    'printing.recent.printing': 'Đang in…',
    'printing.recent.reprint': 'In lại',
    'printing.recent.reprintQueued': 'Đã gửi lệnh in lại tới trạm in',
    'printing.recent.title': 'In gần đây',
    'printing.remove': 'Gỡ máy in',
    'printing.removed': 'Đã gỡ máy in',
    'printing.reprintMark': 'IN LẠI #{count}',
    'printing.saved': 'Đã lưu máy in',
    'printing.station.bar': 'Quầy bar',
    'printing.station.cashier': 'Thu ngân',
    'printing.station.kitchen': 'Bếp',
    'printing.stationHint.bar': 'Phiếu đồ uống. Chưa có máy in bar thì in ở bếp.',
    'printing.stationHint.cashier': 'Phiếu tạm tính và hoá đơn',
    'printing.stationHint.kitchen': 'Phiếu bếp',
    'printing.testPrint': 'In thử',
    'printing.testSample': 'Cà phê sữa đá — kiểm tra dấu tiếng Việt',
    'printing.testSent': 'Đã gửi phiếu in thử',
    'printing.title': 'Máy in',
    'printing.unreachable': 'Không kết nối được máy in. Kiểm tra địa chỉ IP và nguồn máy in.',
    'qr.add': 'Thêm',
    'qr.busy': 'Đang có nhiều lượt truy cập. Vui lòng thử lại sau ít phút.',
    'qr.card.scan': 'Quét mã để xem thực đơn và gọi món',
    'qr.cart.empty': 'Chưa chọn món nào',
    'qr.cart.items.one': '{count} món',
    'qr.cart.items.other': '{count} món',
    'qr.cart.notePlaceholder': 'Ghi chú (VD: ít đường)',
    'qr.cart.title': 'Món đã chọn',
    'qr.cart.total': 'Tạm tính',
    'qr.categories': 'Danh mục món',
    'qr.decrease': 'Giảm số lượng',
    'qr.emptyMenu': 'Thực đơn đang được cập nhật.',
    'qr.error': 'Không gửi được đơn. Vui lòng thử lại hoặc gọi nhân viên.',
    'qr.failure.optionsChanged': 'Một số tuỳ chọn vừa hết hoặc đã thay đổi. Vui lòng chọn lại cho món được đánh dấu.',
    'qr.failure.soldOut': 'Một số món vừa hết và đã được bỏ khỏi danh sách.',
    'qr.failure.tableNotOpen': 'Bàn chưa được mở. Vui lòng gọi nhân viên để bắt đầu gọi món.',
    'qr.failure.tooMany': 'Bạn đang có nhiều đơn chờ xác nhận. Vui lòng đợi nhân viên trong giây lát.',
    'qr.failure.tooManyItems': 'Mỗi lần gọi tối đa {count} món.',
    'qr.inOrder': 'Đã chọn {count}',
    'qr.increase': 'Tăng số lượng',
    'qr.invalidLink.description': 'Vui lòng nhờ nhân viên hỗ trợ hoặc quét lại mã trên bàn.',
    'qr.invalidLink.title': 'Mã QR không hợp lệ',
    'qr.landing.description': 'Quét mã QR trên bàn để xem thực đơn và gọi món.',
    'qr.landing.title': 'Gọi món bằng mã QR',
    'qr.live.announce': 'Đơn {code}: {status}',
    'qr.live.item.pending': 'Đang chờ',
    'qr.live.item.preparing': 'Đang làm',
    'qr.live.item.ready': 'Đã xong',
    'qr.live.item.served': 'Đã phục vụ',
    'qr.live.item.voided': 'Đã bỏ',
    'qr.live.order': 'Đơn {code}',
    'qr.live.stage.awaitingPayment': 'Chờ thanh toán',
    'qr.live.stage.cancelled': 'Đã huỷ',
    'qr.live.stage.confirming': 'Chờ nhân viên xác nhận',
    'qr.live.stage.paid': 'Đã thanh toán',
    'qr.live.stage.preparing': 'Đang chế biến',
    'qr.live.stage.ready': 'Sẵn sàng phục vụ',
    'qr.live.stage.sent': 'Đã gửi bếp',
    'qr.live.stage.served': 'Đã phục vụ',
    'qr.live.title': 'Đơn của bạn',
    'qr.menu': 'Thực đơn',
    'qr.noteLabel': 'Ghi chú cho {name}',
    'qr.options.add': 'Thêm',
    'qr.options.change': 'Đổi tuỳ chọn cho {name}',
    'qr.options.empty': 'Món này hiện không có tuỳ chọn.',
    'qr.options.invalid': 'Tuỳ chọn này vừa hết hoặc đã thay đổi — chạm để chọn lại.',
    'qr.options.label': 'Tuỳ chọn',
    'qr.options.none': 'Không chọn',
    'qr.options.noneChosen': 'Chưa chọn tuỳ chọn',
    'qr.options.quantity': 'Số lượng',
    'qr.options.rule.exactly': 'Bắt buộc · chọn {min}',
    'qr.options.rule.optional': 'Không bắt buộc · tối đa {max}',
    'qr.options.rule.optionalOne': 'Không bắt buộc · tối đa 1',
    'qr.options.rule.range': 'Bắt buộc · chọn {min}–{max}',
    'qr.options.soldOut': 'Đã hết',
    'qr.options.update': 'Cập nhật',
    'qr.priceNote': 'Giá cuối cùng do quán xác nhận khi nhận đơn.',
    'qr.service.billSent': 'Đã gửi yêu cầu lấy hoá đơn.',
    'qr.service.callStaff': 'Gọi nhân viên',
    'qr.service.cooldown': 'Bạn vừa gửi yêu cầu. Vui lòng đợi một chút.',
    'qr.service.failed': 'Không gửi được yêu cầu. Vui lòng thử lại.',
    'qr.service.requestBill': 'Xin hoá đơn',
    'qr.service.sending': 'Đang gửi…',
    'qr.service.staffOffline': 'Hiện không có thiết bị nhân viên kết nối. Vui lòng nhờ người gần đó hỗ trợ.',
    'qr.service.staffSent': 'Đã báo nhân viên.',
    'qr.service.tableNotOpen': 'Bàn chưa được mở. Vui lòng nhờ nhân viên hỗ trợ.',
    'qr.soldOut': 'Hết món',
    'qr.submit': 'Gửi gọi món',
    'qr.submitted.code': 'Mã đơn: {code}',
    'qr.submitted.confirmed': 'Quán đã nhận đơn của bạn.',
    'qr.submitted.orderMore': 'Gọi thêm món',
    'qr.submitted.pending': 'Nhân viên sẽ xác nhận đơn của bạn trong giây lát.',
    'qr.submitted.title': 'Đã gửi gọi món!',
    'qr.submitting': 'Đang gửi…',
    'qr.table': 'Bàn {table}',
    'qr.title': 'Gọi món tại bàn',
    'qr.unavailable.description': 'Vui lòng gọi nhân viên để được phục vụ.',
    'qr.unavailable.title': 'Tạm ngưng nhận đơn qua QR',
    'qr.viewCart': 'Xem món đã chọn',
    'qr.voice.addToCart': 'Thêm vào món đã chọn',
    'qr.voice.added.one': 'Đã thêm {count} món',
    'qr.voice.added.other': 'Đã thêm {count} món',
    'qr.voice.blocked': 'Micro đang bị chặn. Hãy cho phép trang này dùng micro trong cài đặt trình duyệt, hoặc gõ món bên dưới.',
    'qr.voice.open': 'Nói để gọi món',
    'qr.voice.optionsHint': 'Tuỳ chọn được chọn sẵn — bạn có thể đổi khi xem lại món đã chọn.',
    'qr.voice.privacy': 'Trình duyệt chuyển giọng nói thành chữ (có thể qua dịch vụ trực tuyến của trình duyệt). Chỉ phần chữ được gửi đi để tìm món và không được lưu lại.',
    'qr.voice.unsupported': 'Trình duyệt này chưa hỗ trợ nhận giọng nói — bạn có thể gõ món vào ô bên dưới.',
    'qrOrderingPage.empty': 'Hôm nay chưa có đơn QR.',
    'qrOrderingPage.hint': 'Khách quét mã trên bàn, gọi món bằng điện thoại và nhân viên xác nhận lượt gọi.',
    'qrOrderingPage.manageTables': 'Quản lý bàn',
    'qrOrderingPage.pending': 'Chờ xác nhận',
    'qrOrderingPage.pendingHint': 'Xác nhận các lượt này trên app thu ngân hoặc phục vụ.',
    'qrOrderingPage.printCodes': 'In mã QR',
    'qrOrderingPage.settings': 'Cài đặt gọi món QR',
    'qrOrderingPage.steps.confirm': 'Nhân viên xác nhận lượt gọi trên app thu ngân hoặc phục vụ; phiếu bếp sẽ được in.',
    'qrOrderingPage.steps.pay': 'Khách gọi tính tiền hoặc chuyển khoản ngay trên trang đó.',
    'qrOrderingPage.steps.print': 'In mỗi bàn một thẻ QR và đặt lên bàn.',
    'qrOrderingPage.steps.scan': 'Khách quét mã, chọn món và gửi đơn.',
    'qrOrderingPage.steps.title': 'Cách hoạt động',
    'qrOrderingPage.title': 'Gọi món QR',
    'qrOrderingPage.today': 'Đơn QR hôm nay',
    'qrOrderingPage.viewOrders': 'Xem tất cả đơn',
    'qrPrint.back': 'Về sơ đồ bàn',
    'qrPrint.count.one': '{count} mã QR · {branch}',
    'qrPrint.count.other': '{count} mã QR · {branch}',
    'qrPrint.description': 'Mỗi thẻ chứa mã QR riêng của một bàn. In khổ A4 (6 thẻ mỗi trang) rồi cắt theo đường viền nét đứt.',
    'qrPrint.empty': 'Không có bàn đang sử dụng nào để in mã.',
    'qrPrint.missing.one': '{count} bàn chưa có mã QR để in: {names}.',
    'qrPrint.missing.other': '{count} bàn chưa có mã QR để in: {names}.',
    'qrPrint.notConfigured': 'Chưa cấu hình địa chỉ trang gọi món (ORDER_WEB_ORIGIN) nên chưa in được mã QR. Hãy liên hệ người quản trị hệ thống.',
    'qrPrint.print': 'In',
    'qrPrint.qrLabel': 'Mã QR gọi món của bàn {table}',
    'qrPrint.secret': 'Mỗi mã QR là chìa khoá gọi món của đúng bàn đó: chỉ dán tại bàn, không chụp gửi ra ngoài. Nếu mã bị lộ, hãy tạo mã mới trong sơ đồ bàn.',
    'qrPrint.title': 'In mã QR gọi món',
    'quote.accept': 'Chấp nhận báo giá',
    'quote.accepted': 'Đã chấp nhận báo giá',
    'quote.busy': 'Không kết nối được hoặc quá nhiều yêu cầu. Thử tải lại sau.',
    'quote.confirm': 'Tôi đã xem các hạng mục và đồng ý với phiên bản báo giá này.',
    'quote.connection': 'Không kết nối được. Tải lại để kiểm tra.',
    'quote.expires': 'Link hết hạn',
    'quote.hint': 'Chấp nhận báo giá không phải là thanh toán. Không gửi thông tin ngân hàng hoặc hồ sơ sức khoẻ tại đây.',
    'quote.invalid': 'Link hết hạn hoặc báo giá đã thay đổi. Xin một link mới.',
    'quote.unavailable': 'Báo giá không khả dụng',
    'quote.uncertain': 'Chưa xác định kết quả. Tải lại để kiểm tra trước khi thử lại.',
    'quote.version': 'Phiên bản',
    'reports.apply': 'Xem báo cáo',
    'reports.collections': 'Tiền thực thu',
    'reports.description': 'Tiền thực thu theo ngày, phương thức và ca. Món bán chạy chỉ tính đơn đã thanh toán đủ. Ngày tính theo múi giờ chi nhánh.',
    'reports.export': 'Xuất CSV',
    'reports.exportFailed': 'Không thể xuất báo cáo. Kiểm tra quyền truy cập và kết nối rồi thử lại.',
    'reports.from': 'Từ ngày',
    'reports.invalidRange': 'Chọn chi nhánh được phép và khoảng thời gian từ 1 đến 93 ngày.',
    'reports.shifts': 'Thực thu theo ca',
    'reports.title': 'Báo cáo bán hàng',
    'reports.to': 'Đến ngày',
    'reports.topProducts': 'Món bán chạy · đơn đã thanh toán',
    'roleEditor.clearGroup': 'Bỏ chọn nhóm',
    'roleEditor.create': 'Tạo vai trò',
    'roleEditor.created': 'Đã tạo vai trò {name}.',
    'roleEditor.custom': 'Tuỳ chỉnh',
    'roleEditor.delete': 'Xoá vai trò',
    'roleEditor.deleteDescription': 'Vai trò sẽ bị xoá vĩnh viễn. Thao tác này không thể hoàn tác.',
    'roleEditor.deleteTitle': 'Xoá vai trò {name}?',
    'roleEditor.deleted': 'Đã xoá vai trò {name}.',
    'roleEditor.description': 'Vai trò mẫu của hệ thống chỉ xem được. Nhân bản một vai trò mẫu để tạo vai trò riêng phù hợp với quán.',
    'roleEditor.discard': 'Bỏ thay đổi',
    'roleEditor.discardDescription': 'Những thay đổi bạn vừa làm với vai trò này sẽ bị mất.',
    'roleEditor.discardTitle': 'Bỏ các thay đổi chưa lưu?',
    'roleEditor.duplicate': 'Nhân bản',
    'roleEditor.duplicateName': '{name} (bản sao)',
    'roleEditor.granted': 'được phép',
    'roleEditor.holdersOutOfReach': 'Vai trò này đang được gán cho người ngoài phạm vi quản lý của bạn (chi nhánh khác hoặc nhiều quyền hơn), nên bạn không sửa được quyền của nó.',
    'roleEditor.inUse': 'Đang gán cho {count} nhân viên — hãy đổi vai trò của họ trước khi xoá.',
    'roleEditor.listLabel': 'Danh sách vai trò',
    'roleEditor.members': 'Đang gán: {count}',
    'roleEditor.moduleOff': 'Tính năng đang tắt',
    'roleEditor.name': 'Tên vai trò',
    'roleEditor.nameHint': 'Tên dễ hiểu và không trùng với vai trò khác, để tránh gán nhầm.',
    'roleEditor.nameRequired': 'Nhập tên vai trò.',
    'roleEditor.newRole': 'Vai trò mới',
    'roleEditor.notEditable': 'Vai trò này có quyền vượt quá quyền của bạn nên bạn không sửa được.',
    'roleEditor.notGranted': 'không được phép',
    'roleEditor.notYours': 'Bạn không có quyền này nên không thể cấp cho người khác.',
    'roleEditor.permissionCount': '{count}/{total} quyền',
    'roleEditor.permissions': 'Quyền',
    'roleEditor.readOnly': 'Vai trò mẫu chỉ để xem. Nhân bản để tạo bản tuỳ chỉnh.',
    'roleEditor.saved': 'Đã lưu vai trò {name}.',
    'roleEditor.selectGroup': 'Chọn cả nhóm',
    'roleEditor.sensitive': 'Nhạy cảm',
    'roleEditor.sensitiveHint': 'Quyền nhạy cảm (tiền, bảo mật) cần bạn xác nhận lại mật khẩu khi cấp.',
    'roleEditor.system': 'Mẫu hệ thống',
    'roleEditor.title': 'Vai trò & quyền',
    'roleEditor.unsaved': 'Có thay đổi chưa lưu',
    'roles.cashier': 'Thu ngân',
    'roles.kitchen': 'Bếp / Bar',
    'roles.manager': 'Quản lý',
    'roles.owner': 'Chủ quán',
    'roles.waiter': 'Phục vụ',
    'settings.appearance.description': 'Tuỳ chọn được lưu trên trình duyệt này.',
    'settings.appearance.title': 'Giao diện & ngôn ngữ',
    'settings.texts.custom': 'Văn bản tuỳ chỉnh',
    'settings.texts.default': 'Mặc định',
    'settings.texts.description': 'Đổi tên nhãn theo cách gọi của quán (VD: “Bàn” → “Phòng”). Chỉ nhận văn bản thuần; nội dung thanh toán và đăng nhập được khoá để chống giả mạo.',
    'settings.texts.editingLocale': 'Ngôn ngữ đang sửa',
    'settings.texts.key': 'Khoá',
    'settings.texts.locked': 'Đã khoá',
    'settings.texts.noResults': 'Không có văn bản phù hợp',
    'settings.texts.onlyCustom': 'Chỉ mục đã tuỳ chỉnh',
    'settings.texts.ownerOnly': 'Chỉ chủ quán',
    'settings.texts.placeholdersHint': 'Giữ nguyên biến: {placeholders}',
    'settings.texts.saved': 'Đã lưu {count} thay đổi',
    'settings.texts.searchPlaceholder': 'Tìm theo khoá hoặc nội dung…',
    'settings.texts.title': 'Tuỳ chỉnh văn bản',
    'settings.texts.unsaved': '{count} thay đổi chưa lưu',
    'setup.branches': 'Tạo chi nhánh',
    'setup.branchesHint': 'Có ít nhất một chi nhánh đang hoạt động.',
    'setup.done': 'Hoàn tất',
    'setup.menu': 'Tạo thực đơn',
    'setup.menuHint': 'Có ít nhất một món đang bán trong danh mục đang dùng.',
    'setup.payments': 'Kích hoạt thanh toán ngân hàng',
    'setup.paymentsHint': 'Có tài khoản nhận tiền đã duyệt, đang dùng được cho VietQR.',
    'setup.pending': 'Chưa hoàn tất',
    'setup.progress': 'Đã xong {completed}/{total} bước · {percent}%',
    'setup.register': 'Kích hoạt máy POS',
    'setup.registerHint': 'Ghép một máy POS hoạt động để thu tiền.',
    'setup.scope': 'Dựa trên dữ liệu đã lưu ở chi nhánh bạn được truy cập. Chỉ hiện bước bạn được quản lý; không phải chứng nhận quán đã sẵn sàng kinh doanh.',
    'setup.staff': 'Thêm đồng đội',
    'setup.staffHint': 'Tuỳ chọn với quán một người: thêm một tài khoản nhân viên hoạt động.',
    'setup.tables': 'Thiết lập bàn và QR',
    'setup.tablesHint': 'Mỗi chi nhánh được truy cập có bàn hoạt động; in lại được QR nếu bật gọi món QR.',
    'setup.title': 'Thiết lập ban đầu',
    'setup.unavailable': 'Chưa kiểm tra được bước này. Mở màn hình để kiểm tra quyền và thử lại.',
    'sharedScheduling.active': 'Đang hoạt động',
    'sharedScheduling.addAppointment': 'Đặt lịch hẹn',
    'sharedScheduling.addCustomer': 'Thêm khách hàng',
    'sharedScheduling.addResource': 'Thêm tài nguyên',
    'sharedScheduling.addWindow': 'Thêm khung giờ',
    'sharedScheduling.allResources': 'Mọi tài nguyên',
    'sharedScheduling.apply': 'Áp dụng bộ lọc',
    'sharedScheduling.appointmentsHint': 'Danh sách lịch đã lưu thực tế, không phải lịch minh hoạ. Phân trang theo thứ tự tạo; lọc khoảng thời gian và tải lại để xem thay đổi.',
    'sharedScheduling.availability': 'Khung giờ làm',
    'sharedScheduling.bookingPermissions': 'Đặt và dời lịch còn cần customer.view và resource.view. Bạn vẫn đổi được trạng thái nếu có appointment.edit.',
    'sharedScheduling.branch': 'Chi nhánh',
    'sharedScheduling.changeStatus': 'Đổi trạng thái',
    'sharedScheduling.checkWindows': 'Kiểm tra khung giờ làm trước khi đặt lịch:',
    'sharedScheduling.confirmStatus': 'Đổi lịch sang "{status}"? Không thể hoàn tác.',
    'sharedScheduling.consentLabel': 'Khách đã đồng ý nhận tin nhắn. Không đánh dấu nếu chưa có sự đồng ý.',
    'sharedScheduling.consentUpdated': 'Lần đổi đồng ý nhận tin gần nhất (UTC)',
    'sharedScheduling.consented': 'Đồng ý nhận tin',
    'sharedScheduling.currentStatus': 'Trạng thái hiện tại',
    'sharedScheduling.customer': 'Khách hàng',
    'sharedScheduling.customerDetails': 'Chi tiết khách hàng',
    'sharedScheduling.customerSearchHint': 'Hiển thị tối đa 20 khách phù hợp. Nhập tên hoặc số điện thoại cụ thể hơn để tìm tiếp.',
    'sharedScheduling.customersHint': 'Tìm theo tên không dấu hoặc số điện thoại. Hồ sơ khách dùng chung giữa các chi nhánh của tài khoản.',
    'sharedScheduling.day': 'Ngày',
    'sharedScheduling.deactivateHint': 'Ngừng hoạt động vẫn giữ lịch sử. Cần huỷ hoặc hoàn thành các lịch đã đặt và đã đến trước khi tắt.',
    'sharedScheduling.details': 'Xem / sửa',
    'sharedScheduling.deviceTimeWarning': 'Múi giờ chi nhánh là {timezone}. Nếu thiết bị đặt múi giờ khác, giờ hiển thị sẽ lệch với giờ chi nhánh.',
    'sharedScheduling.duration': 'Thời lượng',
    'sharedScheduling.edit': 'Sửa',
    'sharedScheduling.editResource': 'Sửa tài nguyên',
    'sharedScheduling.endsAt': 'Kết thúc (kèm độ lệch múi giờ)',
    'sharedScheduling.errors.ambiguous_or_missing_local_time': 'Giờ tại chi nhánh bị thiếu hoặc lặp do chuyển giờ mùa hè. Hãy chọn giờ khác.',
    'sharedScheduling.errors.appointment_not_booked': 'Chỉ dời được lịch ở trạng thái đã đặt. Tải lại để xem trạng thái hiện tại.',
    'sharedScheduling.errors.appointment_not_started': 'Chưa đến giờ bắt đầu nên chưa thể đánh dấu vắng mặt.',
    'sharedScheduling.errors.appointment_overlap': 'Tài nguyên đã có lịch trong khoảng này. Chọn giờ hoặc tài nguyên khác.',
    'sharedScheduling.errors.availability_has_appointments': 'Khung giờ mới sẽ để lịch đang hoạt động nằm ngoài giờ làm. Giữ khung cũ hoặc dời lịch trước.',
    'sharedScheduling.errors.customer_phone_taken': 'Đã có khách dùng số điện thoại này. Hãy tìm hồ sơ hiện có.',
    'sharedScheduling.errors.export_limit_exceeded': 'Xuất JSON hỗ trợ tối đa 5.000 khách. Tài khoản hiện vượt giới hạn này.',
    'sharedScheduling.errors.invalid_appointment_transition': 'Không được chuyển sang trạng thái này. Tải lại lịch hẹn mới nhất.',
    'sharedScheduling.errors.membership_unavailable': 'Gói tập hết hạn, bảo lưu, chưa bắt đầu hoặc hết buổi. Tải lại và chọn gói còn hiệu lực.',
    'sharedScheduling.errors.outside_resource_availability': 'Lịch hẹn phải nằm trọn trong một khung giờ làm.',
    'sharedScheduling.errors.resource_has_appointments': 'Tài nguyên còn lịch đã đặt hoặc đã đến. Huỷ hoặc hoàn thành các lịch đó trước.',
    'sharedScheduling.errors.resource_inactive': 'Tài nguyên đã ngừng hoạt động. Chọn tài nguyên đang hoạt động.',
    'sharedScheduling.errors.resource_name_taken': 'Chi nhánh đã có tài nguyên trùng tên.',
    'sharedScheduling.errors.stale_version': 'Bản ghi đã được người khác sửa. Thay đổi của bạn chưa được lưu. Bỏ biểu mẫu và tải lại phiên bản mới.',
    'sharedScheduling.errors.treatment_package_unavailable': 'Gói đã hết hạn hoặc hết buổi. Tải lại và chọn gói khác.',
    'sharedScheduling.export': 'Xuất JSON',
    'sharedScheduling.firstPage': 'Trang đầu',
    'sharedScheduling.inactive': 'Ngừng hoạt động',
    'sharedScheduling.invalidRange': 'Nhập khoảng hợp lệ không quá 31 ngày, cả hai mốc đều kèm độ lệch múi giờ.',
    'sharedScheduling.kind': 'Loại tài nguyên',
    'sharedScheduling.kinds.chair': 'Ghế',
    'sharedScheduling.kinds.equipment': 'Thiết bị',
    'sharedScheduling.kinds.person': 'Người',
    'sharedScheduling.kinds.room': 'Phòng',
    'sharedScheduling.loading': 'Đang tải…',
    'sharedScheduling.minutes': '{count} phút',
    'sharedScheduling.mobileHint': 'Lịch trong một ngày, giờ hiển thị theo giờ thiết bị. Danh sách tự làm mới khi có thay đổi; bấm tải lại nếu mất kết nối.',
    'sharedScheduling.name': 'Tên',
    'sharedScheduling.nav.appointments': 'Lịch hẹn',
    'sharedScheduling.nav.customers': 'Khách hàng',
    'sharedScheduling.nav.resources': 'Tài nguyên',
    'sharedScheduling.newStatus': 'Trạng thái mới',
    'sharedScheduling.nextDay': 'Ngày sau',
    'sharedScheduling.nextPage': 'Trang tiếp',
    'sharedScheduling.noActiveResources': 'Chưa có tài nguyên đang hoạt động. Nhờ quản lý thêm tài nguyên và khung giờ làm trên trang quản trị.',
    'sharedScheduling.noAppointments': 'Không có lịch đã lưu trong khoảng này.',
    'sharedScheduling.noBranch': 'Chưa có chi nhánh đang hoạt động trong quyền truy cập. Nhờ chủ tài khoản phân chi nhánh hoặc tạo mới.',
    'sharedScheduling.noConsent': 'Chưa đồng ý nhận tin',
    'sharedScheduling.noCustomers': 'Không tìm thấy khách. Thử từ khoá khác hoặc thêm khách mới.',
    'sharedScheduling.noResources': 'Chi nhánh chưa có tài nguyên. Thêm tài nguyên rồi tạo khung giờ làm.',
    'sharedScheduling.noWindows': 'Chưa có khung giờ làm: tài nguyên chưa nhận được lịch hẹn.',
    'sharedScheduling.notes': 'Ghi chú',
    'sharedScheduling.offsetHint': 'Nhập đủ ngày giờ, giây và độ lệch múi giờ, ví dụ 2027-01-15T09:00:00+07:00 hoặc 2027-01-15T02:00:00Z. Không tự suy ra múi giờ thiết bị.',
    'sharedScheduling.online': 'Khách đặt online',
    'sharedScheduling.phone': 'Số điện thoại',
    'sharedScheduling.phoneHint': 'Số Việt Nam như 0912345678 được lưu thành +84912345678. Số nước khác cần dấu + và mã quốc gia.',
    'sharedScheduling.pickDay': 'Chọn ngày',
    'sharedScheduling.previousDay': 'Ngày trước',
    'sharedScheduling.rangeHint': 'Lọc tối đa 31 ngày bằng ngày giờ đầy đủ kèm độ lệch múi giờ. Khoảng ban đầu là hôm nay theo UTC. Giờ hiển thị theo múi giờ chi nhánh, kèm mốc UTC bên dưới.',
    'sharedScheduling.readOnly': 'Bạn chỉ có quyền xem. Thay đổi cần quyền riêng.',
    'sharedScheduling.refresh': 'Tải lại dữ liệu đã lưu',
    'sharedScheduling.reloadDiscard': 'Bỏ thay đổi và tải lại',
    'sharedScheduling.removeWindow': 'Bỏ khung giờ',
    'sharedScheduling.reschedule': 'Dời lịch',
    'sharedScheduling.resource': 'Tài nguyên',
    'sharedScheduling.resourcesHint': 'Quản lý người, phòng, ghế và thiết bị. Cần tạo khung giờ làm trước khi nhận lịch hẹn.',
    'sharedScheduling.saved': 'Đã lưu.',
    'sharedScheduling.search': 'Tìm kiếm',
    'sharedScheduling.searchCustomer': 'Tìm khách theo tên hoặc số điện thoại',
    'sharedScheduling.selectCustomer': 'Chọn khách hàng',
    'sharedScheduling.selectResource': 'Chọn tài nguyên đang hoạt động',
    'sharedScheduling.startTime': 'Giờ bắt đầu',
    'sharedScheduling.startsAt': 'Bắt đầu (kèm độ lệch múi giờ)',
    'sharedScheduling.statusHint': 'Chỉ đánh dấu vắng sau giờ bắt đầu. Lịch đã hoàn thành, đã huỷ hoặc vắng mặt không mở lại được.',
    'sharedScheduling.statuses.booked': 'Đã đặt',
    'sharedScheduling.statuses.cancelled': 'Đã huỷ',
    'sharedScheduling.statuses.checked_in': 'Đã đến',
    'sharedScheduling.statuses.completed': 'Hoàn thành',
    'sharedScheduling.statuses.no_show': 'Vắng mặt',
    'sharedScheduling.tags': 'Nhãn',
    'sharedScheduling.tagsHint': 'Cách nhau bằng dấu phẩy. Tối đa 20 nhãn, mỗi nhãn 40 ký tự; không nhận nhãn trùng.',
    'sharedScheduling.timezone': 'Múi giờ chi nhánh: {timezone}',
    'sharedScheduling.today': 'Hôm nay',
    'sharedScheduling.unknownCustomer': 'Khách chưa tải được',
    'sharedScheduling.unknownOutcome': 'Mất kết nối nên chưa rõ lịch đã lưu hay chưa. Tải lại danh sách để kiểm tra trước khi đặt lại.',
    'sharedScheduling.unknownResource': 'Tài nguyên không xem được',
    'sharedScheduling.version': 'Phiên bản {version}',
    'sharedScheduling.window': 'Khung giờ {number}',
    'sharedScheduling.windowsHint': 'Khung giờ gắn ngày cụ thể, không tự lặp. Lưu sẽ thay toàn bộ khung giờ. Tối đa 100 khung không chồng nhau, mỗi khung không quá 31 ngày; lịch đang hoạt động phải còn nằm trong khung.',
    'shifts.blindCountHint': 'Đếm tiền trong két trước — hệ thống chỉ hiện số dự kiến sau khi đóng ca.',
    'shifts.close': 'Đóng ca',
    'shifts.closed': 'Đã đóng ca',
    'shifts.countedCash': 'Tiền đếm thực tế',
    'shifts.difference': 'Chênh lệch',
    'shifts.expectedCash': 'Tiền theo hệ thống',
    'shifts.open': 'Mở ca',
    'shifts.openingCash': 'Tiền đầu ca',
    'shifts.saveFailed': 'Không thể lưu ca. Kiểm tra kết nối, ca đang mở và phiếu thu/chi chờ duyệt rồi thử lại.',
    'shiftsPage.balanced': 'Khớp',
    'shiftsPage.blind': 'Ẩn đến khi đếm',
    'shiftsPage.columns.by': 'Thu ngân',
    'shiftsPage.columns.closed': 'Đóng lúc',
    'shiftsPage.columns.counted': 'Đếm được',
    'shiftsPage.columns.difference': 'Chênh lệch',
    'shiftsPage.columns.expected': 'Dự kiến',
    'shiftsPage.columns.opened': 'Mở lúc',
    'shiftsPage.columns.opening': 'Tiền đầu ca',
    'shiftsPage.columns.receipts': 'Đã thu',
    'shiftsPage.empty': 'Không có ca nào trong khoảng này.',
    'shiftsPage.from': 'Từ ngày',
    'shiftsPage.hint': 'Các ca thu ngân mở trong khoảng ngày đã chọn. Tiền dự kiến chỉ hiện sau khi thu ngân đã đếm.',
    'shiftsPage.invalidRange': 'Chọn khoảng tối đa 31 ngày, ngày bắt đầu trước ngày kết thúc.',
    'shiftsPage.openNow': '{count} ca đang mở',
    'shiftsPage.over': 'Thừa {amount}',
    'shiftsPage.short': 'Thiếu {amount}',
    'shiftsPage.status.closed': 'Đã đóng',
    'shiftsPage.status.open': 'Đang mở',
    'shiftsPage.title': 'Ca làm việc',
    'shiftsPage.to': 'Đến ngày',
    'staff.actions.disable': 'Khoá tài khoản',
    'staff.actions.edit': 'Sửa',
    'staff.actions.enable': 'Mở khoá',
    'staff.actions.more': 'Thao tác khác cho {name}',
    'staff.actions.resetPassword': 'Đặt lại mật khẩu',
    'staff.add': 'Thêm nhân viên',
    'staff.columns.actions': 'Thao tác',
    'staff.columns.branches': 'Chi nhánh',
    'staff.columns.member': 'Nhân viên',
    'staff.columns.roles': 'Vai trò',
    'staff.columns.status': 'Trạng thái',
    'staff.description': 'Tạo tài khoản đăng nhập, gán vai trò và chi nhánh làm việc. Nhân viên nghỉ việc được khoá tài khoản thay vì xoá, để giữ nguyên lịch sử.',
    'staff.disable.confirm': 'Khoá tài khoản',
    'staff.disable.description': '{name} sẽ bị đăng xuất khỏi mọi thiết bị ngay lập tức và không thể đăng nhập. Lịch sử đơn hàng và ca làm vẫn được giữ nguyên.',
    'staff.disable.done': 'Đã khoá tài khoản {name}.',
    'staff.disable.title': 'Khoá tài khoản {name}?',
    'staff.empty': 'Không có nhân viên phù hợp.',
    'staff.enable.confirm': 'Mở khoá',
    'staff.enable.description': '{name} sẽ đăng nhập lại được với các vai trò hiện có.',
    'staff.enable.done': 'Đã mở khoá tài khoản {name}.',
    'staff.enable.title': 'Mở khoá tài khoản {name}?',
    'staff.filter.active': 'Đang hoạt động',
    'staff.filter.all': 'Tất cả',
    'staff.filter.disabled': 'Đã khoá',
    'staff.filter.label': 'Lọc theo trạng thái',
    'staff.form.account': 'Tài khoản',
    'staff.form.allBranches': 'Tất cả chi nhánh',
    'staff.form.allBranchesHint': 'Bao gồm cả chi nhánh mở sau này.',
    'staff.form.branches': 'Chi nhánh làm việc',
    'staff.form.branchesRequired': 'Chọn ít nhất một chi nhánh.',
    'staff.form.copied': 'Đã sao chép',
    'staff.form.copy': 'Sao chép',
    'staff.form.create': 'Tạo tài khoản',
    'staff.form.createTitle': 'Thêm nhân viên',
    'staff.form.created': 'Đã tạo tài khoản cho {name}.',
    'staff.form.displayName': 'Tên hiển thị',
    'staff.form.displayNameHint': 'Tên in trên hoá đơn, phiếu bếp và nhật ký hoạt động.',
    'staff.form.displayNameRequired': 'Nhập tên hiển thị.',
    'staff.form.editTitle': 'Sửa thông tin {name}',
    'staff.form.generate': 'Tạo mật khẩu ngẫu nhiên',
    'staff.form.password': 'Mật khẩu ban đầu',
    'staff.form.passwordHint': 'Tối thiểu 10 ký tự. Gửi riêng cho nhân viên và nhắc họ đổi sau lần đăng nhập đầu.',
    'staff.form.passwordTooShort': 'Mật khẩu cần tối thiểu 10 ký tự.',
    'staff.form.roleLocked': 'Vượt quá quyền của bạn',
    'staff.form.roles': 'Vai trò',
    'staff.form.rolesHint': 'Quyền của nhân viên là tổng quyền của các vai trò được chọn.',
    'staff.form.rolesRequired': 'Chọn ít nhất một vai trò.',
    'staff.form.save': 'Lưu thay đổi',
    'staff.form.sensitiveRole': 'Có quyền nhạy cảm',
    'staff.form.someBranches': 'Chỉ chi nhánh được chọn',
    'staff.form.updated': 'Đã lưu thay đổi của {name}.',
    'staff.form.username': 'Tên đăng nhập',
    'staff.form.usernameHint': '3–40 ký tự: chữ thường không dấu, số, dấu chấm, gạch dưới, gạch ngang. Không đổi được sau khi tạo.',
    'staff.form.usernameInvalid': 'Tên đăng nhập chỉ gồm chữ thường không dấu, số và . _ - (3–40 ký tự).',
    'staff.locked.self': 'Đây là tài khoản của bạn — nhờ người có quyền cao hơn thay đổi.',
    'staff.locked.selfShort': 'Tài khoản của bạn',
    'staff.locked.stronger': 'Tài khoản này có quyền cao hơn bạn hoặc làm ở chi nhánh khác.',
    'staff.locked.strongerShort': 'Ngoài quyền của bạn',
    'staff.reset.confirm': 'Đặt lại mật khẩu',
    'staff.reset.description': '{name} sẽ bị đăng xuất khỏi mọi thiết bị ngay. Gửi mật khẩu mới cho họ qua kênh riêng.',
    'staff.reset.done': 'Đã đặt lại mật khẩu. {name} cần đăng nhập lại bằng mật khẩu mới.',
    'staff.reset.password': 'Mật khẩu mới',
    'staff.reset.title': 'Đặt lại mật khẩu cho {name}',
    'staff.searchPlaceholder': 'Tìm theo tên hoặc tên đăng nhập',
    'staff.status.active': 'Đang hoạt động',
    'staff.status.disabled': 'Đã khoá',
    'staff.title': 'Nhân viên',
    'staff.total': 'Hiển thị {shown}/{total} nhân viên',
    'staff.unknownBranch': 'Chi nhánh đã đóng',
    'staff.you': 'Bạn',
    'tableScan.action': 'Quét QR mở bàn',
    'tableScan.camera': 'Dùng camera',
    'tableScan.cameraFailed': 'Camera không dùng được hoặc chưa được cấp quyền',
    'tableScan.confirmHint': 'Bàn {table} · {branch}. Chưa gọi món cho đến khi bạn kiểm tra và bấm gửi.',
    'tableScan.confirmTitle': 'Mở đúng bàn này?',
    'tableScan.failed': 'Chưa tìm được bàn. Kiểm tra kết nối rồi thử lại.',
    'tableScan.invalid': 'Quét QR bàn hoặc dán đường dẫn bàn hợp lệ.',
    'tableScan.lookup': 'Tìm bàn',
    'tableScan.notFound': 'QR đã vô hiệu hoặc thuộc quán/chi nhánh khác. Kiểm tra chi nhánh đang chọn.',
    'tableScan.open': 'Mở bàn',
    'tableScan.pasteHint': 'Hoặc dán đường dẫn QR của bàn',
    'tableScan.privacy': 'Hình ảnh chỉ xử lý trên máy, không lưu lại.',
    'tables.allAreas': 'Tất cả khu vực',
    'tables.empty': 'Chưa có bàn. Nhờ quản lý thiết lập sơ đồ bàn.',
    'tables.merge': 'Gộp bàn',
    'tables.open': 'Mở bàn',
    'tables.seats.one': '{count} chỗ',
    'tables.seats.other': '{count} chỗ',
    'tables.status.available': 'Trống',
    'tables.status.awaiting_payment': 'Chờ thanh toán',
    'tables.status.occupied': 'Đang phục vụ',
    'tables.status.reserved': 'Đã đặt',
    'tables.transfer': 'Chuyển bàn',
    'terms.appointment': 'Lịch hẹn',
    'terms.appointments': 'Lịch hẹn',
    'terms.client': 'Khách hàng',
    'terms.clients': 'Khách hàng',
    'terms.project': 'Dự án',
    'terms.resource': 'Tài nguyên',
    'terms.resources': 'Tài nguyên',
    'terms.site': 'Cơ sở',
    'terms.staff': 'Nhân viên',
    'treatmentPackages.appointmentId': 'Mã lịch hẹn',
    'treatmentPackages.customerPermission': 'Bán gói còn cần quyền xem khách hàng.',
    'treatmentPackages.empty': 'Chi nhánh chưa bán gói nào.',
    'treatmentPackages.expiresOn': 'Ngày hết hạn (không bắt buộc)',
    'treatmentPackages.hint': 'Bán trước số buổi và chọn gói khi khách đến. Số buổi được cập nhật nguyên tử trong cơ sở dữ liệu.',
    'treatmentPackages.invalid': 'Kiểm tra khách hàng, tên gói, số buổi, giá và ngày hết hạn.',
    'treatmentPackages.name': 'Tên gói',
    'treatmentPackages.nav': 'Gói liệu trình',
    'treatmentPackages.noPackage': 'Đánh dấu đã đến, không dùng gói',
    'treatmentPackages.packages': 'Gói đã bán',
    'treatmentPackages.price': 'Giá (VND)',
    'treatmentPackages.refundConfirm': 'Kiểm tra lý do. Duyệt sẽ cộng lại một buổi; quyết định không thể đổi.',
    'treatmentPackages.refundHint': 'Huỷ lịch không tự hoàn buổi. Mở yêu cầu từ danh sách lịch hẹn; một người khác có quyền phải duyệt.',
    'treatmentPackages.refundReason': 'Lý do hoàn buổi',
    'treatmentPackages.refundSaved': 'Đã gửi yêu cầu. Buổi chỉ được cộng lại khi người khác duyệt.',
    'treatmentPackages.refunds': 'Hoàn buổi',
    'treatmentPackages.requestRefund': 'Yêu cầu hoàn buổi',
    'treatmentPackages.saved': 'Đã ghi nhận bán gói.',
    'treatmentPackages.searchCustomer': 'Tìm khách hàng',
    'treatmentPackages.selectPackage': 'Trừ buổi từ gói',
    'treatmentPackages.sell': 'Bán gói',
    'treatmentPackages.sessions': 'buổi',
    'treatmentPackages.status.active': 'Còn hiệu lực',
    'treatmentPackages.status.exhausted': 'Đã dùng hết',
    'treatmentPackages.status.expired': 'Hết hạn',
    'treatmentPackages.title': 'Gói liệu trình',
    'treatmentPackages.unknown': 'Chưa rõ kết quả. Thử lại đúng phiếu này hoặc tải lại danh sách trước khi bán gói mới.',
    'vietqr.accountName': 'Chủ tài khoản',
    'vietqr.accountNumber': 'Số tài khoản',
    'vietqr.action': 'VietQR',
    'vietqr.approval.approve': 'Duyệt',
    'vietqr.approval.approved': 'Đã duyệt — tài khoản được dùng từ {time}',
    'vietqr.approval.check': 'So ngân hàng, số tài khoản và chủ tài khoản với ứng dụng ngân hàng của bạn. Chỉ duyệt khi chính bạn tạo yêu cầu hoặc đã xác nhận trực tiếp.',
    'vietqr.approval.disableTitle': 'Tắt tài khoản nhận tiền này?',
    'vietqr.approval.disabled': 'Đã tắt tài khoản',
    'vietqr.approval.empty': 'Chưa có tài khoản nhận tiền. Thêm trên trang quản trị.',
    'vietqr.approval.intro': 'Trước khi duyệt, hãy đối chiếu từng yêu cầu với người đã tạo. Duyệt cần mật khẩu của bạn trên thiết bị đã đăng ký này.',
    'vietqr.approval.password': 'Mật khẩu của bạn',
    'vietqr.approval.title': 'Duyệt tài khoản nhận tiền này?',
    'vietqr.bank': 'Ngân hàng',
    'vietqr.changed': 'Lượt đã thay đổi sau khi tạo mã. Tạo mã mới đúng số tiền mới.',
    'vietqr.closed': 'Lượt này không còn mở — đã được thanh toán hoặc chuyển đi. Kiểm tra hoá đơn trước khi thu tiếp.',
    'vietqr.content': 'Nội dung chuyển khoản',
    'vietqr.copied': 'Đã sao chép {field}',
    'vietqr.copy': 'Sao chép {field}',
    'vietqr.expired': 'Mã đã hết hạn. Tạo mã mới trước khi khách chuyển khoản.',
    'vietqr.expiresIn': 'Hết hạn sau {time}',
    'vietqr.failed': 'Không tạo được mã. Kiểm tra kết nối rồi thử lại.',
    'vietqr.hint': 'Đưa khách quét mã này. Mã có sẵn đúng số tiền và tự xác nhận khi tiền về.',
    'vietqr.lateNote': 'Nếu khách đã chuyển, khoản tiền sẽ vào hàng chờ duyệt — đừng thu lại lần nữa.',
    'vietqr.noAccount': 'Chưa có tài khoản nhận tiền nào đang hoạt động. Chủ quán thêm ở mục Tài khoản nhận tiền.',
    'vietqr.offline': 'Mất kết nối — xác nhận sẽ hiện khi app kết nối lại.',
    'vietqr.paid': 'Đã nhận {amount} qua chuyển khoản',
    'vietqr.pickRound': 'Khách thanh toán lượt nào?',
    'vietqr.qrLabel': 'Mã VietQR {amount}',
    'vietqr.renew': 'Tạo mã mới',
    'vietqr.roundDue': 'Lượt {code} · {amount}',
    'vietqr.title': 'VietQR · {table}',
    'vietqr.waiting': 'Đang chờ tiền về…',
    'webPos.freeClose': 'Đóng đơn (0 đồng)',
    'webPos.hint': 'Gọi món, gửi bếp, thu tiền và in phiếu ngay trên trình duyệt — không cần máy POS hay ứng dụng điện thoại.',
    'webPos.kitchenHint': 'Phiếu bếp tự cập nhật vài giây một lần. Mất mạng vẫn bấm được trạng thái; máy tự gửi khi có mạng lại.',
    'webPos.kitchenTitle': 'Màn hình bếp',
    'webPos.needsNetwork': 'Thao tác này cần mạng (thu tiền, huỷ món, giảm giá, chuyển/gộp/tách bàn, xác nhận đơn QR). Hãy thử lại khi có kết nối.',
    'webPos.newTakeaway': 'Đơn mang về mới',
    'webPos.noBranch': 'Tài khoản chưa được gán chi nhánh nào.',
    'webPos.noShift': 'Chưa mở ca — cần mở ca để thu tiền.',
    'webPos.pickTable': 'Chọn bàn hoặc đơn mang về để bắt đầu.',
    'webPos.printBill': 'In tạm tính',
    'webPos.printKitchen': 'In phiếu bếp',
    'webPos.printKitchenAfterSend': 'In phiếu bếp sau khi gửi',
    'webPos.printReceipt': 'In hoá đơn',
    'webPos.qrConfirmed': 'Đã xác nhận đơn {code} và gửi bếp',
    'webPos.qrNew': 'Đơn QR mới',
    'webPos.queueFull': 'Hàng chờ trên máy đã đầy. Kết nối mạng để gửi bớt trước khi thao tác tiếp.',
    'webPos.queued': 'Mất mạng: thao tác đã lưu trên máy này và sẽ tự gửi khi có mạng lại.',
    'webPos.queuedOrder': 'Mất mạng: đơn đã lưu trên máy này và sẽ tự gửi bếp khi có mạng lại.',
    'webPos.refresh': 'Tải lại',
    'webPos.shiftClosed': 'Đã đóng ca · chênh lệch {amount}',
    'webPos.shiftOpenSince': 'Ca mở lúc {time} · đầu ca {amount}',
    'webPos.shiftPending': 'Lệnh mở/đóng ca đang chờ gửi.',
    'webPos.staleData': 'Đang dùng dữ liệu lưu lúc {time}. Trạng thái có thể đã thay đổi.',
    'webPos.sync.attempts': 'Đã thử {count} lần',
    'webPos.sync.discard': 'Bỏ thao tác này',
    'webPos.sync.empty': 'Không có thao tác nào đang chờ.',
    'webPos.sync.failed': '{count} bị từ chối',
    'webPos.sync.hint': 'Đơn gọi món, trạng thái bếp, mở/đóng ca và phiếu thu/chi được giữ trên trình duyệt khi mất mạng và gửi lần lượt khi có mạng lại. Mỗi thao tác có mã chống trùng nên gửi lại không tạo bản sao. Thu tiền, huỷ món, giảm giá, chuyển/gộp/tách bàn và xác nhận đơn QR luôn cần mạng.',
    'webPos.sync.kind.kitchen_update': 'Trạng thái bếp',
    'webPos.sync.kind.order_create': 'Gửi bếp',
    'webPos.sync.kind.shift_close': 'Đóng ca',
    'webPos.sync.kind.shift_open': 'Mở ca',
    'webPos.sync.kind.voucher_create': 'Phiếu thu/chi',
    'webPos.sync.offline': 'Mất kết nối',
    'webPos.sync.online': 'Đã kết nối',
    'webPos.sync.pending': '{count} chờ gửi',
    'webPos.sync.refused': 'Máy chủ từ chối: {reason}',
    'webPos.sync.sendNow': 'Gửi ngay',
    'webPos.sync.syncing': 'Đang đồng bộ…',
    'webPos.sync.title': 'Hàng chờ đồng bộ trên máy này',
    'webPos.tabBill': 'Hoá đơn',
    'webPos.tabOrder': 'Gọi món',
    'webPos.takeawayList': 'Mang về chưa thu',
    'webPos.takeawayPayHint': 'Đơn mang về thu bằng tiền mặt hoặc VietQR.',
    'webPos.title': 'Bán hàng tại quầy',
    'webPos.voucher': 'Phiếu thu/chi',
    'webPos.voucherAmount': 'Số tiền (đ)',
    'webPos.voucherCategory': 'Hạng mục (không bắt buộc)',
    'webPos.voucherIn': 'Phiếu thu',
    'webPos.voucherNeedsShift': 'Cần ca đã mở (đã đồng bộ) để lập phiếu.',
    'webPos.voucherOut': 'Phiếu chi',
    'webPos.voucherReason': 'Lý do',
    'webPos.voucherSent': 'Đã gửi phiếu, chờ quản lý duyệt.',
  },
  'en': {
    'account.description': 'Your sign-in details and security.',
    'account.open': 'Open my account',
    'account.password.confirm': 'Repeat the new password',
    'account.password.current': 'Current password',
    'account.password.description': 'Every other device signed in to this account will be signed out.',
    'account.password.done': 'Password changed. Other devices have been signed out.',
    'account.password.mismatch': 'The two new passwords do not match.',
    'account.password.new': 'New password',
    'account.password.newHint': 'At least 10 characters. A long phrase that is easy for you to remember but hard to guess works best.',
    'account.password.submit': 'Change password',
    'account.password.title': 'Change password',
    'account.password.unchanged': 'The new password must differ from the current one.',
    'account.roles': 'Roles',
    'account.title': 'My account',
    'account.username': 'Username',
    'auditLog.action': 'Action',
    'auditLog.actions.area.created': 'Added area',
    'auditLog.actions.area.deleted': 'Deleted area',
    'auditLog.actions.area.updated': 'Updated area',
    'auditLog.actions.auth.login': 'Signed in',
    'auditLog.actions.auth.login_failed': 'Sign-in failed',
    'auditLog.actions.auth.logout': 'Signed out',
    'auditLog.actions.auth.password_change_failed': 'Password change failed',
    'auditLog.actions.auth.password_changed': 'Changed password',
    'auditLog.actions.auth.reauth_failed': 'Wrong password on re-entry',
    'auditLog.actions.auth.reauthenticated': 'Re-entered password to confirm',
    'auditLog.actions.auth.refresh_reuse_detected': 'Session reuse detected — all devices signed out',
    'auditLog.actions.branch.created': 'Added branch',
    'auditLog.actions.branch.updated': 'Updated branch',
    'auditLog.actions.device.enrolled': 'Paired device',
    'auditLog.actions.device.enrollment_created': 'Created device pairing code',
    'auditLog.actions.device.revoked': 'Revoked device',
    'auditLog.actions.menu.availability_updated': 'Changed sold-out items',
    'auditLog.actions.menu.branch_prices_updated': 'Changed branch prices',
    'auditLog.actions.menu.category_created': 'Added category',
    'auditLog.actions.menu.category_deleted': 'Deleted category',
    'auditLog.actions.menu.category_updated': 'Updated category',
    'auditLog.actions.menu.option_created': 'Added option',
    'auditLog.actions.menu.option_group_created': 'Added option group',
    'auditLog.actions.menu.option_group_updated': 'Updated option group',
    'auditLog.actions.menu.option_updated': 'Updated option',
    'auditLog.actions.menu.product_created': 'Added item',
    'auditLog.actions.menu.product_updated': 'Updated item',
    'auditLog.actions.menu.reordered': 'Reordered menu',
    'auditLog.actions.order.created': 'Created order',
    'auditLog.actions.order.discounted': 'Discounted order (approved)',
    'auditLog.actions.order.item_voided': 'Voided item (approved)',
    'auditLog.actions.order.qr_confirmed': 'Confirmed QR order',
    'auditLog.actions.order.qr_submitted': 'Guest ordered by QR',
    'auditLog.actions.order.reprinted': 'Reprinted slip',
    'auditLog.actions.order.split': 'Split bill',
    'auditLog.actions.payment.cash_collected': 'Collected cash',
    'auditLog.actions.payment.collected': 'Collected payment',
    'auditLog.actions.payment.intent_created': 'Created VietQR code',
    'auditLog.actions.payment.momo_created': 'Created MoMo code',
    'auditLog.actions.payment.review_dismissed': 'Dismissed transfer',
    'auditLog.actions.payment.review_matched': 'Matched transfer to order',
    'auditLog.actions.payment.review_required': 'Payment needs review',
    'auditLog.actions.payment.succeeded': 'Payment confirmed automatically',
    'auditLog.actions.payout_account.created': 'Added payout account',
    'auditLog.actions.payout_account.disabled': 'Disabled payout account',
    'auditLog.actions.payout_account.momo_disabled': 'Disabled MoMo account',
    'auditLog.actions.payout_account.momo_requested': 'Saved MoMo credentials',
    'auditLog.actions.payout_account.verified': 'Verified payout account',
    'auditLog.actions.print.bill_requested': 'Printed provisional bill',
    'auditLog.actions.print.reprinted': 'Reprinted',
    'auditLog.actions.report.exported': 'Exported CSV report',
    'auditLog.actions.role.created': 'Created role',
    'auditLog.actions.role.deleted': 'Deleted role',
    'auditLog.actions.role.updated': 'Updated role',
    'auditLog.actions.settings.module_updated': 'Changed feature',
    'auditLog.actions.settings.texts_updated': 'Changed custom texts',
    'auditLog.actions.shift.closed': 'Closed shift',
    'auditLog.actions.shift.opened': 'Opened shift',
    'auditLog.actions.staff.created': 'Added staff member',
    'auditLog.actions.staff.password_reset': 'Reset staff password',
    'auditLog.actions.staff.updated': 'Updated staff member',
    'auditLog.actions.table.created': 'Added table',
    'auditLog.actions.table.merged': 'Merged tables',
    'auditLog.actions.table.qr_exported': 'Exported table QR codes',
    'auditLog.actions.table.qr_rotated': 'Rotated table QR codes',
    'auditLog.actions.table.transferred': 'Moved table',
    'auditLog.actions.table.updated': 'Updated table',
    'auditLog.actor': 'Done by',
    'auditLog.actors.guest': 'QR guest',
    'auditLog.actors.platform': 'Platform admin',
    'auditLog.actors.system': 'System',
    'auditLog.actors.unknown': 'Removed staff member',
    'auditLog.actors.webhook': 'Bank (webhook)',
    'auditLog.allDomains': 'All actions',
    'auditLog.apply': 'Filter',
    'auditLog.description': 'Every important action is recorded and nobody can edit or delete it. You only see activity for the branches you look after.',
    'auditLog.details': 'Details',
    'auditLog.domain': 'Action type',
    'auditLog.domains.area': 'Areas',
    'auditLog.domains.auth': 'Sign-in & security',
    'auditLog.domains.branch': 'Branches',
    'auditLog.domains.device': 'Devices',
    'auditLog.domains.menu': 'Menu',
    'auditLog.domains.order': 'Orders',
    'auditLog.domains.payment': 'Payments',
    'auditLog.domains.payout_account': 'Payout accounts',
    'auditLog.domains.print': 'Printing',
    'auditLog.domains.report': 'Reports',
    'auditLog.domains.role': 'Roles',
    'auditLog.domains.settings': 'Settings',
    'auditLog.domains.shift': 'Shifts',
    'auditLog.domains.staff': 'Staff',
    'auditLog.domains.table': 'Tables & QR codes',
    'auditLog.empty': 'No activity matches these filters.',
    'auditLog.ip': 'IP',
    'auditLog.loadFailed': 'Could not load the activity log. Check your access and connection, then try again.',
    'auditLog.newest': 'Back to newest',
    'auditLog.older': 'Older entries',
    'auditLog.reset': 'Clear filters',
    'auditLog.storeWide': 'Whole store',
    'auditLog.target': 'Target',
    'auditLog.time': 'Time',
    'auditLog.title': 'Activity log',
    'auth.login.hidePassword': 'Hide password',
    'auth.login.invalid': 'Store code, username or password is incorrect.',
    'auth.login.password': 'Password',
    'auth.login.rateLimited': 'Too many attempts. Please wait a moment and try again.',
    'auth.login.showPassword': 'Show password',
    'auth.login.submit': 'Sign in',
    'auth.login.subtitle': 'Use the store code your owner gave you',
    'auth.login.tenantCode': 'Store code',
    'auth.login.tenantCodeHint': 'e.g. pho-ha-noi',
    'auth.login.title': 'Sign in',
    'auth.login.username': 'Username',
    'auth.session.expired': 'Your session has expired. Please sign in again.',
    'auth.signedInAs': 'Signed in as {name}',
    'auth.stepUp.confirm': 'Confirm',
    'auth.stepUp.description': 'This is a sensitive action. Enter your password to continue — you will not be asked again for 5 minutes.',
    'auth.stepUp.password': 'Your password',
    'auth.stepUp.title': 'Confirm your password',
    'bill.approval.hint': 'A manager signs in on this device to approve. You cannot approve your own request.',
    'bill.approval.password': 'Approver password',
    'bill.approval.title': 'Approver',
    'bill.approval.username': 'Approver username',
    'bill.changed': 'The bill changed on another device and has been reloaded. Check it and try again.',
    'bill.discount.amount': 'Amount',
    'bill.discount.amountLabel': 'Discount amount (VND)',
    'bill.discount.done': 'Discount updated',
    'bill.discount.percent': 'Percent',
    'bill.discount.percentLabel': 'Discount percent (0–100)',
    'bill.discount.reason': 'Discount reason',
    'bill.discount.removeHint': 'Enter 0 to remove the discount (no approver needed).',
    'bill.discount.title': 'Discount the whole bill',
    'bill.due': 'Amount due',
    'bill.empty': 'Nothing to pay on this table yet.',
    'bill.failed': 'Could not save. Check the connection and try again — the same request is never recorded twice.',
    'bill.lineActions': 'Actions for {name}',
    'bill.moreActions': 'More actions',
    'bill.move.mergeTitle': 'Merge {table} into a busy table',
    'bill.move.merged': 'Merged into {table}',
    'bill.move.noTargets': 'No suitable table right now.',
    'bill.move.transferTitle': 'Move {table} to a free table',
    'bill.move.transferred': 'Moved to {table}',
    'bill.open': 'View bill',
    'bill.orderMore': 'Order more',
    'bill.paid': 'Paid',
    'bill.pay.action': 'Take payment',
    'bill.pay.amount': 'Amount for this tender',
    'bill.pay.amountHint': 'You can take several tenders with different methods.',
    'bill.pay.change': 'Change',
    'bill.pay.confirm': 'Confirm {amount}',
    'bill.pay.done': 'Took {amount} · change {change}',
    'bill.pay.freeConfirm': 'Close table (nothing due)',
    'bill.pay.freeHint': 'This table has only free items, so nothing is due. Confirm to close the table and print the receipt.',
    'bill.pay.method.card': 'Card',
    'bill.pay.method.cash': 'Cash',
    'bill.pay.method.other': 'Other',
    'bill.pay.notEnough': 'Cash received is less than the amount.',
    'bill.pay.received': 'Cash received',
    'bill.pay.released': 'Fully paid — the table is free.',
    'bill.pay.remaining': 'Remaining {amount}',
    'bill.pay.title': 'Payment · {table}',
    'bill.pay.tooMuch': 'More than the amount due.',
    'bill.pendingQr': 'A guest just ordered by QR — awaiting confirmation, not billed yet.',
    'bill.round': 'Round {code}',
    'bill.split.action': 'Split bill',
    'bill.split.confirm': 'Split selected lines',
    'bill.split.done': 'Split into a new bill',
    'bill.split.hint': 'Pick the lines to move to a separate bill on this table. At least one line must stay.',
    'bill.split.title': 'Split bill · {code}',
    'bill.title': 'Bill · {table}',
    'bill.void.done': '{name} voided',
    'bill.void.reasonHint': 'E.g. guest changed their mind, wrong dish',
    'bill.void.title': 'Void · {name}',
    'bill.voided': 'Voided · {reason}',
    'booking.busy': 'Lots of visitors right now. Please try again in a few minutes.',
    'booking.chooseTime': 'Choose a time to continue',
    'booking.consent': 'Send me a confirmation and a reminder',
    'booking.date': 'Date',
    'booking.details': 'Your details',
    'booking.done.again': 'Book another time',
    'booking.done.description': '{resource} · {time}. To change or cancel, please get in touch directly.',
    'booking.done.title': 'You are booked',
    'booking.duration': '{minutes} minutes each',
    'booking.errors.booking_limit_reached': 'This phone number already has the maximum upcoming bookings. Please get in touch directly if you need more.',
    'booking.errors.daily_limit': 'Online booking is full for today. Please get in touch directly.',
    'booking.errors.failed': 'Could not book. Please try again.',
    'booking.errors.invalid': 'Please check your name and phone number.',
    'booking.errors.slot_unavailable': 'Someone just booked this time. Please choose another.',
    'booking.errors.slots_failed': 'Could not load free times. Please try again.',
    'booking.errors.too_many': 'That was a bit fast. Please wait a moment and try again.',
    'booking.invalidLink.description': 'Please ask for a new link.',
    'booking.invalidLink.title': 'This booking link no longer works',
    'booking.loadingSlots': 'Loading free times…',
    'booking.name': 'Full name',
    'booking.noResources': 'Online booking is not open yet. Please get in touch directly.',
    'booking.noSlots': 'This day is full or closed for booking. Please choose another day.',
    'booking.phone': 'Phone number',
    'booking.phoneHint': 'Used to confirm your appointment.',
    'booking.privacy': 'Your details are only used to contact you about this appointment.',
    'booking.resource': 'Book with',
    'booking.sending': 'Booking…',
    'booking.submit': 'Book for {time}',
    'booking.time': 'Free times',
    'booking.timezone': 'Times shown in {timezone}',
    'booking.title': 'Book an appointment',
    'booking.unavailable.description': 'Please get in touch directly to book.',
    'booking.unavailable.title': 'Online booking is paused',
    'bookingLink.copied': 'Link copied.',
    'bookingLink.copy': 'Copy',
    'bookingLink.create': 'Create link',
    'bookingLink.disabled': 'Paused',
    'bookingLink.enable': 'Accept bookings',
    'bookingLink.enabled': 'Accepting bookings',
    'bookingLink.errors.stale_version': 'Someone else just changed this link. Reload the page and try again.',
    'bookingLink.hint': 'Share the link so customers can book free times at this branch. Their bookings show up in Appointments right away.',
    'bookingLink.link': 'Booking link',
    'bookingLink.needsResources': 'Customers only see free times of active resources that have opening hours.',
    'bookingLink.noOrigin': 'ORDER_WEB_ORIGIN is not configured, so the booking page address cannot be shown.',
    'bookingLink.none': 'This branch has no booking link yet.',
    'bookingLink.open': 'Open booking page',
    'bookingLink.rotate': 'Replace link',
    'bookingLink.rotateConfirm': 'The old link stops working at once. Anyone holding it can no longer book.',
    'bookingLink.rotatedAt': 'Created {time}',
    'bookingLink.settings.dailyLimit': 'Online bookings per day (per branch)',
    'bookingLink.settings.daysAhead': 'Book at most this far ahead (days)',
    'bookingLink.settings.hint': 'Apply to every branch. The server checks every booking again.',
    'bookingLink.settings.maxActivePerPhone': 'Upcoming bookings per phone number',
    'bookingLink.settings.minNoticeMinutes': 'Minimum notice (minutes)',
    'bookingLink.settings.save': 'Save rules',
    'bookingLink.settings.saved': 'Booking rules saved.',
    'bookingLink.settings.slotMinutes': 'Length of each booking (minutes)',
    'bookingLink.settings.title': 'Booking rules',
    'bookingLink.title': 'Online booking',
    'bookingLink.unreadable': 'The current link cannot be read because the encryption key changed. Replace the link to get a new address.',
    'branches.actions.close': 'Close',
    'branches.actions.edit': 'Edit',
    'branches.actions.reopen': 'Reopen',
    'branches.add': 'Add branch',
    'branches.close.confirm': 'Close branch',
    'branches.close.description': 'Staff can no longer choose this branch and its table QR codes stop taking orders. All data is kept and you can reopen it at any time.',
    'branches.close.done': 'Branch {name} closed.',
    'branches.close.title': 'Close branch {name}?',
    'branches.description': 'Your store\'s points of sale. A closed branch keeps all of its data and can be reopened at any time.',
    'branches.form.address': 'Address',
    'branches.form.addressHint': 'Optional. Helps tell apart branches with similar names.',
    'branches.form.create': 'Create branch',
    'branches.form.createTitle': 'Add branch',
    'branches.form.created': 'Branch {name} created.',
    'branches.form.editTitle': 'Edit branch {name}',
    'branches.form.limit': 'The store already has the maximum of {limit} branches.',
    'branches.form.name': 'Branch name',
    'branches.form.nameHint': 'What staff see when choosing a branch, e.g. “District 1”, “Riverside”.',
    'branches.form.nameRequired': 'Enter a branch name.',
    'branches.form.save': 'Save changes',
    'branches.form.updated': 'Branch {name} saved.',
    'branches.noAddress': 'No address yet',
    'branches.openFloor': 'Floor plan',
    'branches.readOnly': 'Branch changes affect the whole store, so only staff who manage every branch can make them. You are in read-only mode.',
    'branches.reopen.confirm': 'Reopen',
    'branches.reopen.description': 'Assigned staff can use this branch again and its table QR codes take orders again.',
    'branches.reopen.done': 'Branch {name} reopened.',
    'branches.reopen.title': 'Reopen branch {name}?',
    'branches.stats.staff': 'Staff',
    'branches.stats.staffHint': 'Staff assigned to this branch specifically (staff who cover every branch are not counted).',
    'branches.stats.tables': 'Tables',
    'branches.status.active': 'Active',
    'branches.status.inactive': 'Closed',
    'branches.summary': 'Active branches: {active} of {total}',
    'branches.title': 'Branches',
    'bulkResult.failedItems': 'Could not save this batch: {names}. Review the current list before retrying.',
    'bulkResult.partial': '{completed}/{total} items saved. No further changes were attempted.',
    'cashVouchers.amount': 'Amount (VND)',
    'cashVouchers.approve': 'Approve',
    'cashVouchers.approved': 'Approved',
    'cashVouchers.category': 'Category',
    'cashVouchers.closeBlocked': 'This shift has pending cash vouchers. Ask another authorized person to approve or reject them, then close the shift again.',
    'cashVouchers.confirm': 'Review the amount and reason before confirming. This decision cannot be undone.',
    'cashVouchers.create': 'Submit for approval',
    'cashVouchers.hint': 'Record drawer cash in or out, not a sale. Another authorized person must approve or reject it before the shift can close.',
    'cashVouchers.in': 'Cash in',
    'cashVouchers.openShift': 'Open your shift on the POS before creating a voucher.',
    'cashVouchers.out': 'Cash out',
    'cashVouchers.pending': 'Pending approval',
    'cashVouchers.reason': 'Reason',
    'cashVouchers.reject': 'Reject',
    'cashVouchers.rejected': 'Rejected',
    'cashVouchers.saved': 'Voucher submitted. It affects drawer cash only after approval.',
    'cashVouchers.title': 'Cash vouchers',
    'cashVouchers.unknown': 'The result is uncertain. Retry the same request without changing its details, or refresh the list before starting another voucher.',
    'cashbook.add': 'Add',
    'cashbook.all': 'All',
    'cashbook.amount': 'Amount (VND)',
    'cashbook.approve': 'Approve',
    'cashbook.byCategory': 'By category',
    'cashbook.categories': 'Categories',
    'cashbook.categoriesHint': 'Categories are shared by all branches. Hide instead of deleting to keep history.',
    'cashbook.category': 'Category',
    'cashbook.categoryName': 'Category name',
    'cashbook.chooseCategory': 'Choose a category',
    'cashbook.confirm': 'Check the amount and description before confirming. This cannot be undone.',
    'cashbook.entries': 'Entries',
    'cashbook.errors.cashbook_category_invalid': 'The category is invalid or does not match income/expense.',
    'cashbook.errors.cashbook_category_taken': 'A category with this name already exists for this type.',
    'cashbook.errors.occurred_on_out_of_range': 'The date must be within the last year and not in the future.',
    'cashbook.errors.stale_version': 'Someone else just changed this category. Reload and try again.',
    'cashbook.from': 'From',
    'cashbook.hidden': 'Hidden',
    'cashbook.hide': 'Hide',
    'cashbook.hint': 'Record income and expenses outside sales (rent, utilities, supplies…). An entry only counts after someone else approves it.',
    'cashbook.in': 'Income',
    'cashbook.kind': 'Type',
    'cashbook.method': 'Method',
    'cashbook.methods.bank_transfer': 'Bank transfer',
    'cashbook.methods.card': 'Card',
    'cashbook.methods.cash': 'Cash',
    'cashbook.methods.momo': 'MoMo',
    'cashbook.methods.other': 'Other',
    'cashbook.net': 'Net',
    'cashbook.netHint': 'Sales receipts + approved income − approved expenses. Days follow the branch time zone.',
    'cashbook.newCategory': 'Add category',
    'cashbook.newEntry': 'New entry',
    'cashbook.noApproved': 'No approved entries in this range.',
    'cashbook.noCategories': 'No categories yet. A manager needs to create income/expense categories first.',
    'cashbook.occurredOn': 'Date',
    'cashbook.otherIn': 'Other income',
    'cashbook.otherOut': 'Expenses',
    'cashbook.out': 'Expense',
    'cashbook.ownOnly': 'You only see entries you recorded.',
    'cashbook.pendingCount': '{count} entries awaiting approval (not counted)',
    'cashbook.range': 'Date range',
    'cashbook.reason': 'Description',
    'cashbook.reject': 'Reject',
    'cashbook.sales': 'Sales receipts',
    'cashbook.saved': 'Entry submitted. It counts once someone else approves it.',
    'cashbook.shiftIn': 'Shift cash in',
    'cashbook.shiftOut': 'Shift cash out',
    'cashbook.show': 'Use again',
    'cashbook.status.approved': 'Approved',
    'cashbook.status.pending': 'Pending',
    'cashbook.status.rejected': 'Rejected',
    'cashbook.statusFilter': 'Status',
    'cashbook.submit': 'Submit for approval',
    'cashbook.summary': 'Approved totals',
    'cashbook.title': 'Cashbook',
    'cashbook.to': 'To',
    'cashbook.unknown': 'Result unknown. Reload the list to check before recording a new entry.',
    'commandPalette.empty': 'No matching screens.',
    'commandPalette.hint': 'Search, use ↑/↓ to choose, Enter to open, or Esc to close.',
    'commandPalette.open': 'Quick navigation',
    'commandPalette.results': 'Available screens',
    'commandPalette.search': 'Search screens',
    'commandPalette.title': 'Go to a screen',
    'common.a11y.closeMenu': 'Close menu',
    'common.a11y.mainNavigation': 'Main navigation',
    'common.a11y.openMenu': 'Open menu',
    'common.a11y.skipToContent': 'Skip to main content',
    'common.actions.add': 'Add',
    'common.actions.apply': 'Apply',
    'common.actions.back': 'Back',
    'common.actions.cancel': 'Cancel',
    'common.actions.close': 'Close',
    'common.actions.confirm': 'Confirm',
    'common.actions.continue': 'Continue',
    'common.actions.delete': 'Delete',
    'common.actions.edit': 'Edit',
    'common.actions.reset': 'Reset to default',
    'common.actions.retry': 'Try again',
    'common.actions.save': 'Save',
    'common.actions.search': 'Search',
    'common.actions.signOut': 'Sign out',
    'common.appName': 'FnB Cloud',
    'common.comingSoon.description': 'This feature is enabled but this screen is still being built.',
    'common.comingSoon.title': 'Coming soon',
    'common.guidance.loadFailure': 'Check your connection, then reload this screen. Before repeating an action you already sent, check its result.',
    'common.guidance.noAccess': 'Ask a manager to check your role and branch access, or switch to the correct device mode in Settings.',
    'common.guidance.noTables': 'There are no active tables in this branch. Ask a manager to add or reactivate tables in the admin table map, then refresh.',
    'common.guidance.notFound': 'This page may have moved, or you may not have access. Choose an available screen from the menu.',
    'common.guidance.reload': 'Reload screen',
    'common.guidance.return': 'Open an available screen',
    'common.labels.allBranches': 'All branches',
    'common.labels.branch': 'Branch',
    'common.labels.name': 'Name',
    'common.labels.note': 'Note',
    'common.labels.plan': 'Plan',
    'common.labels.price': 'Price',
    'common.labels.quantity': 'Qty',
    'common.labels.status': 'Status',
    'common.labels.total': 'Total',
    'common.language.en': 'English',
    'common.language.label': 'Language',
    'common.language.vi': 'Tiếng Việt',
    'common.states.empty': 'Nothing here yet',
    'common.states.error': 'Something went wrong',
    'common.states.loading': 'Loading…',
    'common.states.offline': 'Offline',
    'common.states.online': 'Online',
    'common.states.saved': 'Saved',
    'common.states.saving': 'Saving…',
    'common.states.syncing': 'Syncing…',
    'common.tagline': 'Restaurant & café management',
    'common.theme.dark': 'Dark',
    'common.theme.label': 'Theme',
    'common.theme.light': 'Light',
    'common.theme.system': 'System',
    'common.voice.alternatives': 'Or did you mean:',
    'common.voice.check': 'Check this',
    'common.voice.error': 'Couldn\'t find dishes right now. Please try again or pick from the menu.',
    'common.voice.example': 'e.g. “{example}”',
    'common.voice.heard': 'Heard: “{text}”',
    'common.voice.hint': 'Say each dish as it appears on the menu, with how many and any notes.',
    'common.voice.language': 'Spoken language',
    'common.voice.listening': 'Listening…',
    'common.voice.match': 'Find dishes',
    'common.voice.matching': 'Finding dishes…',
    'common.voice.noMatch': 'No dishes recognised. Say the names as they appear on the menu.',
    'common.voice.noSpeech': 'We couldn\'t hear that clearly. Move closer to the microphone and try again.',
    'common.voice.noisyTip': 'Somewhere noisy? Keep the microphone close and say each dish clearly.',
    'common.voice.placeholder': 'Or type the order here',
    'common.voice.removeLine': 'Remove {name}',
    'common.voice.speakAgain': 'Speak again',
    'common.voice.start': 'Tap to speak',
    'common.voice.stop': 'Stop listening',
    'common.voice.title': 'Order by voice',
    'common.voice.transcript': 'What we heard — you can edit it',
    'common.voice.truncated': 'Too many dishes — only the first ones were kept.',
    'common.voice.unavailable': 'Sold out: {items}',
    'common.voice.unclear': 'That was hard to hear (maybe noise) — please check each dish.',
    'common.voice.unmatched': 'Not recognised: {items}',
    'dashboard.customizeTexts': 'Customise texts',
    'dashboard.featuresCard': 'Features in use',
    'dashboard.greeting': 'Hello, {name}',
    'dashboard.kpi.avgTicket': 'Average ticket',
    'dashboard.kpi.openTables': 'Tables in service',
    'dashboard.kpi.orders': 'Orders',
    'dashboard.kpi.revenue': 'Revenue',
    'dashboard.loadFailed': 'Could not load today\'s figures. Try again in a moment.',
    'dashboard.manageFeatures': 'Manage features',
    'dashboard.quickActions': 'Quick actions',
    'dashboard.refresh': 'Refresh',
    'dashboard.title': 'Dashboard',
    'dashboard.today': 'Today',
    'dashboard.updatedAt': 'Day {day} · updated {time} ({timezone})',
    'device.enroll.action': 'Activate this device',
    'device.enroll.back': 'Back to sign in',
    'device.enroll.code': '10-digit activation code',
    'device.enroll.description': 'Enter the restaurant code and the 10-digit code provided by a manager.',
    'device.enroll.invalid': 'That code is invalid, expired or already used.',
    'device.enroll.required': 'Activate this device before signing in.',
    'device.enroll.submit': 'Activate',
    'device.enroll.success': 'Device activated. Sign in with your staff account.',
    'device.enroll.tenantCode': 'Restaurant code',
    'device.enroll.title': 'Activate device',
    'device.enroll.unavailable': 'Could not activate the device. Check your connection and try again.',
    'deviceSettings.about': 'About',
    'deviceSettings.appearance': 'Appearance',
    'deviceSettings.language': 'Language',
    'deviceSettings.title': 'Device settings',
    'deviceSettings.version': 'Version {version}',
    'devices.add': 'Add device',
    'devices.branch': 'Branch',
    'devices.code.dismiss': 'Hide code',
    'devices.code.expires': 'Expires at {time}',
    'devices.code.hint': 'Enter this code on the device with the restaurant code. The code cannot be viewed again.',
    'devices.code.title': 'Activation code — show this once',
    'devices.create.description': 'Choose its branch and role. The activation code is shown once and expires in 10 minutes.',
    'devices.create.submit': 'Create activation code',
    'devices.create.title': 'Register a device',
    'devices.createdAt': 'Created {time}',
    'devices.description': 'Activate staff phones and tablets with a one-time code. Revoking a device ends its sessions immediately.',
    'devices.empty': 'No devices registered yet.',
    'devices.enrolledAt': 'Activated {time}',
    'devices.kind.kds': 'Kitchen display',
    'devices.kind.label': 'Device role',
    'devices.kind.owner': 'Owner',
    'devices.kind.pos': 'Point of sale',
    'devices.kind.waiter': 'Waiter',
    'devices.name': 'Device name',
    'devices.revoke': 'Revoke device',
    'devices.revokeDescription': '{name} will be signed out immediately and must be activated again.',
    'devices.revokeTitle': 'Revoke device?',
    'devices.revoked': 'Device revoked; its sessions have ended.',
    'devices.status.active': 'Active',
    'devices.status.pending': 'Waiting for activation',
    'devices.status.revoked': 'Revoked',
    'devices.title': 'Devices',
    'errors.amount_exceeds_due': 'The amount is more than what is still owed.',
    'errors.approval_invalid': 'The approver’s username or password is incorrect.',
    'errors.approval_not_allowed': 'The approver does not have this permission at this branch.',
    'errors.approval_self': 'The approver must be someone other than the person asking.',
    'errors.area_name_taken': 'This branch already has an area with this name.',
    'errors.area_not_empty': 'This area still has tables in use. Move them to another area or hide them first.',
    'errors.bill_changed': 'The table’s bill just changed (new items, a payment or a table move). Review it and try again.',
    'errors.branch_busy': 'This branch still has unpaid orders, seated tables or an open shift. Finish them before closing it.',
    'errors.branch_forbidden': 'You don\'t have access to this branch.',
    'errors.branch_name_taken': 'A branch with this name already exists. Choose another name to avoid confusion.',
    'errors.category_name_taken': 'The menu already has a category with this name.',
    'errors.category_not_empty': 'The category still has items (hidden ones included). Move them to another category before deleting it.',
    'errors.conflict': 'Someone else just changed this. Reload and try again.',
    'errors.device_approval_required': 'Approve on an enrolled device (POS or owner app) other than the one that sent the request.',
    'errors.device_surface_forbidden': 'This device is registered for a different role.',
    'errors.discount_too_large': 'The discount is larger than the bill. Adjust or remove the discount first.',
    'errors.forbidden': 'You don\'t have permission to do this.',
    'errors.idempotency_conflict': 'This request was already processed.',
    'errors.internal_error': 'Something went wrong on our side. Please try again.',
    'errors.invalid_credentials': 'Store code, username or password is incorrect.',
    'errors.invalid_enrollment': 'That code is invalid, expired or already used.',
    'errors.kitchen_move_not_allowed': 'This item was just updated on another screen or can\'t move to that status. Reload the list.',
    'errors.last_branch': 'The store must always keep at least one active branch.',
    'errors.last_owner': 'The business must always keep at least one active owner.',
    'errors.limit_reached': 'The maximum allowed number has been reached.',
    'errors.module_cannot_disable': 'This feature is always on.',
    'errors.module_disabled': 'This feature is turned off.',
    'errors.module_has_dependents': 'Other features depend on this one.',
    'errors.module_missing_dependencies': 'Turn on the required features first.',
    'errors.momo_amount_out_of_range': 'MoMo accepts 1,000 ₫ to 50,000,000 ₫ per payment.',
    'errors.momo_change_pending': 'A MoMo change is already waiting to go live. Wait for it or disable it first.',
    'errors.momo_not_configured': 'MoMo is not set up yet. The owner connects it under MoMo wallet.',
    'errors.not_found': 'Not found.',
    'errors.option_group_name_taken': 'An option group with this name already exists.',
    'errors.option_name_taken': 'The group already has an option with this name.',
    'errors.payload_too_large': 'The request is too large.',
    'errors.payment_provider_unavailable': 'The payment provider is not responding. Try again in a few minutes or take payment another way.',
    'errors.payout_account_exists': 'This account is already on the list.',
    'errors.payout_request_expired': 'The approval window has passed. Create a new request.',
    'errors.plan_upgrade_required': 'Upgrade your plan to use this feature.',
    'errors.print_job_claimed': 'Another print hub has already printed this.',
    'errors.product_name_taken': 'The menu already has an item with this name.',
    'errors.qr_round_pending': 'The table has a QR order waiting for confirmation. Confirm or reject it first.',
    'errors.rate_limited': 'Too many requests. Please slow down.',
    'errors.realtime_unavailable': 'No staff device is connected right now. Please ask someone nearby for help.',
    'errors.reauth_required': 'Enter your password correctly to confirm this sensitive action.',
    'errors.refund_required': 'This part has already been paid, so it cannot be voided. Refund it instead.',
    'errors.review_settled': 'This transfer has already been handled.',
    'errors.role_holders_out_of_reach': 'This role is held by people outside your authority (other branches or more rights).',
    'errors.role_in_use': 'This role is assigned to staff; unassign it before deleting.',
    'errors.role_name_taken': 'A role with this name already exists — choose another to avoid confusion.',
    'errors.role_not_assignable': 'This role has permissions beyond your own.',
    'errors.role_read_only': 'System roles are read-only — duplicate one to customise it.',
    'errors.round_locked': 'A round that is partly paid or discounted cannot be split. Remove the discount first.',
    'errors.shift_required': 'Open a shift before taking payment.',
    'errors.stale_version': 'The order has changed. Please review it again.',
    'errors.table_busy': 'The table has guests or an unpaid order, so it can\'t be hidden yet.',
    'errors.table_name_taken': 'This branch already has a table with this name.',
    'errors.table_unavailable': 'That table cannot be used: moving needs a free table, merging needs an occupied one.',
    'errors.text_invalid': 'Invalid text: keep the placeholders and avoid special characters such as angle or curly brackets.',
    'errors.text_key_locked': 'This text is locked for safety.',
    'errors.text_key_unknown': 'Unknown text key.',
    'errors.text_payment_details': 'Guest pages can\'t show account or phone numbers, or payment instructions.',
    'errors.token_expired': 'Your session has expired.',
    'errors.token_revoked': 'You were signed out of this device.',
    'errors.unauthenticated': 'Please sign in.',
    'errors.username_taken': 'This username is already in use.',
    'errors.validation_failed': 'Some fields are invalid.',
    'floor.addArea': 'Add area',
    'floor.addForm.area': 'Area',
    'floor.addForm.created.one': '{count} table added.',
    'floor.addForm.created.other': '{count} tables added.',
    'floor.addForm.defaultPrefix': 'T',
    'floor.addForm.description': 'New tables are added to {branch}.',
    'floor.addForm.from': 'From',
    'floor.addForm.limit': 'This branch has reached the limit of {limit} tables (hidden tables included).',
    'floor.addForm.mode': 'How to add',
    'floor.addForm.name': 'Table name',
    'floor.addForm.nameHint': 'Short and easy to call out, e.g. T5, VIP 2.',
    'floor.addForm.nameRequired': 'Enter a table name.',
    'floor.addForm.prefix': 'Prefix',
    'floor.addForm.prefixHint': 'Goes before the number. Can be left empty.',
    'floor.addForm.preview.one': 'Creates {count} table: {names}',
    'floor.addForm.preview.other': 'Creates {count} tables: {names}',
    'floor.addForm.rangeInvalid': 'Enter whole numbers, with “From” no greater than “To”.',
    'floor.addForm.remaining.one': 'This branch can take {count} more table (limit {limit}).',
    'floor.addForm.remaining.other': 'This branch can take {count} more tables (limit {limit}).',
    'floor.addForm.seats': 'Seats',
    'floor.addForm.seatsHint': '1 to 100.',
    'floor.addForm.seatsInvalid': 'Seats must be between 1 and 100.',
    'floor.addForm.series': 'A series',
    'floor.addForm.single': 'One table',
    'floor.addForm.submit.one': 'Add {count} table',
    'floor.addForm.submit.other': 'Add {count} tables',
    'floor.addForm.taken': 'Already in use: {names}',
    'floor.addForm.title': 'Add tables',
    'floor.addForm.to': 'To',
    'floor.addForm.tooMany': 'That range is too long: the maximum for this batch is {max}.',
    'floor.addTables': 'Add tables',
    'floor.area.add': 'Add tables',
    'floor.area.addTo': 'Add tables to {name}',
    'floor.area.all': 'All tables',
    'floor.area.count.one': '{count} table',
    'floor.area.count.other': '{count} tables',
    'floor.area.delete': 'Delete area {name}',
    'floor.area.empty': 'No tables in this area yet.',
    'floor.area.moveDown': 'Move {name} down',
    'floor.area.moveUp': 'Move {name} up',
    'floor.area.none': 'No area',
    'floor.area.rename': 'Rename area {name}',
    'floor.areaForm.create': 'Create area',
    'floor.areaForm.createTitle': 'Add area',
    'floor.areaForm.created': 'Area {name} created.',
    'floor.areaForm.limit': 'A branch can have up to {limit} areas.',
    'floor.areaForm.name': 'Area name',
    'floor.areaForm.nameHint': 'e.g. Ground floor, Garden, VIP room.',
    'floor.areaForm.nameRequired': 'Enter an area name.',
    'floor.areaForm.renameTitle': 'Rename area {name}',
    'floor.areaForm.renamed': 'Area renamed to {name}.',
    'floor.arrange.hint': 'Use the arrow buttons to reorder areas and tables, then select “Save order”.',
    'floor.arrange.save': 'Save order',
    'floor.arrange.saved': 'New order saved.',
    'floor.arrange.start': 'Arrange',
    'floor.deleteArea.blocked.one': 'This area still has {count} table in use. Move it to another area or hide it before deleting.',
    'floor.deleteArea.blocked.other': 'This area still has {count} tables in use. Move them to another area or hide them before deleting.',
    'floor.deleteArea.confirm': 'Delete area',
    'floor.deleteArea.description': 'Hidden tables in this area move to “No area”. This cannot be undone.',
    'floor.deleteArea.done': 'Area {name} deleted.',
    'floor.deleteArea.title': 'Delete area {name}?',
    'floor.description': 'Group tables into areas and arrange them like your real floor. Staff see the same order in the app.',
    'floor.empty.description': 'Create areas (e.g. Ground floor, Garden), then add tables. You can add a whole series such as T1–T10 at once.',
    'floor.empty.title': 'No tables yet',
    'floor.noBranch.action': 'Manage branches',
    'floor.noBranch.description': 'Floor plans belong to a branch, and none of the branches you can access is active.',
    'floor.noBranch.title': 'No active branch',
    'floor.printAll': 'Print QR codes',
    'floor.rotate.confirm': 'Create new code',
    'floor.rotate.description': 'Any old code already printed stops working immediately. Print the new code and replace it on the table.',
    'floor.rotate.done.one': 'New QR code created for {count} table. Print it and replace the old one.',
    'floor.rotate.done.other': 'New QR codes created for {count} tables. Print them and replace the old ones.',
    'floor.rotate.list': 'Tables getting a new code',
    'floor.rotate.print': 'Print now',
    'floor.rotate.titleMany': 'Create new QR codes for {count} tables?',
    'floor.rotate.titleOne': 'Create a new QR code for table {name}?',
    'floor.showHidden.one': 'Show {count} hidden table',
    'floor.showHidden.other': 'Show {count} hidden tables',
    'floor.stats.areas.one': '{count} area',
    'floor.stats.areas.other': '{count} areas',
    'floor.stats.seats.one': '{count} seat',
    'floor.stats.seats.other': '{count} seats',
    'floor.stats.tables.one': '{count} table',
    'floor.stats.tables.other': '{count} tables',
    'floor.table.edit': 'Edit table {name}',
    'floor.table.hidden': 'Hidden',
    'floor.table.moveEarlier': 'Move {name} earlier',
    'floor.table.moveLater': 'Move {name} later',
    'floor.table.noQr': 'No printable QR code',
    'floor.tableForm.active': 'In use',
    'floor.tableForm.activeHint': 'Turn off to hide the table from the staff app and stop QR orders. Order history is kept.',
    'floor.tableForm.busyHint': 'The table has guests or an unpaid order, so it can\'t be hidden yet.',
    'floor.tableForm.qr.inactive': 'This table is hidden, so its QR code does not take orders.',
    'floor.tableForm.qr.missing': 'No printable QR code yet. Create a new one, then print it and place it on the table.',
    'floor.tableForm.qr.print': 'Print QR code',
    'floor.tableForm.qr.ready': 'The QR code is ready to print.',
    'floor.tableForm.qr.rotate': 'New code',
    'floor.tableForm.qr.title': 'QR ordering code',
    'floor.tableForm.qr.updated': 'Current code created on {date}.',
    'floor.tableForm.seats': 'Seats',
    'floor.tableForm.title': 'Edit table {name}',
    'floor.tableForm.updated': 'Table {name} saved.',
    'floor.title': 'Floor plan',
    'floor.unprintable.action': 'Create QR codes',
    'floor.unprintable.text.one': '{count} table has no printable QR code yet.',
    'floor.unprintable.text.other': '{count} tables have no printable QR code yet.',
    'industry.accepted': 'Accepted',
    'industry.active': 'Active',
    'industry.addRow': 'Add item',
    'industry.amountVnd': 'Amount (VND)',
    'industry.appointmentId': 'Appointment ID',
    'industry.bankTransactionId': 'Verified bank transaction ID',
    'industry.bookRecall': 'Create follow-up appointment',
    'industry.bookSeries': 'Book weekly appointment series',
    'industry.clinicHint': 'Sensitive clinical notes: explicit consent, separate permissions, encryption at rest and audited reads. No diagnosis automation, prescriptions or attachments.',
    'industry.complete': 'Mark completed',
    'industry.completed': 'Completed',
    'industry.consent': 'Clinical data consent',
    'industry.consentGranted': 'Explicit consent granted',
    'industry.consentRequired': 'Explicit clinical consent required',
    'industry.consentRevoked': 'Consent not granted / revoked',
    'industry.copyLink': 'Copy link',
    'industry.customerId': 'Customer ID',
    'industry.customerLink': 'Customer acceptance link',
    'industry.draft': 'Not accepted',
    'industry.dueOn': 'Due date',
    'industry.empty': 'No records yet',
    'industry.endTime': 'Local end time',
    'industry.endsOn': 'End date (inclusive)',
    'industry.evidence': 'Consent reference (do not enter clinical details)',
    'industry.exhausted': 'No sessions left',
    'industry.expired': 'Expired',
    'industry.firstPage': 'First page',
    'industry.freeze': 'Freeze membership',
    'industry.from': 'From date',
    'industry.frozen': 'Frozen',
    'industry.hiddenForPrivacy': 'This draft is hidden after switching apps. Reveal it only in a private place.',
    'industry.installmentHint': 'Plan must equal the accepted quote total. Reconcile only verified, unallocated inbound bank transactions. One transfer is assigned in full to one installment; no click creates money.',
    'industry.issueLink': 'Issue / rotate link',
    'industry.kind': 'Membership type',
    'industry.membershipHint': 'Session or time memberships. Check-in consumes a session only for session plans. Freezes extend expiry by the inclusive duration: up to 91 days each and 180 days in total.',
    'industry.method': 'Consent method',
    'industry.mobileDateHint': 'Choose dates and times using the pickers. Working hours use the branch timezone.',
    'industry.name': 'Name',
    'industry.nextPage': 'Next page',
    'industry.not_started': 'Not started',
    'industry.note': 'Clinical note',
    'industry.notesHint': 'Notes are append-only. Add a new note to correct an earlier one. No clinical text is stored in audit logs or retry responses.',
    'industry.priceVnd': 'Price (VND)',
    'industry.projectHint': 'An accepted quote is the project. Milestone completion never records payment.',
    'industry.quantity': 'Quantity',
    'industry.quoteHint': 'Versioned quotes. Issuing a new link invalidates the previous one; revisions invalidate every old link. Customer acceptance is not payment.',
    'industry.reason': 'Reason / reconciliation reference',
    'industry.recallHint': 'Record a follow-up date, create an appointment, then link its ID. Appointment reminders require separate messaging consent; recall does not send clinical details.',
    'industry.received': 'Received',
    'industry.recurring': 'Weekly working windows',
    'industry.recurringHint': 'Replaces all working windows over a bounded date range (up to 90 days). Branch-local times are used; missing or repeated DST times are rejected. Existing appointments must remain covered.',
    'industry.removeRow': 'Remove last item',
    'industry.retry': 'Retry same request',
    'industry.revise': 'Create next version',
    'industry.save': 'Save',
    'industry.saved': 'Saved. The current list has been refreshed.',
    'industry.scheduled': 'Appointment linked',
    'industry.searchCustomer': 'Search customers',
    'industry.selectAcceptedQuote': 'Select an accepted quote',
    'industry.seriesHint': '1–52 weekly occurrences in branch-local time, within 90 days. The entire series succeeds or rolls back. Edit each occurrence separately afterwards.',
    'industry.sessions': 'Session count',
    'industry.showDraft': 'Reveal draft',
    'industry.startTime': 'Local start time',
    'industry.startsOn': 'Start date',
    'industry.time': 'Time-based (unlimited visits)',
    'industry.title': 'Title',
    'industry.to': 'Through date',
    'industry.uncertain': 'Result uncertain. Inputs are locked; retry the same request or reload to check before making changes.',
    'industry.unlimited': 'Unlimited visits',
    'industry.validDays': 'Link valid for (days)',
    'industry.verbal': 'Verbal',
    'industry.version': 'Version',
    'industry.weekday0': 'Sunday',
    'industry.weekday1': 'Monday',
    'industry.weekday2': 'Tuesday',
    'industry.weekday3': 'Wednesday',
    'industry.weekday4': 'Thursday',
    'industry.weekday5': 'Friday',
    'industry.weekday6': 'Saturday',
    'industry.weekdays': 'Weekdays',
    'industry.written': 'Written',
    'industrySettings.apply': 'Confirm business type',
    'industrySettings.disable': 'Modules to hide',
    'industrySettings.enable': 'Modules to enable',
    'industrySettings.hint': 'Choose a preset, preview the changes, then confirm. Your data and custom text are kept.',
    'industrySettings.none': 'No changes',
    'industrySettings.notAvailable': 'This business pack is not ready yet. Preview only; it cannot be enabled.',
    'industrySettings.planned': 'In development',
    'industrySettings.preserved': 'Business data, roles, module settings and text customizations are preserved.',
    'industrySettings.preview': 'Preview changes',
    'industrySettings.saved': 'Business type updated.',
    'industrySettings.select': 'Business type',
    'industrySettings.staleHint': 'If settings change elsewhere, close this preview and load a fresh one before applying.',
    'industrySettings.terms': 'Terminology changes',
    'industrySettings.title': 'Business type',
    'insights.close': 'Close details',
    'insights.connections': 'Connected ({count})',
    'insights.description': 'Live map of your industry preset, features, branches and roles. Click a node to see details; colours mark the object type, icons mark its status.',
    'insights.facts.active': 'Open',
    'insights.facts.availability': 'Availability',
    'insights.facts.branches': 'Branches',
    'insights.facts.canDisable': 'Can be turned off',
    'insights.facts.current': 'Current preset',
    'insights.facts.dependsOn': 'Requires',
    'insights.facts.industry': 'Industry',
    'insights.facts.layer': 'Layer',
    'insights.facts.localDay': 'Branch date',
    'insights.facts.missingDependency': 'Switched on but a required feature is off',
    'insights.facts.modulesOn': 'Features on',
    'insights.facts.plan': 'Plan',
    'insights.facts.presetModules': 'Industry features in preset',
    'insights.facts.system': 'System role',
    'insights.facts.tier': 'Plan',
    'insights.facts.timezone': 'Time zone',
    'insights.filter': 'Show object types',
    'insights.fit': 'Fit to screen',
    'insights.graphLabel': 'Interactive business map',
    'insights.help': 'Drag the background to move, scroll or use +/− to zoom, 0 to fit. Drag a node to pin it; double-click to release it. Tab to a node and press Enter for details.',
    'insights.kinds.branch': 'Branch',
    'insights.kinds.industry': 'Industry preset',
    'insights.kinds.module': 'Feature',
    'insights.kinds.role': 'Role',
    'insights.kinds.tenant': 'Business',
    'insights.layers.core': 'Core feature',
    'insights.layers.shared': 'Shared feature',
    'insights.layers.vertical': 'Industry feature',
    'insights.legend': 'Legend',
    'insights.metrics.acceptedQuotes': 'Accepted quotes',
    'insights.metrics.activeDevices': 'Active devices',
    'insights.metrics.activeMemberships': 'Active memberships',
    'insights.metrics.activePackages': 'Active packages',
    'insights.metrics.appointmentsToday': 'Appointments today',
    'insights.metrics.checkedInToday': 'Checked in today',
    'insights.metrics.customers': 'Customers',
    'insights.metrics.failedMessages': 'Messages failed',
    'insights.metrics.noShowToday': 'No-shows today',
    'insights.metrics.openQuotes': 'Quotes awaiting reply',
    'insights.metrics.openTables': 'Tables in use',
    'insights.metrics.outstandingInstallmentsVnd': 'Installments outstanding',
    'insights.metrics.overdueRecalls': 'Overdue follow-ups',
    'insights.metrics.paidOrdersToday': 'Paid orders today',
    'insights.metrics.pendingCashbook': 'Vouchers to approve',
    'insights.metrics.permissions': 'Permissions',
    'insights.metrics.queuedMessages': 'Messages waiting',
    'insights.metrics.receiptsTodayVnd': 'Received today',
    'insights.metrics.staff': 'Active staff',
    'insights.metrics.transfersToReview': 'Transfers to review',
    'insights.metrics.users': 'Active users',
    'insights.noMetrics': 'No figures for this object, or you do not have permission to view them.',
    'insights.open': 'Open this page',
    'insights.pause': 'Pause motion and auto-refresh',
    'insights.pickNode': 'Select a node to see its details.',
    'insights.plans.core': 'Core',
    'insights.plans.pro': 'Pro',
    'insights.plans.standard': 'Standard',
    'insights.refresh': 'Refresh now',
    'insights.resume': 'Resume motion and auto-refresh',
    'insights.search': 'Find a node',
    'insights.showInactive': 'Show inactive',
    'insights.status.attention': 'Needs attention',
    'insights.status.critical': 'Urgent',
    'insights.status.locked': 'Not in your plan',
    'insights.status.off': 'Off / not used',
    'insights.status.ok': 'Running',
    'insights.summary.branches': 'Branches you manage',
    'insights.summary.issues': 'Needs attention',
    'insights.summary.modules': 'Features on / total',
    'insights.summary.updated': 'Updated (auto every minute)',
    'insights.tableView': 'List view (all objects)',
    'insights.title': 'Business map',
    'insights.values.available': 'Available',
    'insights.values.core': 'Core',
    'insights.values.false': 'No',
    'insights.values.planned': 'Planned',
    'insights.values.pro': 'Pro',
    'insights.values.shared': 'Shared',
    'insights.values.standard': 'Standard',
    'insights.values.true': 'Yes',
    'insights.values.vertical': 'Industry',
    'insights.zoomIn': 'Zoom in',
    'insights.zoomOut': 'Zoom out',
    'kitchen.allReady': 'Mark all ready',
    'kitchen.autoRead': 'Read new tickets aloud',
    'kitchen.autoReadHint': 'This device only.',
    'kitchen.command.action': 'Voice command',
    'kitchen.command.ambiguous': 'More than one table matches “{table}”. Nothing changed.',
    'kitchen.command.blocked': 'Microphone access is blocked. Allow it in device settings.',
    'kitchen.command.confirm': 'Mark ready',
    'kitchen.command.confirmHint': 'This marks {count} dishes ready for service. Review the list before confirming.',
    'kitchen.command.confirmTitle': 'Mark {table} ready?',
    'kitchen.command.done': '{table} marked ready',
    'kitchen.command.failed': 'Voice input failed. Please try again.',
    'kitchen.command.heard': 'Heard: {text}',
    'kitchen.command.listening': 'Listening… say “done table 5”',
    'kitchen.command.noItems': 'No dishes on this table need a kitchen update.',
    'kitchen.command.noSpeech': 'No clear words were heard. Please try again.',
    'kitchen.command.notFound': 'No open table matches “{table}”. Nothing changed.',
    'kitchen.command.notRecognised': 'Command not recognised. Say “done table 5”.',
    'kitchen.command.stop': 'Stop listening',
    'kitchen.command.unclear': 'Speech may be unclear. Check the words before confirming.',
    'kitchen.command.unsupported': 'Speech recognition is not available for this language on this device.',
    'kitchen.empty': 'No tickets yet.',
    'kitchen.fromGuest': 'Guest order',
    'kitchen.items.one': '{count} item',
    'kitchen.items.other': '{count} items',
    'kitchen.justNow': 'Just now',
    'kitchen.markReady': 'Mark ready',
    'kitchen.markServed': 'Served',
    'kitchen.newTicket': 'New ticket · {table}',
    'kitchen.noVoice': 'This device has no voice for this language.',
    'kitchen.readAloud': 'Read aloud',
    'kitchen.speech.item': '{quantity} {name}',
    'kitchen.speech.note': 'note: {note}',
    'kitchen.speech.option': '{group} {option}',
    'kitchen.speech.table': 'Table {table}',
    'kitchen.speech.takeaway': 'Takeaway order {code}',
    'kitchen.stale': 'Couldn\'t refresh tickets; showing the last ones loaded. Pull down to try again.',
    'kitchen.start': 'Start',
    'kitchen.status.pending': 'Waiting',
    'kitchen.status.preparing': 'Preparing',
    'kitchen.status.ready': 'Ready',
    'kitchen.status.served': 'Served',
    'kitchen.status.voided': 'Voided',
    'kitchen.stopReading': 'Stop reading',
    'kitchen.takeaway': 'Takeaway {code}',
    'kitchen.ticketAge': '{minutes} min ago',
    'kitchen.undo': 'Undo',
    'kitchen.updateFailed': 'Couldn\'t update the item. Check the connection and try again.',
    'menu.addCategory': 'Add category',
    'menu.addGroup': 'Add option group',
    'menu.addProduct': 'Add item',
    'menu.allHidden': 'Everything here is hidden. Use the show-hidden switch above to see it.',
    'menu.arrange.hint': 'Use the arrow buttons to change the order, then select “Save order”.',
    'menu.arrange.save': 'Save order',
    'menu.arrange.saved': 'New order saved.',
    'menu.arrange.start': 'Arrange',
    'menu.branchPrices.description': 'Store price: {price}. Leave a branch empty to sell at the store price there.',
    'menu.branchPrices.invalid': 'Enter a whole amount in đồng, from 0 to {max}.',
    'menu.branchPrices.saved': 'Branch prices of {name} saved.',
    'menu.branchPrices.storePrice': 'Store price',
    'menu.branchPrices.title': 'Branch prices: {name}',
    'menu.branchPrices.useStore': 'Use the store price in {branch}',
    'menu.category.addTo': 'Add an item to {name}',
    'menu.category.count.one': '{count} item',
    'menu.category.count.other': '{count} items',
    'menu.category.delete': 'Delete category {name}',
    'menu.category.edit': 'Edit category {name}',
    'menu.category.empty': 'No items in this category yet.',
    'menu.category.moveDown': 'Move {name} down',
    'menu.category.moveUp': 'Move {name} up',
    'menu.category.station': 'Prepared at: {station}',
    'menu.categoryForm.active': 'Show on the menu',
    'menu.categoryForm.activeHint': 'Turn off to hide the category and every item in it from the menu.',
    'menu.categoryForm.create': 'Create category',
    'menu.categoryForm.createTitle': 'Add category',
    'menu.categoryForm.created': 'Category {name} created.',
    'menu.categoryForm.editTitle': 'Edit category {name}',
    'menu.categoryForm.limit': 'A menu can have up to {limit} categories.',
    'menu.categoryForm.name': 'Category name',
    'menu.categoryForm.nameHint': 'e.g. Coffee, Milk tea, Mains.',
    'menu.categoryForm.nameRequired': 'Enter a category name.',
    'menu.categoryForm.saved': 'Category {name} saved.',
    'menu.categoryForm.station': 'Prepared at',
    'menu.categoryForm.stationHint': 'Kitchen tickets for these items print at this station.',
    'menu.categoryForm.stationHints.bar': 'Drinks, desserts',
    'menu.categoryForm.stationHints.kitchen': 'Food, hot dishes',
    'menu.categoryForm.stations.bar': 'Bar',
    'menu.categoryForm.stations.kitchen': 'Kitchen',
    'menu.deleteCategory.blocked.one': 'This category still has {count} item, hidden ones included. Move it to another category before deleting.',
    'menu.deleteCategory.blocked.other': 'This category still has {count} items, hidden ones included. Move them to another category before deleting.',
    'menu.deleteCategory.confirm': 'Delete category',
    'menu.deleteCategory.description': 'This cannot be undone.',
    'menu.deleteCategory.done': 'Category {name} deleted.',
    'menu.deleteCategory.title': 'Delete category {name}?',
    'menu.description': 'Categories, items, prices and options shared by every branch. Staff and guests see the menu in this order.',
    'menu.empty.description': 'Create categories (e.g. Coffee, Tea, Pastries), then add items to each one.',
    'menu.empty.readOnly': 'No items yet. Staff who manage the whole store create the menu.',
    'menu.empty.title': 'Your menu is empty',
    'menu.groupForm.active': 'In use',
    'menu.groupForm.activeHint': 'Turn off to hide the group from every item offering it.',
    'menu.groupForm.addRow': 'Add option',
    'menu.groupForm.create': 'Create group',
    'menu.groupForm.createTitle': 'Add option group',
    'menu.groupForm.created': 'Group {name} created.',
    'menu.groupForm.duplicateNames': 'Options in a group need different names.',
    'menu.groupForm.editTitle': 'Edit group {name}',
    'menu.groupForm.limit': 'You can have up to {limit} option groups.',
    'menu.groupForm.max': 'Pick at most',
    'menu.groupForm.min': 'Pick at least',
    'menu.groupForm.minAboveOptions': 'Only {count} options are in use — not enough to require {min}.',
    'menu.groupForm.minHint': '0 = optional.',
    'menu.groupForm.name': 'Group name',
    'menu.groupForm.nameHint': 'Guests see this name when ordering, e.g. Size, Sugar, Toppings.',
    'menu.groupForm.nameRequired': 'Enter a group name.',
    'menu.groupForm.optionName': 'Option {index} name',
    'menu.groupForm.optionPlaceholder': 'e.g. Large',
    'menu.groupForm.optionPrice': 'Option {index} extra price',
    'menu.groupForm.options': 'Options',
    'menu.groupForm.optionsHint': 'The extra price is added to the item\'s price; leave 0 for no charge.',
    'menu.groupForm.optionsRequired': 'Enter at least one option.',
    'menu.groupForm.rangeInvalid': 'Enter numbers from 0 to {max}, with “at least” no greater than “at most”.',
    'menu.groupForm.removeRow': 'Remove option {index}',
    'menu.groupForm.rowNameRequired': 'Enter an option name.',
    'menu.groupForm.rowPriceInvalid': 'Extra price from 0 to {max}.',
    'menu.groupForm.rowsLimit': 'A group can have up to {limit} options.',
    'menu.groupForm.saved': 'Group {name} saved.',
    'menu.groupForm.summary': 'Guests see: {rule}',
    'menu.groupForm.tooManyRequired': 'Some items offering this group would need too many choices. Lower the minimum.',
    'menu.groups.addOption': 'Add option',
    'menu.groups.addOptionTo': 'Add an option to {name}',
    'menu.groups.edit': 'Edit group {name}',
    'menu.groups.editOption': 'Edit option {name}',
    'menu.groups.empty.description': 'Option groups let guests pick a size, sugar level, ice or toppings. Create a group once and offer it with many items.',
    'menu.groups.empty.readOnly': 'No option groups yet.',
    'menu.groups.empty.title': 'No option groups yet',
    'menu.groups.extra': '+{price}',
    'menu.groups.free': 'No extra charge',
    'menu.groups.moveDown': 'Move {name} down',
    'menu.groups.moveUp': 'Move {name} up',
    'menu.groups.noOptions': 'No options in use in this group.',
    'menu.groups.searchPlaceholder': 'Search groups or options',
    'menu.groups.unused': 'Not offered with any item',
    'menu.groups.usedBy.one': 'Offered with {count} item',
    'menu.groups.usedBy.other': 'Offered with {count} items',
    'menu.hidden': 'Hidden',
    'menu.noResults': 'Nothing matches “{query}”.',
    'menu.optionForm.active': 'In use',
    'menu.optionForm.activeHint': 'Turn off to hide the option. If it has only run out for now, use the “Sold out” tab.',
    'menu.optionForm.create': 'Add option',
    'menu.optionForm.createTitle': 'Add an option to {group}',
    'menu.optionForm.created': 'Option {name} added.',
    'menu.optionForm.editTitle': 'Edit option {name}',
    'menu.optionForm.lastActive': 'Can\'t hide it yet: the group would have fewer options than guests must pick. Lower the group\'s minimum first.',
    'menu.optionForm.limit': 'A group can have up to {limit} options.',
    'menu.optionForm.name': 'Option name',
    'menu.optionForm.nameHint': 'e.g. Large, Less sugar, Pearls.',
    'menu.optionForm.nameRequired': 'Enter an option name.',
    'menu.optionForm.price': 'Extra price',
    'menu.optionForm.priceHint': 'Leave 0 for no extra charge.',
    'menu.optionForm.priceInvalid': 'Enter a whole amount in đồng, from 0 to {max}.',
    'menu.optionForm.saved': 'Option {name} saved.',
    'menu.product.branchPrices': 'Branch prices',
    'menu.product.branchPricesOf': 'Branch prices of {name}',
    'menu.product.edit': 'Edit {name}',
    'menu.product.hiddenGroup': '{name} (hidden)',
    'menu.product.moveDown': 'Move {name} down',
    'menu.product.moveUp': 'Move {name} up',
    'menu.product.ownPrices.one': 'Own price in {count} branch',
    'menu.product.ownPrices.other': 'Own price in {count} branches',
    'menu.productForm.active': 'On the menu',
    'menu.productForm.activeHint': 'Turn off to take the item off every menu (order history is kept). If it has only run out for now, use the “Sold out” tab.',
    'menu.productForm.category': 'Category',
    'menu.productForm.create': 'Add item',
    'menu.productForm.createTitle': 'Add item',
    'menu.productForm.created': '{name} added.',
    'menu.productForm.editTitle': 'Edit {name}',
    'menu.productForm.groups': 'Option groups',
    'menu.productForm.groupsCount': '{count} of {max} selected',
    'menu.productForm.groupsHint': 'Choices guests make when ordering, e.g. Size, Sugar, Toppings. Shown in the order set on the “Options” tab.',
    'menu.productForm.groupsNone': 'No option groups yet. Create them on the “Options” tab.',
    'menu.productForm.groupsTooMany': 'An item can have up to {max} option groups.',
    'menu.productForm.groupsTooManyRequired': 'The required groups picked need too many choices for one item. Remove a group.',
    'menu.productForm.hiddenCategory': '{name} (hidden)',
    'menu.productForm.limit': 'A menu can have up to {limit} items.',
    'menu.productForm.name': 'Item name',
    'menu.productForm.nameHint': 'Use the name guests and staff say, e.g. Iced milk coffee.',
    'menu.productForm.nameRequired': 'Enter an item name.',
    'menu.productForm.price': 'Price',
    'menu.productForm.priceHint': 'The price in every branch. Branches can get their own price later.',
    'menu.productForm.priceInvalid': 'Enter a whole amount in đồng, from 0 to {max}.',
    'menu.productForm.saved': '{name} saved.',
    'menu.readOnly': 'The menu is shared by every branch, so only staff who manage the whole store can change items and categories. You can still set your branches\' own prices and mark items sold out.',
    'menu.rule.exactly': 'Required · pick {min}',
    'menu.rule.optional': 'Optional · up to {max}',
    'menu.rule.optionalOne': 'Optional · up to 1',
    'menu.rule.range': 'Required · pick {min}–{max}',
    'menu.searchPlaceholder': 'Search items or categories',
    'menu.showHidden.one': 'Show {count} hidden entry',
    'menu.showHidden.other': 'Show {count} hidden entries',
    'menu.soldOut.available': '{name} available',
    'menu.soldOut.blocked': 'Can\'t be ordered: a required option group has run out',
    'menu.soldOut.count.one': '{count} sold out',
    'menu.soldOut.count.other': '{count} sold out',
    'menu.soldOut.description': 'Switch off items and options that have run out in this branch. Guests and staff can\'t order them until you switch them back on.',
    'menu.soldOut.empty': 'This branch has no items on the menu.',
    'menu.soldOut.filterAll': 'All',
    'menu.soldOut.filterLabel': 'Show',
    'menu.soldOut.filterSoldOut': 'Sold out',
    'menu.soldOut.markedBack': '{name} is back on sale.',
    'menu.soldOut.markedOut': '{name} marked sold out.',
    'menu.soldOut.noBranch.action': 'Manage branches',
    'menu.soldOut.noBranch.description': 'Sold-out items are set per branch, and none of the branches you manage is active.',
    'menu.soldOut.noBranch.title': 'No active branch',
    'menu.soldOut.none': 'Everything is available.',
    'menu.soldOut.options': 'Options',
    'menu.soldOut.out': 'Sold out',
    'menu.soldOut.products': 'Items',
    'menu.soldOut.refresh': 'Refresh',
    'menu.soldOut.restoreAll': 'Put all back on sale',
    'menu.soldOut.restoreConfirm.description': 'The items and options below can be ordered again at {branch} right away.',
    'menu.soldOut.restoreConfirm.title.one': 'Put {count} sold-out entry back on sale?',
    'menu.soldOut.restoreConfirm.title.other': 'Put {count} sold-out entries back on sale?',
    'menu.soldOut.restored.one': '{count} entry is back on sale.',
    'menu.soldOut.restored.other': '{count} entries are back on sale.',
    'menu.soldOut.saveFailed': 'Couldn\'t save the change. Check the connection and try again.',
    'menu.soldOut.searchPlaceholder': 'Search items or options',
    'menu.soldOut.stale': 'Couldn\'t refresh the menu; showing the last one loaded. Pull down to try again.',
    'menu.stats.categories.one': '{count} category',
    'menu.stats.categories.other': '{count} categories',
    'menu.stats.groups.one': '{count} option group',
    'menu.stats.groups.other': '{count} option groups',
    'menu.stats.products.one': '{count} item on the menu',
    'menu.stats.products.other': '{count} items on the menu',
    'menu.tabs.label': 'Menu sections',
    'menu.tabs.options': 'Options',
    'menu.tabs.products': 'Items & categories',
    'menu.tabs.soldOut': 'Sold out',
    'menu.title': 'Menu',
    'messages.all': 'All',
    'messages.attempts': 'Attempts',
    'messages.cancel': 'Cancel message',
    'messages.cancelled': 'Message cancelled',
    'messages.confirmCancel': 'Cancel this message? The customer will not receive it.',
    'messages.customer': 'Customer',
    'messages.hint': 'Created automatically when appointments are booked, moved or cancelled. Only sent to customers who opted in.',
    'messages.reasons.appointment_changed': 'Appointment changed',
    'messages.reasons.expired': 'Too late to send',
    'messages.reasons.no_consent': 'Customer withdrew consent',
    'messages.reasons.provider_error': 'Channel error',
    'messages.sendAfter': 'Send at',
    'messages.sentAt': 'Sent at',
    'messages.settings.hint': 'Quiet hours: nothing is sent in this window (branch time). Reminders move earlier to avoid it.',
    'messages.settings.hourlyLimit': 'Max messages per hour',
    'messages.settings.leadHours': 'Remind before (hours)',
    'messages.settings.noQuiet': 'Set both hours equal to turn quiet hours off.',
    'messages.settings.quietEnd': 'Quiet hours end',
    'messages.settings.quietStart': 'Quiet hours start',
    'messages.settings.save': 'Save settings',
    'messages.settings.saved': 'Settings saved',
    'messages.settings.title': 'Reminder settings',
    'messages.statusFilter': 'Status',
    'messages.statuses.cancelled': 'Cancelled',
    'messages.statuses.failed': 'Failed',
    'messages.statuses.queued': 'Queued',
    'messages.statuses.sending': 'Sending',
    'messages.statuses.sent': 'Sent',
    'messages.statuses.skipped': 'Skipped',
    'messages.template': 'Type',
    'messages.templates.appointment_cancelled': 'Cancellation',
    'messages.templates.appointment_confirmed': 'Confirmation',
    'messages.templates.appointment_reminder': 'Reminder',
    'messages.title': 'Customer messages',
    'modules.appointments.description': 'Branch resources, working windows and conflict-protected bookings',
    'modules.appointments.name': 'Appointments',
    'modules.cashbook.description': 'Non-sales income and expenses by category, with approval and reports',
    'modules.cashbook.name': 'Cashbook',
    'modules.core.description': 'Staff, branches, devices and general settings',
    'modules.core.name': 'Core',
    'modules.customers.description': 'Customer profiles, tags, notes and messaging consent',
    'modules.customers.name': 'Customers',
    'modules.einvoice.description': 'Issue invoices via Viettel, VNPT, MISA…',
    'modules.einvoice.name': 'E-invoices',
    'modules.installment_billing.description': 'Reconcile installments against verified bank transactions',
    'modules.installment_billing.name': 'Installments',
    'modules.inventory.description': 'Stock ledger with automatic recipe deduction',
    'modules.inventory.name': 'Inventory & recipes',
    'modules.kitchen.description': 'Kitchen/bar tickets and live preparation status',
    'modules.kitchen.name': 'Kitchen display',
    'modules.memberships.description': 'Session and time-based memberships with dated freezes',
    'modules.memberships.name': 'Memberships',
    'modules.menu.description': 'Products, categories, options (size, toppings) and prices',
    'modules.menu.name': 'Menu',
    'modules.momo.description': 'Guests scan a MoMo QR with the exact amount, confirmed automatically once paid',
    'modules.momo.name': 'MoMo wallet payments',
    'modules.online_booking.description': 'A public page where customers pick a free time and book an appointment',
    'modules.online_booking.name': 'Online booking',
    'modules.orders.description': 'Take orders, add notes, split and merge bills',
    'modules.orders.name': 'Ordering',
    'modules.orders.quickNotes.add': 'Add',
    'modules.orders.quickNotes.duplicate': 'That note is already in the list.',
    'modules.orders.quickNotes.full': 'The list already has {count} items.',
    'modules.orders.quickNotes.hint': 'Staff tap one to add it to a line note. Leave empty to use the built-in set (less ice, no onion, takeaway…). Up to {count} items, {length} characters each.',
    'modules.orders.quickNotes.placeholder': 'e.g. Less ice',
    'modules.orders.quickNotes.remove': 'Remove “{note}”',
    'modules.orders.quickNotes.save': 'Save',
    'modules.orders.quickNotes.saved': 'Quick notes saved',
    'modules.orders.quickNotes.title': 'Quick notes when ordering',
    'modules.orders.quickNotes.usingDefaults': 'Using the built-in set',
    'modules.page.alwaysOn': 'Always on',
    'modules.page.dependsOn': 'Requires: {modules}',
    'modules.page.description': 'Turn features on or off to fit your business. Changes reach every device within a minute.',
    'modules.page.disable': 'Turn off',
    'modules.page.displayName': 'Display name ({locale})',
    'modules.page.enable': 'Turn on',
    'modules.page.hasDependents': 'Turn off {modules} first.',
    'modules.page.missingDependencies': 'Turn on {modules} first.',
    'modules.page.off': 'Off',
    'modules.page.on': 'On',
    'modules.page.optionSaved': 'Option saved',
    'modules.page.options': 'Options',
    'modules.page.optionsLocked': 'Turn the feature on to change its options.',
    'modules.page.rename': 'Rename',
    'modules.page.renameHint': 'The new name is shown in menus on every device. Leave empty to use the default.',
    'modules.page.requiresPlan': 'Requires the {plan} plan',
    'modules.page.summary': '{enabled} of {total} features on',
    'modules.page.title': 'Features',
    'modules.page.usedBy': 'Used by: {modules}',
    'modules.patient_records.description': 'Encrypted clinical notes with explicit consent and read/write audit',
    'modules.patient_records.name': 'Clinical records',
    'modules.payments.description': 'Cash and split payments',
    'modules.payments.name': 'Payments',
    'modules.plans.core': 'Basic',
    'modules.plans.pro': 'Pro',
    'modules.plans.standard': 'Standard',
    'modules.printing.description': 'Kitchen tickets and receipts on LAN printers',
    'modules.printing.name': 'Printing',
    'modules.printing.settings.printKitchenTicketOnSend': 'Print a kitchen ticket when a round is sent',
    'modules.printing.settings.printReceiptOnPayment': 'Print a receipt when a payment settles the bill',
    'modules.project_milestones.description': 'Track milestones of accepted quotes',
    'modules.project_milestones.name': 'Project milestones',
    'modules.qr_ordering.description': 'Guests order from their phone, staff confirm',
    'modules.qr_ordering.name': 'QR table ordering',
    'modules.qr_ordering.settings.autoConfirm': 'Confirm guest orders automatically (straight to the kitchen)',
    'modules.qr_ordering.settings.requireStaffOpenedSession': 'Only accept orders once staff have opened the table',
    'modules.quotes.description': 'Versioned quotes accepted through expiring customer links',
    'modules.quotes.name': 'Quotes',
    'modules.recall.description': 'Follow-up dates linked to appointments',
    'modules.recall.name': 'Follow-up',
    'modules.reminders.description': 'Automatically sends confirmations, reminders and cancellation notices to customers who opted in',
    'modules.reminders.name': 'Reminders & messages',
    'modules.reports.description': 'Revenue, best sellers, payment methods',
    'modules.reports.name': 'Reports',
    'modules.shifts.description': 'Open/close shifts, cash count, cash vouchers',
    'modules.shifts.name': 'Shifts & cash',
    'modules.tables.description': 'Areas, table map, transfer and merge tables',
    'modules.tables.name': 'Tables',
    'modules.trainer_shifts.description': 'Trainer resources and branch-local working windows',
    'modules.trainer_shifts.name': 'Trainer shifts',
    'modules.treatment_packages.description': 'Sell prepaid sessions and track balances at check-in',
    'modules.treatment_packages.name': 'Treatment packages',
    'modules.vietqr.description': 'Dynamic QR with the exact amount, auto-confirmed on transfer',
    'modules.vietqr.name': 'VietQR payments',
    'modules.voice_ordering.description': 'Say the items to build an order fast, review, then send; the kitchen can have orders read aloud',
    'modules.voice_ordering.name': 'Voice ordering',
    'modules.voice_ordering.settings.guestVoice': 'Guests can dictate their order on the QR menu',
    'momo.action': 'MoMo',
    'momo.check': 'Check status',
    'momo.createFailed': 'Could not create the MoMo code. Check the connection and try again.',
    'momo.expired': 'This code has expired. Make a new one if the guest has not paid.',
    'momo.expiresIn': 'Expires in {time}',
    'momo.failed': 'The guest cancelled or the payment failed. Make a new code if they want to try again.',
    'momo.hint': 'Let the guest scan this code with the MoMo app. It carries the exact amount and confirms itself once paid.',
    'momo.lateNote': 'If the guest already paid, the money goes to the owner for review — do not collect it again.',
    'momo.notYet': 'MoMo has not recorded a payment yet.',
    'momo.offline': 'Connection lost — the confirmation appears once the app reconnects.',
    'momo.paid': 'Received {amount} by MoMo',
    'momo.qrLabel': 'MoMo code for {amount}',
    'momo.renew': 'New code',
    'momo.review': 'MoMo took the money but the round changed. The payment goes to the owner for review — do not collect again.',
    'momo.sandbox': 'Test account — not real money',
    'momo.title': 'MoMo · {table}',
    'momo.waiting': 'Waiting for the guest to pay…',
    'momoSettings.activatesAt': 'In use from {time}',
    'momoSettings.add': 'Connect MoMo',
    'momoSettings.description': 'Take MoMo payments with the shop’s own MoMo Business account. The secret key is encrypted and can never be read back; switching the live account waits 24 hours so nobody can quietly redirect your money.',
    'momoSettings.disable': 'Disable',
    'momoSettings.disableDialog.description': 'Waiting MoMo codes are cancelled and staff cannot make new ones until another account is ready.',
    'momoSettings.disableDialog.title': 'Disable MoMo account {code}?',
    'momoSettings.disabledNotice': 'MoMo account disabled. Waiting codes were cancelled.',
    'momoSettings.empty': 'MoMo is not connected. Staff cannot take MoMo payments yet.',
    'momoSettings.env.production': 'Live',
    'momoSettings.env.sandbox': 'Test (sandbox)',
    'momoSettings.form.accessKey': 'Access key',
    'momoSettings.form.description': 'Copy the values exactly from the MoMo Business portal. Never share the secret key.',
    'momoSettings.form.environment': 'Environment',
    'momoSettings.form.partnerCode': 'Partner code',
    'momoSettings.form.productionNote': 'A live account is only used after 24 hours. Until then the current account (if any) keeps working.',
    'momoSettings.form.sandboxDisabled': 'This server only allows live accounts.',
    'momoSettings.form.secretHelp': 'Used only to sign payments; nobody can view it after saving.',
    'momoSettings.form.secretKey': 'Secret key',
    'momoSettings.form.submit': 'Save',
    'momoSettings.form.title': 'Connect MoMo Business',
    'momoSettings.inUse': 'Used for MoMo codes',
    'momoSettings.lastIpn': 'Last result from MoMo: {time}',
    'momoSettings.noIpn': 'No result from MoMo yet',
    'momoSettings.replace': 'Change account',
    'momoSettings.saved': 'Saved. The live account will be used in 24 hours.',
    'momoSettings.savedBy': 'Saved by {name} at {time}',
    'momoSettings.savedSandbox': 'Test account saved — ready to use now.',
    'momoSettings.secretHint': 'Secret key ••••{hint}',
    'momoSettings.serverNotReady': 'The server has no public address (PUBLIC_API_URL), so MoMo cannot report payment results back. Contact your system administrator.',
    'momoSettings.someone': 'unknown',
    'momoSettings.state.cooling_off': 'Activating soon',
    'momoSettings.state.disabled': 'Disabled',
    'momoSettings.state.live': 'Ready',
    'momoSettings.steps.cooling': 'A live account is used after 24 hours. Every change notifies all owners and is audited.',
    'momoSettings.steps.portal': 'Get the Partner code, Access key and Secret key from the shop’s MoMo Business portal.',
    'momoSettings.steps.save': 'Enter them here with your password. The secret key is encrypted at once; only its last 4 characters are shown.',
    'momoSettings.steps.title': 'How a safe connection works',
    'momoSettings.title': 'MoMo wallet',
    'nav.audit': 'Activity log',
    'nav.bankAccounts': 'Payout accounts',
    'nav.booking': 'Online booking',
    'nav.branches': 'Branches',
    'nav.cashVouchers': 'Cash vouchers',
    'nav.cashbook': 'Cashbook',
    'nav.dashboard': 'Dashboard',
    'nav.deviceSettings': 'Settings',
    'nav.devices': 'Devices',
    'nav.einvoices': 'E-invoices',
    'nav.insights': 'Business map',
    'nav.installment_billing': 'Installments',
    'nav.inventory': 'Inventory',
    'nav.kitchen': 'Kitchen & bar',
    'nav.memberships': 'Memberships',
    'nav.menu': 'Menu',
    'nav.messages': 'Customer messages',
    'nav.modules': 'Features',
    'nav.momo': 'MoMo wallet',
    'nav.orders': 'Orders',
    'nav.patient_records': 'Clinical records',
    'nav.paymentReview': 'Transfers to review',
    'nav.pos': 'Point of sale',
    'nav.printers': 'Printers',
    'nav.project_milestones': 'Project milestones',
    'nav.qrOrdering': 'QR ordering',
    'nav.qrRequests': 'QR requests',
    'nav.quotes': 'Quotes',
    'nav.recall': 'Follow-up',
    'nav.reports': 'Reports',
    'nav.roles': 'Roles & permissions',
    'nav.sections.management': 'Management',
    'nav.sections.settings': 'Setup',
    'nav.shift': 'My shift',
    'nav.shifts': 'Shifts',
    'nav.soldOut': 'Sold out',
    'nav.staff': 'Staff',
    'nav.tables': 'Tables',
    'nav.texts': 'Custom texts',
    'nav.trainer_shifts': 'Trainer shifts',
    'nav.treatmentPackages': 'Treatment packages',
    'orders.addNote': 'Add note',
    'orders.allCategories': 'All',
    'orders.composer': 'Order · {table}',
    'orders.decrease': 'One less {name}',
    'orders.discard': 'Discard',
    'orders.discardBody': 'The items you picked haven\'t been sent and will be lost.',
    'orders.discardTitle': 'Discard this order?',
    'orders.discount': 'Discount',
    'orders.empty': 'No items yet. Pick something from the menu.',
    'orders.emptyMenu': 'The menu has no dishes yet.',
    'orders.frequent.add': 'Quick add {name}',
    'orders.frequent.title': 'Often ordered on this device',
    'orders.increase': 'One more {name}',
    'orders.itemCount.one': '{count} item',
    'orders.itemCount.other': '{count} items',
    'orders.items': 'Items',
    'orders.linesMax': 'One order holds up to {count} different dishes.',
    'orders.list.empty': 'No orders yet today.',
    'orders.list.emptyFilter': 'No orders match this filter.',
    'orders.list.filters.active': 'In progress',
    'orders.list.filters.all': 'All',
    'orders.list.filters.cancelled': 'Cancelled',
    'orders.list.filters.paid': 'Paid',
    'orders.list.hint': 'Today\'s orders at this branch. Tap an order to see its items.',
    'orders.list.noTable': 'No table',
    'orders.list.paid': 'Paid {amount}',
    'orders.list.summary': '{count} orders · collected {paid}',
    'orders.list.truncated': 'Showing the newest {limit} orders. The admin web lists everything.',
    'orders.list.voided': 'Voided',
    'orders.newOrder': 'New order',
    'orders.noResults': 'No dishes match “{query}”.',
    'orders.noteFor': 'Note for {name}',
    'orders.notePlaceholder': 'e.g. less ice, no onions',
    'orders.options.add': 'Add',
    'orders.options.change': 'Change options for {name}',
    'orders.options.empty': 'This dish has no options right now.',
    'orders.options.inOrder': '{count} in the order',
    'orders.options.invalid': 'These options sold out or changed — tap to choose again.',
    'orders.options.label': 'Options',
    'orders.options.none': 'None',
    'orders.options.noneChosen': 'No options chosen',
    'orders.options.quantity': 'Quantity',
    'orders.options.soldOut': 'Sold out',
    'orders.options.update': 'Update',
    'orders.optionsChanged': 'Some options just sold out or changed. Choose again for the marked items.',
    'orders.qrChanged': 'This order changed or was already confirmed. Check the latest details.',
    'orders.qrConfirm': 'Confirm & send to kitchen',
    'orders.qrConfirmFailed': 'Could not confirm. Try again; the same request will not be sent twice.',
    'orders.qrRequestsEmpty': 'No orders waiting for confirmation.',
    'orders.qrRequestsHint': 'Review the customer\'s dishes, options and notes before sending to the kitchen. Up to 50 requests are shown, oldest first.',
    'orders.quickNotes.label': 'Quick notes',
    'orders.quickNotes.lessIce': 'Less ice',
    'orders.quickNotes.lessSugar': 'Less sugar',
    'orders.quickNotes.noIce': 'No ice',
    'orders.quickNotes.noOnion': 'No onion',
    'orders.quickNotes.notSpicy': 'Not spicy',
    'orders.quickNotes.spicy': 'Spicy',
    'orders.quickNotes.takeaway': 'Takeaway',
    'orders.removeLine': 'Remove {name}',
    'orders.repeat.action': 'Order again like last round',
    'orders.repeat.added.one': 'Copied {count} item from round {code} — check, then send',
    'orders.repeat.added.other': 'Copied {count} items from round {code} — check, then send',
    'orders.requiresApproval': 'Requires manager approval',
    'orders.review': 'Review & send',
    'orders.searchMenu': 'Search dishes',
    'orders.sendFailed': 'Couldn\'t send the order. Check the connection and try again.',
    'orders.sendToKitchen': 'Send to kitchen',
    'orders.sent': 'Order {code} sent to the kitchen',
    'orders.soldOut': 'Sold out',
    'orders.soldOutRemoved': 'Just sold out, removed from the order: {items}',
    'orders.status.awaiting_payment': 'Awaiting payment',
    'orders.status.cancelled': 'Cancelled',
    'orders.status.open': 'Open',
    'orders.status.paid': 'Paid',
    'orders.status.pending_confirmation': 'Waiting for confirmation',
    'orders.subtotal': 'Subtotal',
    'orders.tableGone': 'This table is no longer on the floor plan. Go back and pick another table.',
    'orders.takeaway': 'Takeaway',
    'orders.total': 'Total',
    'orders.voice.addToOrder': 'Add to order',
    'orders.voice.added.one': 'Added {count} item',
    'orders.voice.added.other': 'Added {count} items',
    'orders.voice.blocked': 'The app can\'t use the microphone. Allow it in the phone\'s settings, or type below.',
    'orders.voice.failed': 'Voice input isn\'t working right now. Try again, or type below.',
    'orders.voice.optionsHint': 'Options are preselected — you can change them when you review the order.',
    'orders.voice.privacy': 'The phone turns speech into text (it may use its maker\'s online service). Only the text is sent to find dishes, and it isn\'t kept.',
    'orders.voice.unsupported': 'This device can\'t take voice input — you can type the order below.',
    'orders.voidItem': 'Void item',
    'orders.voidReason': 'Void reason',
    'ordersPage.all': 'All',
    'ordersPage.close': 'Close',
    'ordersPage.columns.by': 'Created by',
    'ordersPage.columns.code': 'Order',
    'ordersPage.columns.items': 'Items',
    'ordersPage.columns.paid': 'Paid',
    'ordersPage.columns.table': 'Table',
    'ordersPage.columns.time': 'Time',
    'ordersPage.columns.total': 'Total',
    'ordersPage.day': 'Day',
    'ordersPage.detail': 'Order {code}',
    'ordersPage.empty': 'No orders match this day and filter.',
    'ordersPage.hint': 'Every order of the selected day at this branch, newest first. Open one to see its items.',
    'ordersPage.loadFailed': 'Could not load orders. Try again in a moment.',
    'ordersPage.noTable': 'Take-away',
    'ordersPage.source': 'Source',
    'ordersPage.sources.pos': 'Cashier',
    'ordersPage.sources.qr': 'Guest QR',
    'ordersPage.sources.waiter': 'Waiter',
    'ordersPage.status': 'Status',
    'ordersPage.summary': '{count} orders · {total} ordered · {paid} paid',
    'ordersPage.title': 'Orders',
    'ordersPage.truncated': 'Only the newest {limit} orders are shown. Filter by status or source to see the rest.',
    'ordersPage.voided': 'Voided: {reason}',
    'ownerOverview.hint': 'Branch-local day; net receipts are money received, not accounting revenue. Updates on events, reconnect and every 30 seconds while this screen is visible.',
    'ownerOverview.openTables': 'Occupied tables now',
    'ownerOverview.paidOrders': 'Fully paid orders today',
    'ownerOverview.reportHint': 'Dates use the selected branch timezone; the initial selection is today in UTC. Export CSV from the admin web.',
    'ownerOverview.title': 'Live overview',
    'ownerOverview.updated': 'Snapshot time (UTC)',
    'paymentReview.account': 'Acct ••{tail}',
    'paymentReview.book': 'Book to an order…',
    'paymentReview.bookSuggested': 'Book to suggested order',
    'paymentReview.booked': 'Booked {amount} to {table}.',
    'paymentReview.bookedPaid': 'Booked {amount} to {table} — the order is fully paid.',
    'paymentReview.content': 'Transfer message',
    'paymentReview.description': 'Money that reached the account but could not be matched to an order automatically. Book it onto the right order or set it aside — every decision is final and audited.',
    'paymentReview.dismiss': 'Set aside',
    'paymentReview.dismissDialog.description': 'The transfer will not be booked to any order. This cannot be undone.',
    'paymentReview.dismissDialog.note': 'Note (optional)',
    'paymentReview.dismissDialog.reason': 'Reason',
    'paymentReview.dismissDialog.reasons.duplicate': 'Duplicate of a booked payment',
    'paymentReview.dismissDialog.reasons.not_a_sale': 'Not a sale',
    'paymentReview.dismissDialog.reasons.other': 'Other reason',
    'paymentReview.dismissDialog.reasons.refunded': 'Refunded to the guest',
    'paymentReview.dismissDialog.submit': 'Set aside',
    'paymentReview.dismissDialog.title': 'Set transfer aside',
    'paymentReview.dismissed': 'Transfer set aside.',
    'paymentReview.empty': 'No transfers need review.',
    'paymentReview.match.accountWarning': 'The money went to a different account than the one on the QR code. Check your bank statement before booking it.',
    'paymentReview.match.description': 'Pick an unpaid order in your branches. Only orders with at least {amount} still due are listed.',
    'paymentReview.match.exact': 'Exact',
    'paymentReview.match.loading': 'Loading orders…',
    'paymentReview.match.none': 'No order fits. Check the amount or set this transfer aside.',
    'paymentReview.match.opened': 'Opened {time}',
    'paymentReview.match.remaining': '{balance} due of {total}',
    'paymentReview.match.submit': 'Book to order',
    'paymentReview.match.title': 'Book transfer to an order',
    'paymentReview.noContent': '(no message)',
    'paymentReview.noTable': 'Takeaway',
    'paymentReview.reason.account_mismatch': 'Wrong receiving account',
    'paymentReview.reason.amount_mismatch': 'Wrong amount',
    'paymentReview.reason.intent_expired': 'Code expired',
    'paymentReview.reason.intent_not_found': 'Unknown code',
    'paymentReview.reason.intent_not_pending': 'Code already used or cancelled',
    'paymentReview.reason.no_code': 'No payment code',
    'paymentReview.reason.order_changed': 'Order changed after the code was issued',
    'paymentReview.reason.order_not_payable': 'Order no longer awaiting payment',
    'paymentReview.reason.unknown': 'Needs checking',
    'paymentReview.received': 'Received {time}',
    'paymentReview.refresh': 'Refresh',
    'paymentReview.suggestion': 'Suggested: {table} · {branch} — {balance} still due',
    'paymentReview.suggestionExact': 'Matches the amount due exactly',
    'paymentReview.title': 'Transfers to review',
    'payments.method.bank_transfer': 'Bank transfer',
    'payments.method.card': 'Card',
    'payments.method.cash': 'Cash',
    'payments.method.momo': 'MoMo wallet',
    'payments.method.other': 'Other',
    'payments.vietqr.doNotEdit': 'Don\'t edit the transfer note so the payment is confirmed automatically.',
    'payments.vietqr.expiresIn': 'Code expires in {minutes} min',
    'payments.vietqr.review': 'Payment needs manual review',
    'payments.vietqr.scanToPay': 'Scan to pay {amount}',
    'payments.vietqr.success': 'Payment received',
    'payments.vietqr.waiting': 'Waiting for bank confirmation…',
    'payoutAccounts.activatesAt': 'In use from {time}',
    'payoutAccounts.add': 'Add account',
    'payoutAccounts.approveBefore': 'Approve before {time}',
    'payoutAccounts.cancelRequest': 'Cancel request',
    'payoutAccounts.created': 'Request filed. Approve it on a POS or owner device within 24 hours.',
    'payoutAccounts.description': 'Bank accounts that receive VietQR payments. Changing them needs an owner’s approval on a registered device plus a 24-hour wait, so nobody can quietly redirect your money.',
    'payoutAccounts.disable': 'Disable account',
    'payoutAccounts.disableDialog.description': 'New VietQR codes will stop using this account. Using it again needs a new request and approval.',
    'payoutAccounts.disableDialog.lastLive': 'This is the only live account — guests cannot pay by VietQR until a new one is live.',
    'payoutAccounts.disableDialog.title': 'Disable account {account}?',
    'payoutAccounts.disabledInfo': 'Disabled by {name} at {time}',
    'payoutAccounts.disabledNotice': 'Account disabled.',
    'payoutAccounts.empty': 'No payout account yet. Guests cannot pay by VietQR.',
    'payoutAccounts.form.accountName': 'Account holder',
    'payoutAccounts.form.accountNumber': 'Account number',
    'payoutAccounts.form.bank': 'Bank',
    'payoutAccounts.form.bin': 'Bank BIN (6 digits)',
    'payoutAccounts.form.description': 'Enter the details exactly as your banking app shows them. The holder name is stored in capitals without accents.',
    'payoutAccounts.form.otherBank': 'Other bank (enter BIN)',
    'payoutAccounts.form.preview': 'Shown as: {name}',
    'payoutAccounts.form.submit': 'File request',
    'payoutAccounts.form.title': 'Add payout account',
    'payoutAccounts.inUse': 'Used for QR codes',
    'payoutAccounts.requested': 'Requested by {name} at {time}',
    'payoutAccounts.someone': 'unknown',
    'payoutAccounts.state.awaiting_device': 'Awaiting device approval',
    'payoutAccounts.state.cooling_off': 'Activating soon',
    'payoutAccounts.state.disabled': 'Disabled',
    'payoutAccounts.state.expired': 'Request expired',
    'payoutAccounts.state.live': 'Live',
    'payoutAccounts.steps.approve': 'Within 24 hours, open the POS or owner app on a registered device, go to “Payout accounts” and approve it with your password.',
    'payoutAccounts.steps.cooling': 'After approval the account waits another 24 hours before QR codes use it. Every step notifies all owners and is audited.',
    'payoutAccounts.steps.request': 'File the request here with your password.',
    'payoutAccounts.steps.title': 'How a safe account change works',
    'payoutAccounts.title': 'Payout accounts',
    'payoutAccounts.verified': 'Approved by {name} on {device} at {time}',
    'permissions.appointment.edit': 'Book, reschedule and update appointments',
    'permissions.appointment.view': 'View appointments',
    'permissions.audit.view': 'View activity log',
    'permissions.booking.manage': 'Manage the online booking link and rules',
    'permissions.branch.manage': 'Manage branches',
    'permissions.cash_voucher.approve': 'Approve cash vouchers',
    'permissions.cash_voucher.create': 'Create cash vouchers',
    'permissions.cashbook.approve': 'Approve cashbook entries',
    'permissions.cashbook.create': 'Record income/expense entries',
    'permissions.cashbook.manage': 'Manage cashbook categories',
    'permissions.cashbook.view': 'View cashbook and reports',
    'permissions.customer.edit': 'Create and edit customers',
    'permissions.customer.export': 'Export customer data',
    'permissions.customer.view': 'View customers',
    'permissions.dashboard.view': 'View dashboard',
    'permissions.device.manage': 'Manage devices',
    'permissions.einvoice.configure': 'Configure e-invoices',
    'permissions.einvoice.issue': 'Issue e-invoices',
    'permissions.insight.view': 'View business map',
    'permissions.installment.reconcile': 'Plan and reconcile installments',
    'permissions.installment.view': 'View installment balances',
    'permissions.inventory.adjust': 'Adjust stock',
    'permissions.inventory.manage': 'Manage inventory',
    'permissions.inventory.view': 'View inventory',
    'permissions.kitchen.update_status': 'Update item status',
    'permissions.kitchen.view': 'View kitchen display',
    'permissions.membership.freeze': 'Freeze memberships',
    'permissions.membership.sell': 'Sell memberships',
    'permissions.membership.view': 'View memberships',
    'permissions.menu.manage': 'Manage menu',
    'permissions.menu.toggle_availability': 'Mark items sold out/available',
    'permissions.menu.view': 'View menu',
    'permissions.message.manage': 'Cancel queued messages',
    'permissions.message.view': 'View the customer message queue',
    'permissions.module.configure': 'Turn features on/off',
    'permissions.momo.manage': 'Manage MoMo account',
    'permissions.order.create': 'Create orders',
    'permissions.order.discount': 'Apply discounts',
    'permissions.order.split_merge': 'Split/merge bills',
    'permissions.order.update': 'Edit orders',
    'permissions.order.view': 'View orders',
    'permissions.order.void_item': 'Void sent items',
    'permissions.patient_record.consent': 'Record explicit clinical consent',
    'permissions.patient_record.edit': 'Write clinical notes',
    'permissions.patient_record.view': 'Read clinical notes',
    'permissions.payment.collect': 'Collect payments',
    'permissions.payment.confirm_manual_transfer': 'Confirm bank transfers manually',
    'permissions.payment.refund': 'Refund payments',
    'permissions.payout_account.manage': 'Manage payout accounts',
    'permissions.printer.manage': 'Manage printers',
    'permissions.project.manage': 'Manage project milestones',
    'permissions.qr_ordering.confirm': 'Confirm QR orders',
    'permissions.qr_ordering.manage': 'Manage QR ordering',
    'permissions.quote.manage': 'Create, revise and publish quotes',
    'permissions.quote.view': 'View quotes',
    'permissions.recall.manage': 'Manage clinical follow-up',
    'permissions.report.export': 'Export reports',
    'permissions.report.view': 'View reports',
    'permissions.resource.manage': 'Manage resources and working windows',
    'permissions.resource.view': 'View resources and working windows',
    'permissions.role.manage': 'Manage roles & permissions',
    'permissions.settings.manage': 'Manage business settings',
    'permissions.shift.close': 'Close shifts',
    'permissions.shift.open': 'Open shifts',
    'permissions.shift.view_all': 'View all shifts',
    'permissions.staff.manage': 'Manage staff',
    'permissions.table.manage': 'Manage tables',
    'permissions.table.transfer': 'Transfer/merge tables',
    'permissions.table.view': 'View tables',
    'permissions.text.customize': 'Customise texts',
    'permissions.trainer_shift.manage': 'Manage trainer shifts (also requires resource permissions)',
    'permissions.treatment_package.refund_approve': 'Approve session refunds',
    'permissions.treatment_package.refund_request': 'Request a session refund',
    'permissions.treatment_package.sell': 'Sell treatment packages',
    'permissions.treatment_package.view': 'View treatment packages',
    'pinned.customize': 'Choose pinned screens',
    'pinned.failed': 'This browser could not save pinned screens. Check browser storage permissions and try again.',
    'pinned.hint': 'Saved in this browser for this account. Screens without access are hidden.',
    'pinned.invalid': 'Saved pins are damaged. Reset them to choose screens again.',
    'pinned.reset': 'Reset pins',
    'pinned.title': 'Pinned screens',
    'pos.accessibility.largeText': 'Large text',
    'pos.accessibility.largeTextHint': 'Use at least 130% text size. Larger system text is kept.',
    'pos.accessibility.oneHand': 'One-hand mode',
    'pos.accessibility.oneHandHint': 'Move the phone workspace down within thumb reach. Full height returns while typing.',
    'pos.accessibility.title': 'Device accessibility',
    'pos.chooseSurface': 'What will this device be used for?',
    'pos.chooseSurfaceHint': 'You can change this at any time in Device settings.',
    'pos.guestTotal.due': 'Amount due',
    'pos.guestTotal.read': 'Read total aloud',
    'pos.guestTotal.spoken': 'The amount due is {amount} Vietnamese dong.',
    'pos.guestTotal.stop': 'Stop reading',
    'pos.guestTotal.stopFailed': 'Could not stop the device voice. Mute the device and try again.',
    'pos.guestTotal.title': 'Show total to guest',
    'pos.guestTotal.unavailable': 'Could not read aloud. Check that the device has a voice for this language.',
    'pos.more': 'More',
    'pos.network.offline': 'Server unreachable',
    'pos.network.orderPending': 'No confirmed result. This kitchen send is held on this device until sign-out or restart. Retry sends the same request, not a second order. Editing is locked until the result is known.',
    'pos.network.pending': '{count} kitchen sends awaiting retry',
    'pos.network.queueHint': 'Kept until sign-out or app restart. Nothing retries automatically. Payments are never queued.',
    'pos.network.reviewRetry': 'Open order to retry',
    'pos.noAccess': 'Your account has no access to this mode yet.',
    'pos.offlineBanner': 'Cannot reach the server. Retry failed actions when the connection returns.',
    'pos.pins.pin': 'Pin this screen',
    'pos.pins.title': 'Pinned shortcuts',
    'pos.pins.unpin': 'Unpin this screen',
    'pos.printHubActive': 'Print hub active',
    'pos.qrBillToast': 'Table {table} requested the bill',
    'pos.qrCallStaffToast': 'Table {table}: a guest is calling for staff',
    'pos.qrRequestToast': 'Table {table} sent an order request',
    'pos.surface.admin': 'Admin',
    'pos.surface.kds': 'Kitchen & bar',
    'pos.surface.owner': 'Owner',
    'pos.surface.pos': 'Cashier',
    'pos.surface.waiter': 'Waiter',
    'pos.surfaceHint.kds': 'Live kitchen and bar tickets',
    'pos.surfaceHint.owner': 'Follow sales and reports anywhere',
    'pos.surfaceHint.pos': 'Take orders, collect payments and print receipts',
    'pos.surfaceHint.waiter': 'Take orders at the table and handle QR requests',
    'pos.switchSurface': 'Switch work mode',
    'pos.undo.action': 'Undo',
    'pos.undo.removed': 'Removed {name} · undo within 5 seconds',
    'pos.undo.unavailable': 'Could not restore the line. The draft is full or has already changed.',
    'pos.undo.voidPending': 'The void request will be sent in 5 seconds. Undo or close this sheet to cancel. Manager approval is still required.',
    'printersPage.auto': 'Automatic',
    'printersPage.columns.by': 'Requested by',
    'printersPage.columns.kind': 'Document',
    'printersPage.columns.orders': 'Orders',
    'printersPage.columns.printed': 'Printed',
    'printersPage.columns.table': 'Table',
    'printersPage.columns.time': 'Time',
    'printersPage.copy': 'Reprint #{n}',
    'printersPage.empty': 'Nothing was printed in the last 24 hours.',
    'printersPage.hint': 'Printers connect to a print hub device (the POS app). This page shows whether a hub is listening and what was printed in the last 24 hours.',
    'printersPage.hubOffline': 'No print hub online',
    'printersPage.hubOfflineHint': 'Open the POS app on the device connected to the printers and turn on “Use this device as the print hub” under Printers.',
    'printersPage.hubOnline': 'Print hub online',
    'printersPage.noneWaiting': 'Nothing waiting',
    'printersPage.notPrinted': 'Not printed yet',
    'printersPage.openMenu': 'Open menu',
    'printersPage.printedOn': '{device} · {time}',
    'printersPage.settings': 'Print settings',
    'printersPage.stations': 'Kitchen and bar stations are set per menu category.',
    'printersPage.title': 'Printers',
    'printersPage.waiting': '{count} waiting to print',
    'printing.add': 'Add printer',
    'printing.billQueued': 'No print hub is online. The bill prints when one connects.',
    'printing.billSent': 'Bill sent to the printer',
    'printing.doc.bill': 'PROVISIONAL BILL',
    'printing.doc.method.bank_transfer': 'Bank transfer',
    'printing.doc.method.card': 'Card',
    'printing.doc.method.cash': 'Cash',
    'printing.doc.method.momo': 'MoMo wallet',
    'printing.doc.method.other': 'Other',
    'printing.doc.notReceipt': 'Provisional - not a payment receipt',
    'printing.doc.note': 'Note: {note}',
    'printing.doc.receipt': 'RECEIPT',
    'printing.doc.staff': 'Staff: {name}',
    'printing.doc.table': 'Table: {table}',
    'printing.doc.thanks': 'Thank you and see you again!',
    'printing.doc.time': 'Time: {time}',
    'printing.doc.total': 'TOTAL (VND)',
    'printing.doc.voided': 'VOIDED',
    'printing.failedToast': '{kind} for {table} didn\'t print.',
    'printing.hub.blocked': 'Print jobs run only while someone who can take payments is signed in here and the Printing module is on.',
    'printing.hub.enable': 'Use this device as the print hub',
    'printing.hub.hint': 'This device prints the branch\'s kitchen tickets, bills and receipts. Keep it plugged in and on the shop\'s Wi-Fi.',
    'printing.hub.offline': 'Print hub is waiting for the connection…',
    'printing.hub.online': 'Print hub is on and listening for print jobs.',
    'printing.hub.title': 'Print hub',
    'printing.invalidIp': 'Only printers on the local network are allowed (e.g. 192.168.1.200).',
    'printing.invalidPort': 'Only printer port 9100 is allowed.',
    'printing.ipAddress': 'IP address',
    'printing.kind.bill': 'Bill',
    'printing.kind.kitchen_ticket': 'Kitchen ticket',
    'printing.kind.receipt': 'Receipt',
    'printing.noPrinter': 'No printer is set up for this ticket.',
    'printing.notSet': 'Not set',
    'printing.paperMm': '{mm} mm',
    'printing.paperWidth': 'Paper width',
    'printing.port': 'Port',
    'printing.printBill': 'Print bill',
    'printing.raster': 'Print as image',
    'printing.rasterHint': 'Keeps Vietnamese accents. Turn off for printers that only print plain text.',
    'printing.recent.empty': 'Nothing has been printed on this device yet.',
    'printing.recent.failed': 'Failed',
    'printing.recent.printed': 'Printed',
    'printing.recent.printing': 'Printing…',
    'printing.recent.reprint': 'Reprint',
    'printing.recent.reprintQueued': 'Reprint sent to the print hub',
    'printing.recent.title': 'Recent prints',
    'printing.remove': 'Remove printer',
    'printing.removed': 'Printer removed',
    'printing.reprintMark': 'REPRINT #{count}',
    'printing.saved': 'Printer saved',
    'printing.station.bar': 'Bar',
    'printing.station.cashier': 'Cashier',
    'printing.station.kitchen': 'Kitchen',
    'printing.stationHint.bar': 'Drink tickets. Without a bar printer they print in the kitchen.',
    'printing.stationHint.cashier': 'Bills and receipts',
    'printing.stationHint.kitchen': 'Kitchen tickets',
    'printing.testPrint': 'Test print',
    'printing.testSample': 'Cà phê sữa đá — Vietnamese accents test',
    'printing.testSent': 'Test ticket sent',
    'printing.title': 'Printers',
    'printing.unreachable': 'Couldn\'t reach the printer. Check its IP address and power.',
    'qr.add': 'Add',
    'qr.busy': 'We\'re busy right now. Please try again in a minute.',
    'qr.card.scan': 'Scan to see the menu and order',
    'qr.cart.empty': 'No items yet',
    'qr.cart.items.one': '{count} item',
    'qr.cart.items.other': '{count} items',
    'qr.cart.notePlaceholder': 'Note (e.g. less sugar)',
    'qr.cart.title': 'Your order',
    'qr.cart.total': 'Subtotal',
    'qr.categories': 'Menu categories',
    'qr.decrease': 'Decrease quantity',
    'qr.emptyMenu': 'The menu is being updated.',
    'qr.error': 'Could not send your order. Please try again or call staff.',
    'qr.failure.optionsChanged': 'Some options just sold out or changed. Please choose again for the marked items.',
    'qr.failure.soldOut': 'Some items just sold out and were removed from your order.',
    'qr.failure.tableNotOpen': 'This table isn\'t open yet. Please ask staff to start your order.',
    'qr.failure.tooMany': 'You have several orders waiting for confirmation. Please wait for staff.',
    'qr.failure.tooManyItems': 'You can order at most {count} at a time.',
    'qr.inOrder': '{count} in your order',
    'qr.increase': 'Increase quantity',
    'qr.invalidLink.description': 'Please ask staff for help or scan the code on your table again.',
    'qr.invalidLink.title': 'This QR code is not valid',
    'qr.landing.description': 'Scan the QR code on your table to see the menu and order.',
    'qr.landing.title': 'Order with a QR code',
    'qr.live.announce': 'Order {code}: {status}',
    'qr.live.item.pending': 'Waiting',
    'qr.live.item.preparing': 'Preparing',
    'qr.live.item.ready': 'Ready',
    'qr.live.item.served': 'Served',
    'qr.live.item.voided': 'Removed',
    'qr.live.order': 'Order {code}',
    'qr.live.stage.awaitingPayment': 'Waiting for payment',
    'qr.live.stage.cancelled': 'Cancelled',
    'qr.live.stage.confirming': 'Waiting for staff',
    'qr.live.stage.paid': 'Paid',
    'qr.live.stage.preparing': 'Being prepared',
    'qr.live.stage.ready': 'Ready to serve',
    'qr.live.stage.sent': 'Sent to the kitchen',
    'qr.live.stage.served': 'Served',
    'qr.live.title': 'Your orders',
    'qr.menu': 'Menu',
    'qr.noteLabel': 'Note for {name}',
    'qr.options.add': 'Add',
    'qr.options.change': 'Change options for {name}',
    'qr.options.empty': 'This dish has no options right now.',
    'qr.options.invalid': 'These options sold out or changed — tap to choose again.',
    'qr.options.label': 'Options',
    'qr.options.none': 'None',
    'qr.options.noneChosen': 'No options chosen',
    'qr.options.quantity': 'Quantity',
    'qr.options.rule.exactly': 'Required · pick {min}',
    'qr.options.rule.optional': 'Optional · up to {max}',
    'qr.options.rule.optionalOne': 'Optional · up to 1',
    'qr.options.rule.range': 'Required · pick {min}–{max}',
    'qr.options.soldOut': 'Sold out',
    'qr.options.update': 'Update',
    'qr.priceNote': 'Final prices are confirmed by the restaurant.',
    'qr.service.billSent': 'Your bill request has been sent.',
    'qr.service.callStaff': 'Call staff',
    'qr.service.cooldown': 'A recent request was sent. Please wait a moment.',
    'qr.service.failed': 'Could not send your request. Please try again.',
    'qr.service.requestBill': 'Request bill',
    'qr.service.sending': 'Sending…',
    'qr.service.staffOffline': 'No staff device is connected right now. Please ask someone nearby for help.',
    'qr.service.staffSent': 'Staff have been notified.',
    'qr.service.tableNotOpen': 'This table is not open yet. Please ask staff for help.',
    'qr.soldOut': 'Sold out',
    'qr.submit': 'Send order',
    'qr.submitted.code': 'Order code: {code}',
    'qr.submitted.confirmed': 'The restaurant has received your order.',
    'qr.submitted.orderMore': 'Order more',
    'qr.submitted.pending': 'Staff will confirm your order shortly.',
    'qr.submitted.title': 'Order sent!',
    'qr.submitting': 'Sending…',
    'qr.table': 'Table {table}',
    'qr.title': 'Order at your table',
    'qr.unavailable.description': 'Please call a member of staff.',
    'qr.unavailable.title': 'QR ordering is paused',
    'qr.viewCart': 'View order',
    'qr.voice.addToCart': 'Add to my order',
    'qr.voice.added.one': 'Added {count} dish',
    'qr.voice.added.other': 'Added {count} dishes',
    'qr.voice.blocked': 'The microphone is blocked. Allow it for this page in your browser settings, or type below.',
    'qr.voice.open': 'Speak your order',
    'qr.voice.optionsHint': 'Options are preselected — you can change them when you review your order.',
    'qr.voice.privacy': 'Your browser turns speech into text (it may use its maker\'s online service). Only the text is sent to find your dishes, and it isn\'t kept.',
    'qr.voice.unsupported': 'This browser can\'t take voice input — you can type your order below.',
    'qrOrderingPage.empty': 'No QR orders today.',
    'qrOrderingPage.hint': 'Guests scan the code on their table, order from their phone and staff confirm the round.',
    'qrOrderingPage.manageTables': 'Manage tables',
    'qrOrderingPage.pending': 'Waiting for confirmation',
    'qrOrderingPage.pendingHint': 'Confirm these rounds on the POS or waiter app.',
    'qrOrderingPage.printCodes': 'Print QR codes',
    'qrOrderingPage.settings': 'QR ordering settings',
    'qrOrderingPage.steps.confirm': 'Staff confirm the round on the POS or waiter app; the kitchen ticket then prints.',
    'qrOrderingPage.steps.pay': 'The guest asks for the bill or pays by transfer from the same page.',
    'qrOrderingPage.steps.print': 'Print one QR card per table and place it on the table.',
    'qrOrderingPage.steps.scan': 'The guest scans, picks dishes and sends the order.',
    'qrOrderingPage.steps.title': 'How it works',
    'qrOrderingPage.title': 'QR ordering',
    'qrOrderingPage.today': 'QR orders today',
    'qrOrderingPage.viewOrders': 'View all orders',
    'qrPrint.back': 'Back to floor plan',
    'qrPrint.count.one': '{count} QR code · {branch}',
    'qrPrint.count.other': '{count} QR codes · {branch}',
    'qrPrint.description': 'Each card carries the unique QR code of one table. Print on A4 (6 cards per page), then cut along the dashed lines.',
    'qrPrint.empty': 'There are no tables in use to print codes for.',
    'qrPrint.missing.one': '{count} table has no printable QR code: {names}.',
    'qrPrint.missing.other': '{count} tables have no printable QR code: {names}.',
    'qrPrint.notConfigured': 'The ordering site address (ORDER_WEB_ORIGIN) is not configured, so QR codes can\'t be printed. Contact your system administrator.',
    'qrPrint.print': 'Print',
    'qrPrint.qrLabel': 'QR ordering code for table {table}',
    'qrPrint.secret': 'Each QR code is the ordering key of its table: place it only on that table and don\'t share photos of it. If a code leaks, create a new one from the floor plan.',
    'qrPrint.title': 'Print QR ordering codes',
    'quote.accept': 'Accept quote',
    'quote.accepted': 'Quote accepted',
    'quote.busy': 'Connection failed or too many requests. Reload later.',
    'quote.confirm': 'I have reviewed the items and accept this quote version.',
    'quote.connection': 'Connection failed. Reload to check.',
    'quote.expires': 'Link expires',
    'quote.hint': 'Accepting this quote is not a payment. Do not send bank details or health records here.',
    'quote.invalid': 'This link expired or the quote changed. Request a new link.',
    'quote.unavailable': 'Quote unavailable',
    'quote.uncertain': 'Result uncertain. Reload to check before retrying.',
    'quote.version': 'Version',
    'reports.apply': 'View report',
    'reports.collections': 'Net receipts',
    'reports.description': 'Net receipts by day, payment method and shift. Top dishes count only fully paid orders. Dates use the branch\'s time zone.',
    'reports.export': 'Export CSV',
    'reports.exportFailed': 'Could not export the report. Check your access and connection, then try again.',
    'reports.from': 'From',
    'reports.invalidRange': 'Choose an accessible branch and a date range of 1 to 93 days.',
    'reports.shifts': 'Receipts by shift',
    'reports.title': 'Sales reports',
    'reports.to': 'To',
    'reports.topProducts': 'Top dishes · paid orders',
    'roleEditor.clearGroup': 'Clear group',
    'roleEditor.create': 'Create role',
    'roleEditor.created': 'Role {name} created.',
    'roleEditor.custom': 'Custom',
    'roleEditor.delete': 'Delete role',
    'roleEditor.deleteDescription': 'The role is removed permanently. This cannot be undone.',
    'roleEditor.deleteTitle': 'Delete the role {name}?',
    'roleEditor.deleted': 'Role {name} deleted.',
    'roleEditor.description': 'Built-in roles are view-only. Duplicate one to create a role tailored to your business.',
    'roleEditor.discard': 'Discard changes',
    'roleEditor.discardDescription': 'The changes you made to this role will be lost.',
    'roleEditor.discardTitle': 'Discard unsaved changes?',
    'roleEditor.duplicate': 'Duplicate',
    'roleEditor.duplicateName': '{name} (copy)',
    'roleEditor.granted': 'allowed',
    'roleEditor.holdersOutOfReach': 'This role is held by people outside your authority (other branches or more rights), so you cannot change its permissions.',
    'roleEditor.inUse': 'Assigned to {count} staff — change their roles before deleting it.',
    'roleEditor.listLabel': 'Roles',
    'roleEditor.members': 'Assigned: {count}',
    'roleEditor.moduleOff': 'Feature switched off',
    'roleEditor.name': 'Role name',
    'roleEditor.nameHint': 'A clear name that differs from other roles, so nobody assigns the wrong one.',
    'roleEditor.nameRequired': 'Enter a role name.',
    'roleEditor.newRole': 'New role',
    'roleEditor.notEditable': 'This role has permissions beyond your own, so you cannot edit it.',
    'roleEditor.notGranted': 'not allowed',
    'roleEditor.notYours': 'You do not hold this permission, so you cannot grant it.',
    'roleEditor.permissionCount': '{count}/{total} permissions',
    'roleEditor.permissions': 'Permissions',
    'roleEditor.readOnly': 'Built-in roles are view-only. Duplicate it to customise.',
    'roleEditor.saved': 'Role {name} saved.',
    'roleEditor.selectGroup': 'Select group',
    'roleEditor.sensitive': 'Sensitive',
    'roleEditor.sensitiveHint': 'Sensitive permissions (money, security) require you to confirm your password when granting them.',
    'roleEditor.system': 'Built-in',
    'roleEditor.title': 'Roles & permissions',
    'roleEditor.unsaved': 'Unsaved changes',
    'roles.cashier': 'Cashier',
    'roles.kitchen': 'Kitchen / Bar',
    'roles.manager': 'Manager',
    'roles.owner': 'Owner',
    'roles.waiter': 'Waiter',
    'settings.appearance.description': 'Preferences are saved in this browser.',
    'settings.appearance.title': 'Appearance & language',
    'settings.texts.custom': 'Custom text',
    'settings.texts.default': 'Default',
    'settings.texts.description': 'Rename labels to match how your team talks (e.g. “Table” → “Room”). Plain text only; payment and sign-in texts are locked to prevent fraud.',
    'settings.texts.editingLocale': 'Editing language',
    'settings.texts.key': 'Key',
    'settings.texts.locked': 'Locked',
    'settings.texts.noResults': 'No matching texts',
    'settings.texts.onlyCustom': 'Only customised',
    'settings.texts.ownerOnly': 'Owner only',
    'settings.texts.placeholdersHint': 'Keep placeholders: {placeholders}',
    'settings.texts.saved': 'Saved {count} changes',
    'settings.texts.searchPlaceholder': 'Search by key or text…',
    'settings.texts.title': 'Custom texts',
    'settings.texts.unsaved': '{count} unsaved changes',
    'setup.branches': 'Create a branch',
    'setup.branchesHint': 'At least one active branch.',
    'setup.done': 'Complete',
    'setup.menu': 'Build your menu',
    'setup.menuHint': 'At least one active dish in an active category.',
    'setup.payments': 'Activate bank payments',
    'setup.paymentsHint': 'A verified, live payout account selected for VietQR.',
    'setup.pending': 'Not complete',
    'setup.progress': '{completed}/{total} steps complete · {percent}%',
    'setup.register': 'Activate a register',
    'setup.registerHint': 'Enroll an active POS device to take payments.',
    'setup.scope': 'Based on saved data in branches you can access. Only steps you may manage are shown; not a certification that the shop is ready to trade.',
    'setup.staff': 'Invite a teammate',
    'setup.staffHint': 'Optional for a one-person shop: add another active staff account.',
    'setup.tables': 'Set up tables and QR codes',
    'setup.tablesHint': 'Active tables in each accessible branch; printable codes when QR ordering is on.',
    'setup.title': 'Getting started',
    'setup.unavailable': 'Could not check this step. Open the screen to check access and retry.',
    'sharedScheduling.active': 'Active',
    'sharedScheduling.addAppointment': 'Book appointment',
    'sharedScheduling.addCustomer': 'Add customer',
    'sharedScheduling.addResource': 'Add resource',
    'sharedScheduling.addWindow': 'Add window',
    'sharedScheduling.allResources': 'All resources',
    'sharedScheduling.apply': 'Apply filters',
    'sharedScheduling.appointmentsHint': 'Live saved bookings, not a calendar preview. Results are paged in creation order; filter the period and refresh to see changes.',
    'sharedScheduling.availability': 'Working windows',
    'sharedScheduling.bookingPermissions': 'Booking and rescheduling also need customer.view and resource.view. You can still update statuses with appointment.edit.',
    'sharedScheduling.branch': 'Branch',
    'sharedScheduling.changeStatus': 'Change status',
    'sharedScheduling.checkWindows': 'Check the resource\'s working windows before booking:',
    'sharedScheduling.confirmStatus': 'Change the appointment to "{status}"? This cannot be undone.',
    'sharedScheduling.consentLabel': 'The customer has agreed to receive messages. Leave unchecked without their consent.',
    'sharedScheduling.consentUpdated': 'Consent last changed (UTC)',
    'sharedScheduling.consented': 'Messaging allowed',
    'sharedScheduling.currentStatus': 'Current status',
    'sharedScheduling.customer': 'Customer',
    'sharedScheduling.customerDetails': 'Customer details',
    'sharedScheduling.customerSearchHint': 'Shows up to 20 matching customers. Refine the name or phone to find more.',
    'sharedScheduling.customersHint': 'Search by name without accents or by phone. Customer records are shared across this account\'s branches.',
    'sharedScheduling.day': 'Day',
    'sharedScheduling.deactivateHint': 'Deactivation keeps history. Cancel or finish booked and checked-in appointments before deactivating.',
    'sharedScheduling.details': 'View / edit',
    'sharedScheduling.deviceTimeWarning': 'The branch time zone is {timezone}. If this device uses another time zone, the times shown differ from branch time.',
    'sharedScheduling.duration': 'Duration',
    'sharedScheduling.edit': 'Edit',
    'sharedScheduling.editResource': 'Edit resource',
    'sharedScheduling.endsAt': 'Ends at (with offset)',
    'sharedScheduling.errors.ambiguous_or_missing_local_time': 'A local time is missing or repeated at a daylight-saving transition. Choose another time.',
    'sharedScheduling.errors.appointment_not_booked': 'Only booked appointments can be rescheduled. Reload to see its current status.',
    'sharedScheduling.errors.appointment_not_started': 'This appointment has not started yet and cannot be marked no-show.',
    'sharedScheduling.errors.appointment_overlap': 'The resource is already booked during this period. Choose another period or resource.',
    'sharedScheduling.errors.availability_has_appointments': 'These windows would leave an active appointment outside working hours. Keep its window or reschedule it first.',
    'sharedScheduling.errors.customer_phone_taken': 'A customer already uses this phone number. Search for the existing record.',
    'sharedScheduling.errors.export_limit_exceeded': 'JSON export supports at most 5,000 customers. This account exceeds that limit.',
    'sharedScheduling.errors.invalid_appointment_transition': 'This status change is not allowed. Reload the latest appointment.',
    'sharedScheduling.errors.membership_unavailable': 'Membership expired, frozen, not started or exhausted. Reload and select an active membership.',
    'sharedScheduling.errors.outside_resource_availability': 'The appointment must fit entirely inside one working window.',
    'sharedScheduling.errors.resource_has_appointments': 'This resource still has booked or checked-in appointments. Cancel or finish them first.',
    'sharedScheduling.errors.resource_inactive': 'This resource is inactive. Choose an active resource.',
    'sharedScheduling.errors.resource_name_taken': 'Another resource in this branch has this name.',
    'sharedScheduling.errors.stale_version': 'Someone changed this record. Your changes were not saved. Discard this form and reload the latest version.',
    'sharedScheduling.errors.treatment_package_unavailable': 'This package has expired or has no sessions left. Refresh and choose another package.',
    'sharedScheduling.export': 'Export JSON',
    'sharedScheduling.firstPage': 'First page',
    'sharedScheduling.inactive': 'Inactive',
    'sharedScheduling.invalidRange': 'Enter a valid period of up to 31 days, with an explicit offset on both timestamps.',
    'sharedScheduling.kind': 'Resource type',
    'sharedScheduling.kinds.chair': 'Chair',
    'sharedScheduling.kinds.equipment': 'Equipment',
    'sharedScheduling.kinds.person': 'Person',
    'sharedScheduling.kinds.room': 'Room',
    'sharedScheduling.loading': 'Loading…',
    'sharedScheduling.minutes': '{count} min',
    'sharedScheduling.mobileHint': 'Appointments for one day, shown in device time. The list refreshes when something changes; tap refresh if you were offline.',
    'sharedScheduling.name': 'Name',
    'sharedScheduling.nav.appointments': 'Appointments',
    'sharedScheduling.nav.customers': 'Customers',
    'sharedScheduling.nav.resources': 'Resources',
    'sharedScheduling.newStatus': 'New status',
    'sharedScheduling.nextDay': 'Next day',
    'sharedScheduling.nextPage': 'Next page',
    'sharedScheduling.noActiveResources': 'No active resources yet. Ask a manager to add resources and working hours in the admin site.',
    'sharedScheduling.noAppointments': 'No saved appointments in this period.',
    'sharedScheduling.noBranch': 'No accessible active branch. Ask an owner to assign a branch or create one.',
    'sharedScheduling.noConsent': 'No messaging consent',
    'sharedScheduling.noCustomers': 'No customers found. Try a different search or add a customer.',
    'sharedScheduling.noResources': 'No resources in this branch. Add one, then define its working windows.',
    'sharedScheduling.noWindows': 'No working windows: this resource cannot accept bookings.',
    'sharedScheduling.notes': 'Notes',
    'sharedScheduling.offsetHint': 'Use a full timestamp with seconds and an explicit offset, for example 2027-01-15T09:00:00+07:00 or 2027-01-15T02:00:00Z. Your device timezone is not inferred.',
    'sharedScheduling.online': 'Booked online',
    'sharedScheduling.phone': 'Phone',
    'sharedScheduling.phoneHint': 'Vietnamese numbers such as 0912345678 are saved as +84912345678. Other countries need a +country code.',
    'sharedScheduling.pickDay': 'Choose day',
    'sharedScheduling.previousDay': 'Previous day',
    'sharedScheduling.rangeHint': 'Filter up to 31 days using full timestamps with explicit offsets. The initial range is today in UTC. Displayed times use the branch timezone; UTC timestamps are also shown.',
    'sharedScheduling.readOnly': 'You have view-only access. Changes require separate permissions.',
    'sharedScheduling.refresh': 'Refresh saved data',
    'sharedScheduling.reloadDiscard': 'Discard changes and reload',
    'sharedScheduling.removeWindow': 'Remove window',
    'sharedScheduling.reschedule': 'Reschedule',
    'sharedScheduling.resource': 'Resource',
    'sharedScheduling.resourcesHint': 'Manage people, rooms, chairs and equipment. A resource needs working windows before it can be booked.',
    'sharedScheduling.saved': 'Saved.',
    'sharedScheduling.search': 'Search',
    'sharedScheduling.searchCustomer': 'Find a customer by name or phone',
    'sharedScheduling.selectCustomer': 'Select customer',
    'sharedScheduling.selectResource': 'Select active resource',
    'sharedScheduling.startTime': 'Start time',
    'sharedScheduling.startsAt': 'Starts at (with offset)',
    'sharedScheduling.statusHint': 'No-show is allowed only after the appointment starts. Completed, cancelled and no-show appointments cannot be reopened.',
    'sharedScheduling.statuses.booked': 'Booked',
    'sharedScheduling.statuses.cancelled': 'Cancelled',
    'sharedScheduling.statuses.checked_in': 'Checked in',
    'sharedScheduling.statuses.completed': 'Completed',
    'sharedScheduling.statuses.no_show': 'No-show',
    'sharedScheduling.tags': 'Tags',
    'sharedScheduling.tagsHint': 'Separate with commas. Up to 20 tags, 40 characters each; duplicates are rejected.',
    'sharedScheduling.timezone': 'Branch timezone: {timezone}',
    'sharedScheduling.today': 'Today',
    'sharedScheduling.unknownCustomer': 'Customer not loaded',
    'sharedScheduling.unknownOutcome': 'The connection dropped, so it is unclear whether the appointment was saved. Refresh the list to check before booking again.',
    'sharedScheduling.unknownResource': 'Resource not visible',
    'sharedScheduling.version': 'Version {version}',
    'sharedScheduling.window': 'Window {number}',
    'sharedScheduling.windowsHint': 'These are dated windows, not recurring rules. Saving replaces all windows. Up to 100 non-overlapping windows, each at most 31 days; existing active bookings must remain covered.',
    'shifts.blindCountHint': 'Count the drawer first — the expected amount is shown only after closing the shift.',
    'shifts.close': 'Close shift',
    'shifts.closed': 'Shift closed',
    'shifts.countedCash': 'Counted cash',
    'shifts.difference': 'Difference',
    'shifts.expectedCash': 'Expected cash',
    'shifts.open': 'Open shift',
    'shifts.openingCash': 'Opening cash',
    'shifts.saveFailed': 'Could not save the shift. Check the connection, active shift and pending vouchers, then try again.',
    'shiftsPage.balanced': 'Balanced',
    'shiftsPage.blind': 'Hidden until counted',
    'shiftsPage.columns.by': 'Cashier',
    'shiftsPage.columns.closed': 'Closed',
    'shiftsPage.columns.counted': 'Counted',
    'shiftsPage.columns.difference': 'Difference',
    'shiftsPage.columns.expected': 'Expected',
    'shiftsPage.columns.opened': 'Opened',
    'shiftsPage.columns.opening': 'Opening cash',
    'shiftsPage.columns.receipts': 'Receipts',
    'shiftsPage.empty': 'No shifts in this range.',
    'shiftsPage.from': 'From',
    'shiftsPage.hint': 'Cash shifts opened in the selected range. The expected cash is shown only after the cashier has counted.',
    'shiftsPage.invalidRange': 'Pick a range of at most 31 days, with the start before the end.',
    'shiftsPage.openNow': '{count} open now',
    'shiftsPage.over': 'Over {amount}',
    'shiftsPage.short': 'Short {amount}',
    'shiftsPage.status.closed': 'Closed',
    'shiftsPage.status.open': 'Open',
    'shiftsPage.title': 'Shifts',
    'shiftsPage.to': 'To',
    'staff.actions.disable': 'Disable account',
    'staff.actions.edit': 'Edit',
    'staff.actions.enable': 'Enable',
    'staff.actions.more': 'More actions for {name}',
    'staff.actions.resetPassword': 'Reset password',
    'staff.add': 'Add staff member',
    'staff.columns.actions': 'Actions',
    'staff.columns.branches': 'Branches',
    'staff.columns.member': 'Staff member',
    'staff.columns.roles': 'Roles',
    'staff.columns.status': 'Status',
    'staff.description': 'Create sign-in accounts and assign roles and branches. Accounts of former staff are disabled rather than deleted, so history stays intact.',
    'staff.disable.confirm': 'Disable account',
    'staff.disable.description': '{name} will be signed out of every device immediately and can no longer sign in. Their orders and shifts stay on record.',
    'staff.disable.done': '{name} has been disabled.',
    'staff.disable.title': 'Disable {name}?',
    'staff.empty': 'No matching staff.',
    'staff.enable.confirm': 'Enable',
    'staff.enable.description': '{name} will be able to sign in again with their current roles.',
    'staff.enable.done': '{name} can sign in again.',
    'staff.enable.title': 'Enable {name}?',
    'staff.filter.active': 'Active',
    'staff.filter.all': 'All',
    'staff.filter.disabled': 'Disabled',
    'staff.filter.label': 'Filter by status',
    'staff.form.account': 'Account',
    'staff.form.allBranches': 'All branches',
    'staff.form.allBranchesHint': 'Including branches opened later.',
    'staff.form.branches': 'Works at',
    'staff.form.branchesRequired': 'Select at least one branch.',
    'staff.form.copied': 'Copied',
    'staff.form.copy': 'Copy',
    'staff.form.create': 'Create account',
    'staff.form.createTitle': 'Add staff member',
    'staff.form.created': 'Account created for {name}.',
    'staff.form.displayName': 'Display name',
    'staff.form.displayNameHint': 'Printed on receipts, kitchen tickets and in the activity log.',
    'staff.form.displayNameRequired': 'Enter a display name.',
    'staff.form.editTitle': 'Edit {name}',
    'staff.form.generate': 'Generate a random password',
    'staff.form.password': 'Initial password',
    'staff.form.passwordHint': 'At least 10 characters. Share it privately and ask them to change it after first sign-in.',
    'staff.form.passwordTooShort': 'Passwords need at least 10 characters.',
    'staff.form.roleLocked': 'Beyond your own rights',
    'staff.form.roles': 'Roles',
    'staff.form.rolesHint': 'A staff member gets the combined permissions of the selected roles.',
    'staff.form.rolesRequired': 'Select at least one role.',
    'staff.form.save': 'Save changes',
    'staff.form.sensitiveRole': 'Has sensitive permissions',
    'staff.form.someBranches': 'Selected branches only',
    'staff.form.updated': 'Changes to {name} saved.',
    'staff.form.username': 'Username',
    'staff.form.usernameHint': '3–40 characters: lowercase letters, digits, dot, underscore, hyphen. Cannot be changed later.',
    'staff.form.usernameInvalid': 'Use 3–40 lowercase letters, digits or . _ - only.',
    'staff.locked.self': 'This is your own account — ask someone with more rights to change it.',
    'staff.locked.selfShort': 'Your account',
    'staff.locked.stronger': 'This account has more rights than you or works at another branch.',
    'staff.locked.strongerShort': 'Beyond your rights',
    'staff.reset.confirm': 'Reset password',
    'staff.reset.description': '{name} will be signed out of every device straight away. Share the new password privately.',
    'staff.reset.done': 'Password reset. {name} must sign in again with the new password.',
    'staff.reset.password': 'New password',
    'staff.reset.title': 'Reset password for {name}',
    'staff.searchPlaceholder': 'Search by name or username',
    'staff.status.active': 'Active',
    'staff.status.disabled': 'Disabled',
    'staff.title': 'Staff',
    'staff.total': 'Showing {shown} of {total} staff',
    'staff.unknownBranch': 'Closed branch',
    'staff.you': 'You',
    'tableScan.action': 'Scan table QR',
    'tableScan.camera': 'Use camera',
    'tableScan.cameraFailed': 'Camera unavailable or permission denied',
    'tableScan.confirmHint': 'Table {table} · {branch}. Nothing is ordered until you review and send.',
    'tableScan.confirmTitle': 'Open this table?',
    'tableScan.failed': 'Could not look up the table. Check your connection and try again.',
    'tableScan.invalid': 'Scan a table QR or paste a valid table link.',
    'tableScan.lookup': 'Find table',
    'tableScan.notFound': 'This QR is no longer valid or belongs to another shop or branch. Check the selected branch.',
    'tableScan.open': 'Open table',
    'tableScan.pasteHint': 'Or paste the table QR link',
    'tableScan.privacy': 'Images stay on this device and are not saved.',
    'tables.allAreas': 'All areas',
    'tables.empty': 'No tables yet. Ask a manager to set up the table map.',
    'tables.merge': 'Merge tables',
    'tables.open': 'Open table',
    'tables.seats.one': '{count} seat',
    'tables.seats.other': '{count} seats',
    'tables.status.available': 'Available',
    'tables.status.awaiting_payment': 'Awaiting payment',
    'tables.status.occupied': 'In service',
    'tables.status.reserved': 'Reserved',
    'tables.transfer': 'Move table',
    'terms.appointment': 'Appointment',
    'terms.appointments': 'Appointments',
    'terms.client': 'Customer',
    'terms.clients': 'Customers',
    'terms.project': 'Project',
    'terms.resource': 'Resource',
    'terms.resources': 'Resources',
    'terms.site': 'Location',
    'terms.staff': 'Staff',
    'treatmentPackages.appointmentId': 'Appointment ID',
    'treatmentPackages.customerPermission': 'Selling a package also requires permission to view customers.',
    'treatmentPackages.empty': 'No packages have been sold at this branch.',
    'treatmentPackages.expiresOn': 'Expiry date (optional)',
    'treatmentPackages.hint': 'Sell prepaid sessions and choose a package when checking a customer in. The balance is updated atomically.',
    'treatmentPackages.invalid': 'Check the customer, name, session count, price and expiry date.',
    'treatmentPackages.name': 'Package name',
    'treatmentPackages.nav': 'Treatment packages',
    'treatmentPackages.noPackage': 'Check in without using a package',
    'treatmentPackages.packages': 'Packages sold',
    'treatmentPackages.price': 'Price (VND)',
    'treatmentPackages.refundConfirm': 'Review the reason. Approval returns one session; the decision is final.',
    'treatmentPackages.refundHint': 'Cancelling an appointment never returns a session automatically. Request a refund from the appointment list; another authorized person must approve it.',
    'treatmentPackages.refundReason': 'Reason for returning the session',
    'treatmentPackages.refundSaved': 'Request submitted. The session returns only after another person approves it.',
    'treatmentPackages.refunds': 'Session refunds',
    'treatmentPackages.requestRefund': 'Request a session refund',
    'treatmentPackages.saved': 'Package sale recorded.',
    'treatmentPackages.searchCustomer': 'Find customer',
    'treatmentPackages.selectPackage': 'Use a package session',
    'treatmentPackages.sell': 'Sell a package',
    'treatmentPackages.sessions': 'sessions',
    'treatmentPackages.status.active': 'Active',
    'treatmentPackages.status.exhausted': 'Used up',
    'treatmentPackages.status.expired': 'Expired',
    'treatmentPackages.title': 'Treatment packages',
    'treatmentPackages.unknown': 'The result is uncertain. Retry this same sale or refresh the list before starting another.',
    'vietqr.accountName': 'Account holder',
    'vietqr.accountNumber': 'Account number',
    'vietqr.action': 'VietQR',
    'vietqr.approval.approve': 'Approve',
    'vietqr.approval.approved': 'Approved — the account is used from {time}',
    'vietqr.approval.check': 'Compare the bank, account number and holder with your own banking app. Approve only if you filed this request yourself or confirmed it in person.',
    'vietqr.approval.disableTitle': 'Disable this payout account?',
    'vietqr.approval.disabled': 'Account disabled',
    'vietqr.approval.empty': 'No payout account yet. Add one on the admin website.',
    'vietqr.approval.intro': 'Before approving, check each request with the person who filed it. Approval needs your password on this registered device.',
    'vietqr.approval.password': 'Your password',
    'vietqr.approval.title': 'Approve this payout account?',
    'vietqr.bank': 'Bank',
    'vietqr.changed': 'The round changed after this code was made. Make a new code for the new amount.',
    'vietqr.closed': 'This round is no longer open — it was paid or moved. Check the bill before collecting again.',
    'vietqr.content': 'Transfer note',
    'vietqr.copied': '{field} copied',
    'vietqr.copy': 'Copy {field}',
    'vietqr.expired': 'This code has expired. Make a new one before the guest transfers.',
    'vietqr.expiresIn': 'Expires in {time}',
    'vietqr.failed': 'Could not create the code. Check the connection and try again.',
    'vietqr.hint': 'Let the guest scan this code. It carries the exact amount and confirms itself when the money arrives.',
    'vietqr.lateNote': 'If the guest already transferred, the money goes to the review queue — do not collect it again.',
    'vietqr.noAccount': 'No payout account is live yet. The owner adds one under Payout accounts.',
    'vietqr.offline': 'Connection lost — the confirmation appears once the app reconnects.',
    'vietqr.paid': 'Received {amount} by transfer',
    'vietqr.pickRound': 'Which round is the guest paying?',
    'vietqr.qrLabel': 'VietQR code for {amount}',
    'vietqr.renew': 'New code',
    'vietqr.roundDue': 'Round {code} · {amount}',
    'vietqr.title': 'VietQR · {table}',
    'vietqr.waiting': 'Waiting for the transfer…',
    'webPos.freeClose': 'Close order (0 VND)',
    'webPos.hint': 'Take orders, send them to the kitchen, collect payment and print slips in the browser — no POS device or phone app needed.',
    'webPos.kitchenHint': 'Tickets refresh every few seconds. Without a connection you can still tap statuses; they are sent when the network returns.',
    'webPos.kitchenTitle': 'Kitchen display',
    'webPos.needsNetwork': 'This needs a connection (payment, void, discount, table transfer/merge/split, QR confirmation). Try again when you are back online.',
    'webPos.newTakeaway': 'New takeaway order',
    'webPos.noBranch': 'Your account is not assigned to a branch yet.',
    'webPos.noShift': 'No shift open — open a shift to collect payment.',
    'webPos.pickTable': 'Pick a table or a takeaway order to start.',
    'webPos.printBill': 'Print pre-bill',
    'webPos.printKitchen': 'Print kitchen ticket',
    'webPos.printKitchenAfterSend': 'Print kitchen ticket after sending',
    'webPos.printReceipt': 'Print receipt',
    'webPos.qrConfirmed': 'Order {code} confirmed and sent to the kitchen',
    'webPos.qrNew': 'New QR order',
    'webPos.queueFull': 'The queue on this device is full. Connect to the network to send it before continuing.',
    'webPos.queued': 'Offline: saved on this device and sent automatically when the connection returns.',
    'webPos.queuedOrder': 'Offline: the order is saved on this device and goes to the kitchen when the connection returns.',
    'webPos.refresh': 'Reload',
    'webPos.shiftClosed': 'Shift closed · difference {amount}',
    'webPos.shiftOpenSince': 'Shift opened at {time} · opening cash {amount}',
    'webPos.shiftPending': 'A shift open/close is waiting to be sent.',
    'webPos.staleData': 'Showing data saved at {time}. Statuses may have changed.',
    'webPos.sync.attempts': 'Tried {count} times',
    'webPos.sync.discard': 'Discard this action',
    'webPos.sync.empty': 'Nothing is waiting.',
    'webPos.sync.failed': '{count} refused',
    'webPos.sync.hint': 'Orders, kitchen statuses, shift open/close and cash vouchers are kept in the browser while offline and sent in order when the connection returns. Each action carries a duplicate-proof key, so resending never creates a copy. Payments, voids, discounts, table transfer/merge/split and QR confirmation always need a connection.',
    'webPos.sync.kind.kitchen_update': 'Kitchen status',
    'webPos.sync.kind.order_create': 'Send to kitchen',
    'webPos.sync.kind.shift_close': 'Close shift',
    'webPos.sync.kind.shift_open': 'Open shift',
    'webPos.sync.kind.voucher_create': 'Cash voucher',
    'webPos.sync.offline': 'Offline',
    'webPos.sync.online': 'Connected',
    'webPos.sync.pending': '{count} waiting',
    'webPos.sync.refused': 'Refused by the server: {reason}',
    'webPos.sync.sendNow': 'Send now',
    'webPos.sync.syncing': 'Syncing…',
    'webPos.sync.title': 'Sync queue on this device',
    'webPos.tabBill': 'Bill',
    'webPos.tabOrder': 'Order',
    'webPos.takeawayList': 'Unpaid takeaway',
    'webPos.takeawayPayHint': 'Takeaway orders are paid in cash or by VietQR.',
    'webPos.title': 'Counter sales',
    'webPos.voucher': 'Cash voucher',
    'webPos.voucherAmount': 'Amount (VND)',
    'webPos.voucherCategory': 'Category (optional)',
    'webPos.voucherIn': 'Cash in',
    'webPos.voucherNeedsShift': 'A synced open shift is needed to write a voucher.',
    'webPos.voucherOut': 'Cash out',
    'webPos.voucherReason': 'Reason',
    'webPos.voucherSent': 'Voucher sent, waiting for manager approval.',
  },
};

/// Terminology defaults layered between base messages and account overrides.
const Map<String, Map<String, Map<String, String>>> kIndustryTerms = {
  'fnb': {
      'vi': {
        'terms.client': 'Khách',
        'terms.resource': 'Bàn',
        'terms.site': 'Quán',
        'terms.staff': 'Nhân viên',
        'terms.appointment': 'Đặt bàn',
        'terms.project': 'Đơn hàng',
        'terms.clients': 'Khách',
        'terms.resources': 'Bàn',
        'terms.appointments': 'Đặt bàn',
      },
      'en': {
        'terms.client': 'Customer',
        'terms.resource': 'Table',
        'terms.site': 'Restaurant',
        'terms.staff': 'Staff',
        'terms.appointment': 'Reservation',
        'terms.project': 'Order',
        'terms.clients': 'Customers',
        'terms.resources': 'Tables',
        'terms.appointments': 'Reservations',
      },
  },
  'spa': {
      'vi': {
        'terms.client': 'Khách',
        'terms.resource': 'Giường',
        'terms.site': 'Spa',
        'terms.staff': 'Kỹ thuật viên',
        'terms.appointment': 'Lịch hẹn',
        'terms.project': 'Liệu trình',
        'terms.clients': 'Khách',
        'terms.resources': 'Giường',
        'terms.appointments': 'Lịch hẹn',
      },
      'en': {
        'terms.client': 'Customer',
        'terms.resource': 'Treatment bed',
        'terms.site': 'Spa',
        'terms.staff': 'Therapist',
        'terms.appointment': 'Appointment',
        'terms.project': 'Treatment package',
        'terms.clients': 'Customers',
        'terms.resources': 'Treatment beds',
        'terms.appointments': 'Appointments',
      },
  },
  'clinic': {
      'vi': {
        'terms.client': 'Bệnh nhân',
        'terms.resource': 'Phòng khám',
        'terms.site': 'Phòng khám',
        'terms.staff': 'Nhân viên y tế',
        'terms.appointment': 'Lịch khám',
        'terms.project': 'Hồ sơ bệnh án',
        'terms.clients': 'Bệnh nhân',
        'terms.resources': 'Phòng khám',
        'terms.appointments': 'Lịch khám',
      },
      'en': {
        'terms.client': 'Patient',
        'terms.resource': 'Treatment room',
        'terms.site': 'Clinic',
        'terms.staff': 'Clinical staff',
        'terms.appointment': 'Appointment',
        'terms.project': 'Patient record',
        'terms.clients': 'Patients',
        'terms.resources': 'Treatment rooms',
        'terms.appointments': 'Appointments',
      },
  },
  'fitness': {
      'vi': {
        'terms.client': 'Hội viên',
        'terms.resource': 'Phòng tập',
        'terms.site': 'Studio',
        'terms.staff': 'Huấn luyện viên',
        'terms.appointment': 'Lịch tập',
        'terms.project': 'Gói tập',
        'terms.clients': 'Hội viên',
        'terms.resources': 'Phòng tập',
        'terms.appointments': 'Lịch tập',
      },
      'en': {
        'terms.client': 'Member',
        'terms.resource': 'Studio',
        'terms.site': 'Studio',
        'terms.staff': 'Trainer',
        'terms.appointment': 'Training session',
        'terms.project': 'Membership',
        'terms.clients': 'Members',
        'terms.resources': 'Studios',
        'terms.appointments': 'Training sessions',
      },
  },
  'services': {
      'vi': {
        'terms.client': 'Khách hàng',
        'terms.resource': 'Nhân sự',
        'terms.site': 'Công ty',
        'terms.staff': 'Nhân viên',
        'terms.appointment': 'Cuộc hẹn',
        'terms.project': 'Dự án',
        'terms.clients': 'Khách hàng',
        'terms.resources': 'Nhân sự',
        'terms.appointments': 'Cuộc hẹn',
      },
      'en': {
        'terms.client': 'Client',
        'terms.resource': 'Team member',
        'terms.site': 'Company',
        'terms.staff': 'Staff',
        'terms.appointment': 'Meeting',
        'terms.project': 'Project',
        'terms.clients': 'Clients',
        'terms.resources': 'Team members',
        'terms.appointments': 'Meetings',
      },
  },
};

/// Compile-time constants for every message key (typos fail to compile).
abstract final class T {
  static const String accountDescription = 'account.description';
  static const String accountOpen = 'account.open';
  static const String accountPasswordConfirm = 'account.password.confirm';
  static const String accountPasswordCurrent = 'account.password.current';
  static const String accountPasswordDescription = 'account.password.description';
  static const String accountPasswordDone = 'account.password.done';
  static const String accountPasswordMismatch = 'account.password.mismatch';
  static const String accountPasswordNew = 'account.password.new';
  static const String accountPasswordNewHint = 'account.password.newHint';
  static const String accountPasswordSubmit = 'account.password.submit';
  static const String accountPasswordTitle = 'account.password.title';
  static const String accountPasswordUnchanged = 'account.password.unchanged';
  static const String accountRoles = 'account.roles';
  static const String accountTitle = 'account.title';
  static const String accountUsername = 'account.username';
  static const String auditLogAction = 'auditLog.action';
  static const String auditLogActionsAreaCreated = 'auditLog.actions.area.created';
  static const String auditLogActionsAreaDeleted = 'auditLog.actions.area.deleted';
  static const String auditLogActionsAreaUpdated = 'auditLog.actions.area.updated';
  static const String auditLogActionsAuthLogin = 'auditLog.actions.auth.login';
  static const String auditLogActionsAuthLoginFailed = 'auditLog.actions.auth.login_failed';
  static const String auditLogActionsAuthLogout = 'auditLog.actions.auth.logout';
  static const String auditLogActionsAuthPasswordChangeFailed = 'auditLog.actions.auth.password_change_failed';
  static const String auditLogActionsAuthPasswordChanged = 'auditLog.actions.auth.password_changed';
  static const String auditLogActionsAuthReauthFailed = 'auditLog.actions.auth.reauth_failed';
  static const String auditLogActionsAuthReauthenticated = 'auditLog.actions.auth.reauthenticated';
  static const String auditLogActionsAuthRefreshReuseDetected = 'auditLog.actions.auth.refresh_reuse_detected';
  static const String auditLogActionsBranchCreated = 'auditLog.actions.branch.created';
  static const String auditLogActionsBranchUpdated = 'auditLog.actions.branch.updated';
  static const String auditLogActionsDeviceEnrolled = 'auditLog.actions.device.enrolled';
  static const String auditLogActionsDeviceEnrollmentCreated = 'auditLog.actions.device.enrollment_created';
  static const String auditLogActionsDeviceRevoked = 'auditLog.actions.device.revoked';
  static const String auditLogActionsMenuAvailabilityUpdated = 'auditLog.actions.menu.availability_updated';
  static const String auditLogActionsMenuBranchPricesUpdated = 'auditLog.actions.menu.branch_prices_updated';
  static const String auditLogActionsMenuCategoryCreated = 'auditLog.actions.menu.category_created';
  static const String auditLogActionsMenuCategoryDeleted = 'auditLog.actions.menu.category_deleted';
  static const String auditLogActionsMenuCategoryUpdated = 'auditLog.actions.menu.category_updated';
  static const String auditLogActionsMenuOptionCreated = 'auditLog.actions.menu.option_created';
  static const String auditLogActionsMenuOptionGroupCreated = 'auditLog.actions.menu.option_group_created';
  static const String auditLogActionsMenuOptionGroupUpdated = 'auditLog.actions.menu.option_group_updated';
  static const String auditLogActionsMenuOptionUpdated = 'auditLog.actions.menu.option_updated';
  static const String auditLogActionsMenuProductCreated = 'auditLog.actions.menu.product_created';
  static const String auditLogActionsMenuProductUpdated = 'auditLog.actions.menu.product_updated';
  static const String auditLogActionsMenuReordered = 'auditLog.actions.menu.reordered';
  static const String auditLogActionsOrderCreated = 'auditLog.actions.order.created';
  static const String auditLogActionsOrderDiscounted = 'auditLog.actions.order.discounted';
  static const String auditLogActionsOrderItemVoided = 'auditLog.actions.order.item_voided';
  static const String auditLogActionsOrderQrConfirmed = 'auditLog.actions.order.qr_confirmed';
  static const String auditLogActionsOrderQrSubmitted = 'auditLog.actions.order.qr_submitted';
  static const String auditLogActionsOrderReprinted = 'auditLog.actions.order.reprinted';
  static const String auditLogActionsOrderSplit = 'auditLog.actions.order.split';
  static const String auditLogActionsPaymentCashCollected = 'auditLog.actions.payment.cash_collected';
  static const String auditLogActionsPaymentCollected = 'auditLog.actions.payment.collected';
  static const String auditLogActionsPaymentIntentCreated = 'auditLog.actions.payment.intent_created';
  static const String auditLogActionsPaymentMomoCreated = 'auditLog.actions.payment.momo_created';
  static const String auditLogActionsPaymentReviewDismissed = 'auditLog.actions.payment.review_dismissed';
  static const String auditLogActionsPaymentReviewMatched = 'auditLog.actions.payment.review_matched';
  static const String auditLogActionsPaymentReviewRequired = 'auditLog.actions.payment.review_required';
  static const String auditLogActionsPaymentSucceeded = 'auditLog.actions.payment.succeeded';
  static const String auditLogActionsPayoutAccountCreated = 'auditLog.actions.payout_account.created';
  static const String auditLogActionsPayoutAccountDisabled = 'auditLog.actions.payout_account.disabled';
  static const String auditLogActionsPayoutAccountMomoDisabled = 'auditLog.actions.payout_account.momo_disabled';
  static const String auditLogActionsPayoutAccountMomoRequested = 'auditLog.actions.payout_account.momo_requested';
  static const String auditLogActionsPayoutAccountVerified = 'auditLog.actions.payout_account.verified';
  static const String auditLogActionsPrintBillRequested = 'auditLog.actions.print.bill_requested';
  static const String auditLogActionsPrintReprinted = 'auditLog.actions.print.reprinted';
  static const String auditLogActionsReportExported = 'auditLog.actions.report.exported';
  static const String auditLogActionsRoleCreated = 'auditLog.actions.role.created';
  static const String auditLogActionsRoleDeleted = 'auditLog.actions.role.deleted';
  static const String auditLogActionsRoleUpdated = 'auditLog.actions.role.updated';
  static const String auditLogActionsSettingsModuleUpdated = 'auditLog.actions.settings.module_updated';
  static const String auditLogActionsSettingsTextsUpdated = 'auditLog.actions.settings.texts_updated';
  static const String auditLogActionsShiftClosed = 'auditLog.actions.shift.closed';
  static const String auditLogActionsShiftOpened = 'auditLog.actions.shift.opened';
  static const String auditLogActionsStaffCreated = 'auditLog.actions.staff.created';
  static const String auditLogActionsStaffPasswordReset = 'auditLog.actions.staff.password_reset';
  static const String auditLogActionsStaffUpdated = 'auditLog.actions.staff.updated';
  static const String auditLogActionsTableCreated = 'auditLog.actions.table.created';
  static const String auditLogActionsTableMerged = 'auditLog.actions.table.merged';
  static const String auditLogActionsTableQrExported = 'auditLog.actions.table.qr_exported';
  static const String auditLogActionsTableQrRotated = 'auditLog.actions.table.qr_rotated';
  static const String auditLogActionsTableTransferred = 'auditLog.actions.table.transferred';
  static const String auditLogActionsTableUpdated = 'auditLog.actions.table.updated';
  static const String auditLogActor = 'auditLog.actor';
  static const String auditLogActorsGuest = 'auditLog.actors.guest';
  static const String auditLogActorsPlatform = 'auditLog.actors.platform';
  static const String auditLogActorsSystem = 'auditLog.actors.system';
  static const String auditLogActorsUnknown = 'auditLog.actors.unknown';
  static const String auditLogActorsWebhook = 'auditLog.actors.webhook';
  static const String auditLogAllDomains = 'auditLog.allDomains';
  static const String auditLogApply = 'auditLog.apply';
  static const String auditLogDescription = 'auditLog.description';
  static const String auditLogDetails = 'auditLog.details';
  static const String auditLogDomain = 'auditLog.domain';
  static const String auditLogDomainsArea = 'auditLog.domains.area';
  static const String auditLogDomainsAuth = 'auditLog.domains.auth';
  static const String auditLogDomainsBranch = 'auditLog.domains.branch';
  static const String auditLogDomainsDevice = 'auditLog.domains.device';
  static const String auditLogDomainsMenu = 'auditLog.domains.menu';
  static const String auditLogDomainsOrder = 'auditLog.domains.order';
  static const String auditLogDomainsPayment = 'auditLog.domains.payment';
  static const String auditLogDomainsPayoutAccount = 'auditLog.domains.payout_account';
  static const String auditLogDomainsPrint = 'auditLog.domains.print';
  static const String auditLogDomainsReport = 'auditLog.domains.report';
  static const String auditLogDomainsRole = 'auditLog.domains.role';
  static const String auditLogDomainsSettings = 'auditLog.domains.settings';
  static const String auditLogDomainsShift = 'auditLog.domains.shift';
  static const String auditLogDomainsStaff = 'auditLog.domains.staff';
  static const String auditLogDomainsTable = 'auditLog.domains.table';
  static const String auditLogEmpty = 'auditLog.empty';
  static const String auditLogIp = 'auditLog.ip';
  static const String auditLogLoadFailed = 'auditLog.loadFailed';
  static const String auditLogNewest = 'auditLog.newest';
  static const String auditLogOlder = 'auditLog.older';
  static const String auditLogReset = 'auditLog.reset';
  static const String auditLogStoreWide = 'auditLog.storeWide';
  static const String auditLogTarget = 'auditLog.target';
  static const String auditLogTime = 'auditLog.time';
  static const String auditLogTitle = 'auditLog.title';
  static const String authLoginHidePassword = 'auth.login.hidePassword';
  static const String authLoginInvalid = 'auth.login.invalid';
  static const String authLoginPassword = 'auth.login.password';
  static const String authLoginRateLimited = 'auth.login.rateLimited';
  static const String authLoginShowPassword = 'auth.login.showPassword';
  static const String authLoginSubmit = 'auth.login.submit';
  static const String authLoginSubtitle = 'auth.login.subtitle';
  static const String authLoginTenantCode = 'auth.login.tenantCode';
  static const String authLoginTenantCodeHint = 'auth.login.tenantCodeHint';
  static const String authLoginTitle = 'auth.login.title';
  static const String authLoginUsername = 'auth.login.username';
  static const String authSessionExpired = 'auth.session.expired';
  static const String authSignedInAs = 'auth.signedInAs';
  static const String authStepUpConfirm = 'auth.stepUp.confirm';
  static const String authStepUpDescription = 'auth.stepUp.description';
  static const String authStepUpPassword = 'auth.stepUp.password';
  static const String authStepUpTitle = 'auth.stepUp.title';
  static const String billApprovalHint = 'bill.approval.hint';
  static const String billApprovalPassword = 'bill.approval.password';
  static const String billApprovalTitle = 'bill.approval.title';
  static const String billApprovalUsername = 'bill.approval.username';
  static const String billChanged = 'bill.changed';
  static const String billDiscountAmount = 'bill.discount.amount';
  static const String billDiscountAmountLabel = 'bill.discount.amountLabel';
  static const String billDiscountDone = 'bill.discount.done';
  static const String billDiscountPercent = 'bill.discount.percent';
  static const String billDiscountPercentLabel = 'bill.discount.percentLabel';
  static const String billDiscountReason = 'bill.discount.reason';
  static const String billDiscountRemoveHint = 'bill.discount.removeHint';
  static const String billDiscountTitle = 'bill.discount.title';
  static const String billDue = 'bill.due';
  static const String billEmpty = 'bill.empty';
  static const String billFailed = 'bill.failed';
  static const String billLineActions = 'bill.lineActions';
  static const String billMoreActions = 'bill.moreActions';
  static const String billMoveMergeTitle = 'bill.move.mergeTitle';
  static const String billMoveMerged = 'bill.move.merged';
  static const String billMoveNoTargets = 'bill.move.noTargets';
  static const String billMoveTransferTitle = 'bill.move.transferTitle';
  static const String billMoveTransferred = 'bill.move.transferred';
  static const String billOpen = 'bill.open';
  static const String billOrderMore = 'bill.orderMore';
  static const String billPaid = 'bill.paid';
  static const String billPayAction = 'bill.pay.action';
  static const String billPayAmount = 'bill.pay.amount';
  static const String billPayAmountHint = 'bill.pay.amountHint';
  static const String billPayChange = 'bill.pay.change';
  static const String billPayConfirm = 'bill.pay.confirm';
  static const String billPayDone = 'bill.pay.done';
  static const String billPayFreeConfirm = 'bill.pay.freeConfirm';
  static const String billPayFreeHint = 'bill.pay.freeHint';
  static const String billPayMethodCard = 'bill.pay.method.card';
  static const String billPayMethodCash = 'bill.pay.method.cash';
  static const String billPayMethodOther = 'bill.pay.method.other';
  static const String billPayNotEnough = 'bill.pay.notEnough';
  static const String billPayReceived = 'bill.pay.received';
  static const String billPayReleased = 'bill.pay.released';
  static const String billPayRemaining = 'bill.pay.remaining';
  static const String billPayTitle = 'bill.pay.title';
  static const String billPayTooMuch = 'bill.pay.tooMuch';
  static const String billPendingQr = 'bill.pendingQr';
  static const String billRound = 'bill.round';
  static const String billSplitAction = 'bill.split.action';
  static const String billSplitConfirm = 'bill.split.confirm';
  static const String billSplitDone = 'bill.split.done';
  static const String billSplitHint = 'bill.split.hint';
  static const String billSplitTitle = 'bill.split.title';
  static const String billTitle = 'bill.title';
  static const String billVoidDone = 'bill.void.done';
  static const String billVoidReasonHint = 'bill.void.reasonHint';
  static const String billVoidTitle = 'bill.void.title';
  static const String billVoided = 'bill.voided';
  static const String bookingBusy = 'booking.busy';
  static const String bookingChooseTime = 'booking.chooseTime';
  static const String bookingConsent = 'booking.consent';
  static const String bookingDate = 'booking.date';
  static const String bookingDetails = 'booking.details';
  static const String bookingDoneAgain = 'booking.done.again';
  static const String bookingDoneDescription = 'booking.done.description';
  static const String bookingDoneTitle = 'booking.done.title';
  static const String bookingDuration = 'booking.duration';
  static const String bookingErrorsBookingLimitReached = 'booking.errors.booking_limit_reached';
  static const String bookingErrorsDailyLimit = 'booking.errors.daily_limit';
  static const String bookingErrorsFailed = 'booking.errors.failed';
  static const String bookingErrorsInvalid = 'booking.errors.invalid';
  static const String bookingErrorsSlotUnavailable = 'booking.errors.slot_unavailable';
  static const String bookingErrorsSlotsFailed = 'booking.errors.slots_failed';
  static const String bookingErrorsTooMany = 'booking.errors.too_many';
  static const String bookingInvalidLinkDescription = 'booking.invalidLink.description';
  static const String bookingInvalidLinkTitle = 'booking.invalidLink.title';
  static const String bookingLoadingSlots = 'booking.loadingSlots';
  static const String bookingName = 'booking.name';
  static const String bookingNoResources = 'booking.noResources';
  static const String bookingNoSlots = 'booking.noSlots';
  static const String bookingPhone = 'booking.phone';
  static const String bookingPhoneHint = 'booking.phoneHint';
  static const String bookingPrivacy = 'booking.privacy';
  static const String bookingResource = 'booking.resource';
  static const String bookingSending = 'booking.sending';
  static const String bookingSubmit = 'booking.submit';
  static const String bookingTime = 'booking.time';
  static const String bookingTimezone = 'booking.timezone';
  static const String bookingTitle = 'booking.title';
  static const String bookingUnavailableDescription = 'booking.unavailable.description';
  static const String bookingUnavailableTitle = 'booking.unavailable.title';
  static const String bookingLinkCopied = 'bookingLink.copied';
  static const String bookingLinkCopy = 'bookingLink.copy';
  static const String bookingLinkCreate = 'bookingLink.create';
  static const String bookingLinkDisabled = 'bookingLink.disabled';
  static const String bookingLinkEnable = 'bookingLink.enable';
  static const String bookingLinkEnabled = 'bookingLink.enabled';
  static const String bookingLinkErrorsStaleVersion = 'bookingLink.errors.stale_version';
  static const String bookingLinkHint = 'bookingLink.hint';
  static const String bookingLinkLink = 'bookingLink.link';
  static const String bookingLinkNeedsResources = 'bookingLink.needsResources';
  static const String bookingLinkNoOrigin = 'bookingLink.noOrigin';
  static const String bookingLinkNone = 'bookingLink.none';
  static const String bookingLinkOpen = 'bookingLink.open';
  static const String bookingLinkRotate = 'bookingLink.rotate';
  static const String bookingLinkRotateConfirm = 'bookingLink.rotateConfirm';
  static const String bookingLinkRotatedAt = 'bookingLink.rotatedAt';
  static const String bookingLinkSettingsDailyLimit = 'bookingLink.settings.dailyLimit';
  static const String bookingLinkSettingsDaysAhead = 'bookingLink.settings.daysAhead';
  static const String bookingLinkSettingsHint = 'bookingLink.settings.hint';
  static const String bookingLinkSettingsMaxActivePerPhone = 'bookingLink.settings.maxActivePerPhone';
  static const String bookingLinkSettingsMinNoticeMinutes = 'bookingLink.settings.minNoticeMinutes';
  static const String bookingLinkSettingsSave = 'bookingLink.settings.save';
  static const String bookingLinkSettingsSaved = 'bookingLink.settings.saved';
  static const String bookingLinkSettingsSlotMinutes = 'bookingLink.settings.slotMinutes';
  static const String bookingLinkSettingsTitle = 'bookingLink.settings.title';
  static const String bookingLinkTitle = 'bookingLink.title';
  static const String bookingLinkUnreadable = 'bookingLink.unreadable';
  static const String branchesActionsClose = 'branches.actions.close';
  static const String branchesActionsEdit = 'branches.actions.edit';
  static const String branchesActionsReopen = 'branches.actions.reopen';
  static const String branchesAdd = 'branches.add';
  static const String branchesCloseConfirm = 'branches.close.confirm';
  static const String branchesCloseDescription = 'branches.close.description';
  static const String branchesCloseDone = 'branches.close.done';
  static const String branchesCloseTitle = 'branches.close.title';
  static const String branchesDescription = 'branches.description';
  static const String branchesFormAddress = 'branches.form.address';
  static const String branchesFormAddressHint = 'branches.form.addressHint';
  static const String branchesFormCreate = 'branches.form.create';
  static const String branchesFormCreateTitle = 'branches.form.createTitle';
  static const String branchesFormCreated = 'branches.form.created';
  static const String branchesFormEditTitle = 'branches.form.editTitle';
  static const String branchesFormLimit = 'branches.form.limit';
  static const String branchesFormName = 'branches.form.name';
  static const String branchesFormNameHint = 'branches.form.nameHint';
  static const String branchesFormNameRequired = 'branches.form.nameRequired';
  static const String branchesFormSave = 'branches.form.save';
  static const String branchesFormUpdated = 'branches.form.updated';
  static const String branchesNoAddress = 'branches.noAddress';
  static const String branchesOpenFloor = 'branches.openFloor';
  static const String branchesReadOnly = 'branches.readOnly';
  static const String branchesReopenConfirm = 'branches.reopen.confirm';
  static const String branchesReopenDescription = 'branches.reopen.description';
  static const String branchesReopenDone = 'branches.reopen.done';
  static const String branchesReopenTitle = 'branches.reopen.title';
  static const String branchesStatsStaff = 'branches.stats.staff';
  static const String branchesStatsStaffHint = 'branches.stats.staffHint';
  static const String branchesStatsTables = 'branches.stats.tables';
  static const String branchesStatusActive = 'branches.status.active';
  static const String branchesStatusInactive = 'branches.status.inactive';
  static const String branchesSummary = 'branches.summary';
  static const String branchesTitle = 'branches.title';
  static const String bulkResultFailedItems = 'bulkResult.failedItems';
  static const String bulkResultPartial = 'bulkResult.partial';
  static const String cashVouchersAmount = 'cashVouchers.amount';
  static const String cashVouchersApprove = 'cashVouchers.approve';
  static const String cashVouchersApproved = 'cashVouchers.approved';
  static const String cashVouchersCategory = 'cashVouchers.category';
  static const String cashVouchersCloseBlocked = 'cashVouchers.closeBlocked';
  static const String cashVouchersConfirm = 'cashVouchers.confirm';
  static const String cashVouchersCreate = 'cashVouchers.create';
  static const String cashVouchersHint = 'cashVouchers.hint';
  static const String cashVouchersIn = 'cashVouchers.in';
  static const String cashVouchersOpenShift = 'cashVouchers.openShift';
  static const String cashVouchersOut = 'cashVouchers.out';
  static const String cashVouchersPending = 'cashVouchers.pending';
  static const String cashVouchersReason = 'cashVouchers.reason';
  static const String cashVouchersReject = 'cashVouchers.reject';
  static const String cashVouchersRejected = 'cashVouchers.rejected';
  static const String cashVouchersSaved = 'cashVouchers.saved';
  static const String cashVouchersTitle = 'cashVouchers.title';
  static const String cashVouchersUnknown = 'cashVouchers.unknown';
  static const String cashbookAdd = 'cashbook.add';
  static const String cashbookAll = 'cashbook.all';
  static const String cashbookAmount = 'cashbook.amount';
  static const String cashbookApprove = 'cashbook.approve';
  static const String cashbookByCategory = 'cashbook.byCategory';
  static const String cashbookCategories = 'cashbook.categories';
  static const String cashbookCategoriesHint = 'cashbook.categoriesHint';
  static const String cashbookCategory = 'cashbook.category';
  static const String cashbookCategoryName = 'cashbook.categoryName';
  static const String cashbookChooseCategory = 'cashbook.chooseCategory';
  static const String cashbookConfirm = 'cashbook.confirm';
  static const String cashbookEntries = 'cashbook.entries';
  static const String cashbookErrorsCashbookCategoryInvalid = 'cashbook.errors.cashbook_category_invalid';
  static const String cashbookErrorsCashbookCategoryTaken = 'cashbook.errors.cashbook_category_taken';
  static const String cashbookErrorsOccurredOnOutOfRange = 'cashbook.errors.occurred_on_out_of_range';
  static const String cashbookErrorsStaleVersion = 'cashbook.errors.stale_version';
  static const String cashbookFrom = 'cashbook.from';
  static const String cashbookHidden = 'cashbook.hidden';
  static const String cashbookHide = 'cashbook.hide';
  static const String cashbookHint = 'cashbook.hint';
  static const String cashbookIn = 'cashbook.in';
  static const String cashbookKind = 'cashbook.kind';
  static const String cashbookMethod = 'cashbook.method';
  static const String cashbookMethodsBankTransfer = 'cashbook.methods.bank_transfer';
  static const String cashbookMethodsCard = 'cashbook.methods.card';
  static const String cashbookMethodsCash = 'cashbook.methods.cash';
  static const String cashbookMethodsMomo = 'cashbook.methods.momo';
  static const String cashbookMethodsOther = 'cashbook.methods.other';
  static const String cashbookNet = 'cashbook.net';
  static const String cashbookNetHint = 'cashbook.netHint';
  static const String cashbookNewCategory = 'cashbook.newCategory';
  static const String cashbookNewEntry = 'cashbook.newEntry';
  static const String cashbookNoApproved = 'cashbook.noApproved';
  static const String cashbookNoCategories = 'cashbook.noCategories';
  static const String cashbookOccurredOn = 'cashbook.occurredOn';
  static const String cashbookOtherIn = 'cashbook.otherIn';
  static const String cashbookOtherOut = 'cashbook.otherOut';
  static const String cashbookOut = 'cashbook.out';
  static const String cashbookOwnOnly = 'cashbook.ownOnly';
  static const String cashbookPendingCount = 'cashbook.pendingCount';
  static const String cashbookRange = 'cashbook.range';
  static const String cashbookReason = 'cashbook.reason';
  static const String cashbookReject = 'cashbook.reject';
  static const String cashbookSales = 'cashbook.sales';
  static const String cashbookSaved = 'cashbook.saved';
  static const String cashbookShiftIn = 'cashbook.shiftIn';
  static const String cashbookShiftOut = 'cashbook.shiftOut';
  static const String cashbookShow = 'cashbook.show';
  static const String cashbookStatusApproved = 'cashbook.status.approved';
  static const String cashbookStatusPending = 'cashbook.status.pending';
  static const String cashbookStatusRejected = 'cashbook.status.rejected';
  static const String cashbookStatusFilter = 'cashbook.statusFilter';
  static const String cashbookSubmit = 'cashbook.submit';
  static const String cashbookSummary = 'cashbook.summary';
  static const String cashbookTitle = 'cashbook.title';
  static const String cashbookTo = 'cashbook.to';
  static const String cashbookUnknown = 'cashbook.unknown';
  static const String commandPaletteEmpty = 'commandPalette.empty';
  static const String commandPaletteHint = 'commandPalette.hint';
  static const String commandPaletteOpen = 'commandPalette.open';
  static const String commandPaletteResults = 'commandPalette.results';
  static const String commandPaletteSearch = 'commandPalette.search';
  static const String commandPaletteTitle = 'commandPalette.title';
  static const String commonA11yCloseMenu = 'common.a11y.closeMenu';
  static const String commonA11yMainNavigation = 'common.a11y.mainNavigation';
  static const String commonA11yOpenMenu = 'common.a11y.openMenu';
  static const String commonA11ySkipToContent = 'common.a11y.skipToContent';
  static const String commonActionsAdd = 'common.actions.add';
  static const String commonActionsApply = 'common.actions.apply';
  static const String commonActionsBack = 'common.actions.back';
  static const String commonActionsCancel = 'common.actions.cancel';
  static const String commonActionsClose = 'common.actions.close';
  static const String commonActionsConfirm = 'common.actions.confirm';
  static const String commonActionsContinue = 'common.actions.continue';
  static const String commonActionsDelete = 'common.actions.delete';
  static const String commonActionsEdit = 'common.actions.edit';
  static const String commonActionsReset = 'common.actions.reset';
  static const String commonActionsRetry = 'common.actions.retry';
  static const String commonActionsSave = 'common.actions.save';
  static const String commonActionsSearch = 'common.actions.search';
  static const String commonActionsSignOut = 'common.actions.signOut';
  static const String commonAppName = 'common.appName';
  static const String commonComingSoonDescription = 'common.comingSoon.description';
  static const String commonComingSoonTitle = 'common.comingSoon.title';
  static const String commonGuidanceLoadFailure = 'common.guidance.loadFailure';
  static const String commonGuidanceNoAccess = 'common.guidance.noAccess';
  static const String commonGuidanceNoTables = 'common.guidance.noTables';
  static const String commonGuidanceNotFound = 'common.guidance.notFound';
  static const String commonGuidanceReload = 'common.guidance.reload';
  static const String commonGuidanceReturn = 'common.guidance.return';
  static const String commonLabelsAllBranches = 'common.labels.allBranches';
  static const String commonLabelsBranch = 'common.labels.branch';
  static const String commonLabelsName = 'common.labels.name';
  static const String commonLabelsNote = 'common.labels.note';
  static const String commonLabelsPlan = 'common.labels.plan';
  static const String commonLabelsPrice = 'common.labels.price';
  static const String commonLabelsQuantity = 'common.labels.quantity';
  static const String commonLabelsStatus = 'common.labels.status';
  static const String commonLabelsTotal = 'common.labels.total';
  static const String commonLanguageEn = 'common.language.en';
  static const String commonLanguageLabel = 'common.language.label';
  static const String commonLanguageVi = 'common.language.vi';
  static const String commonStatesEmpty = 'common.states.empty';
  static const String commonStatesError = 'common.states.error';
  static const String commonStatesLoading = 'common.states.loading';
  static const String commonStatesOffline = 'common.states.offline';
  static const String commonStatesOnline = 'common.states.online';
  static const String commonStatesSaved = 'common.states.saved';
  static const String commonStatesSaving = 'common.states.saving';
  static const String commonStatesSyncing = 'common.states.syncing';
  static const String commonTagline = 'common.tagline';
  static const String commonThemeDark = 'common.theme.dark';
  static const String commonThemeLabel = 'common.theme.label';
  static const String commonThemeLight = 'common.theme.light';
  static const String commonThemeSystem = 'common.theme.system';
  static const String commonVoiceAlternatives = 'common.voice.alternatives';
  static const String commonVoiceCheck = 'common.voice.check';
  static const String commonVoiceError = 'common.voice.error';
  static const String commonVoiceExample = 'common.voice.example';
  static const String commonVoiceHeard = 'common.voice.heard';
  static const String commonVoiceHint = 'common.voice.hint';
  static const String commonVoiceLanguage = 'common.voice.language';
  static const String commonVoiceListening = 'common.voice.listening';
  static const String commonVoiceMatch = 'common.voice.match';
  static const String commonVoiceMatching = 'common.voice.matching';
  static const String commonVoiceNoMatch = 'common.voice.noMatch';
  static const String commonVoiceNoSpeech = 'common.voice.noSpeech';
  static const String commonVoiceNoisyTip = 'common.voice.noisyTip';
  static const String commonVoicePlaceholder = 'common.voice.placeholder';
  static const String commonVoiceRemoveLine = 'common.voice.removeLine';
  static const String commonVoiceSpeakAgain = 'common.voice.speakAgain';
  static const String commonVoiceStart = 'common.voice.start';
  static const String commonVoiceStop = 'common.voice.stop';
  static const String commonVoiceTitle = 'common.voice.title';
  static const String commonVoiceTranscript = 'common.voice.transcript';
  static const String commonVoiceTruncated = 'common.voice.truncated';
  static const String commonVoiceUnavailable = 'common.voice.unavailable';
  static const String commonVoiceUnclear = 'common.voice.unclear';
  static const String commonVoiceUnmatched = 'common.voice.unmatched';
  static const String dashboardCustomizeTexts = 'dashboard.customizeTexts';
  static const String dashboardFeaturesCard = 'dashboard.featuresCard';
  static const String dashboardGreeting = 'dashboard.greeting';
  static const String dashboardKpiAvgTicket = 'dashboard.kpi.avgTicket';
  static const String dashboardKpiOpenTables = 'dashboard.kpi.openTables';
  static const String dashboardKpiOrders = 'dashboard.kpi.orders';
  static const String dashboardKpiRevenue = 'dashboard.kpi.revenue';
  static const String dashboardLoadFailed = 'dashboard.loadFailed';
  static const String dashboardManageFeatures = 'dashboard.manageFeatures';
  static const String dashboardQuickActions = 'dashboard.quickActions';
  static const String dashboardRefresh = 'dashboard.refresh';
  static const String dashboardTitle = 'dashboard.title';
  static const String dashboardToday = 'dashboard.today';
  static const String dashboardUpdatedAt = 'dashboard.updatedAt';
  static const String deviceEnrollAction = 'device.enroll.action';
  static const String deviceEnrollBack = 'device.enroll.back';
  static const String deviceEnrollCode = 'device.enroll.code';
  static const String deviceEnrollDescription = 'device.enroll.description';
  static const String deviceEnrollInvalid = 'device.enroll.invalid';
  static const String deviceEnrollRequired = 'device.enroll.required';
  static const String deviceEnrollSubmit = 'device.enroll.submit';
  static const String deviceEnrollSuccess = 'device.enroll.success';
  static const String deviceEnrollTenantCode = 'device.enroll.tenantCode';
  static const String deviceEnrollTitle = 'device.enroll.title';
  static const String deviceEnrollUnavailable = 'device.enroll.unavailable';
  static const String deviceSettingsAbout = 'deviceSettings.about';
  static const String deviceSettingsAppearance = 'deviceSettings.appearance';
  static const String deviceSettingsLanguage = 'deviceSettings.language';
  static const String deviceSettingsTitle = 'deviceSettings.title';
  static const String deviceSettingsVersion = 'deviceSettings.version';
  static const String devicesAdd = 'devices.add';
  static const String devicesBranch = 'devices.branch';
  static const String devicesCodeDismiss = 'devices.code.dismiss';
  static const String devicesCodeExpires = 'devices.code.expires';
  static const String devicesCodeHint = 'devices.code.hint';
  static const String devicesCodeTitle = 'devices.code.title';
  static const String devicesCreateDescription = 'devices.create.description';
  static const String devicesCreateSubmit = 'devices.create.submit';
  static const String devicesCreateTitle = 'devices.create.title';
  static const String devicesCreatedAt = 'devices.createdAt';
  static const String devicesDescription = 'devices.description';
  static const String devicesEmpty = 'devices.empty';
  static const String devicesEnrolledAt = 'devices.enrolledAt';
  static const String devicesKindKds = 'devices.kind.kds';
  static const String devicesKindLabel = 'devices.kind.label';
  static const String devicesKindOwner = 'devices.kind.owner';
  static const String devicesKindPos = 'devices.kind.pos';
  static const String devicesKindWaiter = 'devices.kind.waiter';
  static const String devicesName = 'devices.name';
  static const String devicesRevoke = 'devices.revoke';
  static const String devicesRevokeDescription = 'devices.revokeDescription';
  static const String devicesRevokeTitle = 'devices.revokeTitle';
  static const String devicesRevoked = 'devices.revoked';
  static const String devicesStatusActive = 'devices.status.active';
  static const String devicesStatusPending = 'devices.status.pending';
  static const String devicesStatusRevoked = 'devices.status.revoked';
  static const String devicesTitle = 'devices.title';
  static const String errorsAmountExceedsDue = 'errors.amount_exceeds_due';
  static const String errorsApprovalInvalid = 'errors.approval_invalid';
  static const String errorsApprovalNotAllowed = 'errors.approval_not_allowed';
  static const String errorsApprovalSelf = 'errors.approval_self';
  static const String errorsAreaNameTaken = 'errors.area_name_taken';
  static const String errorsAreaNotEmpty = 'errors.area_not_empty';
  static const String errorsBillChanged = 'errors.bill_changed';
  static const String errorsBranchBusy = 'errors.branch_busy';
  static const String errorsBranchForbidden = 'errors.branch_forbidden';
  static const String errorsBranchNameTaken = 'errors.branch_name_taken';
  static const String errorsCategoryNameTaken = 'errors.category_name_taken';
  static const String errorsCategoryNotEmpty = 'errors.category_not_empty';
  static const String errorsConflict = 'errors.conflict';
  static const String errorsDeviceApprovalRequired = 'errors.device_approval_required';
  static const String errorsDeviceSurfaceForbidden = 'errors.device_surface_forbidden';
  static const String errorsDiscountTooLarge = 'errors.discount_too_large';
  static const String errorsForbidden = 'errors.forbidden';
  static const String errorsIdempotencyConflict = 'errors.idempotency_conflict';
  static const String errorsInternalError = 'errors.internal_error';
  static const String errorsInvalidCredentials = 'errors.invalid_credentials';
  static const String errorsInvalidEnrollment = 'errors.invalid_enrollment';
  static const String errorsKitchenMoveNotAllowed = 'errors.kitchen_move_not_allowed';
  static const String errorsLastBranch = 'errors.last_branch';
  static const String errorsLastOwner = 'errors.last_owner';
  static const String errorsLimitReached = 'errors.limit_reached';
  static const String errorsModuleCannotDisable = 'errors.module_cannot_disable';
  static const String errorsModuleDisabled = 'errors.module_disabled';
  static const String errorsModuleHasDependents = 'errors.module_has_dependents';
  static const String errorsModuleMissingDependencies = 'errors.module_missing_dependencies';
  static const String errorsMomoAmountOutOfRange = 'errors.momo_amount_out_of_range';
  static const String errorsMomoChangePending = 'errors.momo_change_pending';
  static const String errorsMomoNotConfigured = 'errors.momo_not_configured';
  static const String errorsNotFound = 'errors.not_found';
  static const String errorsOptionGroupNameTaken = 'errors.option_group_name_taken';
  static const String errorsOptionNameTaken = 'errors.option_name_taken';
  static const String errorsPayloadTooLarge = 'errors.payload_too_large';
  static const String errorsPaymentProviderUnavailable = 'errors.payment_provider_unavailable';
  static const String errorsPayoutAccountExists = 'errors.payout_account_exists';
  static const String errorsPayoutRequestExpired = 'errors.payout_request_expired';
  static const String errorsPlanUpgradeRequired = 'errors.plan_upgrade_required';
  static const String errorsPrintJobClaimed = 'errors.print_job_claimed';
  static const String errorsProductNameTaken = 'errors.product_name_taken';
  static const String errorsQrRoundPending = 'errors.qr_round_pending';
  static const String errorsRateLimited = 'errors.rate_limited';
  static const String errorsRealtimeUnavailable = 'errors.realtime_unavailable';
  static const String errorsReauthRequired = 'errors.reauth_required';
  static const String errorsRefundRequired = 'errors.refund_required';
  static const String errorsReviewSettled = 'errors.review_settled';
  static const String errorsRoleHoldersOutOfReach = 'errors.role_holders_out_of_reach';
  static const String errorsRoleInUse = 'errors.role_in_use';
  static const String errorsRoleNameTaken = 'errors.role_name_taken';
  static const String errorsRoleNotAssignable = 'errors.role_not_assignable';
  static const String errorsRoleReadOnly = 'errors.role_read_only';
  static const String errorsRoundLocked = 'errors.round_locked';
  static const String errorsShiftRequired = 'errors.shift_required';
  static const String errorsStaleVersion = 'errors.stale_version';
  static const String errorsTableBusy = 'errors.table_busy';
  static const String errorsTableNameTaken = 'errors.table_name_taken';
  static const String errorsTableUnavailable = 'errors.table_unavailable';
  static const String errorsTextInvalid = 'errors.text_invalid';
  static const String errorsTextKeyLocked = 'errors.text_key_locked';
  static const String errorsTextKeyUnknown = 'errors.text_key_unknown';
  static const String errorsTextPaymentDetails = 'errors.text_payment_details';
  static const String errorsTokenExpired = 'errors.token_expired';
  static const String errorsTokenRevoked = 'errors.token_revoked';
  static const String errorsUnauthenticated = 'errors.unauthenticated';
  static const String errorsUsernameTaken = 'errors.username_taken';
  static const String errorsValidationFailed = 'errors.validation_failed';
  static const String floorAddArea = 'floor.addArea';
  static const String floorAddFormArea = 'floor.addForm.area';
  static const String floorAddFormCreatedOne = 'floor.addForm.created.one';
  static const String floorAddFormCreatedOther = 'floor.addForm.created.other';
  static const String floorAddFormDefaultPrefix = 'floor.addForm.defaultPrefix';
  static const String floorAddFormDescription = 'floor.addForm.description';
  static const String floorAddFormFrom = 'floor.addForm.from';
  static const String floorAddFormLimit = 'floor.addForm.limit';
  static const String floorAddFormMode = 'floor.addForm.mode';
  static const String floorAddFormName = 'floor.addForm.name';
  static const String floorAddFormNameHint = 'floor.addForm.nameHint';
  static const String floorAddFormNameRequired = 'floor.addForm.nameRequired';
  static const String floorAddFormPrefix = 'floor.addForm.prefix';
  static const String floorAddFormPrefixHint = 'floor.addForm.prefixHint';
  static const String floorAddFormPreviewOne = 'floor.addForm.preview.one';
  static const String floorAddFormPreviewOther = 'floor.addForm.preview.other';
  static const String floorAddFormRangeInvalid = 'floor.addForm.rangeInvalid';
  static const String floorAddFormRemainingOne = 'floor.addForm.remaining.one';
  static const String floorAddFormRemainingOther = 'floor.addForm.remaining.other';
  static const String floorAddFormSeats = 'floor.addForm.seats';
  static const String floorAddFormSeatsHint = 'floor.addForm.seatsHint';
  static const String floorAddFormSeatsInvalid = 'floor.addForm.seatsInvalid';
  static const String floorAddFormSeries = 'floor.addForm.series';
  static const String floorAddFormSingle = 'floor.addForm.single';
  static const String floorAddFormSubmitOne = 'floor.addForm.submit.one';
  static const String floorAddFormSubmitOther = 'floor.addForm.submit.other';
  static const String floorAddFormTaken = 'floor.addForm.taken';
  static const String floorAddFormTitle = 'floor.addForm.title';
  static const String floorAddFormTo = 'floor.addForm.to';
  static const String floorAddFormTooMany = 'floor.addForm.tooMany';
  static const String floorAddTables = 'floor.addTables';
  static const String floorAreaAdd = 'floor.area.add';
  static const String floorAreaAddTo = 'floor.area.addTo';
  static const String floorAreaAll = 'floor.area.all';
  static const String floorAreaCountOne = 'floor.area.count.one';
  static const String floorAreaCountOther = 'floor.area.count.other';
  static const String floorAreaDelete = 'floor.area.delete';
  static const String floorAreaEmpty = 'floor.area.empty';
  static const String floorAreaMoveDown = 'floor.area.moveDown';
  static const String floorAreaMoveUp = 'floor.area.moveUp';
  static const String floorAreaNone = 'floor.area.none';
  static const String floorAreaRename = 'floor.area.rename';
  static const String floorAreaFormCreate = 'floor.areaForm.create';
  static const String floorAreaFormCreateTitle = 'floor.areaForm.createTitle';
  static const String floorAreaFormCreated = 'floor.areaForm.created';
  static const String floorAreaFormLimit = 'floor.areaForm.limit';
  static const String floorAreaFormName = 'floor.areaForm.name';
  static const String floorAreaFormNameHint = 'floor.areaForm.nameHint';
  static const String floorAreaFormNameRequired = 'floor.areaForm.nameRequired';
  static const String floorAreaFormRenameTitle = 'floor.areaForm.renameTitle';
  static const String floorAreaFormRenamed = 'floor.areaForm.renamed';
  static const String floorArrangeHint = 'floor.arrange.hint';
  static const String floorArrangeSave = 'floor.arrange.save';
  static const String floorArrangeSaved = 'floor.arrange.saved';
  static const String floorArrangeStart = 'floor.arrange.start';
  static const String floorDeleteAreaBlockedOne = 'floor.deleteArea.blocked.one';
  static const String floorDeleteAreaBlockedOther = 'floor.deleteArea.blocked.other';
  static const String floorDeleteAreaConfirm = 'floor.deleteArea.confirm';
  static const String floorDeleteAreaDescription = 'floor.deleteArea.description';
  static const String floorDeleteAreaDone = 'floor.deleteArea.done';
  static const String floorDeleteAreaTitle = 'floor.deleteArea.title';
  static const String floorDescription = 'floor.description';
  static const String floorEmptyDescription = 'floor.empty.description';
  static const String floorEmptyTitle = 'floor.empty.title';
  static const String floorNoBranchAction = 'floor.noBranch.action';
  static const String floorNoBranchDescription = 'floor.noBranch.description';
  static const String floorNoBranchTitle = 'floor.noBranch.title';
  static const String floorPrintAll = 'floor.printAll';
  static const String floorRotateConfirm = 'floor.rotate.confirm';
  static const String floorRotateDescription = 'floor.rotate.description';
  static const String floorRotateDoneOne = 'floor.rotate.done.one';
  static const String floorRotateDoneOther = 'floor.rotate.done.other';
  static const String floorRotateList = 'floor.rotate.list';
  static const String floorRotatePrint = 'floor.rotate.print';
  static const String floorRotateTitleMany = 'floor.rotate.titleMany';
  static const String floorRotateTitleOne = 'floor.rotate.titleOne';
  static const String floorShowHiddenOne = 'floor.showHidden.one';
  static const String floorShowHiddenOther = 'floor.showHidden.other';
  static const String floorStatsAreasOne = 'floor.stats.areas.one';
  static const String floorStatsAreasOther = 'floor.stats.areas.other';
  static const String floorStatsSeatsOne = 'floor.stats.seats.one';
  static const String floorStatsSeatsOther = 'floor.stats.seats.other';
  static const String floorStatsTablesOne = 'floor.stats.tables.one';
  static const String floorStatsTablesOther = 'floor.stats.tables.other';
  static const String floorTableEdit = 'floor.table.edit';
  static const String floorTableHidden = 'floor.table.hidden';
  static const String floorTableMoveEarlier = 'floor.table.moveEarlier';
  static const String floorTableMoveLater = 'floor.table.moveLater';
  static const String floorTableNoQr = 'floor.table.noQr';
  static const String floorTableFormActive = 'floor.tableForm.active';
  static const String floorTableFormActiveHint = 'floor.tableForm.activeHint';
  static const String floorTableFormBusyHint = 'floor.tableForm.busyHint';
  static const String floorTableFormQrInactive = 'floor.tableForm.qr.inactive';
  static const String floorTableFormQrMissing = 'floor.tableForm.qr.missing';
  static const String floorTableFormQrPrint = 'floor.tableForm.qr.print';
  static const String floorTableFormQrReady = 'floor.tableForm.qr.ready';
  static const String floorTableFormQrRotate = 'floor.tableForm.qr.rotate';
  static const String floorTableFormQrTitle = 'floor.tableForm.qr.title';
  static const String floorTableFormQrUpdated = 'floor.tableForm.qr.updated';
  static const String floorTableFormSeats = 'floor.tableForm.seats';
  static const String floorTableFormTitle = 'floor.tableForm.title';
  static const String floorTableFormUpdated = 'floor.tableForm.updated';
  static const String floorTitle = 'floor.title';
  static const String floorUnprintableAction = 'floor.unprintable.action';
  static const String floorUnprintableTextOne = 'floor.unprintable.text.one';
  static const String floorUnprintableTextOther = 'floor.unprintable.text.other';
  static const String industryAccepted = 'industry.accepted';
  static const String industryActive = 'industry.active';
  static const String industryAddRow = 'industry.addRow';
  static const String industryAmountVnd = 'industry.amountVnd';
  static const String industryAppointmentId = 'industry.appointmentId';
  static const String industryBankTransactionId = 'industry.bankTransactionId';
  static const String industryBookRecall = 'industry.bookRecall';
  static const String industryBookSeries = 'industry.bookSeries';
  static const String industryClinicHint = 'industry.clinicHint';
  static const String industryComplete = 'industry.complete';
  static const String industryCompleted = 'industry.completed';
  static const String industryConsent = 'industry.consent';
  static const String industryConsentGranted = 'industry.consentGranted';
  static const String industryConsentRequired = 'industry.consentRequired';
  static const String industryConsentRevoked = 'industry.consentRevoked';
  static const String industryCopyLink = 'industry.copyLink';
  static const String industryCustomerId = 'industry.customerId';
  static const String industryCustomerLink = 'industry.customerLink';
  static const String industryDraft = 'industry.draft';
  static const String industryDueOn = 'industry.dueOn';
  static const String industryEmpty = 'industry.empty';
  static const String industryEndTime = 'industry.endTime';
  static const String industryEndsOn = 'industry.endsOn';
  static const String industryEvidence = 'industry.evidence';
  static const String industryExhausted = 'industry.exhausted';
  static const String industryExpired = 'industry.expired';
  static const String industryFirstPage = 'industry.firstPage';
  static const String industryFreeze = 'industry.freeze';
  static const String industryFrom = 'industry.from';
  static const String industryFrozen = 'industry.frozen';
  static const String industryHiddenForPrivacy = 'industry.hiddenForPrivacy';
  static const String industryInstallmentHint = 'industry.installmentHint';
  static const String industryIssueLink = 'industry.issueLink';
  static const String industryKind = 'industry.kind';
  static const String industryMembershipHint = 'industry.membershipHint';
  static const String industryMethod = 'industry.method';
  static const String industryMobileDateHint = 'industry.mobileDateHint';
  static const String industryName = 'industry.name';
  static const String industryNextPage = 'industry.nextPage';
  static const String industryNotStarted = 'industry.not_started';
  static const String industryNote = 'industry.note';
  static const String industryNotesHint = 'industry.notesHint';
  static const String industryPriceVnd = 'industry.priceVnd';
  static const String industryProjectHint = 'industry.projectHint';
  static const String industryQuantity = 'industry.quantity';
  static const String industryQuoteHint = 'industry.quoteHint';
  static const String industryReason = 'industry.reason';
  static const String industryRecallHint = 'industry.recallHint';
  static const String industryReceived = 'industry.received';
  static const String industryRecurring = 'industry.recurring';
  static const String industryRecurringHint = 'industry.recurringHint';
  static const String industryRemoveRow = 'industry.removeRow';
  static const String industryRetry = 'industry.retry';
  static const String industryRevise = 'industry.revise';
  static const String industrySave = 'industry.save';
  static const String industrySaved = 'industry.saved';
  static const String industryScheduled = 'industry.scheduled';
  static const String industrySearchCustomer = 'industry.searchCustomer';
  static const String industrySelectAcceptedQuote = 'industry.selectAcceptedQuote';
  static const String industrySeriesHint = 'industry.seriesHint';
  static const String industrySessions = 'industry.sessions';
  static const String industryShowDraft = 'industry.showDraft';
  static const String industryStartTime = 'industry.startTime';
  static const String industryStartsOn = 'industry.startsOn';
  static const String industryTime = 'industry.time';
  static const String industryTitle = 'industry.title';
  static const String industryTo = 'industry.to';
  static const String industryUncertain = 'industry.uncertain';
  static const String industryUnlimited = 'industry.unlimited';
  static const String industryValidDays = 'industry.validDays';
  static const String industryVerbal = 'industry.verbal';
  static const String industryVersion = 'industry.version';
  static const String industryWeekday0 = 'industry.weekday0';
  static const String industryWeekday1 = 'industry.weekday1';
  static const String industryWeekday2 = 'industry.weekday2';
  static const String industryWeekday3 = 'industry.weekday3';
  static const String industryWeekday4 = 'industry.weekday4';
  static const String industryWeekday5 = 'industry.weekday5';
  static const String industryWeekday6 = 'industry.weekday6';
  static const String industryWeekdays = 'industry.weekdays';
  static const String industryWritten = 'industry.written';
  static const String industrySettingsApply = 'industrySettings.apply';
  static const String industrySettingsDisable = 'industrySettings.disable';
  static const String industrySettingsEnable = 'industrySettings.enable';
  static const String industrySettingsHint = 'industrySettings.hint';
  static const String industrySettingsNone = 'industrySettings.none';
  static const String industrySettingsNotAvailable = 'industrySettings.notAvailable';
  static const String industrySettingsPlanned = 'industrySettings.planned';
  static const String industrySettingsPreserved = 'industrySettings.preserved';
  static const String industrySettingsPreview = 'industrySettings.preview';
  static const String industrySettingsSaved = 'industrySettings.saved';
  static const String industrySettingsSelect = 'industrySettings.select';
  static const String industrySettingsStaleHint = 'industrySettings.staleHint';
  static const String industrySettingsTerms = 'industrySettings.terms';
  static const String industrySettingsTitle = 'industrySettings.title';
  static const String insightsClose = 'insights.close';
  static const String insightsConnections = 'insights.connections';
  static const String insightsDescription = 'insights.description';
  static const String insightsFactsActive = 'insights.facts.active';
  static const String insightsFactsAvailability = 'insights.facts.availability';
  static const String insightsFactsBranches = 'insights.facts.branches';
  static const String insightsFactsCanDisable = 'insights.facts.canDisable';
  static const String insightsFactsCurrent = 'insights.facts.current';
  static const String insightsFactsDependsOn = 'insights.facts.dependsOn';
  static const String insightsFactsIndustry = 'insights.facts.industry';
  static const String insightsFactsLayer = 'insights.facts.layer';
  static const String insightsFactsLocalDay = 'insights.facts.localDay';
  static const String insightsFactsMissingDependency = 'insights.facts.missingDependency';
  static const String insightsFactsModulesOn = 'insights.facts.modulesOn';
  static const String insightsFactsPlan = 'insights.facts.plan';
  static const String insightsFactsPresetModules = 'insights.facts.presetModules';
  static const String insightsFactsSystem = 'insights.facts.system';
  static const String insightsFactsTier = 'insights.facts.tier';
  static const String insightsFactsTimezone = 'insights.facts.timezone';
  static const String insightsFilter = 'insights.filter';
  static const String insightsFit = 'insights.fit';
  static const String insightsGraphLabel = 'insights.graphLabel';
  static const String insightsHelp = 'insights.help';
  static const String insightsKindsBranch = 'insights.kinds.branch';
  static const String insightsKindsIndustry = 'insights.kinds.industry';
  static const String insightsKindsModule = 'insights.kinds.module';
  static const String insightsKindsRole = 'insights.kinds.role';
  static const String insightsKindsTenant = 'insights.kinds.tenant';
  static const String insightsLayersCore = 'insights.layers.core';
  static const String insightsLayersShared = 'insights.layers.shared';
  static const String insightsLayersVertical = 'insights.layers.vertical';
  static const String insightsLegend = 'insights.legend';
  static const String insightsMetricsAcceptedQuotes = 'insights.metrics.acceptedQuotes';
  static const String insightsMetricsActiveDevices = 'insights.metrics.activeDevices';
  static const String insightsMetricsActiveMemberships = 'insights.metrics.activeMemberships';
  static const String insightsMetricsActivePackages = 'insights.metrics.activePackages';
  static const String insightsMetricsAppointmentsToday = 'insights.metrics.appointmentsToday';
  static const String insightsMetricsCheckedInToday = 'insights.metrics.checkedInToday';
  static const String insightsMetricsCustomers = 'insights.metrics.customers';
  static const String insightsMetricsFailedMessages = 'insights.metrics.failedMessages';
  static const String insightsMetricsNoShowToday = 'insights.metrics.noShowToday';
  static const String insightsMetricsOpenQuotes = 'insights.metrics.openQuotes';
  static const String insightsMetricsOpenTables = 'insights.metrics.openTables';
  static const String insightsMetricsOutstandingInstallmentsVnd = 'insights.metrics.outstandingInstallmentsVnd';
  static const String insightsMetricsOverdueRecalls = 'insights.metrics.overdueRecalls';
  static const String insightsMetricsPaidOrdersToday = 'insights.metrics.paidOrdersToday';
  static const String insightsMetricsPendingCashbook = 'insights.metrics.pendingCashbook';
  static const String insightsMetricsPermissions = 'insights.metrics.permissions';
  static const String insightsMetricsQueuedMessages = 'insights.metrics.queuedMessages';
  static const String insightsMetricsReceiptsTodayVnd = 'insights.metrics.receiptsTodayVnd';
  static const String insightsMetricsStaff = 'insights.metrics.staff';
  static const String insightsMetricsTransfersToReview = 'insights.metrics.transfersToReview';
  static const String insightsMetricsUsers = 'insights.metrics.users';
  static const String insightsNoMetrics = 'insights.noMetrics';
  static const String insightsOpen = 'insights.open';
  static const String insightsPause = 'insights.pause';
  static const String insightsPickNode = 'insights.pickNode';
  static const String insightsPlansCore = 'insights.plans.core';
  static const String insightsPlansPro = 'insights.plans.pro';
  static const String insightsPlansStandard = 'insights.plans.standard';
  static const String insightsRefresh = 'insights.refresh';
  static const String insightsResume = 'insights.resume';
  static const String insightsSearch = 'insights.search';
  static const String insightsShowInactive = 'insights.showInactive';
  static const String insightsStatusAttention = 'insights.status.attention';
  static const String insightsStatusCritical = 'insights.status.critical';
  static const String insightsStatusLocked = 'insights.status.locked';
  static const String insightsStatusOff = 'insights.status.off';
  static const String insightsStatusOk = 'insights.status.ok';
  static const String insightsSummaryBranches = 'insights.summary.branches';
  static const String insightsSummaryIssues = 'insights.summary.issues';
  static const String insightsSummaryModules = 'insights.summary.modules';
  static const String insightsSummaryUpdated = 'insights.summary.updated';
  static const String insightsTableView = 'insights.tableView';
  static const String insightsTitle = 'insights.title';
  static const String insightsValuesAvailable = 'insights.values.available';
  static const String insightsValuesCore = 'insights.values.core';
  static const String insightsValuesFalse = 'insights.values.false';
  static const String insightsValuesPlanned = 'insights.values.planned';
  static const String insightsValuesPro = 'insights.values.pro';
  static const String insightsValuesShared = 'insights.values.shared';
  static const String insightsValuesStandard = 'insights.values.standard';
  static const String insightsValuesTrue = 'insights.values.true';
  static const String insightsValuesVertical = 'insights.values.vertical';
  static const String insightsZoomIn = 'insights.zoomIn';
  static const String insightsZoomOut = 'insights.zoomOut';
  static const String kitchenAllReady = 'kitchen.allReady';
  static const String kitchenAutoRead = 'kitchen.autoRead';
  static const String kitchenAutoReadHint = 'kitchen.autoReadHint';
  static const String kitchenCommandAction = 'kitchen.command.action';
  static const String kitchenCommandAmbiguous = 'kitchen.command.ambiguous';
  static const String kitchenCommandBlocked = 'kitchen.command.blocked';
  static const String kitchenCommandConfirm = 'kitchen.command.confirm';
  static const String kitchenCommandConfirmHint = 'kitchen.command.confirmHint';
  static const String kitchenCommandConfirmTitle = 'kitchen.command.confirmTitle';
  static const String kitchenCommandDone = 'kitchen.command.done';
  static const String kitchenCommandFailed = 'kitchen.command.failed';
  static const String kitchenCommandHeard = 'kitchen.command.heard';
  static const String kitchenCommandListening = 'kitchen.command.listening';
  static const String kitchenCommandNoItems = 'kitchen.command.noItems';
  static const String kitchenCommandNoSpeech = 'kitchen.command.noSpeech';
  static const String kitchenCommandNotFound = 'kitchen.command.notFound';
  static const String kitchenCommandNotRecognised = 'kitchen.command.notRecognised';
  static const String kitchenCommandStop = 'kitchen.command.stop';
  static const String kitchenCommandUnclear = 'kitchen.command.unclear';
  static const String kitchenCommandUnsupported = 'kitchen.command.unsupported';
  static const String kitchenEmpty = 'kitchen.empty';
  static const String kitchenFromGuest = 'kitchen.fromGuest';
  static const String kitchenItemsOne = 'kitchen.items.one';
  static const String kitchenItemsOther = 'kitchen.items.other';
  static const String kitchenJustNow = 'kitchen.justNow';
  static const String kitchenMarkReady = 'kitchen.markReady';
  static const String kitchenMarkServed = 'kitchen.markServed';
  static const String kitchenNewTicket = 'kitchen.newTicket';
  static const String kitchenNoVoice = 'kitchen.noVoice';
  static const String kitchenReadAloud = 'kitchen.readAloud';
  static const String kitchenSpeechItem = 'kitchen.speech.item';
  static const String kitchenSpeechNote = 'kitchen.speech.note';
  static const String kitchenSpeechOption = 'kitchen.speech.option';
  static const String kitchenSpeechTable = 'kitchen.speech.table';
  static const String kitchenSpeechTakeaway = 'kitchen.speech.takeaway';
  static const String kitchenStale = 'kitchen.stale';
  static const String kitchenStart = 'kitchen.start';
  static const String kitchenStatusPending = 'kitchen.status.pending';
  static const String kitchenStatusPreparing = 'kitchen.status.preparing';
  static const String kitchenStatusReady = 'kitchen.status.ready';
  static const String kitchenStatusServed = 'kitchen.status.served';
  static const String kitchenStatusVoided = 'kitchen.status.voided';
  static const String kitchenStopReading = 'kitchen.stopReading';
  static const String kitchenTakeaway = 'kitchen.takeaway';
  static const String kitchenTicketAge = 'kitchen.ticketAge';
  static const String kitchenUndo = 'kitchen.undo';
  static const String kitchenUpdateFailed = 'kitchen.updateFailed';
  static const String menuAddCategory = 'menu.addCategory';
  static const String menuAddGroup = 'menu.addGroup';
  static const String menuAddProduct = 'menu.addProduct';
  static const String menuAllHidden = 'menu.allHidden';
  static const String menuArrangeHint = 'menu.arrange.hint';
  static const String menuArrangeSave = 'menu.arrange.save';
  static const String menuArrangeSaved = 'menu.arrange.saved';
  static const String menuArrangeStart = 'menu.arrange.start';
  static const String menuBranchPricesDescription = 'menu.branchPrices.description';
  static const String menuBranchPricesInvalid = 'menu.branchPrices.invalid';
  static const String menuBranchPricesSaved = 'menu.branchPrices.saved';
  static const String menuBranchPricesStorePrice = 'menu.branchPrices.storePrice';
  static const String menuBranchPricesTitle = 'menu.branchPrices.title';
  static const String menuBranchPricesUseStore = 'menu.branchPrices.useStore';
  static const String menuCategoryAddTo = 'menu.category.addTo';
  static const String menuCategoryCountOne = 'menu.category.count.one';
  static const String menuCategoryCountOther = 'menu.category.count.other';
  static const String menuCategoryDelete = 'menu.category.delete';
  static const String menuCategoryEdit = 'menu.category.edit';
  static const String menuCategoryEmpty = 'menu.category.empty';
  static const String menuCategoryMoveDown = 'menu.category.moveDown';
  static const String menuCategoryMoveUp = 'menu.category.moveUp';
  static const String menuCategoryStation = 'menu.category.station';
  static const String menuCategoryFormActive = 'menu.categoryForm.active';
  static const String menuCategoryFormActiveHint = 'menu.categoryForm.activeHint';
  static const String menuCategoryFormCreate = 'menu.categoryForm.create';
  static const String menuCategoryFormCreateTitle = 'menu.categoryForm.createTitle';
  static const String menuCategoryFormCreated = 'menu.categoryForm.created';
  static const String menuCategoryFormEditTitle = 'menu.categoryForm.editTitle';
  static const String menuCategoryFormLimit = 'menu.categoryForm.limit';
  static const String menuCategoryFormName = 'menu.categoryForm.name';
  static const String menuCategoryFormNameHint = 'menu.categoryForm.nameHint';
  static const String menuCategoryFormNameRequired = 'menu.categoryForm.nameRequired';
  static const String menuCategoryFormSaved = 'menu.categoryForm.saved';
  static const String menuCategoryFormStation = 'menu.categoryForm.station';
  static const String menuCategoryFormStationHint = 'menu.categoryForm.stationHint';
  static const String menuCategoryFormStationHintsBar = 'menu.categoryForm.stationHints.bar';
  static const String menuCategoryFormStationHintsKitchen = 'menu.categoryForm.stationHints.kitchen';
  static const String menuCategoryFormStationsBar = 'menu.categoryForm.stations.bar';
  static const String menuCategoryFormStationsKitchen = 'menu.categoryForm.stations.kitchen';
  static const String menuDeleteCategoryBlockedOne = 'menu.deleteCategory.blocked.one';
  static const String menuDeleteCategoryBlockedOther = 'menu.deleteCategory.blocked.other';
  static const String menuDeleteCategoryConfirm = 'menu.deleteCategory.confirm';
  static const String menuDeleteCategoryDescription = 'menu.deleteCategory.description';
  static const String menuDeleteCategoryDone = 'menu.deleteCategory.done';
  static const String menuDeleteCategoryTitle = 'menu.deleteCategory.title';
  static const String menuDescription = 'menu.description';
  static const String menuEmptyDescription = 'menu.empty.description';
  static const String menuEmptyReadOnly = 'menu.empty.readOnly';
  static const String menuEmptyTitle = 'menu.empty.title';
  static const String menuGroupFormActive = 'menu.groupForm.active';
  static const String menuGroupFormActiveHint = 'menu.groupForm.activeHint';
  static const String menuGroupFormAddRow = 'menu.groupForm.addRow';
  static const String menuGroupFormCreate = 'menu.groupForm.create';
  static const String menuGroupFormCreateTitle = 'menu.groupForm.createTitle';
  static const String menuGroupFormCreated = 'menu.groupForm.created';
  static const String menuGroupFormDuplicateNames = 'menu.groupForm.duplicateNames';
  static const String menuGroupFormEditTitle = 'menu.groupForm.editTitle';
  static const String menuGroupFormLimit = 'menu.groupForm.limit';
  static const String menuGroupFormMax = 'menu.groupForm.max';
  static const String menuGroupFormMin = 'menu.groupForm.min';
  static const String menuGroupFormMinAboveOptions = 'menu.groupForm.minAboveOptions';
  static const String menuGroupFormMinHint = 'menu.groupForm.minHint';
  static const String menuGroupFormName = 'menu.groupForm.name';
  static const String menuGroupFormNameHint = 'menu.groupForm.nameHint';
  static const String menuGroupFormNameRequired = 'menu.groupForm.nameRequired';
  static const String menuGroupFormOptionName = 'menu.groupForm.optionName';
  static const String menuGroupFormOptionPlaceholder = 'menu.groupForm.optionPlaceholder';
  static const String menuGroupFormOptionPrice = 'menu.groupForm.optionPrice';
  static const String menuGroupFormOptions = 'menu.groupForm.options';
  static const String menuGroupFormOptionsHint = 'menu.groupForm.optionsHint';
  static const String menuGroupFormOptionsRequired = 'menu.groupForm.optionsRequired';
  static const String menuGroupFormRangeInvalid = 'menu.groupForm.rangeInvalid';
  static const String menuGroupFormRemoveRow = 'menu.groupForm.removeRow';
  static const String menuGroupFormRowNameRequired = 'menu.groupForm.rowNameRequired';
  static const String menuGroupFormRowPriceInvalid = 'menu.groupForm.rowPriceInvalid';
  static const String menuGroupFormRowsLimit = 'menu.groupForm.rowsLimit';
  static const String menuGroupFormSaved = 'menu.groupForm.saved';
  static const String menuGroupFormSummary = 'menu.groupForm.summary';
  static const String menuGroupFormTooManyRequired = 'menu.groupForm.tooManyRequired';
  static const String menuGroupsAddOption = 'menu.groups.addOption';
  static const String menuGroupsAddOptionTo = 'menu.groups.addOptionTo';
  static const String menuGroupsEdit = 'menu.groups.edit';
  static const String menuGroupsEditOption = 'menu.groups.editOption';
  static const String menuGroupsEmptyDescription = 'menu.groups.empty.description';
  static const String menuGroupsEmptyReadOnly = 'menu.groups.empty.readOnly';
  static const String menuGroupsEmptyTitle = 'menu.groups.empty.title';
  static const String menuGroupsExtra = 'menu.groups.extra';
  static const String menuGroupsFree = 'menu.groups.free';
  static const String menuGroupsMoveDown = 'menu.groups.moveDown';
  static const String menuGroupsMoveUp = 'menu.groups.moveUp';
  static const String menuGroupsNoOptions = 'menu.groups.noOptions';
  static const String menuGroupsSearchPlaceholder = 'menu.groups.searchPlaceholder';
  static const String menuGroupsUnused = 'menu.groups.unused';
  static const String menuGroupsUsedByOne = 'menu.groups.usedBy.one';
  static const String menuGroupsUsedByOther = 'menu.groups.usedBy.other';
  static const String menuHidden = 'menu.hidden';
  static const String menuNoResults = 'menu.noResults';
  static const String menuOptionFormActive = 'menu.optionForm.active';
  static const String menuOptionFormActiveHint = 'menu.optionForm.activeHint';
  static const String menuOptionFormCreate = 'menu.optionForm.create';
  static const String menuOptionFormCreateTitle = 'menu.optionForm.createTitle';
  static const String menuOptionFormCreated = 'menu.optionForm.created';
  static const String menuOptionFormEditTitle = 'menu.optionForm.editTitle';
  static const String menuOptionFormLastActive = 'menu.optionForm.lastActive';
  static const String menuOptionFormLimit = 'menu.optionForm.limit';
  static const String menuOptionFormName = 'menu.optionForm.name';
  static const String menuOptionFormNameHint = 'menu.optionForm.nameHint';
  static const String menuOptionFormNameRequired = 'menu.optionForm.nameRequired';
  static const String menuOptionFormPrice = 'menu.optionForm.price';
  static const String menuOptionFormPriceHint = 'menu.optionForm.priceHint';
  static const String menuOptionFormPriceInvalid = 'menu.optionForm.priceInvalid';
  static const String menuOptionFormSaved = 'menu.optionForm.saved';
  static const String menuProductBranchPrices = 'menu.product.branchPrices';
  static const String menuProductBranchPricesOf = 'menu.product.branchPricesOf';
  static const String menuProductEdit = 'menu.product.edit';
  static const String menuProductHiddenGroup = 'menu.product.hiddenGroup';
  static const String menuProductMoveDown = 'menu.product.moveDown';
  static const String menuProductMoveUp = 'menu.product.moveUp';
  static const String menuProductOwnPricesOne = 'menu.product.ownPrices.one';
  static const String menuProductOwnPricesOther = 'menu.product.ownPrices.other';
  static const String menuProductFormActive = 'menu.productForm.active';
  static const String menuProductFormActiveHint = 'menu.productForm.activeHint';
  static const String menuProductFormCategory = 'menu.productForm.category';
  static const String menuProductFormCreate = 'menu.productForm.create';
  static const String menuProductFormCreateTitle = 'menu.productForm.createTitle';
  static const String menuProductFormCreated = 'menu.productForm.created';
  static const String menuProductFormEditTitle = 'menu.productForm.editTitle';
  static const String menuProductFormGroups = 'menu.productForm.groups';
  static const String menuProductFormGroupsCount = 'menu.productForm.groupsCount';
  static const String menuProductFormGroupsHint = 'menu.productForm.groupsHint';
  static const String menuProductFormGroupsNone = 'menu.productForm.groupsNone';
  static const String menuProductFormGroupsTooMany = 'menu.productForm.groupsTooMany';
  static const String menuProductFormGroupsTooManyRequired = 'menu.productForm.groupsTooManyRequired';
  static const String menuProductFormHiddenCategory = 'menu.productForm.hiddenCategory';
  static const String menuProductFormLimit = 'menu.productForm.limit';
  static const String menuProductFormName = 'menu.productForm.name';
  static const String menuProductFormNameHint = 'menu.productForm.nameHint';
  static const String menuProductFormNameRequired = 'menu.productForm.nameRequired';
  static const String menuProductFormPrice = 'menu.productForm.price';
  static const String menuProductFormPriceHint = 'menu.productForm.priceHint';
  static const String menuProductFormPriceInvalid = 'menu.productForm.priceInvalid';
  static const String menuProductFormSaved = 'menu.productForm.saved';
  static const String menuReadOnly = 'menu.readOnly';
  static const String menuRuleExactly = 'menu.rule.exactly';
  static const String menuRuleOptional = 'menu.rule.optional';
  static const String menuRuleOptionalOne = 'menu.rule.optionalOne';
  static const String menuRuleRange = 'menu.rule.range';
  static const String menuSearchPlaceholder = 'menu.searchPlaceholder';
  static const String menuShowHiddenOne = 'menu.showHidden.one';
  static const String menuShowHiddenOther = 'menu.showHidden.other';
  static const String menuSoldOutAvailable = 'menu.soldOut.available';
  static const String menuSoldOutBlocked = 'menu.soldOut.blocked';
  static const String menuSoldOutCountOne = 'menu.soldOut.count.one';
  static const String menuSoldOutCountOther = 'menu.soldOut.count.other';
  static const String menuSoldOutDescription = 'menu.soldOut.description';
  static const String menuSoldOutEmpty = 'menu.soldOut.empty';
  static const String menuSoldOutFilterAll = 'menu.soldOut.filterAll';
  static const String menuSoldOutFilterLabel = 'menu.soldOut.filterLabel';
  static const String menuSoldOutFilterSoldOut = 'menu.soldOut.filterSoldOut';
  static const String menuSoldOutMarkedBack = 'menu.soldOut.markedBack';
  static const String menuSoldOutMarkedOut = 'menu.soldOut.markedOut';
  static const String menuSoldOutNoBranchAction = 'menu.soldOut.noBranch.action';
  static const String menuSoldOutNoBranchDescription = 'menu.soldOut.noBranch.description';
  static const String menuSoldOutNoBranchTitle = 'menu.soldOut.noBranch.title';
  static const String menuSoldOutNone = 'menu.soldOut.none';
  static const String menuSoldOutOptions = 'menu.soldOut.options';
  static const String menuSoldOutOut = 'menu.soldOut.out';
  static const String menuSoldOutProducts = 'menu.soldOut.products';
  static const String menuSoldOutRefresh = 'menu.soldOut.refresh';
  static const String menuSoldOutRestoreAll = 'menu.soldOut.restoreAll';
  static const String menuSoldOutRestoreConfirmDescription = 'menu.soldOut.restoreConfirm.description';
  static const String menuSoldOutRestoreConfirmTitleOne = 'menu.soldOut.restoreConfirm.title.one';
  static const String menuSoldOutRestoreConfirmTitleOther = 'menu.soldOut.restoreConfirm.title.other';
  static const String menuSoldOutRestoredOne = 'menu.soldOut.restored.one';
  static const String menuSoldOutRestoredOther = 'menu.soldOut.restored.other';
  static const String menuSoldOutSaveFailed = 'menu.soldOut.saveFailed';
  static const String menuSoldOutSearchPlaceholder = 'menu.soldOut.searchPlaceholder';
  static const String menuSoldOutStale = 'menu.soldOut.stale';
  static const String menuStatsCategoriesOne = 'menu.stats.categories.one';
  static const String menuStatsCategoriesOther = 'menu.stats.categories.other';
  static const String menuStatsGroupsOne = 'menu.stats.groups.one';
  static const String menuStatsGroupsOther = 'menu.stats.groups.other';
  static const String menuStatsProductsOne = 'menu.stats.products.one';
  static const String menuStatsProductsOther = 'menu.stats.products.other';
  static const String menuTabsLabel = 'menu.tabs.label';
  static const String menuTabsOptions = 'menu.tabs.options';
  static const String menuTabsProducts = 'menu.tabs.products';
  static const String menuTabsSoldOut = 'menu.tabs.soldOut';
  static const String menuTitle = 'menu.title';
  static const String messagesAll = 'messages.all';
  static const String messagesAttempts = 'messages.attempts';
  static const String messagesCancel = 'messages.cancel';
  static const String messagesCancelled = 'messages.cancelled';
  static const String messagesConfirmCancel = 'messages.confirmCancel';
  static const String messagesCustomer = 'messages.customer';
  static const String messagesHint = 'messages.hint';
  static const String messagesReasonsAppointmentChanged = 'messages.reasons.appointment_changed';
  static const String messagesReasonsExpired = 'messages.reasons.expired';
  static const String messagesReasonsNoConsent = 'messages.reasons.no_consent';
  static const String messagesReasonsProviderError = 'messages.reasons.provider_error';
  static const String messagesSendAfter = 'messages.sendAfter';
  static const String messagesSentAt = 'messages.sentAt';
  static const String messagesSettingsHint = 'messages.settings.hint';
  static const String messagesSettingsHourlyLimit = 'messages.settings.hourlyLimit';
  static const String messagesSettingsLeadHours = 'messages.settings.leadHours';
  static const String messagesSettingsNoQuiet = 'messages.settings.noQuiet';
  static const String messagesSettingsQuietEnd = 'messages.settings.quietEnd';
  static const String messagesSettingsQuietStart = 'messages.settings.quietStart';
  static const String messagesSettingsSave = 'messages.settings.save';
  static const String messagesSettingsSaved = 'messages.settings.saved';
  static const String messagesSettingsTitle = 'messages.settings.title';
  static const String messagesStatusFilter = 'messages.statusFilter';
  static const String messagesStatusesCancelled = 'messages.statuses.cancelled';
  static const String messagesStatusesFailed = 'messages.statuses.failed';
  static const String messagesStatusesQueued = 'messages.statuses.queued';
  static const String messagesStatusesSending = 'messages.statuses.sending';
  static const String messagesStatusesSent = 'messages.statuses.sent';
  static const String messagesStatusesSkipped = 'messages.statuses.skipped';
  static const String messagesTemplate = 'messages.template';
  static const String messagesTemplatesAppointmentCancelled = 'messages.templates.appointment_cancelled';
  static const String messagesTemplatesAppointmentConfirmed = 'messages.templates.appointment_confirmed';
  static const String messagesTemplatesAppointmentReminder = 'messages.templates.appointment_reminder';
  static const String messagesTitle = 'messages.title';
  static const String modulesAppointmentsDescription = 'modules.appointments.description';
  static const String modulesAppointmentsName = 'modules.appointments.name';
  static const String modulesCashbookDescription = 'modules.cashbook.description';
  static const String modulesCashbookName = 'modules.cashbook.name';
  static const String modulesCoreDescription = 'modules.core.description';
  static const String modulesCoreName = 'modules.core.name';
  static const String modulesCustomersDescription = 'modules.customers.description';
  static const String modulesCustomersName = 'modules.customers.name';
  static const String modulesEinvoiceDescription = 'modules.einvoice.description';
  static const String modulesEinvoiceName = 'modules.einvoice.name';
  static const String modulesInstallmentBillingDescription = 'modules.installment_billing.description';
  static const String modulesInstallmentBillingName = 'modules.installment_billing.name';
  static const String modulesInventoryDescription = 'modules.inventory.description';
  static const String modulesInventoryName = 'modules.inventory.name';
  static const String modulesKitchenDescription = 'modules.kitchen.description';
  static const String modulesKitchenName = 'modules.kitchen.name';
  static const String modulesMembershipsDescription = 'modules.memberships.description';
  static const String modulesMembershipsName = 'modules.memberships.name';
  static const String modulesMenuDescription = 'modules.menu.description';
  static const String modulesMenuName = 'modules.menu.name';
  static const String modulesMomoDescription = 'modules.momo.description';
  static const String modulesMomoName = 'modules.momo.name';
  static const String modulesOnlineBookingDescription = 'modules.online_booking.description';
  static const String modulesOnlineBookingName = 'modules.online_booking.name';
  static const String modulesOrdersDescription = 'modules.orders.description';
  static const String modulesOrdersName = 'modules.orders.name';
  static const String modulesOrdersQuickNotesAdd = 'modules.orders.quickNotes.add';
  static const String modulesOrdersQuickNotesDuplicate = 'modules.orders.quickNotes.duplicate';
  static const String modulesOrdersQuickNotesFull = 'modules.orders.quickNotes.full';
  static const String modulesOrdersQuickNotesHint = 'modules.orders.quickNotes.hint';
  static const String modulesOrdersQuickNotesPlaceholder = 'modules.orders.quickNotes.placeholder';
  static const String modulesOrdersQuickNotesRemove = 'modules.orders.quickNotes.remove';
  static const String modulesOrdersQuickNotesSave = 'modules.orders.quickNotes.save';
  static const String modulesOrdersQuickNotesSaved = 'modules.orders.quickNotes.saved';
  static const String modulesOrdersQuickNotesTitle = 'modules.orders.quickNotes.title';
  static const String modulesOrdersQuickNotesUsingDefaults = 'modules.orders.quickNotes.usingDefaults';
  static const String modulesPageAlwaysOn = 'modules.page.alwaysOn';
  static const String modulesPageDependsOn = 'modules.page.dependsOn';
  static const String modulesPageDescription = 'modules.page.description';
  static const String modulesPageDisable = 'modules.page.disable';
  static const String modulesPageDisplayName = 'modules.page.displayName';
  static const String modulesPageEnable = 'modules.page.enable';
  static const String modulesPageHasDependents = 'modules.page.hasDependents';
  static const String modulesPageMissingDependencies = 'modules.page.missingDependencies';
  static const String modulesPageOff = 'modules.page.off';
  static const String modulesPageOn = 'modules.page.on';
  static const String modulesPageOptionSaved = 'modules.page.optionSaved';
  static const String modulesPageOptions = 'modules.page.options';
  static const String modulesPageOptionsLocked = 'modules.page.optionsLocked';
  static const String modulesPageRename = 'modules.page.rename';
  static const String modulesPageRenameHint = 'modules.page.renameHint';
  static const String modulesPageRequiresPlan = 'modules.page.requiresPlan';
  static const String modulesPageSummary = 'modules.page.summary';
  static const String modulesPageTitle = 'modules.page.title';
  static const String modulesPageUsedBy = 'modules.page.usedBy';
  static const String modulesPatientRecordsDescription = 'modules.patient_records.description';
  static const String modulesPatientRecordsName = 'modules.patient_records.name';
  static const String modulesPaymentsDescription = 'modules.payments.description';
  static const String modulesPaymentsName = 'modules.payments.name';
  static const String modulesPlansCore = 'modules.plans.core';
  static const String modulesPlansPro = 'modules.plans.pro';
  static const String modulesPlansStandard = 'modules.plans.standard';
  static const String modulesPrintingDescription = 'modules.printing.description';
  static const String modulesPrintingName = 'modules.printing.name';
  static const String modulesPrintingSettingsPrintKitchenTicketOnSend = 'modules.printing.settings.printKitchenTicketOnSend';
  static const String modulesPrintingSettingsPrintReceiptOnPayment = 'modules.printing.settings.printReceiptOnPayment';
  static const String modulesProjectMilestonesDescription = 'modules.project_milestones.description';
  static const String modulesProjectMilestonesName = 'modules.project_milestones.name';
  static const String modulesQrOrderingDescription = 'modules.qr_ordering.description';
  static const String modulesQrOrderingName = 'modules.qr_ordering.name';
  static const String modulesQrOrderingSettingsAutoConfirm = 'modules.qr_ordering.settings.autoConfirm';
  static const String modulesQrOrderingSettingsRequireStaffOpenedSession = 'modules.qr_ordering.settings.requireStaffOpenedSession';
  static const String modulesQuotesDescription = 'modules.quotes.description';
  static const String modulesQuotesName = 'modules.quotes.name';
  static const String modulesRecallDescription = 'modules.recall.description';
  static const String modulesRecallName = 'modules.recall.name';
  static const String modulesRemindersDescription = 'modules.reminders.description';
  static const String modulesRemindersName = 'modules.reminders.name';
  static const String modulesReportsDescription = 'modules.reports.description';
  static const String modulesReportsName = 'modules.reports.name';
  static const String modulesShiftsDescription = 'modules.shifts.description';
  static const String modulesShiftsName = 'modules.shifts.name';
  static const String modulesTablesDescription = 'modules.tables.description';
  static const String modulesTablesName = 'modules.tables.name';
  static const String modulesTrainerShiftsDescription = 'modules.trainer_shifts.description';
  static const String modulesTrainerShiftsName = 'modules.trainer_shifts.name';
  static const String modulesTreatmentPackagesDescription = 'modules.treatment_packages.description';
  static const String modulesTreatmentPackagesName = 'modules.treatment_packages.name';
  static const String modulesVietqrDescription = 'modules.vietqr.description';
  static const String modulesVietqrName = 'modules.vietqr.name';
  static const String modulesVoiceOrderingDescription = 'modules.voice_ordering.description';
  static const String modulesVoiceOrderingName = 'modules.voice_ordering.name';
  static const String modulesVoiceOrderingSettingsGuestVoice = 'modules.voice_ordering.settings.guestVoice';
  static const String momoAction = 'momo.action';
  static const String momoCheck = 'momo.check';
  static const String momoCreateFailed = 'momo.createFailed';
  static const String momoExpired = 'momo.expired';
  static const String momoExpiresIn = 'momo.expiresIn';
  static const String momoFailed = 'momo.failed';
  static const String momoHint = 'momo.hint';
  static const String momoLateNote = 'momo.lateNote';
  static const String momoNotYet = 'momo.notYet';
  static const String momoOffline = 'momo.offline';
  static const String momoPaid = 'momo.paid';
  static const String momoQrLabel = 'momo.qrLabel';
  static const String momoRenew = 'momo.renew';
  static const String momoReview = 'momo.review';
  static const String momoSandbox = 'momo.sandbox';
  static const String momoTitle = 'momo.title';
  static const String momoWaiting = 'momo.waiting';
  static const String momoSettingsActivatesAt = 'momoSettings.activatesAt';
  static const String momoSettingsAdd = 'momoSettings.add';
  static const String momoSettingsDescription = 'momoSettings.description';
  static const String momoSettingsDisable = 'momoSettings.disable';
  static const String momoSettingsDisableDialogDescription = 'momoSettings.disableDialog.description';
  static const String momoSettingsDisableDialogTitle = 'momoSettings.disableDialog.title';
  static const String momoSettingsDisabledNotice = 'momoSettings.disabledNotice';
  static const String momoSettingsEmpty = 'momoSettings.empty';
  static const String momoSettingsEnvProduction = 'momoSettings.env.production';
  static const String momoSettingsEnvSandbox = 'momoSettings.env.sandbox';
  static const String momoSettingsFormAccessKey = 'momoSettings.form.accessKey';
  static const String momoSettingsFormDescription = 'momoSettings.form.description';
  static const String momoSettingsFormEnvironment = 'momoSettings.form.environment';
  static const String momoSettingsFormPartnerCode = 'momoSettings.form.partnerCode';
  static const String momoSettingsFormProductionNote = 'momoSettings.form.productionNote';
  static const String momoSettingsFormSandboxDisabled = 'momoSettings.form.sandboxDisabled';
  static const String momoSettingsFormSecretHelp = 'momoSettings.form.secretHelp';
  static const String momoSettingsFormSecretKey = 'momoSettings.form.secretKey';
  static const String momoSettingsFormSubmit = 'momoSettings.form.submit';
  static const String momoSettingsFormTitle = 'momoSettings.form.title';
  static const String momoSettingsInUse = 'momoSettings.inUse';
  static const String momoSettingsLastIpn = 'momoSettings.lastIpn';
  static const String momoSettingsNoIpn = 'momoSettings.noIpn';
  static const String momoSettingsReplace = 'momoSettings.replace';
  static const String momoSettingsSaved = 'momoSettings.saved';
  static const String momoSettingsSavedBy = 'momoSettings.savedBy';
  static const String momoSettingsSavedSandbox = 'momoSettings.savedSandbox';
  static const String momoSettingsSecretHint = 'momoSettings.secretHint';
  static const String momoSettingsServerNotReady = 'momoSettings.serverNotReady';
  static const String momoSettingsSomeone = 'momoSettings.someone';
  static const String momoSettingsStateCoolingOff = 'momoSettings.state.cooling_off';
  static const String momoSettingsStateDisabled = 'momoSettings.state.disabled';
  static const String momoSettingsStateLive = 'momoSettings.state.live';
  static const String momoSettingsStepsCooling = 'momoSettings.steps.cooling';
  static const String momoSettingsStepsPortal = 'momoSettings.steps.portal';
  static const String momoSettingsStepsSave = 'momoSettings.steps.save';
  static const String momoSettingsStepsTitle = 'momoSettings.steps.title';
  static const String momoSettingsTitle = 'momoSettings.title';
  static const String navAudit = 'nav.audit';
  static const String navBankAccounts = 'nav.bankAccounts';
  static const String navBooking = 'nav.booking';
  static const String navBranches = 'nav.branches';
  static const String navCashVouchers = 'nav.cashVouchers';
  static const String navCashbook = 'nav.cashbook';
  static const String navDashboard = 'nav.dashboard';
  static const String navDeviceSettings = 'nav.deviceSettings';
  static const String navDevices = 'nav.devices';
  static const String navEinvoices = 'nav.einvoices';
  static const String navInsights = 'nav.insights';
  static const String navInstallmentBilling = 'nav.installment_billing';
  static const String navInventory = 'nav.inventory';
  static const String navKitchen = 'nav.kitchen';
  static const String navMemberships = 'nav.memberships';
  static const String navMenu = 'nav.menu';
  static const String navMessages = 'nav.messages';
  static const String navModules = 'nav.modules';
  static const String navMomo = 'nav.momo';
  static const String navOrders = 'nav.orders';
  static const String navPatientRecords = 'nav.patient_records';
  static const String navPaymentReview = 'nav.paymentReview';
  static const String navPos = 'nav.pos';
  static const String navPrinters = 'nav.printers';
  static const String navProjectMilestones = 'nav.project_milestones';
  static const String navQrOrdering = 'nav.qrOrdering';
  static const String navQrRequests = 'nav.qrRequests';
  static const String navQuotes = 'nav.quotes';
  static const String navRecall = 'nav.recall';
  static const String navReports = 'nav.reports';
  static const String navRoles = 'nav.roles';
  static const String navSectionsManagement = 'nav.sections.management';
  static const String navSectionsSettings = 'nav.sections.settings';
  static const String navShift = 'nav.shift';
  static const String navShifts = 'nav.shifts';
  static const String navSoldOut = 'nav.soldOut';
  static const String navStaff = 'nav.staff';
  static const String navTables = 'nav.tables';
  static const String navTexts = 'nav.texts';
  static const String navTrainerShifts = 'nav.trainer_shifts';
  static const String navTreatmentPackages = 'nav.treatmentPackages';
  static const String ordersAddNote = 'orders.addNote';
  static const String ordersAllCategories = 'orders.allCategories';
  static const String ordersComposer = 'orders.composer';
  static const String ordersDecrease = 'orders.decrease';
  static const String ordersDiscard = 'orders.discard';
  static const String ordersDiscardBody = 'orders.discardBody';
  static const String ordersDiscardTitle = 'orders.discardTitle';
  static const String ordersDiscount = 'orders.discount';
  static const String ordersEmpty = 'orders.empty';
  static const String ordersEmptyMenu = 'orders.emptyMenu';
  static const String ordersFrequentAdd = 'orders.frequent.add';
  static const String ordersFrequentTitle = 'orders.frequent.title';
  static const String ordersIncrease = 'orders.increase';
  static const String ordersItemCountOne = 'orders.itemCount.one';
  static const String ordersItemCountOther = 'orders.itemCount.other';
  static const String ordersItems = 'orders.items';
  static const String ordersLinesMax = 'orders.linesMax';
  static const String ordersListEmpty = 'orders.list.empty';
  static const String ordersListEmptyFilter = 'orders.list.emptyFilter';
  static const String ordersListFiltersActive = 'orders.list.filters.active';
  static const String ordersListFiltersAll = 'orders.list.filters.all';
  static const String ordersListFiltersCancelled = 'orders.list.filters.cancelled';
  static const String ordersListFiltersPaid = 'orders.list.filters.paid';
  static const String ordersListHint = 'orders.list.hint';
  static const String ordersListNoTable = 'orders.list.noTable';
  static const String ordersListPaid = 'orders.list.paid';
  static const String ordersListSummary = 'orders.list.summary';
  static const String ordersListTruncated = 'orders.list.truncated';
  static const String ordersListVoided = 'orders.list.voided';
  static const String ordersNewOrder = 'orders.newOrder';
  static const String ordersNoResults = 'orders.noResults';
  static const String ordersNoteFor = 'orders.noteFor';
  static const String ordersNotePlaceholder = 'orders.notePlaceholder';
  static const String ordersOptionsAdd = 'orders.options.add';
  static const String ordersOptionsChange = 'orders.options.change';
  static const String ordersOptionsEmpty = 'orders.options.empty';
  static const String ordersOptionsInOrder = 'orders.options.inOrder';
  static const String ordersOptionsInvalid = 'orders.options.invalid';
  static const String ordersOptionsLabel = 'orders.options.label';
  static const String ordersOptionsNone = 'orders.options.none';
  static const String ordersOptionsNoneChosen = 'orders.options.noneChosen';
  static const String ordersOptionsQuantity = 'orders.options.quantity';
  static const String ordersOptionsSoldOut = 'orders.options.soldOut';
  static const String ordersOptionsUpdate = 'orders.options.update';
  static const String ordersOptionsChanged = 'orders.optionsChanged';
  static const String ordersQrChanged = 'orders.qrChanged';
  static const String ordersQrConfirm = 'orders.qrConfirm';
  static const String ordersQrConfirmFailed = 'orders.qrConfirmFailed';
  static const String ordersQrRequestsEmpty = 'orders.qrRequestsEmpty';
  static const String ordersQrRequestsHint = 'orders.qrRequestsHint';
  static const String ordersQuickNotesLabel = 'orders.quickNotes.label';
  static const String ordersQuickNotesLessIce = 'orders.quickNotes.lessIce';
  static const String ordersQuickNotesLessSugar = 'orders.quickNotes.lessSugar';
  static const String ordersQuickNotesNoIce = 'orders.quickNotes.noIce';
  static const String ordersQuickNotesNoOnion = 'orders.quickNotes.noOnion';
  static const String ordersQuickNotesNotSpicy = 'orders.quickNotes.notSpicy';
  static const String ordersQuickNotesSpicy = 'orders.quickNotes.spicy';
  static const String ordersQuickNotesTakeaway = 'orders.quickNotes.takeaway';
  static const String ordersRemoveLine = 'orders.removeLine';
  static const String ordersRepeatAction = 'orders.repeat.action';
  static const String ordersRepeatAddedOne = 'orders.repeat.added.one';
  static const String ordersRepeatAddedOther = 'orders.repeat.added.other';
  static const String ordersRequiresApproval = 'orders.requiresApproval';
  static const String ordersReview = 'orders.review';
  static const String ordersSearchMenu = 'orders.searchMenu';
  static const String ordersSendFailed = 'orders.sendFailed';
  static const String ordersSendToKitchen = 'orders.sendToKitchen';
  static const String ordersSent = 'orders.sent';
  static const String ordersSoldOut = 'orders.soldOut';
  static const String ordersSoldOutRemoved = 'orders.soldOutRemoved';
  static const String ordersStatusAwaitingPayment = 'orders.status.awaiting_payment';
  static const String ordersStatusCancelled = 'orders.status.cancelled';
  static const String ordersStatusOpen = 'orders.status.open';
  static const String ordersStatusPaid = 'orders.status.paid';
  static const String ordersStatusPendingConfirmation = 'orders.status.pending_confirmation';
  static const String ordersSubtotal = 'orders.subtotal';
  static const String ordersTableGone = 'orders.tableGone';
  static const String ordersTakeaway = 'orders.takeaway';
  static const String ordersTotal = 'orders.total';
  static const String ordersVoiceAddToOrder = 'orders.voice.addToOrder';
  static const String ordersVoiceAddedOne = 'orders.voice.added.one';
  static const String ordersVoiceAddedOther = 'orders.voice.added.other';
  static const String ordersVoiceBlocked = 'orders.voice.blocked';
  static const String ordersVoiceFailed = 'orders.voice.failed';
  static const String ordersVoiceOptionsHint = 'orders.voice.optionsHint';
  static const String ordersVoicePrivacy = 'orders.voice.privacy';
  static const String ordersVoiceUnsupported = 'orders.voice.unsupported';
  static const String ordersVoidItem = 'orders.voidItem';
  static const String ordersVoidReason = 'orders.voidReason';
  static const String ordersPageAll = 'ordersPage.all';
  static const String ordersPageClose = 'ordersPage.close';
  static const String ordersPageColumnsBy = 'ordersPage.columns.by';
  static const String ordersPageColumnsCode = 'ordersPage.columns.code';
  static const String ordersPageColumnsItems = 'ordersPage.columns.items';
  static const String ordersPageColumnsPaid = 'ordersPage.columns.paid';
  static const String ordersPageColumnsTable = 'ordersPage.columns.table';
  static const String ordersPageColumnsTime = 'ordersPage.columns.time';
  static const String ordersPageColumnsTotal = 'ordersPage.columns.total';
  static const String ordersPageDay = 'ordersPage.day';
  static const String ordersPageDetail = 'ordersPage.detail';
  static const String ordersPageEmpty = 'ordersPage.empty';
  static const String ordersPageHint = 'ordersPage.hint';
  static const String ordersPageLoadFailed = 'ordersPage.loadFailed';
  static const String ordersPageNoTable = 'ordersPage.noTable';
  static const String ordersPageSource = 'ordersPage.source';
  static const String ordersPageSourcesPos = 'ordersPage.sources.pos';
  static const String ordersPageSourcesQr = 'ordersPage.sources.qr';
  static const String ordersPageSourcesWaiter = 'ordersPage.sources.waiter';
  static const String ordersPageStatus = 'ordersPage.status';
  static const String ordersPageSummary = 'ordersPage.summary';
  static const String ordersPageTitle = 'ordersPage.title';
  static const String ordersPageTruncated = 'ordersPage.truncated';
  static const String ordersPageVoided = 'ordersPage.voided';
  static const String ownerOverviewHint = 'ownerOverview.hint';
  static const String ownerOverviewOpenTables = 'ownerOverview.openTables';
  static const String ownerOverviewPaidOrders = 'ownerOverview.paidOrders';
  static const String ownerOverviewReportHint = 'ownerOverview.reportHint';
  static const String ownerOverviewTitle = 'ownerOverview.title';
  static const String ownerOverviewUpdated = 'ownerOverview.updated';
  static const String paymentReviewAccount = 'paymentReview.account';
  static const String paymentReviewBook = 'paymentReview.book';
  static const String paymentReviewBookSuggested = 'paymentReview.bookSuggested';
  static const String paymentReviewBooked = 'paymentReview.booked';
  static const String paymentReviewBookedPaid = 'paymentReview.bookedPaid';
  static const String paymentReviewContent = 'paymentReview.content';
  static const String paymentReviewDescription = 'paymentReview.description';
  static const String paymentReviewDismiss = 'paymentReview.dismiss';
  static const String paymentReviewDismissDialogDescription = 'paymentReview.dismissDialog.description';
  static const String paymentReviewDismissDialogNote = 'paymentReview.dismissDialog.note';
  static const String paymentReviewDismissDialogReason = 'paymentReview.dismissDialog.reason';
  static const String paymentReviewDismissDialogReasonsDuplicate = 'paymentReview.dismissDialog.reasons.duplicate';
  static const String paymentReviewDismissDialogReasonsNotASale = 'paymentReview.dismissDialog.reasons.not_a_sale';
  static const String paymentReviewDismissDialogReasonsOther = 'paymentReview.dismissDialog.reasons.other';
  static const String paymentReviewDismissDialogReasonsRefunded = 'paymentReview.dismissDialog.reasons.refunded';
  static const String paymentReviewDismissDialogSubmit = 'paymentReview.dismissDialog.submit';
  static const String paymentReviewDismissDialogTitle = 'paymentReview.dismissDialog.title';
  static const String paymentReviewDismissed = 'paymentReview.dismissed';
  static const String paymentReviewEmpty = 'paymentReview.empty';
  static const String paymentReviewMatchAccountWarning = 'paymentReview.match.accountWarning';
  static const String paymentReviewMatchDescription = 'paymentReview.match.description';
  static const String paymentReviewMatchExact = 'paymentReview.match.exact';
  static const String paymentReviewMatchLoading = 'paymentReview.match.loading';
  static const String paymentReviewMatchNone = 'paymentReview.match.none';
  static const String paymentReviewMatchOpened = 'paymentReview.match.opened';
  static const String paymentReviewMatchRemaining = 'paymentReview.match.remaining';
  static const String paymentReviewMatchSubmit = 'paymentReview.match.submit';
  static const String paymentReviewMatchTitle = 'paymentReview.match.title';
  static const String paymentReviewNoContent = 'paymentReview.noContent';
  static const String paymentReviewNoTable = 'paymentReview.noTable';
  static const String paymentReviewReasonAccountMismatch = 'paymentReview.reason.account_mismatch';
  static const String paymentReviewReasonAmountMismatch = 'paymentReview.reason.amount_mismatch';
  static const String paymentReviewReasonIntentExpired = 'paymentReview.reason.intent_expired';
  static const String paymentReviewReasonIntentNotFound = 'paymentReview.reason.intent_not_found';
  static const String paymentReviewReasonIntentNotPending = 'paymentReview.reason.intent_not_pending';
  static const String paymentReviewReasonNoCode = 'paymentReview.reason.no_code';
  static const String paymentReviewReasonOrderChanged = 'paymentReview.reason.order_changed';
  static const String paymentReviewReasonOrderNotPayable = 'paymentReview.reason.order_not_payable';
  static const String paymentReviewReasonUnknown = 'paymentReview.reason.unknown';
  static const String paymentReviewReceived = 'paymentReview.received';
  static const String paymentReviewRefresh = 'paymentReview.refresh';
  static const String paymentReviewSuggestion = 'paymentReview.suggestion';
  static const String paymentReviewSuggestionExact = 'paymentReview.suggestionExact';
  static const String paymentReviewTitle = 'paymentReview.title';
  static const String paymentsMethodBankTransfer = 'payments.method.bank_transfer';
  static const String paymentsMethodCard = 'payments.method.card';
  static const String paymentsMethodCash = 'payments.method.cash';
  static const String paymentsMethodMomo = 'payments.method.momo';
  static const String paymentsMethodOther = 'payments.method.other';
  static const String paymentsVietqrDoNotEdit = 'payments.vietqr.doNotEdit';
  static const String paymentsVietqrExpiresIn = 'payments.vietqr.expiresIn';
  static const String paymentsVietqrReview = 'payments.vietqr.review';
  static const String paymentsVietqrScanToPay = 'payments.vietqr.scanToPay';
  static const String paymentsVietqrSuccess = 'payments.vietqr.success';
  static const String paymentsVietqrWaiting = 'payments.vietqr.waiting';
  static const String payoutAccountsActivatesAt = 'payoutAccounts.activatesAt';
  static const String payoutAccountsAdd = 'payoutAccounts.add';
  static const String payoutAccountsApproveBefore = 'payoutAccounts.approveBefore';
  static const String payoutAccountsCancelRequest = 'payoutAccounts.cancelRequest';
  static const String payoutAccountsCreated = 'payoutAccounts.created';
  static const String payoutAccountsDescription = 'payoutAccounts.description';
  static const String payoutAccountsDisable = 'payoutAccounts.disable';
  static const String payoutAccountsDisableDialogDescription = 'payoutAccounts.disableDialog.description';
  static const String payoutAccountsDisableDialogLastLive = 'payoutAccounts.disableDialog.lastLive';
  static const String payoutAccountsDisableDialogTitle = 'payoutAccounts.disableDialog.title';
  static const String payoutAccountsDisabledInfo = 'payoutAccounts.disabledInfo';
  static const String payoutAccountsDisabledNotice = 'payoutAccounts.disabledNotice';
  static const String payoutAccountsEmpty = 'payoutAccounts.empty';
  static const String payoutAccountsFormAccountName = 'payoutAccounts.form.accountName';
  static const String payoutAccountsFormAccountNumber = 'payoutAccounts.form.accountNumber';
  static const String payoutAccountsFormBank = 'payoutAccounts.form.bank';
  static const String payoutAccountsFormBin = 'payoutAccounts.form.bin';
  static const String payoutAccountsFormDescription = 'payoutAccounts.form.description';
  static const String payoutAccountsFormOtherBank = 'payoutAccounts.form.otherBank';
  static const String payoutAccountsFormPreview = 'payoutAccounts.form.preview';
  static const String payoutAccountsFormSubmit = 'payoutAccounts.form.submit';
  static const String payoutAccountsFormTitle = 'payoutAccounts.form.title';
  static const String payoutAccountsInUse = 'payoutAccounts.inUse';
  static const String payoutAccountsRequested = 'payoutAccounts.requested';
  static const String payoutAccountsSomeone = 'payoutAccounts.someone';
  static const String payoutAccountsStateAwaitingDevice = 'payoutAccounts.state.awaiting_device';
  static const String payoutAccountsStateCoolingOff = 'payoutAccounts.state.cooling_off';
  static const String payoutAccountsStateDisabled = 'payoutAccounts.state.disabled';
  static const String payoutAccountsStateExpired = 'payoutAccounts.state.expired';
  static const String payoutAccountsStateLive = 'payoutAccounts.state.live';
  static const String payoutAccountsStepsApprove = 'payoutAccounts.steps.approve';
  static const String payoutAccountsStepsCooling = 'payoutAccounts.steps.cooling';
  static const String payoutAccountsStepsRequest = 'payoutAccounts.steps.request';
  static const String payoutAccountsStepsTitle = 'payoutAccounts.steps.title';
  static const String payoutAccountsTitle = 'payoutAccounts.title';
  static const String payoutAccountsVerified = 'payoutAccounts.verified';
  static const String permissionsAppointmentEdit = 'permissions.appointment.edit';
  static const String permissionsAppointmentView = 'permissions.appointment.view';
  static const String permissionsAuditView = 'permissions.audit.view';
  static const String permissionsBookingManage = 'permissions.booking.manage';
  static const String permissionsBranchManage = 'permissions.branch.manage';
  static const String permissionsCashVoucherApprove = 'permissions.cash_voucher.approve';
  static const String permissionsCashVoucherCreate = 'permissions.cash_voucher.create';
  static const String permissionsCashbookApprove = 'permissions.cashbook.approve';
  static const String permissionsCashbookCreate = 'permissions.cashbook.create';
  static const String permissionsCashbookManage = 'permissions.cashbook.manage';
  static const String permissionsCashbookView = 'permissions.cashbook.view';
  static const String permissionsCustomerEdit = 'permissions.customer.edit';
  static const String permissionsCustomerExport = 'permissions.customer.export';
  static const String permissionsCustomerView = 'permissions.customer.view';
  static const String permissionsDashboardView = 'permissions.dashboard.view';
  static const String permissionsDeviceManage = 'permissions.device.manage';
  static const String permissionsEinvoiceConfigure = 'permissions.einvoice.configure';
  static const String permissionsEinvoiceIssue = 'permissions.einvoice.issue';
  static const String permissionsInsightView = 'permissions.insight.view';
  static const String permissionsInstallmentReconcile = 'permissions.installment.reconcile';
  static const String permissionsInstallmentView = 'permissions.installment.view';
  static const String permissionsInventoryAdjust = 'permissions.inventory.adjust';
  static const String permissionsInventoryManage = 'permissions.inventory.manage';
  static const String permissionsInventoryView = 'permissions.inventory.view';
  static const String permissionsKitchenUpdateStatus = 'permissions.kitchen.update_status';
  static const String permissionsKitchenView = 'permissions.kitchen.view';
  static const String permissionsMembershipFreeze = 'permissions.membership.freeze';
  static const String permissionsMembershipSell = 'permissions.membership.sell';
  static const String permissionsMembershipView = 'permissions.membership.view';
  static const String permissionsMenuManage = 'permissions.menu.manage';
  static const String permissionsMenuToggleAvailability = 'permissions.menu.toggle_availability';
  static const String permissionsMenuView = 'permissions.menu.view';
  static const String permissionsMessageManage = 'permissions.message.manage';
  static const String permissionsMessageView = 'permissions.message.view';
  static const String permissionsModuleConfigure = 'permissions.module.configure';
  static const String permissionsMomoManage = 'permissions.momo.manage';
  static const String permissionsOrderCreate = 'permissions.order.create';
  static const String permissionsOrderDiscount = 'permissions.order.discount';
  static const String permissionsOrderSplitMerge = 'permissions.order.split_merge';
  static const String permissionsOrderUpdate = 'permissions.order.update';
  static const String permissionsOrderView = 'permissions.order.view';
  static const String permissionsOrderVoidItem = 'permissions.order.void_item';
  static const String permissionsPatientRecordConsent = 'permissions.patient_record.consent';
  static const String permissionsPatientRecordEdit = 'permissions.patient_record.edit';
  static const String permissionsPatientRecordView = 'permissions.patient_record.view';
  static const String permissionsPaymentCollect = 'permissions.payment.collect';
  static const String permissionsPaymentConfirmManualTransfer = 'permissions.payment.confirm_manual_transfer';
  static const String permissionsPaymentRefund = 'permissions.payment.refund';
  static const String permissionsPayoutAccountManage = 'permissions.payout_account.manage';
  static const String permissionsPrinterManage = 'permissions.printer.manage';
  static const String permissionsProjectManage = 'permissions.project.manage';
  static const String permissionsQrOrderingConfirm = 'permissions.qr_ordering.confirm';
  static const String permissionsQrOrderingManage = 'permissions.qr_ordering.manage';
  static const String permissionsQuoteManage = 'permissions.quote.manage';
  static const String permissionsQuoteView = 'permissions.quote.view';
  static const String permissionsRecallManage = 'permissions.recall.manage';
  static const String permissionsReportExport = 'permissions.report.export';
  static const String permissionsReportView = 'permissions.report.view';
  static const String permissionsResourceManage = 'permissions.resource.manage';
  static const String permissionsResourceView = 'permissions.resource.view';
  static const String permissionsRoleManage = 'permissions.role.manage';
  static const String permissionsSettingsManage = 'permissions.settings.manage';
  static const String permissionsShiftClose = 'permissions.shift.close';
  static const String permissionsShiftOpen = 'permissions.shift.open';
  static const String permissionsShiftViewAll = 'permissions.shift.view_all';
  static const String permissionsStaffManage = 'permissions.staff.manage';
  static const String permissionsTableManage = 'permissions.table.manage';
  static const String permissionsTableTransfer = 'permissions.table.transfer';
  static const String permissionsTableView = 'permissions.table.view';
  static const String permissionsTextCustomize = 'permissions.text.customize';
  static const String permissionsTrainerShiftManage = 'permissions.trainer_shift.manage';
  static const String permissionsTreatmentPackageRefundApprove = 'permissions.treatment_package.refund_approve';
  static const String permissionsTreatmentPackageRefundRequest = 'permissions.treatment_package.refund_request';
  static const String permissionsTreatmentPackageSell = 'permissions.treatment_package.sell';
  static const String permissionsTreatmentPackageView = 'permissions.treatment_package.view';
  static const String pinnedCustomize = 'pinned.customize';
  static const String pinnedFailed = 'pinned.failed';
  static const String pinnedHint = 'pinned.hint';
  static const String pinnedInvalid = 'pinned.invalid';
  static const String pinnedReset = 'pinned.reset';
  static const String pinnedTitle = 'pinned.title';
  static const String posAccessibilityLargeText = 'pos.accessibility.largeText';
  static const String posAccessibilityLargeTextHint = 'pos.accessibility.largeTextHint';
  static const String posAccessibilityOneHand = 'pos.accessibility.oneHand';
  static const String posAccessibilityOneHandHint = 'pos.accessibility.oneHandHint';
  static const String posAccessibilityTitle = 'pos.accessibility.title';
  static const String posChooseSurface = 'pos.chooseSurface';
  static const String posChooseSurfaceHint = 'pos.chooseSurfaceHint';
  static const String posGuestTotalDue = 'pos.guestTotal.due';
  static const String posGuestTotalRead = 'pos.guestTotal.read';
  static const String posGuestTotalSpoken = 'pos.guestTotal.spoken';
  static const String posGuestTotalStop = 'pos.guestTotal.stop';
  static const String posGuestTotalStopFailed = 'pos.guestTotal.stopFailed';
  static const String posGuestTotalTitle = 'pos.guestTotal.title';
  static const String posGuestTotalUnavailable = 'pos.guestTotal.unavailable';
  static const String posMore = 'pos.more';
  static const String posNetworkOffline = 'pos.network.offline';
  static const String posNetworkOrderPending = 'pos.network.orderPending';
  static const String posNetworkPending = 'pos.network.pending';
  static const String posNetworkQueueHint = 'pos.network.queueHint';
  static const String posNetworkReviewRetry = 'pos.network.reviewRetry';
  static const String posNoAccess = 'pos.noAccess';
  static const String posOfflineBanner = 'pos.offlineBanner';
  static const String posPinsPin = 'pos.pins.pin';
  static const String posPinsTitle = 'pos.pins.title';
  static const String posPinsUnpin = 'pos.pins.unpin';
  static const String posPrintHubActive = 'pos.printHubActive';
  static const String posQrBillToast = 'pos.qrBillToast';
  static const String posQrCallStaffToast = 'pos.qrCallStaffToast';
  static const String posQrRequestToast = 'pos.qrRequestToast';
  static const String posSurfaceAdmin = 'pos.surface.admin';
  static const String posSurfaceKds = 'pos.surface.kds';
  static const String posSurfaceOwner = 'pos.surface.owner';
  static const String posSurfacePos = 'pos.surface.pos';
  static const String posSurfaceWaiter = 'pos.surface.waiter';
  static const String posSurfaceHintKds = 'pos.surfaceHint.kds';
  static const String posSurfaceHintOwner = 'pos.surfaceHint.owner';
  static const String posSurfaceHintPos = 'pos.surfaceHint.pos';
  static const String posSurfaceHintWaiter = 'pos.surfaceHint.waiter';
  static const String posSwitchSurface = 'pos.switchSurface';
  static const String posUndoAction = 'pos.undo.action';
  static const String posUndoRemoved = 'pos.undo.removed';
  static const String posUndoUnavailable = 'pos.undo.unavailable';
  static const String posUndoVoidPending = 'pos.undo.voidPending';
  static const String printersPageAuto = 'printersPage.auto';
  static const String printersPageColumnsBy = 'printersPage.columns.by';
  static const String printersPageColumnsKind = 'printersPage.columns.kind';
  static const String printersPageColumnsOrders = 'printersPage.columns.orders';
  static const String printersPageColumnsPrinted = 'printersPage.columns.printed';
  static const String printersPageColumnsTable = 'printersPage.columns.table';
  static const String printersPageColumnsTime = 'printersPage.columns.time';
  static const String printersPageCopy = 'printersPage.copy';
  static const String printersPageEmpty = 'printersPage.empty';
  static const String printersPageHint = 'printersPage.hint';
  static const String printersPageHubOffline = 'printersPage.hubOffline';
  static const String printersPageHubOfflineHint = 'printersPage.hubOfflineHint';
  static const String printersPageHubOnline = 'printersPage.hubOnline';
  static const String printersPageNoneWaiting = 'printersPage.noneWaiting';
  static const String printersPageNotPrinted = 'printersPage.notPrinted';
  static const String printersPageOpenMenu = 'printersPage.openMenu';
  static const String printersPagePrintedOn = 'printersPage.printedOn';
  static const String printersPageSettings = 'printersPage.settings';
  static const String printersPageStations = 'printersPage.stations';
  static const String printersPageTitle = 'printersPage.title';
  static const String printersPageWaiting = 'printersPage.waiting';
  static const String printingAdd = 'printing.add';
  static const String printingBillQueued = 'printing.billQueued';
  static const String printingBillSent = 'printing.billSent';
  static const String printingDocBill = 'printing.doc.bill';
  static const String printingDocMethodBankTransfer = 'printing.doc.method.bank_transfer';
  static const String printingDocMethodCard = 'printing.doc.method.card';
  static const String printingDocMethodCash = 'printing.doc.method.cash';
  static const String printingDocMethodMomo = 'printing.doc.method.momo';
  static const String printingDocMethodOther = 'printing.doc.method.other';
  static const String printingDocNotReceipt = 'printing.doc.notReceipt';
  static const String printingDocNote = 'printing.doc.note';
  static const String printingDocReceipt = 'printing.doc.receipt';
  static const String printingDocStaff = 'printing.doc.staff';
  static const String printingDocTable = 'printing.doc.table';
  static const String printingDocThanks = 'printing.doc.thanks';
  static const String printingDocTime = 'printing.doc.time';
  static const String printingDocTotal = 'printing.doc.total';
  static const String printingDocVoided = 'printing.doc.voided';
  static const String printingFailedToast = 'printing.failedToast';
  static const String printingHubBlocked = 'printing.hub.blocked';
  static const String printingHubEnable = 'printing.hub.enable';
  static const String printingHubHint = 'printing.hub.hint';
  static const String printingHubOffline = 'printing.hub.offline';
  static const String printingHubOnline = 'printing.hub.online';
  static const String printingHubTitle = 'printing.hub.title';
  static const String printingInvalidIp = 'printing.invalidIp';
  static const String printingInvalidPort = 'printing.invalidPort';
  static const String printingIpAddress = 'printing.ipAddress';
  static const String printingKindBill = 'printing.kind.bill';
  static const String printingKindKitchenTicket = 'printing.kind.kitchen_ticket';
  static const String printingKindReceipt = 'printing.kind.receipt';
  static const String printingNoPrinter = 'printing.noPrinter';
  static const String printingNotSet = 'printing.notSet';
  static const String printingPaperMm = 'printing.paperMm';
  static const String printingPaperWidth = 'printing.paperWidth';
  static const String printingPort = 'printing.port';
  static const String printingPrintBill = 'printing.printBill';
  static const String printingRaster = 'printing.raster';
  static const String printingRasterHint = 'printing.rasterHint';
  static const String printingRecentEmpty = 'printing.recent.empty';
  static const String printingRecentFailed = 'printing.recent.failed';
  static const String printingRecentPrinted = 'printing.recent.printed';
  static const String printingRecentPrinting = 'printing.recent.printing';
  static const String printingRecentReprint = 'printing.recent.reprint';
  static const String printingRecentReprintQueued = 'printing.recent.reprintQueued';
  static const String printingRecentTitle = 'printing.recent.title';
  static const String printingRemove = 'printing.remove';
  static const String printingRemoved = 'printing.removed';
  static const String printingReprintMark = 'printing.reprintMark';
  static const String printingSaved = 'printing.saved';
  static const String printingStationBar = 'printing.station.bar';
  static const String printingStationCashier = 'printing.station.cashier';
  static const String printingStationKitchen = 'printing.station.kitchen';
  static const String printingStationHintBar = 'printing.stationHint.bar';
  static const String printingStationHintCashier = 'printing.stationHint.cashier';
  static const String printingStationHintKitchen = 'printing.stationHint.kitchen';
  static const String printingTestPrint = 'printing.testPrint';
  static const String printingTestSample = 'printing.testSample';
  static const String printingTestSent = 'printing.testSent';
  static const String printingTitle = 'printing.title';
  static const String printingUnreachable = 'printing.unreachable';
  static const String qrAdd = 'qr.add';
  static const String qrBusy = 'qr.busy';
  static const String qrCardScan = 'qr.card.scan';
  static const String qrCartEmpty = 'qr.cart.empty';
  static const String qrCartItemsOne = 'qr.cart.items.one';
  static const String qrCartItemsOther = 'qr.cart.items.other';
  static const String qrCartNotePlaceholder = 'qr.cart.notePlaceholder';
  static const String qrCartTitle = 'qr.cart.title';
  static const String qrCartTotal = 'qr.cart.total';
  static const String qrCategories = 'qr.categories';
  static const String qrDecrease = 'qr.decrease';
  static const String qrEmptyMenu = 'qr.emptyMenu';
  static const String qrError = 'qr.error';
  static const String qrFailureOptionsChanged = 'qr.failure.optionsChanged';
  static const String qrFailureSoldOut = 'qr.failure.soldOut';
  static const String qrFailureTableNotOpen = 'qr.failure.tableNotOpen';
  static const String qrFailureTooMany = 'qr.failure.tooMany';
  static const String qrFailureTooManyItems = 'qr.failure.tooManyItems';
  static const String qrInOrder = 'qr.inOrder';
  static const String qrIncrease = 'qr.increase';
  static const String qrInvalidLinkDescription = 'qr.invalidLink.description';
  static const String qrInvalidLinkTitle = 'qr.invalidLink.title';
  static const String qrLandingDescription = 'qr.landing.description';
  static const String qrLandingTitle = 'qr.landing.title';
  static const String qrLiveAnnounce = 'qr.live.announce';
  static const String qrLiveItemPending = 'qr.live.item.pending';
  static const String qrLiveItemPreparing = 'qr.live.item.preparing';
  static const String qrLiveItemReady = 'qr.live.item.ready';
  static const String qrLiveItemServed = 'qr.live.item.served';
  static const String qrLiveItemVoided = 'qr.live.item.voided';
  static const String qrLiveOrder = 'qr.live.order';
  static const String qrLiveStageAwaitingPayment = 'qr.live.stage.awaitingPayment';
  static const String qrLiveStageCancelled = 'qr.live.stage.cancelled';
  static const String qrLiveStageConfirming = 'qr.live.stage.confirming';
  static const String qrLiveStagePaid = 'qr.live.stage.paid';
  static const String qrLiveStagePreparing = 'qr.live.stage.preparing';
  static const String qrLiveStageReady = 'qr.live.stage.ready';
  static const String qrLiveStageSent = 'qr.live.stage.sent';
  static const String qrLiveStageServed = 'qr.live.stage.served';
  static const String qrLiveTitle = 'qr.live.title';
  static const String qrMenu = 'qr.menu';
  static const String qrNoteLabel = 'qr.noteLabel';
  static const String qrOptionsAdd = 'qr.options.add';
  static const String qrOptionsChange = 'qr.options.change';
  static const String qrOptionsEmpty = 'qr.options.empty';
  static const String qrOptionsInvalid = 'qr.options.invalid';
  static const String qrOptionsLabel = 'qr.options.label';
  static const String qrOptionsNone = 'qr.options.none';
  static const String qrOptionsNoneChosen = 'qr.options.noneChosen';
  static const String qrOptionsQuantity = 'qr.options.quantity';
  static const String qrOptionsRuleExactly = 'qr.options.rule.exactly';
  static const String qrOptionsRuleOptional = 'qr.options.rule.optional';
  static const String qrOptionsRuleOptionalOne = 'qr.options.rule.optionalOne';
  static const String qrOptionsRuleRange = 'qr.options.rule.range';
  static const String qrOptionsSoldOut = 'qr.options.soldOut';
  static const String qrOptionsUpdate = 'qr.options.update';
  static const String qrPriceNote = 'qr.priceNote';
  static const String qrServiceBillSent = 'qr.service.billSent';
  static const String qrServiceCallStaff = 'qr.service.callStaff';
  static const String qrServiceCooldown = 'qr.service.cooldown';
  static const String qrServiceFailed = 'qr.service.failed';
  static const String qrServiceRequestBill = 'qr.service.requestBill';
  static const String qrServiceSending = 'qr.service.sending';
  static const String qrServiceStaffOffline = 'qr.service.staffOffline';
  static const String qrServiceStaffSent = 'qr.service.staffSent';
  static const String qrServiceTableNotOpen = 'qr.service.tableNotOpen';
  static const String qrSoldOut = 'qr.soldOut';
  static const String qrSubmit = 'qr.submit';
  static const String qrSubmittedCode = 'qr.submitted.code';
  static const String qrSubmittedConfirmed = 'qr.submitted.confirmed';
  static const String qrSubmittedOrderMore = 'qr.submitted.orderMore';
  static const String qrSubmittedPending = 'qr.submitted.pending';
  static const String qrSubmittedTitle = 'qr.submitted.title';
  static const String qrSubmitting = 'qr.submitting';
  static const String qrTable = 'qr.table';
  static const String qrTitle = 'qr.title';
  static const String qrUnavailableDescription = 'qr.unavailable.description';
  static const String qrUnavailableTitle = 'qr.unavailable.title';
  static const String qrViewCart = 'qr.viewCart';
  static const String qrVoiceAddToCart = 'qr.voice.addToCart';
  static const String qrVoiceAddedOne = 'qr.voice.added.one';
  static const String qrVoiceAddedOther = 'qr.voice.added.other';
  static const String qrVoiceBlocked = 'qr.voice.blocked';
  static const String qrVoiceOpen = 'qr.voice.open';
  static const String qrVoiceOptionsHint = 'qr.voice.optionsHint';
  static const String qrVoicePrivacy = 'qr.voice.privacy';
  static const String qrVoiceUnsupported = 'qr.voice.unsupported';
  static const String qrOrderingPageEmpty = 'qrOrderingPage.empty';
  static const String qrOrderingPageHint = 'qrOrderingPage.hint';
  static const String qrOrderingPageManageTables = 'qrOrderingPage.manageTables';
  static const String qrOrderingPagePending = 'qrOrderingPage.pending';
  static const String qrOrderingPagePendingHint = 'qrOrderingPage.pendingHint';
  static const String qrOrderingPagePrintCodes = 'qrOrderingPage.printCodes';
  static const String qrOrderingPageSettings = 'qrOrderingPage.settings';
  static const String qrOrderingPageStepsConfirm = 'qrOrderingPage.steps.confirm';
  static const String qrOrderingPageStepsPay = 'qrOrderingPage.steps.pay';
  static const String qrOrderingPageStepsPrint = 'qrOrderingPage.steps.print';
  static const String qrOrderingPageStepsScan = 'qrOrderingPage.steps.scan';
  static const String qrOrderingPageStepsTitle = 'qrOrderingPage.steps.title';
  static const String qrOrderingPageTitle = 'qrOrderingPage.title';
  static const String qrOrderingPageToday = 'qrOrderingPage.today';
  static const String qrOrderingPageViewOrders = 'qrOrderingPage.viewOrders';
  static const String qrPrintBack = 'qrPrint.back';
  static const String qrPrintCountOne = 'qrPrint.count.one';
  static const String qrPrintCountOther = 'qrPrint.count.other';
  static const String qrPrintDescription = 'qrPrint.description';
  static const String qrPrintEmpty = 'qrPrint.empty';
  static const String qrPrintMissingOne = 'qrPrint.missing.one';
  static const String qrPrintMissingOther = 'qrPrint.missing.other';
  static const String qrPrintNotConfigured = 'qrPrint.notConfigured';
  static const String qrPrintPrint = 'qrPrint.print';
  static const String qrPrintQrLabel = 'qrPrint.qrLabel';
  static const String qrPrintSecret = 'qrPrint.secret';
  static const String qrPrintTitle = 'qrPrint.title';
  static const String quoteAccept = 'quote.accept';
  static const String quoteAccepted = 'quote.accepted';
  static const String quoteBusy = 'quote.busy';
  static const String quoteConfirm = 'quote.confirm';
  static const String quoteConnection = 'quote.connection';
  static const String quoteExpires = 'quote.expires';
  static const String quoteHint = 'quote.hint';
  static const String quoteInvalid = 'quote.invalid';
  static const String quoteUnavailable = 'quote.unavailable';
  static const String quoteUncertain = 'quote.uncertain';
  static const String quoteVersion = 'quote.version';
  static const String reportsApply = 'reports.apply';
  static const String reportsCollections = 'reports.collections';
  static const String reportsDescription = 'reports.description';
  static const String reportsExport = 'reports.export';
  static const String reportsExportFailed = 'reports.exportFailed';
  static const String reportsFrom = 'reports.from';
  static const String reportsInvalidRange = 'reports.invalidRange';
  static const String reportsShifts = 'reports.shifts';
  static const String reportsTitle = 'reports.title';
  static const String reportsTo = 'reports.to';
  static const String reportsTopProducts = 'reports.topProducts';
  static const String roleEditorClearGroup = 'roleEditor.clearGroup';
  static const String roleEditorCreate = 'roleEditor.create';
  static const String roleEditorCreated = 'roleEditor.created';
  static const String roleEditorCustom = 'roleEditor.custom';
  static const String roleEditorDelete = 'roleEditor.delete';
  static const String roleEditorDeleteDescription = 'roleEditor.deleteDescription';
  static const String roleEditorDeleteTitle = 'roleEditor.deleteTitle';
  static const String roleEditorDeleted = 'roleEditor.deleted';
  static const String roleEditorDescription = 'roleEditor.description';
  static const String roleEditorDiscard = 'roleEditor.discard';
  static const String roleEditorDiscardDescription = 'roleEditor.discardDescription';
  static const String roleEditorDiscardTitle = 'roleEditor.discardTitle';
  static const String roleEditorDuplicate = 'roleEditor.duplicate';
  static const String roleEditorDuplicateName = 'roleEditor.duplicateName';
  static const String roleEditorGranted = 'roleEditor.granted';
  static const String roleEditorHoldersOutOfReach = 'roleEditor.holdersOutOfReach';
  static const String roleEditorInUse = 'roleEditor.inUse';
  static const String roleEditorListLabel = 'roleEditor.listLabel';
  static const String roleEditorMembers = 'roleEditor.members';
  static const String roleEditorModuleOff = 'roleEditor.moduleOff';
  static const String roleEditorName = 'roleEditor.name';
  static const String roleEditorNameHint = 'roleEditor.nameHint';
  static const String roleEditorNameRequired = 'roleEditor.nameRequired';
  static const String roleEditorNewRole = 'roleEditor.newRole';
  static const String roleEditorNotEditable = 'roleEditor.notEditable';
  static const String roleEditorNotGranted = 'roleEditor.notGranted';
  static const String roleEditorNotYours = 'roleEditor.notYours';
  static const String roleEditorPermissionCount = 'roleEditor.permissionCount';
  static const String roleEditorPermissions = 'roleEditor.permissions';
  static const String roleEditorReadOnly = 'roleEditor.readOnly';
  static const String roleEditorSaved = 'roleEditor.saved';
  static const String roleEditorSelectGroup = 'roleEditor.selectGroup';
  static const String roleEditorSensitive = 'roleEditor.sensitive';
  static const String roleEditorSensitiveHint = 'roleEditor.sensitiveHint';
  static const String roleEditorSystem = 'roleEditor.system';
  static const String roleEditorTitle = 'roleEditor.title';
  static const String roleEditorUnsaved = 'roleEditor.unsaved';
  static const String rolesCashier = 'roles.cashier';
  static const String rolesKitchen = 'roles.kitchen';
  static const String rolesManager = 'roles.manager';
  static const String rolesOwner = 'roles.owner';
  static const String rolesWaiter = 'roles.waiter';
  static const String settingsAppearanceDescription = 'settings.appearance.description';
  static const String settingsAppearanceTitle = 'settings.appearance.title';
  static const String settingsTextsCustom = 'settings.texts.custom';
  static const String settingsTextsDefault = 'settings.texts.default';
  static const String settingsTextsDescription = 'settings.texts.description';
  static const String settingsTextsEditingLocale = 'settings.texts.editingLocale';
  static const String settingsTextsKey = 'settings.texts.key';
  static const String settingsTextsLocked = 'settings.texts.locked';
  static const String settingsTextsNoResults = 'settings.texts.noResults';
  static const String settingsTextsOnlyCustom = 'settings.texts.onlyCustom';
  static const String settingsTextsOwnerOnly = 'settings.texts.ownerOnly';
  static const String settingsTextsPlaceholdersHint = 'settings.texts.placeholdersHint';
  static const String settingsTextsSaved = 'settings.texts.saved';
  static const String settingsTextsSearchPlaceholder = 'settings.texts.searchPlaceholder';
  static const String settingsTextsTitle = 'settings.texts.title';
  static const String settingsTextsUnsaved = 'settings.texts.unsaved';
  static const String setupBranches = 'setup.branches';
  static const String setupBranchesHint = 'setup.branchesHint';
  static const String setupDone = 'setup.done';
  static const String setupMenu = 'setup.menu';
  static const String setupMenuHint = 'setup.menuHint';
  static const String setupPayments = 'setup.payments';
  static const String setupPaymentsHint = 'setup.paymentsHint';
  static const String setupPending = 'setup.pending';
  static const String setupProgress = 'setup.progress';
  static const String setupRegister = 'setup.register';
  static const String setupRegisterHint = 'setup.registerHint';
  static const String setupScope = 'setup.scope';
  static const String setupStaff = 'setup.staff';
  static const String setupStaffHint = 'setup.staffHint';
  static const String setupTables = 'setup.tables';
  static const String setupTablesHint = 'setup.tablesHint';
  static const String setupTitle = 'setup.title';
  static const String setupUnavailable = 'setup.unavailable';
  static const String sharedSchedulingActive = 'sharedScheduling.active';
  static const String sharedSchedulingAddAppointment = 'sharedScheduling.addAppointment';
  static const String sharedSchedulingAddCustomer = 'sharedScheduling.addCustomer';
  static const String sharedSchedulingAddResource = 'sharedScheduling.addResource';
  static const String sharedSchedulingAddWindow = 'sharedScheduling.addWindow';
  static const String sharedSchedulingAllResources = 'sharedScheduling.allResources';
  static const String sharedSchedulingApply = 'sharedScheduling.apply';
  static const String sharedSchedulingAppointmentsHint = 'sharedScheduling.appointmentsHint';
  static const String sharedSchedulingAvailability = 'sharedScheduling.availability';
  static const String sharedSchedulingBookingPermissions = 'sharedScheduling.bookingPermissions';
  static const String sharedSchedulingBranch = 'sharedScheduling.branch';
  static const String sharedSchedulingChangeStatus = 'sharedScheduling.changeStatus';
  static const String sharedSchedulingCheckWindows = 'sharedScheduling.checkWindows';
  static const String sharedSchedulingConfirmStatus = 'sharedScheduling.confirmStatus';
  static const String sharedSchedulingConsentLabel = 'sharedScheduling.consentLabel';
  static const String sharedSchedulingConsentUpdated = 'sharedScheduling.consentUpdated';
  static const String sharedSchedulingConsented = 'sharedScheduling.consented';
  static const String sharedSchedulingCurrentStatus = 'sharedScheduling.currentStatus';
  static const String sharedSchedulingCustomer = 'sharedScheduling.customer';
  static const String sharedSchedulingCustomerDetails = 'sharedScheduling.customerDetails';
  static const String sharedSchedulingCustomerSearchHint = 'sharedScheduling.customerSearchHint';
  static const String sharedSchedulingCustomersHint = 'sharedScheduling.customersHint';
  static const String sharedSchedulingDay = 'sharedScheduling.day';
  static const String sharedSchedulingDeactivateHint = 'sharedScheduling.deactivateHint';
  static const String sharedSchedulingDetails = 'sharedScheduling.details';
  static const String sharedSchedulingDeviceTimeWarning = 'sharedScheduling.deviceTimeWarning';
  static const String sharedSchedulingDuration = 'sharedScheduling.duration';
  static const String sharedSchedulingEdit = 'sharedScheduling.edit';
  static const String sharedSchedulingEditResource = 'sharedScheduling.editResource';
  static const String sharedSchedulingEndsAt = 'sharedScheduling.endsAt';
  static const String sharedSchedulingErrorsAmbiguousOrMissingLocalTime = 'sharedScheduling.errors.ambiguous_or_missing_local_time';
  static const String sharedSchedulingErrorsAppointmentNotBooked = 'sharedScheduling.errors.appointment_not_booked';
  static const String sharedSchedulingErrorsAppointmentNotStarted = 'sharedScheduling.errors.appointment_not_started';
  static const String sharedSchedulingErrorsAppointmentOverlap = 'sharedScheduling.errors.appointment_overlap';
  static const String sharedSchedulingErrorsAvailabilityHasAppointments = 'sharedScheduling.errors.availability_has_appointments';
  static const String sharedSchedulingErrorsCustomerPhoneTaken = 'sharedScheduling.errors.customer_phone_taken';
  static const String sharedSchedulingErrorsExportLimitExceeded = 'sharedScheduling.errors.export_limit_exceeded';
  static const String sharedSchedulingErrorsInvalidAppointmentTransition = 'sharedScheduling.errors.invalid_appointment_transition';
  static const String sharedSchedulingErrorsMembershipUnavailable = 'sharedScheduling.errors.membership_unavailable';
  static const String sharedSchedulingErrorsOutsideResourceAvailability = 'sharedScheduling.errors.outside_resource_availability';
  static const String sharedSchedulingErrorsResourceHasAppointments = 'sharedScheduling.errors.resource_has_appointments';
  static const String sharedSchedulingErrorsResourceInactive = 'sharedScheduling.errors.resource_inactive';
  static const String sharedSchedulingErrorsResourceNameTaken = 'sharedScheduling.errors.resource_name_taken';
  static const String sharedSchedulingErrorsStaleVersion = 'sharedScheduling.errors.stale_version';
  static const String sharedSchedulingErrorsTreatmentPackageUnavailable = 'sharedScheduling.errors.treatment_package_unavailable';
  static const String sharedSchedulingExport = 'sharedScheduling.export';
  static const String sharedSchedulingFirstPage = 'sharedScheduling.firstPage';
  static const String sharedSchedulingInactive = 'sharedScheduling.inactive';
  static const String sharedSchedulingInvalidRange = 'sharedScheduling.invalidRange';
  static const String sharedSchedulingKind = 'sharedScheduling.kind';
  static const String sharedSchedulingKindsChair = 'sharedScheduling.kinds.chair';
  static const String sharedSchedulingKindsEquipment = 'sharedScheduling.kinds.equipment';
  static const String sharedSchedulingKindsPerson = 'sharedScheduling.kinds.person';
  static const String sharedSchedulingKindsRoom = 'sharedScheduling.kinds.room';
  static const String sharedSchedulingLoading = 'sharedScheduling.loading';
  static const String sharedSchedulingMinutes = 'sharedScheduling.minutes';
  static const String sharedSchedulingMobileHint = 'sharedScheduling.mobileHint';
  static const String sharedSchedulingName = 'sharedScheduling.name';
  static const String sharedSchedulingNavAppointments = 'sharedScheduling.nav.appointments';
  static const String sharedSchedulingNavCustomers = 'sharedScheduling.nav.customers';
  static const String sharedSchedulingNavResources = 'sharedScheduling.nav.resources';
  static const String sharedSchedulingNewStatus = 'sharedScheduling.newStatus';
  static const String sharedSchedulingNextDay = 'sharedScheduling.nextDay';
  static const String sharedSchedulingNextPage = 'sharedScheduling.nextPage';
  static const String sharedSchedulingNoActiveResources = 'sharedScheduling.noActiveResources';
  static const String sharedSchedulingNoAppointments = 'sharedScheduling.noAppointments';
  static const String sharedSchedulingNoBranch = 'sharedScheduling.noBranch';
  static const String sharedSchedulingNoConsent = 'sharedScheduling.noConsent';
  static const String sharedSchedulingNoCustomers = 'sharedScheduling.noCustomers';
  static const String sharedSchedulingNoResources = 'sharedScheduling.noResources';
  static const String sharedSchedulingNoWindows = 'sharedScheduling.noWindows';
  static const String sharedSchedulingNotes = 'sharedScheduling.notes';
  static const String sharedSchedulingOffsetHint = 'sharedScheduling.offsetHint';
  static const String sharedSchedulingOnline = 'sharedScheduling.online';
  static const String sharedSchedulingPhone = 'sharedScheduling.phone';
  static const String sharedSchedulingPhoneHint = 'sharedScheduling.phoneHint';
  static const String sharedSchedulingPickDay = 'sharedScheduling.pickDay';
  static const String sharedSchedulingPreviousDay = 'sharedScheduling.previousDay';
  static const String sharedSchedulingRangeHint = 'sharedScheduling.rangeHint';
  static const String sharedSchedulingReadOnly = 'sharedScheduling.readOnly';
  static const String sharedSchedulingRefresh = 'sharedScheduling.refresh';
  static const String sharedSchedulingReloadDiscard = 'sharedScheduling.reloadDiscard';
  static const String sharedSchedulingRemoveWindow = 'sharedScheduling.removeWindow';
  static const String sharedSchedulingReschedule = 'sharedScheduling.reschedule';
  static const String sharedSchedulingResource = 'sharedScheduling.resource';
  static const String sharedSchedulingResourcesHint = 'sharedScheduling.resourcesHint';
  static const String sharedSchedulingSaved = 'sharedScheduling.saved';
  static const String sharedSchedulingSearch = 'sharedScheduling.search';
  static const String sharedSchedulingSearchCustomer = 'sharedScheduling.searchCustomer';
  static const String sharedSchedulingSelectCustomer = 'sharedScheduling.selectCustomer';
  static const String sharedSchedulingSelectResource = 'sharedScheduling.selectResource';
  static const String sharedSchedulingStartTime = 'sharedScheduling.startTime';
  static const String sharedSchedulingStartsAt = 'sharedScheduling.startsAt';
  static const String sharedSchedulingStatusHint = 'sharedScheduling.statusHint';
  static const String sharedSchedulingStatusesBooked = 'sharedScheduling.statuses.booked';
  static const String sharedSchedulingStatusesCancelled = 'sharedScheduling.statuses.cancelled';
  static const String sharedSchedulingStatusesCheckedIn = 'sharedScheduling.statuses.checked_in';
  static const String sharedSchedulingStatusesCompleted = 'sharedScheduling.statuses.completed';
  static const String sharedSchedulingStatusesNoShow = 'sharedScheduling.statuses.no_show';
  static const String sharedSchedulingTags = 'sharedScheduling.tags';
  static const String sharedSchedulingTagsHint = 'sharedScheduling.tagsHint';
  static const String sharedSchedulingTimezone = 'sharedScheduling.timezone';
  static const String sharedSchedulingToday = 'sharedScheduling.today';
  static const String sharedSchedulingUnknownCustomer = 'sharedScheduling.unknownCustomer';
  static const String sharedSchedulingUnknownOutcome = 'sharedScheduling.unknownOutcome';
  static const String sharedSchedulingUnknownResource = 'sharedScheduling.unknownResource';
  static const String sharedSchedulingVersion = 'sharedScheduling.version';
  static const String sharedSchedulingWindow = 'sharedScheduling.window';
  static const String sharedSchedulingWindowsHint = 'sharedScheduling.windowsHint';
  static const String shiftsBlindCountHint = 'shifts.blindCountHint';
  static const String shiftsClose = 'shifts.close';
  static const String shiftsClosed = 'shifts.closed';
  static const String shiftsCountedCash = 'shifts.countedCash';
  static const String shiftsDifference = 'shifts.difference';
  static const String shiftsExpectedCash = 'shifts.expectedCash';
  static const String shiftsOpen = 'shifts.open';
  static const String shiftsOpeningCash = 'shifts.openingCash';
  static const String shiftsSaveFailed = 'shifts.saveFailed';
  static const String shiftsPageBalanced = 'shiftsPage.balanced';
  static const String shiftsPageBlind = 'shiftsPage.blind';
  static const String shiftsPageColumnsBy = 'shiftsPage.columns.by';
  static const String shiftsPageColumnsClosed = 'shiftsPage.columns.closed';
  static const String shiftsPageColumnsCounted = 'shiftsPage.columns.counted';
  static const String shiftsPageColumnsDifference = 'shiftsPage.columns.difference';
  static const String shiftsPageColumnsExpected = 'shiftsPage.columns.expected';
  static const String shiftsPageColumnsOpened = 'shiftsPage.columns.opened';
  static const String shiftsPageColumnsOpening = 'shiftsPage.columns.opening';
  static const String shiftsPageColumnsReceipts = 'shiftsPage.columns.receipts';
  static const String shiftsPageEmpty = 'shiftsPage.empty';
  static const String shiftsPageFrom = 'shiftsPage.from';
  static const String shiftsPageHint = 'shiftsPage.hint';
  static const String shiftsPageInvalidRange = 'shiftsPage.invalidRange';
  static const String shiftsPageOpenNow = 'shiftsPage.openNow';
  static const String shiftsPageOver = 'shiftsPage.over';
  static const String shiftsPageShort = 'shiftsPage.short';
  static const String shiftsPageStatusClosed = 'shiftsPage.status.closed';
  static const String shiftsPageStatusOpen = 'shiftsPage.status.open';
  static const String shiftsPageTitle = 'shiftsPage.title';
  static const String shiftsPageTo = 'shiftsPage.to';
  static const String staffActionsDisable = 'staff.actions.disable';
  static const String staffActionsEdit = 'staff.actions.edit';
  static const String staffActionsEnable = 'staff.actions.enable';
  static const String staffActionsMore = 'staff.actions.more';
  static const String staffActionsResetPassword = 'staff.actions.resetPassword';
  static const String staffAdd = 'staff.add';
  static const String staffColumnsActions = 'staff.columns.actions';
  static const String staffColumnsBranches = 'staff.columns.branches';
  static const String staffColumnsMember = 'staff.columns.member';
  static const String staffColumnsRoles = 'staff.columns.roles';
  static const String staffColumnsStatus = 'staff.columns.status';
  static const String staffDescription = 'staff.description';
  static const String staffDisableConfirm = 'staff.disable.confirm';
  static const String staffDisableDescription = 'staff.disable.description';
  static const String staffDisableDone = 'staff.disable.done';
  static const String staffDisableTitle = 'staff.disable.title';
  static const String staffEmpty = 'staff.empty';
  static const String staffEnableConfirm = 'staff.enable.confirm';
  static const String staffEnableDescription = 'staff.enable.description';
  static const String staffEnableDone = 'staff.enable.done';
  static const String staffEnableTitle = 'staff.enable.title';
  static const String staffFilterActive = 'staff.filter.active';
  static const String staffFilterAll = 'staff.filter.all';
  static const String staffFilterDisabled = 'staff.filter.disabled';
  static const String staffFilterLabel = 'staff.filter.label';
  static const String staffFormAccount = 'staff.form.account';
  static const String staffFormAllBranches = 'staff.form.allBranches';
  static const String staffFormAllBranchesHint = 'staff.form.allBranchesHint';
  static const String staffFormBranches = 'staff.form.branches';
  static const String staffFormBranchesRequired = 'staff.form.branchesRequired';
  static const String staffFormCopied = 'staff.form.copied';
  static const String staffFormCopy = 'staff.form.copy';
  static const String staffFormCreate = 'staff.form.create';
  static const String staffFormCreateTitle = 'staff.form.createTitle';
  static const String staffFormCreated = 'staff.form.created';
  static const String staffFormDisplayName = 'staff.form.displayName';
  static const String staffFormDisplayNameHint = 'staff.form.displayNameHint';
  static const String staffFormDisplayNameRequired = 'staff.form.displayNameRequired';
  static const String staffFormEditTitle = 'staff.form.editTitle';
  static const String staffFormGenerate = 'staff.form.generate';
  static const String staffFormPassword = 'staff.form.password';
  static const String staffFormPasswordHint = 'staff.form.passwordHint';
  static const String staffFormPasswordTooShort = 'staff.form.passwordTooShort';
  static const String staffFormRoleLocked = 'staff.form.roleLocked';
  static const String staffFormRoles = 'staff.form.roles';
  static const String staffFormRolesHint = 'staff.form.rolesHint';
  static const String staffFormRolesRequired = 'staff.form.rolesRequired';
  static const String staffFormSave = 'staff.form.save';
  static const String staffFormSensitiveRole = 'staff.form.sensitiveRole';
  static const String staffFormSomeBranches = 'staff.form.someBranches';
  static const String staffFormUpdated = 'staff.form.updated';
  static const String staffFormUsername = 'staff.form.username';
  static const String staffFormUsernameHint = 'staff.form.usernameHint';
  static const String staffFormUsernameInvalid = 'staff.form.usernameInvalid';
  static const String staffLockedSelf = 'staff.locked.self';
  static const String staffLockedSelfShort = 'staff.locked.selfShort';
  static const String staffLockedStronger = 'staff.locked.stronger';
  static const String staffLockedStrongerShort = 'staff.locked.strongerShort';
  static const String staffResetConfirm = 'staff.reset.confirm';
  static const String staffResetDescription = 'staff.reset.description';
  static const String staffResetDone = 'staff.reset.done';
  static const String staffResetPassword = 'staff.reset.password';
  static const String staffResetTitle = 'staff.reset.title';
  static const String staffSearchPlaceholder = 'staff.searchPlaceholder';
  static const String staffStatusActive = 'staff.status.active';
  static const String staffStatusDisabled = 'staff.status.disabled';
  static const String staffTitle = 'staff.title';
  static const String staffTotal = 'staff.total';
  static const String staffUnknownBranch = 'staff.unknownBranch';
  static const String staffYou = 'staff.you';
  static const String tableScanAction = 'tableScan.action';
  static const String tableScanCamera = 'tableScan.camera';
  static const String tableScanCameraFailed = 'tableScan.cameraFailed';
  static const String tableScanConfirmHint = 'tableScan.confirmHint';
  static const String tableScanConfirmTitle = 'tableScan.confirmTitle';
  static const String tableScanFailed = 'tableScan.failed';
  static const String tableScanInvalid = 'tableScan.invalid';
  static const String tableScanLookup = 'tableScan.lookup';
  static const String tableScanNotFound = 'tableScan.notFound';
  static const String tableScanOpen = 'tableScan.open';
  static const String tableScanPasteHint = 'tableScan.pasteHint';
  static const String tableScanPrivacy = 'tableScan.privacy';
  static const String tablesAllAreas = 'tables.allAreas';
  static const String tablesEmpty = 'tables.empty';
  static const String tablesMerge = 'tables.merge';
  static const String tablesOpen = 'tables.open';
  static const String tablesSeatsOne = 'tables.seats.one';
  static const String tablesSeatsOther = 'tables.seats.other';
  static const String tablesStatusAvailable = 'tables.status.available';
  static const String tablesStatusAwaitingPayment = 'tables.status.awaiting_payment';
  static const String tablesStatusOccupied = 'tables.status.occupied';
  static const String tablesStatusReserved = 'tables.status.reserved';
  static const String tablesTransfer = 'tables.transfer';
  static const String termsAppointment = 'terms.appointment';
  static const String termsAppointments = 'terms.appointments';
  static const String termsClient = 'terms.client';
  static const String termsClients = 'terms.clients';
  static const String termsProject = 'terms.project';
  static const String termsResource = 'terms.resource';
  static const String termsResources = 'terms.resources';
  static const String termsSite = 'terms.site';
  static const String termsStaff = 'terms.staff';
  static const String treatmentPackagesAppointmentId = 'treatmentPackages.appointmentId';
  static const String treatmentPackagesCustomerPermission = 'treatmentPackages.customerPermission';
  static const String treatmentPackagesEmpty = 'treatmentPackages.empty';
  static const String treatmentPackagesExpiresOn = 'treatmentPackages.expiresOn';
  static const String treatmentPackagesHint = 'treatmentPackages.hint';
  static const String treatmentPackagesInvalid = 'treatmentPackages.invalid';
  static const String treatmentPackagesName = 'treatmentPackages.name';
  static const String treatmentPackagesNav = 'treatmentPackages.nav';
  static const String treatmentPackagesNoPackage = 'treatmentPackages.noPackage';
  static const String treatmentPackagesPackages = 'treatmentPackages.packages';
  static const String treatmentPackagesPrice = 'treatmentPackages.price';
  static const String treatmentPackagesRefundConfirm = 'treatmentPackages.refundConfirm';
  static const String treatmentPackagesRefundHint = 'treatmentPackages.refundHint';
  static const String treatmentPackagesRefundReason = 'treatmentPackages.refundReason';
  static const String treatmentPackagesRefundSaved = 'treatmentPackages.refundSaved';
  static const String treatmentPackagesRefunds = 'treatmentPackages.refunds';
  static const String treatmentPackagesRequestRefund = 'treatmentPackages.requestRefund';
  static const String treatmentPackagesSaved = 'treatmentPackages.saved';
  static const String treatmentPackagesSearchCustomer = 'treatmentPackages.searchCustomer';
  static const String treatmentPackagesSelectPackage = 'treatmentPackages.selectPackage';
  static const String treatmentPackagesSell = 'treatmentPackages.sell';
  static const String treatmentPackagesSessions = 'treatmentPackages.sessions';
  static const String treatmentPackagesStatusActive = 'treatmentPackages.status.active';
  static const String treatmentPackagesStatusExhausted = 'treatmentPackages.status.exhausted';
  static const String treatmentPackagesStatusExpired = 'treatmentPackages.status.expired';
  static const String treatmentPackagesTitle = 'treatmentPackages.title';
  static const String treatmentPackagesUnknown = 'treatmentPackages.unknown';
  static const String vietqrAccountName = 'vietqr.accountName';
  static const String vietqrAccountNumber = 'vietqr.accountNumber';
  static const String vietqrAction = 'vietqr.action';
  static const String vietqrApprovalApprove = 'vietqr.approval.approve';
  static const String vietqrApprovalApproved = 'vietqr.approval.approved';
  static const String vietqrApprovalCheck = 'vietqr.approval.check';
  static const String vietqrApprovalDisableTitle = 'vietqr.approval.disableTitle';
  static const String vietqrApprovalDisabled = 'vietqr.approval.disabled';
  static const String vietqrApprovalEmpty = 'vietqr.approval.empty';
  static const String vietqrApprovalIntro = 'vietqr.approval.intro';
  static const String vietqrApprovalPassword = 'vietqr.approval.password';
  static const String vietqrApprovalTitle = 'vietqr.approval.title';
  static const String vietqrBank = 'vietqr.bank';
  static const String vietqrChanged = 'vietqr.changed';
  static const String vietqrClosed = 'vietqr.closed';
  static const String vietqrContent = 'vietqr.content';
  static const String vietqrCopied = 'vietqr.copied';
  static const String vietqrCopy = 'vietqr.copy';
  static const String vietqrExpired = 'vietqr.expired';
  static const String vietqrExpiresIn = 'vietqr.expiresIn';
  static const String vietqrFailed = 'vietqr.failed';
  static const String vietqrHint = 'vietqr.hint';
  static const String vietqrLateNote = 'vietqr.lateNote';
  static const String vietqrNoAccount = 'vietqr.noAccount';
  static const String vietqrOffline = 'vietqr.offline';
  static const String vietqrPaid = 'vietqr.paid';
  static const String vietqrPickRound = 'vietqr.pickRound';
  static const String vietqrQrLabel = 'vietqr.qrLabel';
  static const String vietqrRenew = 'vietqr.renew';
  static const String vietqrRoundDue = 'vietqr.roundDue';
  static const String vietqrTitle = 'vietqr.title';
  static const String vietqrWaiting = 'vietqr.waiting';
  static const String webPosFreeClose = 'webPos.freeClose';
  static const String webPosHint = 'webPos.hint';
  static const String webPosKitchenHint = 'webPos.kitchenHint';
  static const String webPosKitchenTitle = 'webPos.kitchenTitle';
  static const String webPosNeedsNetwork = 'webPos.needsNetwork';
  static const String webPosNewTakeaway = 'webPos.newTakeaway';
  static const String webPosNoBranch = 'webPos.noBranch';
  static const String webPosNoShift = 'webPos.noShift';
  static const String webPosPickTable = 'webPos.pickTable';
  static const String webPosPrintBill = 'webPos.printBill';
  static const String webPosPrintKitchen = 'webPos.printKitchen';
  static const String webPosPrintKitchenAfterSend = 'webPos.printKitchenAfterSend';
  static const String webPosPrintReceipt = 'webPos.printReceipt';
  static const String webPosQrConfirmed = 'webPos.qrConfirmed';
  static const String webPosQrNew = 'webPos.qrNew';
  static const String webPosQueueFull = 'webPos.queueFull';
  static const String webPosQueued = 'webPos.queued';
  static const String webPosQueuedOrder = 'webPos.queuedOrder';
  static const String webPosRefresh = 'webPos.refresh';
  static const String webPosShiftClosed = 'webPos.shiftClosed';
  static const String webPosShiftOpenSince = 'webPos.shiftOpenSince';
  static const String webPosShiftPending = 'webPos.shiftPending';
  static const String webPosStaleData = 'webPos.staleData';
  static const String webPosSyncAttempts = 'webPos.sync.attempts';
  static const String webPosSyncDiscard = 'webPos.sync.discard';
  static const String webPosSyncEmpty = 'webPos.sync.empty';
  static const String webPosSyncFailed = 'webPos.sync.failed';
  static const String webPosSyncHint = 'webPos.sync.hint';
  static const String webPosSyncKindKitchenUpdate = 'webPos.sync.kind.kitchen_update';
  static const String webPosSyncKindOrderCreate = 'webPos.sync.kind.order_create';
  static const String webPosSyncKindShiftClose = 'webPos.sync.kind.shift_close';
  static const String webPosSyncKindShiftOpen = 'webPos.sync.kind.shift_open';
  static const String webPosSyncKindVoucherCreate = 'webPos.sync.kind.voucher_create';
  static const String webPosSyncOffline = 'webPos.sync.offline';
  static const String webPosSyncOnline = 'webPos.sync.online';
  static const String webPosSyncPending = 'webPos.sync.pending';
  static const String webPosSyncRefused = 'webPos.sync.refused';
  static const String webPosSyncSendNow = 'webPos.sync.sendNow';
  static const String webPosSyncSyncing = 'webPos.sync.syncing';
  static const String webPosSyncTitle = 'webPos.sync.title';
  static const String webPosTabBill = 'webPos.tabBill';
  static const String webPosTabOrder = 'webPos.tabOrder';
  static const String webPosTakeawayList = 'webPos.takeawayList';
  static const String webPosTakeawayPayHint = 'webPos.takeawayPayHint';
  static const String webPosTitle = 'webPos.title';
  static const String webPosVoucher = 'webPos.voucher';
  static const String webPosVoucherAmount = 'webPos.voucherAmount';
  static const String webPosVoucherCategory = 'webPos.voucherCategory';
  static const String webPosVoucherIn = 'webPos.voucherIn';
  static const String webPosVoucherNeedsShift = 'webPos.voucherNeedsShift';
  static const String webPosVoucherOut = 'webPos.voucherOut';
  static const String webPosVoucherReason = 'webPos.voucherReason';
  static const String webPosVoucherSent = 'webPos.voucherSent';
}
