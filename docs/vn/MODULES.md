# Module & tuỳ biến theo quán

Mỗi quán (tenant) bật/tắt tính năng theo nhu cầu và gói cước, đặt cấu hình riêng cho
từng module và đổi cách gọi tên (VD "Bàn" → "Phòng"). Mọi thứ được **thực thi ở API**,
giao diện chỉ phản ánh lại.

## 1. Catalog hiện có

| Module               | Gói      | Tắt được         | Phụ thuộc               | Điều hướng (surface:route)                                                                                                                             |
| -------------------- | -------- | ---------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `core`               | core     | không (lõi)      | —                       | admin:/dashboard, /insights, /staff, /roles, /branches, /settings/modules, /settings/texts, /audit · owner:/dashboard · pos/waiter/kds/owner:/settings |
| `customers`          | core     | có, mặc định tắt | —                       | admin, pos, waiter:/customers                                                                                                                          |
| `appointments`       | core     | có, mặc định tắt | customers               | admin:/resources, /appointments; pos, waiter:/appointments                                                                                             |
| `cashbook`           | core     | có, mặc định tắt | —                       | admin:/cashbook · pos, owner:/cashbook                                                                                                                 |
| `reminders`          | core     | có, mặc định tắt | appointments            | admin:/messages                                                                                                                                        |
| `online_booking`     | core     | có, mặc định tắt | appointments            | admin:/booking · trang khách `/b/<token>` trên order-web                                                                                               |
| `treatment_packages` | core     | có, mặc định tắt | customers, appointments | admin, pos, owner, waiter:/treatment-packages                                                                                                          |
| `menu`               | core     | không (lõi)      | —                       | admin:/menu · pos, waiter, kds:/sold-out                                                                                                               |
| `orders`             | core     | không (lõi)      | menu                    | admin, pos, waiter:/orders                                                                                                                             |
| `tables`             | core     | có               | orders                  | admin, pos, waiter:/tables                                                                                                                             |
| `payments`           | core     | không (lõi)      | orders                  | —                                                                                                                                                      |
| `printing`           | core     | có               | orders                  | admin:/settings/printers · pos:/printers                                                                                                               |
| `kitchen`            | standard | có               | orders                  | kds:/kitchen                                                                                                                                           |
| `vietqr`             | standard | có               | payments                | admin:/settings/bank-accounts                                                                                                                          |
| `shifts`             | standard | có               | payments                | admin:/shifts · pos:/shift                                                                                                                             |
| `reports`            | standard | có               | orders                  | admin, owner:/reports                                                                                                                                  |
| `inventory`          | pro      | có               | menu                    | admin:/inventory                                                                                                                                       |
| `qr_ordering`        | pro      | có               | tables, orders, menu    | admin:/qr-ordering · pos, waiter:/qr-requests                                                                                                          |
| `einvoice`           | pro      | có               | payments                | admin:/einvoices                                                                                                                                       |
| `voice_ordering`     | standard | có               | orders, menu            | — (nút micro trong màn gọi món, menu QR của khách; nút "Đọc to" ở màn bếp)                                                                             |

Quy tắc bật/tắt (`checkModuleToggle`, có test): không bật được module ngoài gói; không
bật khi thiếu phụ thuộc; không tắt khi còn module khác phụ thuộc; không tắt module lõi.
Giao diện giải thích rõ lý do (VD "Hãy tắt Gọi món QR tại bàn trước").

Trang **In mã QR** (`/tables/print`) nằm trong Sơ đồ bàn (`tables`) nhưng chỉ dùng được khi
`qr_ordering` bật: API `qr-codes` khai báo module này, tắt Gọi món QR thì nút in/xoay mã biến
mất và API từ chối.

**Gọi món bằng giọng nói** (`voice_ordering`) không có trang riêng mà gắn vào màn có sẵn: nút
micro trong màn gọi món của app (cần `order.create`), trên menu QR của khách (cần thêm
`qr_ordering` và cấu hình `guestVoice`), và nút **Đọc to** / công tắc **Tự đọc phiếu mới** ở
màn bếp. Tắt module ⇒ API dựng đơn nháp trả `403 module_disabled`, các nút này biến mất, bếp
đang đọc thì dừng ngay. Chi tiết: [ADR 0008](adr/0008-voice-ordering.md).

