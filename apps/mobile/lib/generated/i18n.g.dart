// GENERATED CODE - DO NOT MODIFY BY HAND.
// Source: packages/i18n/src/locales/*/*.json
// Regenerate with `pnpm codegen` (CI runs `pnpm codegen:check`).
// coverage:ignore-file
// ignore_for_file: type=lint

/// Supported locales; Vietnamese is the default and the source of truth.
const List<String> kSupportedLocales = ['vi', 'en'];
const String kDefaultLocale = 'vi';

/// Keys tenants may not override (sign-in, errors, payments: anti-phishing).
const List<String> kLockedKeyPrefixes = ['auth.', 'errors.', 'payments.'];
const int kMaxOverrideLength = 200;

/// Keys shown to customers on the QR pages; they may not carry payment details.
const List<String> kGuestTextPrefixes = ['qr.', 'common.'];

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
    'auth.stepUp.description': 'Thao tác này cấp quyền nhạy cảm hoặc thay đổi tài khoản của người khác. Nhập mật khẩu của bạn để tiếp tục — trong 5 phút tới bạn không cần nhập lại.',
    'auth.stepUp.password': 'Mật khẩu của bạn',
    'auth.stepUp.title': 'Xác nhận mật khẩu của bạn',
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
    'dashboard.customizeTexts': 'Tuỳ chỉnh văn bản',
    'dashboard.featuresCard': 'Tính năng đang dùng',
    'dashboard.greeting': 'Xin chào, {name}',
    'dashboard.kpi.avgTicket': 'Giá trị TB/đơn',
    'dashboard.kpi.openTables': 'Bàn đang phục vụ',
    'dashboard.kpi.orders': 'Số đơn',
    'dashboard.kpi.revenue': 'Doanh thu',
    'dashboard.manageFeatures': 'Quản lý tính năng',
    'dashboard.quickActions': 'Thao tác nhanh',
    'dashboard.sampleData': 'Dữ liệu mẫu — kết nối module Báo cáo để xem số liệu thực.',
    'dashboard.title': 'Tổng quan',
    'dashboard.today': 'Hôm nay',
    'deviceSettings.about': 'Thông tin ứng dụng',
    'deviceSettings.appearance': 'Giao diện',
    'deviceSettings.language': 'Ngôn ngữ',
    'deviceSettings.title': 'Cài đặt thiết bị',
    'deviceSettings.version': 'Phiên bản {version}',
    'errors.branch_forbidden': 'Bạn không có quyền với chi nhánh này.',
    'errors.conflict': 'Dữ liệu vừa được người khác thay đổi. Tải lại và thử lại.',
    'errors.forbidden': 'Bạn không có quyền thực hiện thao tác này.',
    'errors.idempotency_conflict': 'Yêu cầu này đã được xử lý.',
    'errors.internal_error': 'Hệ thống gặp sự cố. Vui lòng thử lại.',
    'errors.invalid_credentials': 'Mã cửa hàng, tên đăng nhập hoặc mật khẩu không đúng.',
    'errors.last_owner': 'Quán phải luôn còn ít nhất một chủ quán đang hoạt động.',
    'errors.module_cannot_disable': 'Tính năng này luôn bật.',
    'errors.module_disabled': 'Tính năng này đang tắt.',
    'errors.module_has_dependents': 'Có tính năng khác đang phụ thuộc vào tính năng này.',
    'errors.module_missing_dependencies': 'Hãy bật các tính năng bắt buộc trước.',
    'errors.not_found': 'Không tìm thấy dữ liệu.',
    'errors.payload_too_large': 'Dữ liệu gửi lên quá lớn.',
    'errors.plan_upgrade_required': 'Nâng cấp gói dịch vụ để dùng tính năng này.',
    'errors.rate_limited': 'Thao tác quá nhanh. Vui lòng thử lại sau.',
    'errors.reauth_required': 'Vui lòng nhập đúng mật khẩu của bạn để xác nhận thao tác quan trọng này.',
    'errors.role_holders_out_of_reach': 'Vai trò này đang được gán cho người ngoài phạm vi quản lý của bạn (chi nhánh khác hoặc nhiều quyền hơn).',
    'errors.role_in_use': 'Vai trò đang được gán cho nhân viên, hãy gỡ trước khi xoá.',
    'errors.role_name_taken': 'Đã có vai trò cùng tên, hãy đặt tên khác để tránh nhầm lẫn.',
    'errors.role_not_assignable': 'Vai trò này có quyền vượt quá quyền của bạn.',
    'errors.role_read_only': 'Vai trò mẫu của hệ thống không sửa được — hãy sao chép để tuỳ chỉnh.',
    'errors.stale_version': 'Đơn hàng đã thay đổi. Vui lòng kiểm tra lại.',
    'errors.text_invalid': 'Văn bản không hợp lệ: giữ nguyên biến và không dùng các ký tự đặc biệt như ngoặc nhọn.',
    'errors.text_key_locked': 'Văn bản này đã bị khoá để đảm bảo an toàn.',
    'errors.text_key_unknown': 'Khoá văn bản không tồn tại.',
    'errors.text_payment_details': 'Trang của khách không được chứa số tài khoản, số điện thoại hay hướng dẫn chuyển khoản.',
    'errors.token_expired': 'Phiên đăng nhập đã hết hạn.',
    'errors.token_revoked': 'Bạn đã bị đăng xuất khỏi thiết bị này.',
    'errors.unauthenticated': 'Vui lòng đăng nhập.',
    'errors.username_taken': 'Tên đăng nhập này đã có người dùng.',
    'errors.validation_failed': 'Một số trường chưa hợp lệ.',
    'kitchen.empty': 'Chưa có phiếu nào.',
    'kitchen.markReady': 'Báo xong',
    'kitchen.markServed': 'Đã ra món',
    'kitchen.start': 'Bắt đầu làm',
    'kitchen.status.pending': 'Chờ làm',
    'kitchen.status.preparing': 'Đang làm',
    'kitchen.status.ready': 'Đã xong',
    'kitchen.status.served': 'Đã ra món',
    'kitchen.status.voided': 'Đã huỷ',
    'kitchen.ticketAge': '{minutes} phút trước',
    'modules.core.description': 'Nhân viên, chi nhánh, thiết bị và cài đặt chung',
    'modules.core.name': 'Nền tảng',
    'modules.einvoice.description': 'Xuất hoá đơn qua Viettel, VNPT, MISA…',
    'modules.einvoice.name': 'Hoá đơn điện tử',
    'modules.inventory.description': 'Sổ kho, tự trừ nguyên liệu theo công thức món',
    'modules.inventory.name': 'Kho & định lượng',
    'modules.kitchen.description': 'Phiếu bếp/bar và trạng thái chế biến theo thời gian thực',
    'modules.kitchen.name': 'Màn hình bếp',
    'modules.menu.description': 'Món, danh mục, tuỳ chọn (size, topping) và giá bán',
    'modules.menu.name': 'Thực đơn',
    'modules.orders.description': 'Gọi món, ghi chú, tách và gộp hoá đơn',
    'modules.orders.name': 'Bán hàng',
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
    'modules.page.rename': 'Đổi tên hiển thị',
    'modules.page.renameHint': 'Tên mới hiển thị trên menu của mọi thiết bị. Để trống để dùng tên mặc định.',
    'modules.page.requiresPlan': 'Cần gói {plan}',
    'modules.page.summary': 'Đang bật {enabled}/{total} tính năng',
    'modules.page.title': 'Tính năng',
    'modules.page.usedBy': 'Đang được dùng bởi: {modules}',
    'modules.payments.description': 'Tiền mặt và thanh toán nhiều hình thức',
    'modules.payments.name': 'Thanh toán',
    'modules.plans.core': 'Cơ bản',
    'modules.plans.pro': 'Chuyên nghiệp',
    'modules.plans.standard': 'Tiêu chuẩn',
    'modules.printing.description': 'In phiếu bếp và hoá đơn qua máy in LAN',
    'modules.printing.name': 'In ấn',
    'modules.qr_ordering.description': 'Khách tự gọi món bằng điện thoại, nhân viên xác nhận',
    'modules.qr_ordering.name': 'Gọi món QR tại bàn',
    'modules.reports.description': 'Doanh thu, món bán chạy, phương thức thanh toán',
    'modules.reports.name': 'Báo cáo',
    'modules.shifts.description': 'Mở/đóng ca, kiểm két, phiếu thu chi',
    'modules.shifts.name': 'Ca & thu chi',
    'modules.tables.description': 'Khu vực, sơ đồ bàn, chuyển và gộp bàn',
    'modules.tables.name': 'Sơ đồ bàn',
    'modules.vietqr.description': 'QR động đúng số tiền, tự xác nhận khi khách chuyển khoản',
    'modules.vietqr.name': 'Thanh toán VietQR',
    'nav.audit': 'Nhật ký hoạt động',
    'nav.bankAccounts': 'Tài khoản nhận tiền',
    'nav.branches': 'Chi nhánh',
    'nav.dashboard': 'Tổng quan',
    'nav.deviceSettings': 'Cài đặt',
    'nav.einvoices': 'Hoá đơn điện tử',
    'nav.inventory': 'Kho',
    'nav.kitchen': 'Bếp & Bar',
    'nav.menu': 'Thực đơn',
    'nav.modules': 'Tính năng',
    'nav.orders': 'Đơn hàng',
    'nav.printers': 'Máy in',
    'nav.qrOrdering': 'Gọi món QR',
    'nav.qrRequests': 'Yêu cầu từ QR',
    'nav.reports': 'Báo cáo',
    'nav.roles': 'Vai trò & quyền',
    'nav.sections.management': 'Quản lý',
    'nav.sections.settings': 'Thiết lập',
    'nav.shift': 'Ca của tôi',
    'nav.shifts': 'Ca làm việc',
    'nav.staff': 'Nhân viên',
    'nav.tables': 'Sơ đồ bàn',
    'nav.texts': 'Tuỳ chỉnh văn bản',
    'orders.addNote': 'Thêm ghi chú',
    'orders.discount': 'Giảm giá',
    'orders.empty': 'Chưa có món nào. Chọn món từ thực đơn.',
    'orders.items': 'Món',
    'orders.newOrder': 'Tạo đơn',
    'orders.requiresApproval': 'Cần quản lý duyệt',
    'orders.sendToKitchen': 'Gửi bếp',
    'orders.status.awaiting_payment': 'Chờ thanh toán',
    'orders.status.cancelled': 'Đã huỷ',
    'orders.status.open': 'Đang mở',
    'orders.status.paid': 'Đã thanh toán',
    'orders.status.pending_confirmation': 'Chờ xác nhận',
    'orders.subtotal': 'Tạm tính',
    'orders.takeaway': 'Mang về',
    'orders.total': 'Tổng tiền',
    'orders.voidItem': 'Huỷ món',
    'orders.voidReason': 'Lý do huỷ',
    'payments.method.bank_transfer': 'Chuyển khoản',
    'payments.method.card': 'Thẻ',
    'payments.method.cash': 'Tiền mặt',
    'payments.method.other': 'Khác',
    'payments.vietqr.doNotEdit': 'Không sửa nội dung chuyển khoản để hệ thống tự xác nhận.',
    'payments.vietqr.expiresIn': 'Mã hết hạn sau {minutes} phút',
    'payments.vietqr.review': 'Giao dịch cần kiểm tra thủ công',
    'payments.vietqr.scanToPay': 'Quét mã để thanh toán {amount}',
    'payments.vietqr.success': 'Đã nhận tiền',
    'payments.vietqr.waiting': 'Đang chờ ngân hàng xác nhận…',
    'permissions.audit.view': 'Xem nhật ký hoạt động',
    'permissions.branch.manage': 'Quản lý chi nhánh',
    'permissions.cash_voucher.approve': 'Duyệt phiếu thu/chi',
    'permissions.cash_voucher.create': 'Lập phiếu thu/chi',
    'permissions.dashboard.view': 'Xem tổng quan',
    'permissions.device.manage': 'Quản lý thiết bị',
    'permissions.einvoice.configure': 'Cấu hình hoá đơn điện tử',
    'permissions.einvoice.issue': 'Xuất hoá đơn điện tử',
    'permissions.inventory.adjust': 'Điều chỉnh tồn kho',
    'permissions.inventory.manage': 'Quản lý kho',
    'permissions.inventory.view': 'Xem kho',
    'permissions.kitchen.update_status': 'Cập nhật trạng thái món',
    'permissions.kitchen.view': 'Xem màn hình bếp',
    'permissions.menu.manage': 'Quản lý thực đơn',
    'permissions.menu.toggle_availability': 'Báo hết/còn món',
    'permissions.menu.view': 'Xem thực đơn',
    'permissions.module.configure': 'Bật/tắt tính năng',
    'permissions.order.create': 'Tạo đơn',
    'permissions.order.discount': 'Giảm giá',
    'permissions.order.split_merge': 'Tách/gộp hoá đơn',
    'permissions.order.update': 'Sửa đơn',
    'permissions.order.view': 'Xem đơn hàng',
    'permissions.order.void_item': 'Huỷ món đã gửi bếp',
    'permissions.payment.collect': 'Thu tiền',
    'permissions.payment.confirm_manual_transfer': 'Xác nhận chuyển khoản thủ công',
    'permissions.payment.refund': 'Hoàn tiền',
    'permissions.payout_account.manage': 'Quản lý tài khoản nhận tiền',
    'permissions.printer.manage': 'Quản lý máy in',
    'permissions.qr_ordering.confirm': 'Xác nhận đơn QR',
    'permissions.qr_ordering.manage': 'Quản lý gọi món QR',
    'permissions.report.export': 'Xuất báo cáo',
    'permissions.report.view': 'Xem báo cáo',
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
    'pos.chooseSurface': 'Thiết bị này dùng để làm gì?',
    'pos.chooseSurfaceHint': 'Có thể đổi lại bất cứ lúc nào trong Cài đặt thiết bị.',
    'pos.noAccess': 'Tài khoản của bạn chưa được cấp quyền cho chế độ này.',
    'pos.offlineBanner': 'Mất mạng — đơn được lưu tạm trên máy và sẽ tự đồng bộ',
    'pos.printHubActive': 'Trạm in đang hoạt động',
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
    'printing.add': 'Thêm máy in',
    'printing.invalidIp': 'Chỉ cho phép máy in trong mạng nội bộ (VD: 192.168.1.200).',
    'printing.invalidPort': 'Chỉ cho phép cổng máy in 9100.',
    'printing.ipAddress': 'Địa chỉ IP',
    'printing.port': 'Cổng',
    'printing.reprintMark': 'IN LẠI #{count}',
    'printing.station.bar': 'Quầy bar',
    'printing.station.cashier': 'Thu ngân',
    'printing.station.kitchen': 'Bếp',
    'printing.testPrint': 'In thử',
    'printing.testSent': 'Đã gửi phiếu in thử',
    'printing.title': 'Máy in',
    'printing.unreachable': 'Không kết nối được máy in. Kiểm tra địa chỉ IP và nguồn máy in.',
    'qr.add': 'Thêm',
    'qr.busy': 'Đang có nhiều lượt truy cập. Vui lòng thử lại sau ít phút.',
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
    'qr.failure.soldOut': 'Một số món vừa hết và đã được bỏ khỏi danh sách.',
    'qr.failure.tableNotOpen': 'Bàn chưa được mở. Vui lòng gọi nhân viên để bắt đầu gọi món.',
    'qr.failure.tooMany': 'Bạn đang có nhiều đơn chờ xác nhận. Vui lòng đợi nhân viên trong giây lát.',
    'qr.failure.tooManyItems': 'Mỗi lần gọi tối đa {count} món.',
    'qr.increase': 'Tăng số lượng',
    'qr.invalidLink.description': 'Vui lòng nhờ nhân viên hỗ trợ hoặc quét lại mã trên bàn.',
    'qr.invalidLink.title': 'Mã QR không hợp lệ',
    'qr.landing.description': 'Quét mã QR trên bàn để xem thực đơn và gọi món.',
    'qr.landing.title': 'Gọi món bằng mã QR',
    'qr.menu': 'Thực đơn',
    'qr.noteLabel': 'Ghi chú cho {name}',
    'qr.priceNote': 'Giá cuối cùng do quán xác nhận khi nhận đơn.',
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
    'shifts.blindCountHint': 'Đếm tiền trong két trước — hệ thống chỉ hiện số dự kiến sau khi bạn nhập.',
    'shifts.close': 'Đóng ca',
    'shifts.countedCash': 'Tiền đếm thực tế',
    'shifts.difference': 'Chênh lệch',
    'shifts.expectedCash': 'Tiền theo hệ thống',
    'shifts.open': 'Mở ca',
    'shifts.openingCash': 'Tiền đầu ca',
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
    'auth.stepUp.description': 'This grants sensitive permissions or changes someone else’s account. Enter your password to continue — you will not be asked again for 5 minutes.',
    'auth.stepUp.password': 'Your password',
    'auth.stepUp.title': 'Confirm your password',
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
    'dashboard.customizeTexts': 'Customise texts',
    'dashboard.featuresCard': 'Features in use',
    'dashboard.greeting': 'Hello, {name}',
    'dashboard.kpi.avgTicket': 'Average ticket',
    'dashboard.kpi.openTables': 'Tables in service',
    'dashboard.kpi.orders': 'Orders',
    'dashboard.kpi.revenue': 'Revenue',
    'dashboard.manageFeatures': 'Manage features',
    'dashboard.quickActions': 'Quick actions',
    'dashboard.sampleData': 'Sample data — connect the Reports module to see live numbers.',
    'dashboard.title': 'Dashboard',
    'dashboard.today': 'Today',
    'deviceSettings.about': 'About',
    'deviceSettings.appearance': 'Appearance',
    'deviceSettings.language': 'Language',
    'deviceSettings.title': 'Device settings',
    'deviceSettings.version': 'Version {version}',
    'errors.branch_forbidden': 'You don\'t have access to this branch.',
    'errors.conflict': 'Someone else just changed this. Reload and try again.',
    'errors.forbidden': 'You don\'t have permission to do this.',
    'errors.idempotency_conflict': 'This request was already processed.',
    'errors.internal_error': 'Something went wrong on our side. Please try again.',
    'errors.invalid_credentials': 'Store code, username or password is incorrect.',
    'errors.last_owner': 'The business must always keep at least one active owner.',
    'errors.module_cannot_disable': 'This feature is always on.',
    'errors.module_disabled': 'This feature is turned off.',
    'errors.module_has_dependents': 'Other features depend on this one.',
    'errors.module_missing_dependencies': 'Turn on the required features first.',
    'errors.not_found': 'Not found.',
    'errors.payload_too_large': 'The request is too large.',
    'errors.plan_upgrade_required': 'Upgrade your plan to use this feature.',
    'errors.rate_limited': 'Too many requests. Please slow down.',
    'errors.reauth_required': 'Enter your password correctly to confirm this sensitive action.',
    'errors.role_holders_out_of_reach': 'This role is held by people outside your authority (other branches or more rights).',
    'errors.role_in_use': 'This role is assigned to staff; unassign it before deleting.',
    'errors.role_name_taken': 'A role with this name already exists — choose another to avoid confusion.',
    'errors.role_not_assignable': 'This role has permissions beyond your own.',
    'errors.role_read_only': 'System roles are read-only — duplicate one to customise it.',
    'errors.stale_version': 'The order has changed. Please review it again.',
    'errors.text_invalid': 'Invalid text: keep the placeholders and avoid special characters such as angle or curly brackets.',
    'errors.text_key_locked': 'This text is locked for safety.',
    'errors.text_key_unknown': 'Unknown text key.',
    'errors.text_payment_details': 'Guest pages can\'t show account or phone numbers, or payment instructions.',
    'errors.token_expired': 'Your session has expired.',
    'errors.token_revoked': 'You were signed out of this device.',
    'errors.unauthenticated': 'Please sign in.',
    'errors.username_taken': 'This username is already in use.',
    'errors.validation_failed': 'Some fields are invalid.',
    'kitchen.empty': 'No tickets yet.',
    'kitchen.markReady': 'Mark ready',
    'kitchen.markServed': 'Served',
    'kitchen.start': 'Start',
    'kitchen.status.pending': 'Waiting',
    'kitchen.status.preparing': 'Preparing',
    'kitchen.status.ready': 'Ready',
    'kitchen.status.served': 'Served',
    'kitchen.status.voided': 'Voided',
    'kitchen.ticketAge': '{minutes} min ago',
    'modules.core.description': 'Staff, branches, devices and general settings',
    'modules.core.name': 'Core',
    'modules.einvoice.description': 'Issue invoices via Viettel, VNPT, MISA…',
    'modules.einvoice.name': 'E-invoices',
    'modules.inventory.description': 'Stock ledger with automatic recipe deduction',
    'modules.inventory.name': 'Inventory & recipes',
    'modules.kitchen.description': 'Kitchen/bar tickets and live preparation status',
    'modules.kitchen.name': 'Kitchen display',
    'modules.menu.description': 'Products, categories, options (size, toppings) and prices',
    'modules.menu.name': 'Menu',
    'modules.orders.description': 'Take orders, add notes, split and merge bills',
    'modules.orders.name': 'Ordering',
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
    'modules.page.rename': 'Rename',
    'modules.page.renameHint': 'The new name is shown in menus on every device. Leave empty to use the default.',
    'modules.page.requiresPlan': 'Requires the {plan} plan',
    'modules.page.summary': '{enabled} of {total} features on',
    'modules.page.title': 'Features',
    'modules.page.usedBy': 'Used by: {modules}',
    'modules.payments.description': 'Cash and split payments',
    'modules.payments.name': 'Payments',
    'modules.plans.core': 'Basic',
    'modules.plans.pro': 'Pro',
    'modules.plans.standard': 'Standard',
    'modules.printing.description': 'Kitchen tickets and receipts on LAN printers',
    'modules.printing.name': 'Printing',
    'modules.qr_ordering.description': 'Guests order from their phone, staff confirm',
    'modules.qr_ordering.name': 'QR table ordering',
    'modules.reports.description': 'Revenue, best sellers, payment methods',
    'modules.reports.name': 'Reports',
    'modules.shifts.description': 'Open/close shifts, cash count, cash vouchers',
    'modules.shifts.name': 'Shifts & cash',
    'modules.tables.description': 'Areas, table map, transfer and merge tables',
    'modules.tables.name': 'Tables',
    'modules.vietqr.description': 'Dynamic QR with the exact amount, auto-confirmed on transfer',
    'modules.vietqr.name': 'VietQR payments',
    'nav.audit': 'Activity log',
    'nav.bankAccounts': 'Payout accounts',
    'nav.branches': 'Branches',
    'nav.dashboard': 'Dashboard',
    'nav.deviceSettings': 'Settings',
    'nav.einvoices': 'E-invoices',
    'nav.inventory': 'Inventory',
    'nav.kitchen': 'Kitchen & bar',
    'nav.menu': 'Menu',
    'nav.modules': 'Features',
    'nav.orders': 'Orders',
    'nav.printers': 'Printers',
    'nav.qrOrdering': 'QR ordering',
    'nav.qrRequests': 'QR requests',
    'nav.reports': 'Reports',
    'nav.roles': 'Roles & permissions',
    'nav.sections.management': 'Management',
    'nav.sections.settings': 'Setup',
    'nav.shift': 'My shift',
    'nav.shifts': 'Shifts',
    'nav.staff': 'Staff',
    'nav.tables': 'Tables',
    'nav.texts': 'Custom texts',
    'orders.addNote': 'Add note',
    'orders.discount': 'Discount',
    'orders.empty': 'No items yet. Pick something from the menu.',
    'orders.items': 'Items',
    'orders.newOrder': 'New order',
    'orders.requiresApproval': 'Requires manager approval',
    'orders.sendToKitchen': 'Send to kitchen',
    'orders.status.awaiting_payment': 'Awaiting payment',
    'orders.status.cancelled': 'Cancelled',
    'orders.status.open': 'Open',
    'orders.status.paid': 'Paid',
    'orders.status.pending_confirmation': 'Waiting for confirmation',
    'orders.subtotal': 'Subtotal',
    'orders.takeaway': 'Takeaway',
    'orders.total': 'Total',
    'orders.voidItem': 'Void item',
    'orders.voidReason': 'Void reason',
    'payments.method.bank_transfer': 'Bank transfer',
    'payments.method.card': 'Card',
    'payments.method.cash': 'Cash',
    'payments.method.other': 'Other',
    'payments.vietqr.doNotEdit': 'Don\'t edit the transfer note so the payment is confirmed automatically.',
    'payments.vietqr.expiresIn': 'Code expires in {minutes} min',
    'payments.vietqr.review': 'Payment needs manual review',
    'payments.vietqr.scanToPay': 'Scan to pay {amount}',
    'payments.vietqr.success': 'Payment received',
    'payments.vietqr.waiting': 'Waiting for bank confirmation…',
    'permissions.audit.view': 'View activity log',
    'permissions.branch.manage': 'Manage branches',
    'permissions.cash_voucher.approve': 'Approve cash vouchers',
    'permissions.cash_voucher.create': 'Create cash vouchers',
    'permissions.dashboard.view': 'View dashboard',
    'permissions.device.manage': 'Manage devices',
    'permissions.einvoice.configure': 'Configure e-invoices',
    'permissions.einvoice.issue': 'Issue e-invoices',
    'permissions.inventory.adjust': 'Adjust stock',
    'permissions.inventory.manage': 'Manage inventory',
    'permissions.inventory.view': 'View inventory',
    'permissions.kitchen.update_status': 'Update item status',
    'permissions.kitchen.view': 'View kitchen display',
    'permissions.menu.manage': 'Manage menu',
    'permissions.menu.toggle_availability': 'Mark items sold out/available',
    'permissions.menu.view': 'View menu',
    'permissions.module.configure': 'Turn features on/off',
    'permissions.order.create': 'Create orders',
    'permissions.order.discount': 'Apply discounts',
    'permissions.order.split_merge': 'Split/merge bills',
    'permissions.order.update': 'Edit orders',
    'permissions.order.view': 'View orders',
    'permissions.order.void_item': 'Void sent items',
    'permissions.payment.collect': 'Collect payments',
    'permissions.payment.confirm_manual_transfer': 'Confirm bank transfers manually',
    'permissions.payment.refund': 'Refund payments',
    'permissions.payout_account.manage': 'Manage payout accounts',
    'permissions.printer.manage': 'Manage printers',
    'permissions.qr_ordering.confirm': 'Confirm QR orders',
    'permissions.qr_ordering.manage': 'Manage QR ordering',
    'permissions.report.export': 'Export reports',
    'permissions.report.view': 'View reports',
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
    'pos.chooseSurface': 'What will this device be used for?',
    'pos.chooseSurfaceHint': 'You can change this at any time in Device settings.',
    'pos.noAccess': 'Your account has no access to this mode yet.',
    'pos.offlineBanner': 'Offline — orders are kept on this device and will sync automatically',
    'pos.printHubActive': 'Print hub active',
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
    'printing.add': 'Add printer',
    'printing.invalidIp': 'Only printers on the local network are allowed (e.g. 192.168.1.200).',
    'printing.invalidPort': 'Only printer port 9100 is allowed.',
    'printing.ipAddress': 'IP address',
    'printing.port': 'Port',
    'printing.reprintMark': 'REPRINT #{count}',
    'printing.station.bar': 'Bar',
    'printing.station.cashier': 'Cashier',
    'printing.station.kitchen': 'Kitchen',
    'printing.testPrint': 'Test print',
    'printing.testSent': 'Test ticket sent',
    'printing.title': 'Printers',
    'printing.unreachable': 'Couldn\'t reach the printer. Check its IP address and power.',
    'qr.add': 'Add',
    'qr.busy': 'We\'re busy right now. Please try again in a minute.',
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
    'qr.failure.soldOut': 'Some items just sold out and were removed from your order.',
    'qr.failure.tableNotOpen': 'This table isn\'t open yet. Please ask staff to start your order.',
    'qr.failure.tooMany': 'You have several orders waiting for confirmation. Please wait for staff.',
    'qr.failure.tooManyItems': 'You can order at most {count} at a time.',
    'qr.increase': 'Increase quantity',
    'qr.invalidLink.description': 'Please ask staff for help or scan the code on your table again.',
    'qr.invalidLink.title': 'This QR code is not valid',
    'qr.landing.description': 'Scan the QR code on your table to see the menu and order.',
    'qr.landing.title': 'Order with a QR code',
    'qr.menu': 'Menu',
    'qr.noteLabel': 'Note for {name}',
    'qr.priceNote': 'Final prices are confirmed by the restaurant.',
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
    'shifts.blindCountHint': 'Count the drawer first — the expected amount is shown only after you enter it.',
    'shifts.close': 'Close shift',
    'shifts.countedCash': 'Counted cash',
    'shifts.difference': 'Difference',
    'shifts.expectedCash': 'Expected cash',
    'shifts.open': 'Open shift',
    'shifts.openingCash': 'Opening cash',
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
  static const String dashboardCustomizeTexts = 'dashboard.customizeTexts';
  static const String dashboardFeaturesCard = 'dashboard.featuresCard';
  static const String dashboardGreeting = 'dashboard.greeting';
  static const String dashboardKpiAvgTicket = 'dashboard.kpi.avgTicket';
  static const String dashboardKpiOpenTables = 'dashboard.kpi.openTables';
  static const String dashboardKpiOrders = 'dashboard.kpi.orders';
  static const String dashboardKpiRevenue = 'dashboard.kpi.revenue';
  static const String dashboardManageFeatures = 'dashboard.manageFeatures';
  static const String dashboardQuickActions = 'dashboard.quickActions';
  static const String dashboardSampleData = 'dashboard.sampleData';
  static const String dashboardTitle = 'dashboard.title';
  static const String dashboardToday = 'dashboard.today';
  static const String deviceSettingsAbout = 'deviceSettings.about';
  static const String deviceSettingsAppearance = 'deviceSettings.appearance';
  static const String deviceSettingsLanguage = 'deviceSettings.language';
  static const String deviceSettingsTitle = 'deviceSettings.title';
  static const String deviceSettingsVersion = 'deviceSettings.version';
  static const String errorsBranchForbidden = 'errors.branch_forbidden';
  static const String errorsConflict = 'errors.conflict';
  static const String errorsForbidden = 'errors.forbidden';
  static const String errorsIdempotencyConflict = 'errors.idempotency_conflict';
  static const String errorsInternalError = 'errors.internal_error';
  static const String errorsInvalidCredentials = 'errors.invalid_credentials';
  static const String errorsLastOwner = 'errors.last_owner';
  static const String errorsModuleCannotDisable = 'errors.module_cannot_disable';
  static const String errorsModuleDisabled = 'errors.module_disabled';
  static const String errorsModuleHasDependents = 'errors.module_has_dependents';
  static const String errorsModuleMissingDependencies = 'errors.module_missing_dependencies';
  static const String errorsNotFound = 'errors.not_found';
  static const String errorsPayloadTooLarge = 'errors.payload_too_large';
  static const String errorsPlanUpgradeRequired = 'errors.plan_upgrade_required';
  static const String errorsRateLimited = 'errors.rate_limited';
  static const String errorsReauthRequired = 'errors.reauth_required';
  static const String errorsRoleHoldersOutOfReach = 'errors.role_holders_out_of_reach';
  static const String errorsRoleInUse = 'errors.role_in_use';
  static const String errorsRoleNameTaken = 'errors.role_name_taken';
  static const String errorsRoleNotAssignable = 'errors.role_not_assignable';
  static const String errorsRoleReadOnly = 'errors.role_read_only';
  static const String errorsStaleVersion = 'errors.stale_version';
  static const String errorsTextInvalid = 'errors.text_invalid';
  static const String errorsTextKeyLocked = 'errors.text_key_locked';
  static const String errorsTextKeyUnknown = 'errors.text_key_unknown';
  static const String errorsTextPaymentDetails = 'errors.text_payment_details';
  static const String errorsTokenExpired = 'errors.token_expired';
  static const String errorsTokenRevoked = 'errors.token_revoked';
  static const String errorsUnauthenticated = 'errors.unauthenticated';
  static const String errorsUsernameTaken = 'errors.username_taken';
  static const String errorsValidationFailed = 'errors.validation_failed';
  static const String kitchenEmpty = 'kitchen.empty';
  static const String kitchenMarkReady = 'kitchen.markReady';
  static const String kitchenMarkServed = 'kitchen.markServed';
  static const String kitchenStart = 'kitchen.start';
  static const String kitchenStatusPending = 'kitchen.status.pending';
  static const String kitchenStatusPreparing = 'kitchen.status.preparing';
  static const String kitchenStatusReady = 'kitchen.status.ready';
  static const String kitchenStatusServed = 'kitchen.status.served';
  static const String kitchenStatusVoided = 'kitchen.status.voided';
  static const String kitchenTicketAge = 'kitchen.ticketAge';
  static const String modulesCoreDescription = 'modules.core.description';
  static const String modulesCoreName = 'modules.core.name';
  static const String modulesEinvoiceDescription = 'modules.einvoice.description';
  static const String modulesEinvoiceName = 'modules.einvoice.name';
  static const String modulesInventoryDescription = 'modules.inventory.description';
  static const String modulesInventoryName = 'modules.inventory.name';
  static const String modulesKitchenDescription = 'modules.kitchen.description';
  static const String modulesKitchenName = 'modules.kitchen.name';
  static const String modulesMenuDescription = 'modules.menu.description';
  static const String modulesMenuName = 'modules.menu.name';
  static const String modulesOrdersDescription = 'modules.orders.description';
  static const String modulesOrdersName = 'modules.orders.name';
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
  static const String modulesPageRename = 'modules.page.rename';
  static const String modulesPageRenameHint = 'modules.page.renameHint';
  static const String modulesPageRequiresPlan = 'modules.page.requiresPlan';
  static const String modulesPageSummary = 'modules.page.summary';
  static const String modulesPageTitle = 'modules.page.title';
  static const String modulesPageUsedBy = 'modules.page.usedBy';
  static const String modulesPaymentsDescription = 'modules.payments.description';
  static const String modulesPaymentsName = 'modules.payments.name';
  static const String modulesPlansCore = 'modules.plans.core';
  static const String modulesPlansPro = 'modules.plans.pro';
  static const String modulesPlansStandard = 'modules.plans.standard';
  static const String modulesPrintingDescription = 'modules.printing.description';
  static const String modulesPrintingName = 'modules.printing.name';
  static const String modulesQrOrderingDescription = 'modules.qr_ordering.description';
  static const String modulesQrOrderingName = 'modules.qr_ordering.name';
  static const String modulesReportsDescription = 'modules.reports.description';
  static const String modulesReportsName = 'modules.reports.name';
  static const String modulesShiftsDescription = 'modules.shifts.description';
  static const String modulesShiftsName = 'modules.shifts.name';
  static const String modulesTablesDescription = 'modules.tables.description';
  static const String modulesTablesName = 'modules.tables.name';
  static const String modulesVietqrDescription = 'modules.vietqr.description';
  static const String modulesVietqrName = 'modules.vietqr.name';
  static const String navAudit = 'nav.audit';
  static const String navBankAccounts = 'nav.bankAccounts';
  static const String navBranches = 'nav.branches';
  static const String navDashboard = 'nav.dashboard';
  static const String navDeviceSettings = 'nav.deviceSettings';
  static const String navEinvoices = 'nav.einvoices';
  static const String navInventory = 'nav.inventory';
  static const String navKitchen = 'nav.kitchen';
  static const String navMenu = 'nav.menu';
  static const String navModules = 'nav.modules';
  static const String navOrders = 'nav.orders';
  static const String navPrinters = 'nav.printers';
  static const String navQrOrdering = 'nav.qrOrdering';
  static const String navQrRequests = 'nav.qrRequests';
  static const String navReports = 'nav.reports';
  static const String navRoles = 'nav.roles';
  static const String navSectionsManagement = 'nav.sections.management';
  static const String navSectionsSettings = 'nav.sections.settings';
  static const String navShift = 'nav.shift';
  static const String navShifts = 'nav.shifts';
  static const String navStaff = 'nav.staff';
  static const String navTables = 'nav.tables';
  static const String navTexts = 'nav.texts';
  static const String ordersAddNote = 'orders.addNote';
  static const String ordersDiscount = 'orders.discount';
  static const String ordersEmpty = 'orders.empty';
  static const String ordersItems = 'orders.items';
  static const String ordersNewOrder = 'orders.newOrder';
  static const String ordersRequiresApproval = 'orders.requiresApproval';
  static const String ordersSendToKitchen = 'orders.sendToKitchen';
  static const String ordersStatusAwaitingPayment = 'orders.status.awaiting_payment';
  static const String ordersStatusCancelled = 'orders.status.cancelled';
  static const String ordersStatusOpen = 'orders.status.open';
  static const String ordersStatusPaid = 'orders.status.paid';
  static const String ordersStatusPendingConfirmation = 'orders.status.pending_confirmation';
  static const String ordersSubtotal = 'orders.subtotal';
  static const String ordersTakeaway = 'orders.takeaway';
  static const String ordersTotal = 'orders.total';
  static const String ordersVoidItem = 'orders.voidItem';
  static const String ordersVoidReason = 'orders.voidReason';
  static const String paymentsMethodBankTransfer = 'payments.method.bank_transfer';
  static const String paymentsMethodCard = 'payments.method.card';
  static const String paymentsMethodCash = 'payments.method.cash';
  static const String paymentsMethodOther = 'payments.method.other';
  static const String paymentsVietqrDoNotEdit = 'payments.vietqr.doNotEdit';
  static const String paymentsVietqrExpiresIn = 'payments.vietqr.expiresIn';
  static const String paymentsVietqrReview = 'payments.vietqr.review';
  static const String paymentsVietqrScanToPay = 'payments.vietqr.scanToPay';
  static const String paymentsVietqrSuccess = 'payments.vietqr.success';
  static const String paymentsVietqrWaiting = 'payments.vietqr.waiting';
  static const String permissionsAuditView = 'permissions.audit.view';
  static const String permissionsBranchManage = 'permissions.branch.manage';
  static const String permissionsCashVoucherApprove = 'permissions.cash_voucher.approve';
  static const String permissionsCashVoucherCreate = 'permissions.cash_voucher.create';
  static const String permissionsDashboardView = 'permissions.dashboard.view';
  static const String permissionsDeviceManage = 'permissions.device.manage';
  static const String permissionsEinvoiceConfigure = 'permissions.einvoice.configure';
  static const String permissionsEinvoiceIssue = 'permissions.einvoice.issue';
  static const String permissionsInventoryAdjust = 'permissions.inventory.adjust';
  static const String permissionsInventoryManage = 'permissions.inventory.manage';
  static const String permissionsInventoryView = 'permissions.inventory.view';
  static const String permissionsKitchenUpdateStatus = 'permissions.kitchen.update_status';
  static const String permissionsKitchenView = 'permissions.kitchen.view';
  static const String permissionsMenuManage = 'permissions.menu.manage';
  static const String permissionsMenuToggleAvailability = 'permissions.menu.toggle_availability';
  static const String permissionsMenuView = 'permissions.menu.view';
  static const String permissionsModuleConfigure = 'permissions.module.configure';
  static const String permissionsOrderCreate = 'permissions.order.create';
  static const String permissionsOrderDiscount = 'permissions.order.discount';
  static const String permissionsOrderSplitMerge = 'permissions.order.split_merge';
  static const String permissionsOrderUpdate = 'permissions.order.update';
  static const String permissionsOrderView = 'permissions.order.view';
  static const String permissionsOrderVoidItem = 'permissions.order.void_item';
  static const String permissionsPaymentCollect = 'permissions.payment.collect';
  static const String permissionsPaymentConfirmManualTransfer = 'permissions.payment.confirm_manual_transfer';
  static const String permissionsPaymentRefund = 'permissions.payment.refund';
  static const String permissionsPayoutAccountManage = 'permissions.payout_account.manage';
  static const String permissionsPrinterManage = 'permissions.printer.manage';
  static const String permissionsQrOrderingConfirm = 'permissions.qr_ordering.confirm';
  static const String permissionsQrOrderingManage = 'permissions.qr_ordering.manage';
  static const String permissionsReportExport = 'permissions.report.export';
  static const String permissionsReportView = 'permissions.report.view';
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
  static const String posChooseSurface = 'pos.chooseSurface';
  static const String posChooseSurfaceHint = 'pos.chooseSurfaceHint';
  static const String posNoAccess = 'pos.noAccess';
  static const String posOfflineBanner = 'pos.offlineBanner';
  static const String posPrintHubActive = 'pos.printHubActive';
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
  static const String printingAdd = 'printing.add';
  static const String printingInvalidIp = 'printing.invalidIp';
  static const String printingInvalidPort = 'printing.invalidPort';
  static const String printingIpAddress = 'printing.ipAddress';
  static const String printingPort = 'printing.port';
  static const String printingReprintMark = 'printing.reprintMark';
  static const String printingStationBar = 'printing.station.bar';
  static const String printingStationCashier = 'printing.station.cashier';
  static const String printingStationKitchen = 'printing.station.kitchen';
  static const String printingTestPrint = 'printing.testPrint';
  static const String printingTestSent = 'printing.testSent';
  static const String printingTitle = 'printing.title';
  static const String printingUnreachable = 'printing.unreachable';
  static const String qrAdd = 'qr.add';
  static const String qrBusy = 'qr.busy';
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
  static const String qrFailureSoldOut = 'qr.failure.soldOut';
  static const String qrFailureTableNotOpen = 'qr.failure.tableNotOpen';
  static const String qrFailureTooMany = 'qr.failure.tooMany';
  static const String qrFailureTooManyItems = 'qr.failure.tooManyItems';
  static const String qrIncrease = 'qr.increase';
  static const String qrInvalidLinkDescription = 'qr.invalidLink.description';
  static const String qrInvalidLinkTitle = 'qr.invalidLink.title';
  static const String qrLandingDescription = 'qr.landing.description';
  static const String qrLandingTitle = 'qr.landing.title';
  static const String qrMenu = 'qr.menu';
  static const String qrNoteLabel = 'qr.noteLabel';
  static const String qrPriceNote = 'qr.priceNote';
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
  static const String shiftsBlindCountHint = 'shifts.blindCountHint';
  static const String shiftsClose = 'shifts.close';
  static const String shiftsCountedCash = 'shifts.countedCash';
  static const String shiftsDifference = 'shifts.difference';
  static const String shiftsExpectedCash = 'shifts.expectedCash';
  static const String shiftsOpen = 'shifts.open';
  static const String shiftsOpeningCash = 'shifts.openingCash';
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
}