**Thực đơn** (`menu`) là module lõi: gọi món, QR, giọng nói, kho đều dựa vào nên không tắt
được. Web quản trị `/menu` (cần `menu.manage`) có ba tab: **Món & danh mục** và **Tuỳ chọn
món** để sửa thực đơn chung, **Hết món** (thêm `menu.toggle_availability`) để báo hết theo từng chi nhánh trong
phạm vi được phép. App có mục **Hết món** (`/sold-out`) ở chế độ Thu ngân, Phục vụ và Bếp &
Bar, chỉ hiện với ai có `menu.toggle_availability`: bật/tắt từng món và từng tuỳ chọn của chi
nhánh đang dùng, lọc "Đang hết", **Bán lại tất cả** (hỏi lại trước). Giới hạn của thực đơn
(`MENU_LIMITS`) do API và DB cùng kiểm.

## 2. Module được thực thi ở đâu

### Nghiệp vụ theo ngành

Chọn được cả 5 preset khi provisioning hoặc xem trước/đổi trong admin. Gói ngoài FnB
bật khách, lịch, thu chi, nhắc hẹn, đặt lịch và module đặc thù; tắt mặc định các module
nhà hàng tuỳ chọn, ẩn menu/đơn và dashboard nhà hàng bằng cơ chế tập trung.
Menu/orders/payments lõi vẫn bật để giữ dependency/dữ liệu; bật menu/orders rõ ràng
sẽ hiện điều hướng cho mô hình kết hợp. Đổi ngành giữ chữ/cấu hình/dữ liệu tuỳ chỉnh.
Điều hướng khách/lịch/tài nguyên dùng lớp `terms.*`.

| Module                | Phụ thuộc                     | Route web/app                            | Nhóm quyền                                     |
| --------------------- | ----------------------------- | ---------------------------------------- | ---------------------------------------------- |
| `memberships`         | customers, appointments       | `/memberships`                           | `membership.view/sell/freeze`                  |
| `trainer_shifts`      | appointments                  | `/trainer-shifts` (khung giờ tài nguyên) | `trainer_shift.manage`, `resource.view/manage` |
| `patient_records`     | customers                     | `/patient-records`                       | `patient_record.view/edit/consent`             |
| `recall`              | patient_records, appointments | `/recall`                                | `recall.manage`                                |
| `quotes`              | customers                     | `/quotes`, công khai `/q/<token>`        | `quote.view/manage`                            |
| `project_milestones`  | quotes                        | `/projects`                              | `quote.view`, `project.manage`                 |
| `installment_billing` | quotes                        | `/installments`                          | `installment.view/reconcile`                   |

Đều thuộc gói core, tuỳ chọn và mặc định tắt ngoài preset tương ứng. API/DB vẫn kiểm
quyền hiệu lực, RLS, FK tenant/chi nhánh/khách, version và idempotency; ẩn điều hướng
không thay thế kiểm soát truy cập.

- Check-in gói buổi khoá/trừ nguyên tử; gói thời hạn không giới hạn lượt trong hạn.
  Bảo lưu gia hạn theo số ngày tính cả hai đầu, tối đa 91 ngày/lần và tổng 180 ngày.
  Gói đang bảo lưu/hết hạn/hết buổi không check-in được.
- Đồng ý lâm sàng tách riêng đồng ý nhận tin. Ghi chú chỉ thêm, mã hoá AES-256-GCM
  với AAD ràng buộc tenant/chi nhánh/khách/bản ghi. Audit đọc/ghi không chứa nội dung;
  rút đồng ý chặn cả replay. Mặc định chỉ owner có quyền lâm sàng; cấp role riêng có
  chủ đích. Nối tái khám chưa tự gửi thông báo độc lập.
- Sửa báo giá vô hiệu link cũ. Link chấp nhận mã hoá, hết hạn, xoay được; chấp nhận
  tuần tự và không tạo tiền. Báo giá đã chấp nhận là dự án; kế hoạch đợt thu bất biến,
  tổng đúng báo giá. Chỉ đối soát giao dịch ngân hàng nhận tiền xác minh, chưa phân bổ;
  một giao dịch gán toàn bộ cho một đợt. Chưa có intent VietQR/MoMo riêng cho đợt.

Sổ mới tải lại rõ ràng; khi chưa rõ kết quả, giữ payload/key để thử lại trong đời màn.
Không lưu bản nháp lâm sàng rõ ở máy; vào nền xoá ghi chú đã tải và che dialog nháp.
Xem KL-33–KL-36 và [INFRASTRUCTURE.md](INFRASTRUCTURE.md) trước production.

**Gói liệu trình** (`treatment_packages`, lớp `vertical`) dùng chung khách và lịch hẹn:
`treatment_package.view` xem số dư và chọn gói lúc check-in;
`treatment_package.sell` ghi nhận gói đã bán (giá và số buổi không sửa sau bán).
API/DB dùng ngày chi nhánh để kiểm hạn; lịch đã trừ buổi giữ lịch sử ngay cả khi huỷ.
`treatment_package.refund_request` tạo yêu cầu hoàn **một buổi**, còn
`treatment_package.refund_approve` duyệt/từ chối trên admin; người duyệt phải khác
người yêu cầu. Quyết định cuối cùng và chỉ có một yêu cầu cho mỗi lượt sử dụng.
Huỷ lịch không tự hoàn; hoàn buổi không hoàn tiền và không gia hạn gói.
Đây là sổ gói đã bán, **chưa phải cổng thu tiền**; xem KL-32.

| Lớp        | Cơ chế                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------- |
| API        | `@RequireModule`/quy tắc truy cập của route; quyền của module tắt bị loại khỏi quyền hiệu lực |
| Realtime   | Chỉ phòng (KDS, trạm in, duyệt thanh toán) của module đang bật mới được gán                   |
| App-config | `nav` chỉ gồm mục của module bật + đủ quyền + đúng surface                                    |
| Web/App    | Dựng menu từ `nav`; route không còn được phép → chuyển về mục đầu tiên                        |
| Cấu hình   | `settings` của module được kiểm tra bằng zod `strictObject` (khoá lạ bị từ chối)              |

## 3. Thêm một module mới (ví dụ `loyalty`)

1. **Khoá module** — thêm `'loyalty'` vào `MODULE_KEYS`
   (`packages/contracts/src/modules/keys.ts`). Khoá được lưu trong DB: **không bao giờ đổi
   tên**, chỉ thêm.
2. **Quyền** — thêm `loyalty.view`, `loyalty.manage` (đánh dấu `sensitive` nếu đụng tiền)
   trong `permissions.ts`, gán cho vai trò mẫu trong `roles.ts`.
3. **Catalog** — khai báo trong `catalog.ts`:
   ```ts
   def({
     key: 'loyalty',
     tier: 'pro',
     canDisable: true,
     defaultEnabled: false,
     dependsOn: ['orders'],
     icon: 'gift',
     nav: [
       { surface: 'admin', route: '/loyalty', labelKey: 'nav.loyalty', icon: 'gift', requires: 'loyalty.manage', order: 650 },
       { surface: 'pos', route: '/loyalty', labelKey: 'nav.loyalty', icon: 'gift', requires: 'loyalty.view', order: 40 },
     ],
     settings: z.strictObject({ pointsPerVnd: z.int().min(1).max(1_000_000).default(10_000) }),
   }),
   ```
   Icon mới: thêm vào `IconName`, map lucide trong `apps/admin-web/src/components/icons.tsx`
   và Material icon trong `apps/mobile/lib/core/modules/module_registry.dart`.
4. **Văn bản** — thêm `modules.loyalty.name`, `modules.loyalty.description`, `nav.loyalty`
   vào **cả** `vi` và `en` (test bắt buộc hai ngôn ngữ có cùng khoá và cùng biến).
5. **Sinh mã** — `pnpm codegen` (cập nhật Dart cho app). CI chạy `codegen:check`.
6. **DB** — migration mới `apps/api/db/migrations/000N_loyalty.sql`: bảng có `tenant_id`,
   `SELECT app.apply_tenant_rls('…', 'branch_id')`, GRANT tối thiểu cho `fnb_app`,
   ràng buộc dữ liệu. Không sửa migration đã chạy (có checksum).
7. **API** — module NestJS trong `apps/api/src/modules/loyalty`: controller gắn
   `@RequireModule('loyalty')`, mỗi route có `@RequirePermissions(...)` (hoặc `@Public()`
   nếu thật sự công khai, phải thêm vào allowlist trong `access.spec.ts`); thêm vào
   `FEATURE_MODULES`. Test integration: tenant khác, thiếu quyền, module tắt ⇒ bị từ chối.
8. **Giao diện** — trang admin tại `apps/admin-web/src/app/(app)/loyalty/page.tsx`; màn app
   trong `apps/mobile/lib/features/loyalty/` rồi đăng ký route trong
   `apps/mobile/lib/app/screens.dart`. Route chưa có màn hình sẽ hiện "Sắp ra mắt", nên bản
   app cũ không vỡ khi server bật module mới.
9. **Tài liệu** — cập nhật bảng ở đây, ma trận trong [ROLES.md](ROLES.md).

## 4. Cấu hình riêng của module

`PATCH /v1/settings/modules/:key` với `{ enabled?, settings?, sortOrder? }`:

- `settings` được kiểm tra bằng schema của module, giá trị mặc định điền tự động;
- thay đổi được ghi audit, tăng `config_version` và đẩy `config.changed` tới mọi thiết bị.

Ví dụ `qr_ordering`: `requireStaffOpenedSession` (mặc định bật), `autoConfirm`,
`maxItemsPerOrder`; `voice_ordering`: `guestVoice` (mặc định bật — khách được gọi món bằng
giọng nói trên menu QR).

Trang **Tính năng** (admin) hiện công tắc cho các cấu hình bật/tắt ngay dưới module đang bật,
nhãn lấy từ `modules.<key>.settings.<tên>`. Chỉ cấu hình mà API **thực sự áp dụng** mới được
liệt kê (`apps/admin-web/src/lib/module-switches.ts`), để không có công tắc "cho vui".

## 5. Tuỳ chỉnh văn bản

- Màn **Tuỳ chỉnh văn bản** (admin) liệt kê mọi khoá, giá trị mặc định và giá trị của quán
  cho từng ngôn ngữ; lọc "chỉ mục đã tuỳ chỉnh"; để trống = về mặc định.
- Chỉ nhận **văn bản thuần**: không thẻ HTML, giữ nguyên biến (`{table}`, `{count}`…),
  ≤ 200 ký tự, ký tự điều khiển/ẩn bị loại bỏ.
- Khoá `auth.*`, `errors.*`, `payments.*`, `vietqr.*`, `paymentReview.*`, `payoutAccounts.*`
  **không sửa được** (chống giả mạo hướng dẫn chuyển khoản/đăng nhập).
- Văn bản khách nhìn thấy (`qr.*`, `common.*`) chỉ **chủ quán** (`settings.manage`) được sửa;
  quản lý thấy nhãn "Chỉ chủ quán". Các văn bản này không được chứa số tài khoản, số điện
  thoại (dãy ≥ 6 chữ số) hay từ khoá thanh toán (STK, chuyển khoản, MoMo…): thông tin thanh
  toán chỉ hiển thị qua mã VietQR do hệ thống tạo.
- Mọi lần lưu ghi nhật ký kèm **giá trị cũ → mới**.
- Áp dụng ở mọi nơi: web quản trị, app (sau khi tải app-config), trang QR của khách (chỉ
  nhận các khoá `qr.*`, `common.*`). Chi tiết: [I18N.md](I18N.md).

Sprint 4: module `shifts` có `/cash-vouchers` trên POS (`cash_voucher.create`) và
admin (`cash_voucher.approve`). Mọi số tiền đều cần người khác duyệt; chưa áp dụng
ngưỡng tự duyệt hoặc luồng bàn giao tiền. Module `reports` có màn `/reports` thật trên
app chủ quán; CSV vẫn xuất ở web. `/dashboard` trên app dùng `dashboard.view`, không
phụ thuộc module báo cáo và không hiển thị tiền mẫu.

## 6. Gói ngành & thuật ngữ (đa ngành — triển khai từng phần)

> Trạng thái: **nền tảng đã có, chưa hoàn tất gói ngành**. Thiết kế: [ADR 0009](adr/0009-multi-industry.md);
> lộ trình: [ROADMAP.md — Giai đoạn 2B](ROADMAP.md).

Đã có module tuỳ chọn `customers`, `appointments` với API và trang admin
`/customers`, `/resources`, `/appointments`. Quyền xem/sửa/xuất khách và xem/sửa lịch,
quản lý tài nguyên tách riêng; tài nguyên/lịch giới hạn theo chi nhánh.
Flutter POS/Waiter đã có `/customers`: tìm kiếm phía server, 30 hồ sơ/trang, tạo/sửa
và đồng ý nhận tin (mặc định tắt). Cần `customer.view` để mở, thêm `customer.edit`
để lưu; tắt module thì màn bị chặn. Xung đột phiên bản giữ nội dung đang sửa,
chỉ thay bằng bản mới khi bấm **Bỏ thay đổi và tải lại**. Có nút tải lại dữ liệu;
chưa tự đồng bộ khách qua realtime. Xuất hồ sơ vẫn chỉ trên web, cần `customer.export`.
Flutter POS/Waiter có `/appointments` (cần `appointment.view`): lịch theo ngày, lọc tài nguyên,
tự làm mới khi nhận `appointment.changed`. `appointment.edit` cho đổi trạng thái (huỷ/vắng
cần xác nhận); đặt/dời lịch cần thêm `customer.view` và `resource.view`. Quản lý tài nguyên
và khung giờ làm vẫn trên web (KL-28).
Chưa có Flutter tài nguyên/lịch hẹn, sổ thu chi chung, nhắc hẹn, báo tin và cổng đặt lịch.

Tại **Tính năng → Loại hình kinh doanh**, người có `settings.manage` có thể chọn gói và
**Xem trước** module/thuật ngữ đổi. API:

- `GET /v1/settings/industries`: ngành hiện tại, phiên bản và catalog.
- `POST /v1/settings/industry/preview` với `{ industryKey }`: bản xem trước.
- `PUT /v1/settings/industry` với `{ industryKey, configVersion, currentPassword? }`:
  nhập lại mật khẩu theo cơ chế step-up, kiểm phiên bản và ghi audit.

Gói `planned` chỉ xem trước, **không thể bật**. Đổi ngành không xoá dữ liệu hay ghi đè cấu
hình module, vai trò hoặc chữ tuỳ chỉnh. Việc chọn ngành khi đăng ký, preset cấu hình/nav/
vai trò/dữ liệu mẫu và các module đặc thù vẫn thuộc kế hoạch bên dưới; xem
[KL-13, KL-21, KL-22](KNOWN_LIMITATIONS.md).

- Catalog chia 3 tầng: `core` (nền tảng), `shared` (dùng mọi ngành: `customers`,
  `appointments`, `cashbook`, `reminders`, `messaging`, `shifts`, `reports`) và `vertical`
  (đặc thù: `treatment_packages`, `patient_records`, `recall`, `trainer_shifts`,
  `memberships`, `quotes`, `project_milestones`, `installment_billing`, cùng các module FnB).
- **Gói ngành** (spa, phòng khám, studio, agency, FnB) là khai báo dữ liệu: module bật sẵn,
  cấu hình mặc định, thuật ngữ, thứ tự menu, vai trò mẫu, dữ liệu mẫu. Chọn khi tạo tài khoản;
  sau đó mỗi tài khoản vẫn bật/tắt từng module theo quy tắc ở §1 (gói cước, phụ thuộc).
- **Thuật ngữ** chồng 3 lớp: bản dịch gốc → gói ngành → tuỳ chỉnh của tài khoản (§5). Ví dụ
  `terms.resource`: Bàn / Giường / Ghế nha / HLV; `terms.client`: Khách / Bệnh nhân / Hội viên.
- Thêm ngành mới = thêm preset + gói thuật ngữ + (nếu cần) module `vertical`; không sửa mã
  lõi, không viết `if industry`.
