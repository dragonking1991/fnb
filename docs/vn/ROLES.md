# Vai trò, bề mặt & phân quyền

> Nguồn sự thật: `packages/contracts/src/{permissions,roles}.ts`. Bảng dưới được trích
> từ code. Khi đổi catalog, cập nhật lại tài liệu này (và chạy `pnpm codegen` cho app).

## 1. Bề mặt (surface) — ai dùng thiết bị nào

| Surface  | Ứng dụng                           | Thiết bị điển hình   | Mục đích                                                               |
| -------- | ---------------------------------- | -------------------- | ---------------------------------------------------------------------- |
| `admin`  | Web quản trị (`apps/admin-web`)    | Laptop/PC            | Thiết lập quán, thực đơn, nhân viên, module, văn bản, báo cáo          |
| `pos`    | App Flutter — chế độ **Thu ngân**  | Tablet tại quầy      | Sơ đồ bàn, gọi món, thanh toán, in, giao ca; **trạm in** của chi nhánh |
| `waiter` | App Flutter — chế độ **Phục vụ**   | Điện thoại nhân viên | Gọi món tại bàn (chạm hoặc **nói**), nhận yêu cầu QR                   |
| `kds`    | App Flutter — chế độ **Bếp & Bar** | Tablet trong bếp     | Phiếu bếp realtime, đổi trạng thái món, **nghe máy đọc phiếu**         |
| `owner`  | App Flutter — chế độ **Chủ quán**  | Điện thoại chủ       | Tổng quan, báo cáo (chỉ đọc)                                           |
| (khách)  | Web gọi món QR (`apps/order-web`)  | Điện thoại khách     | Xem thực đơn, gửi gọi món — chạm hoặc nói (ẩn danh, giới hạn chặt)     |

Mỗi thiết bị chọn **một** surface khi thiết lập. Server trả điều hướng theo surface
(`/v1/app-config?surface=…`) và gán phòng realtime theo surface + quyền.

## 2. Vai trò mặc định

| Vai trò              | Surface được dùng       | Tóm tắt                                                                    |
| -------------------- | ----------------------- | -------------------------------------------------------------------------- |
| `owner` — Chủ quán   | admin, owner, pos       | Toàn quyền, kể cả cấu hình nhạy cảm (module, tài khoản nhận tiền, vai trò) |
| `manager` — Quản lý  | admin, pos, waiter, kds | Vận hành hằng ngày, duyệt huỷ món/giảm giá/thu chi, báo cáo                |
| `cashier` — Thu ngân | pos                     | Gọi món, thu tiền, giao ca, tạo phiếu thu chi (cần duyệt)                  |
| `waiter` — Phục vụ   | waiter                  | Gọi món, chuyển bàn, xác nhận yêu cầu QR                                   |
| `kitchen` — Bếp/Bar  | kds                     | Xem & cập nhật trạng thái món, báo hết món                                 |

Vai trò tuỳ chỉnh được tạo bằng cách **sao chép** vai trò mẫu rồi bớt/thêm quyền.
`text.customize` cho phép sửa văn bản trong ứng dụng của nhân viên; văn bản khách nhìn thấy
(trang gọi món QR) cần thêm `settings.manage` (chủ quán) để không ai khác chèn được hướng dẫn
chuyển khoản trước mặt khách.
Quy tắc an toàn (`apps/api/src/modules/staff/staff-policy.ts`, có unit test + test tích hợp):

- **Không ai cấp quyền mà mình không có**: vai trò chỉ gán được khi mọi quyền của nó nằm trong
  quyền của người gán; vai trò tuỳ chỉnh chỉ tạo/sửa/xoá được khi mọi quyền (cũ và mới) nằm
  trong quyền của người sửa. So sánh với quyền **được cấp** (kể cả của module đang tắt).
- **Không ai quản lý người mạnh hơn mình hay chính mình**: chỉ sửa/khoá/đặt lại mật khẩu cho
  tài khoản có quyền ⊆ quyền của mình; tự đổi mật khẩu ở "Tài khoản của tôi".
- **Phạm vi chi nhánh**: quản lý chi nhánh chỉ thấy và gán nhân viên trong chi nhánh của mình;
  chỉ người có "tất cả chi nhánh" mới cấp được "tất cả chi nhánh".
- **Vai trò mẫu chỉ đọc** (API + trigger DB `0006`); muốn khác thì **nhân bản** rồi sửa.
  Tên vai trò không được trùng (không phân biệt hoa thường/dấu) hay giả tên vai trò mẫu.
- **Luôn còn ít nhất một chủ quán** đang hoạt động (kiểm trong transaction có khoá).
- **Xác nhận lại mật khẩu** (sudo 5 phút/phiên) khi cấp quyền ⚠, mở lại tài khoản có quyền ⚠
  hoặc đặt lại mật khẩu người khác; nhập sai tính vào bộ đếm khoá đăng nhập.
- Khoá tài khoản ⇒ thu hồi mọi phiên + ngắt realtime ngay. Đổi vai trò/chi nhánh ⇒ áp dụng từ
  request kế tiếp (quyền tính lại mỗi request), app nhận `access.changed` để tải lại menu và
  vào lại đúng phòng realtime.

Chi nhánh & sơ đồ bàn (`apps/api/src/modules/floor`, test `apps/api/test/floor.int.test.ts`):

- **Chi nhánh** (`branch.manage`): chỉ người được phép ở **tất cả chi nhánh** mới thêm/sửa/đóng;
  người bị giới hạn chi nhánh chỉ xem. Chi nhánh không bị xoá mà **đóng**: cần nhập lại mật
  khẩu; không đóng chi nhánh cuối cùng hay chi nhánh còn đơn chưa xong, ca đang mở, bàn đang
  có khách. Đóng xong, nhân viên ở đó bị ngắt realtime và DB từ chối mọi đơn/ca/phiên bàn mới.
- **Khu vực & bàn** (`table.manage`, module `tables`): chỉ trong chi nhánh được phép. Không ẩn
  được bàn đang có khách hoặc còn đơn chưa xong; chỉ xoá được khu vực không còn bàn đang dùng.
- **Mã QR bàn** (`table.manage` + module `qr_ordering`): mỗi lần xuất để in đều ghi audit;
  **xoay vòng** cần nhập lại mật khẩu và mã cũ hết hiệu lực ngay.

Gọi món bằng giọng nói & màn bếp (module `voice_ordering`, `kitchen`):

- **Nói để gọi món không có quyền riêng**: nhân viên cần đúng `order.create` như khi chạm chọn
  món, vì giọng nói chỉ dựng **đơn nháp** (không lưu, không tạo đơn); đơn chỉ được tạo khi người
  đó kiểm tra rồi bấm gửi qua API đơn hàng, với đủ kiểm tra quyền/giá như mọi đơn. Vai trò
  `kitchen` không có `order.create` nên không thấy nút micro.
- **Khách QR** không đăng nhập: dùng token bàn như khi gọi món QR, cần `qr_ordering` +
  `voice_ordering` + cấu hình `guestVoice` bật, và chịu giới hạn chặt hơn (≤ 20 phần/món, số
  dòng ≤ trần đơn QR, 20 lần/phút theo bàn + IP).
- **Màn bếp**: `kitchen.view` để xem phiếu và nghe đọc; `kitchen.update_status` để đổi trạng
  thái — thiếu quyền này thì màn bếp chỉ để xem (không có nút đổi trạng thái, API cũng từ
  chối). **Tự đọc phiếu mới** chỉ có trên thiết bị ở chế độ Bếp & Bar và do từng máy tự bật
  (mặc định tắt).

Thực đơn (module `menu`, `apps/api/src/modules/catalog`, test `apps/api/test/menu.int.test.ts`):

- **Một thực đơn chung cho cả quán** (`menu.manage`): danh mục, món, nhóm tuỳ chọn và thứ tự
  chỉ do người được phép ở **tất cả chi nhánh** thêm/sửa; người bị giới hạn chi nhánh nhận
  `403 branch_forbidden`, và trigger DB `require_store_wide` vẫn chặn nếu code API sai. Danh
  mục còn món thì không xoá được; món và tuỳ chọn không xoá mà **ẩn**, đơn cũ vẫn giữ tên + giá
  lúc gọi.
- **Giá riêng chi nhánh** (`menu.manage`): quản lý chi nhánh đặt giá cho chi nhánh mình phụ
  trách; chi nhánh khác ⇒ `403 branch_forbidden`.
- **Báo hết món** (`menu.view` + `menu.toggle_availability`): theo từng chi nhánh, chỉ trong
  chi nhánh được phép (route `/v1/branches/:branchId/menu/availability`, RLS lọc thêm). Thu
  ngân và Bếp/Bar có quyền này; Phục vụ không có nên không thấy mục **Hết món**, nhưng vẫn thấy
  món nào đang hết khi gọi món.
- **Đơn không lọt món đã hết**: API kiểm thực đơn của chi nhánh trước khi tạo đơn
  (`422 validation_failed`: `product_unavailable`, `option_unavailable`, `option_required`,
  `option_too_many`); DB kiểm lại và tự chép tên + giá, nên client không tự đặt giá hay gọi
  món đã ẩn/hết được.
- **Audit & realtime**: mọi thay đổi ghi audit `menu.*` (sửa giá ghi giá cũ → mới); các màn
  đang mở nhận `menu.changed` để tải lại — cả quán khi sửa thực đơn chung, từng chi nhánh khi
  đổi giá riêng hay báo hết.

## Ghép và quản lý thiết bị

- `device.manage` cho phép tạo mã kích hoạt ở `/devices`, xem thiết bị trong các chi nhánh
  được phép và thu hồi thiết bị. Mã 10 số được HMAC-SHA-256, chỉ hiện một lần và hết hạn sau
  10 phút; số lần thử được giới hạn theo IP và theo quán. Thiết bị nhận khoá ngẫu nhiên riêng,
  lưu trong Keychain/Keystore.
- Đăng nhập app gửi ID + khoá thiết bị; API chỉ lập phiên nếu thiết bị đang hoạt động. Mỗi
  phiên bị giới hạn vào chi nhánh và surface đã đăng ký; thu hồi sẽ kết thúc phiên và kết nối
  realtime ngay. Đăng nhập app trực tiếp bắt buộc có thông tin thiết bị; web dùng endpoint BFF
  riêng được bảo vệ bằng secret chỉ lưu ở máy chủ.

## 3. Ma trận quyền

Module tuỳ chọn `customers`/`appointments` hiện có màn admin, mặc định tắt. Khách dùng
`customer.view`/`customer.edit`; CSV cần thêm `customer.export` và được audit. Tài nguyên
dùng `resource.view`/`resource.manage`, lịch hẹn dùng `appointment.view`/`appointment.edit`.
API vẫn kiểm tenant/chi nhánh, module và phiên bản cho thay đổi; realtime lịch hẹn chỉ gửi
ID cho kết nối có quyền. Xem trước/đổi ngành cần `settings.manage`; áp dụng cần step-up,
không xoá dữ liệu hay bỏ qua quyền module.

Luồng mới: POS/phục vụ xác nhận QR cần `qr_ordering.confirm` và `order.view` để đọc
chi tiết. Màn ca và API thu tiền chỉ dùng ca riêng; web **Ca làm việc** (lịch sử
ca, đếm mù khi ca còn mở) cần `shift.view_all`; web **Máy in** cần `printer.manage`, **Gọi món QR**
cần `qr_ordering.manage`. Thu tiền mặt cần `payment.collect` + `shift.open`; báo cáo web cần
`report.view`, xuất CSV cần thêm `report.export`. Phiếu thu/chi có duyệt vẫn chưa có UI.

⚠ = quyền nhạy cảm: hành động ghi audit; các thao tác tiền/kho cần **người duyệt khác
người thực hiện** (four-eyes, được ràng buộc ở DB).

| Quyền                             | Module       | ⚠   | owner | manager | cashier | waiter | kitchen |
| --------------------------------- | ------------ | --- | ----- | ------- | ------- | ------ | ------- |
| `dashboard.view`                  | core         |     | ✓     | ✓       |         |        |         |
| `settings.manage`                 | core         | ⚠   | ✓     |         |         |        |         |
| `staff.manage`                    | core         | ⚠   | ✓     | ✓       |         |        |         |
| `role.manage`                     | core         | ⚠   | ✓     |         |         |        |         |
| `branch.manage`                   | core         | ⚠   | ✓     |         |         |        |         |
| `device.manage`                   | core         | ⚠   | ✓     | ✓       |         |        |         |
| `module.configure`                | core         | ⚠   | ✓     |         |         |        |         |
| `text.customize`                  | core         |     | ✓     | ✓       |         |        |         |
| `audit.view`                      | core         |     | ✓     | ✓       |         |        |         |
| `insight.view`                    | core         |     | ✓     | ✓       |         |        |         |
| `customer.view`                   | customers    |     | ✓     | ✓       |         |        |         |
| `customer.edit`                   | customers    |     | ✓     | ✓       |         |        |         |
| `customer.export`                 | customers    | ⚠   | ✓     | ✓       |         |        |         |
| `resource.view`                   | appointments |     | ✓     | ✓       |         |        |         |
| `resource.manage`                 | appointments |     | ✓     | ✓       |         |        |         |
| `appointment.view`                | appointments |     | ✓     | ✓       |         |        |         |
| `appointment.edit`                | appointments |     | ✓     | ✓       |         |        |         |
| `menu.view`                       | menu         |     | ✓     | ✓       | ✓       | ✓      | ✓       |
| `menu.manage`                     | menu         |     | ✓     | ✓       |         |        |         |
| `menu.toggle_availability`        | menu         |     | ✓     | ✓       | ✓       |        | ✓       |
| `order.view`                      | orders       |     | ✓     | ✓       | ✓       | ✓      | ✓       |
| `order.create`                    | orders       |     | ✓     | ✓       | ✓       | ✓      |         |
| `order.update`                    | orders       |     | ✓     | ✓       | ✓       | ✓      |         |
| `order.split_merge`               | orders       |     | ✓     | ✓       | ✓       |        |         |
| `order.void_item`                 | orders       | ⚠   | ✓     | ✓       |         |        |         |
| `order.discount`                  | orders       | ⚠   | ✓     | ✓       |         |        |         |
| `table.view`                      | tables       |     | ✓     | ✓       | ✓       | ✓      |         |
| `table.manage`                    | tables       |     | ✓     | ✓       |         |        |         |
| `table.transfer`                  | tables       |     | ✓     | ✓       | ✓       | ✓      |         |
| `payment.collect`                 | payments     |     | ✓     | ✓       | ✓       |        |         |
| `payment.refund`                  | payments     | ⚠   | ✓     | ✓       |         |        |         |
| `payment.confirm_manual_transfer` | vietqr       | ⚠   | ✓     | ✓       |         |        |         |
| `printer.manage`                  | printing     |     | ✓     | ✓       |         |        |         |
| `kitchen.view`                    | kitchen      |     | ✓     | ✓       | ✓       | ✓      | ✓       |
| `kitchen.update_status`           | kitchen      |     | ✓     | ✓       |         |        | ✓       |
| `payout_account.manage`           | vietqr       | ⚠   | ✓     |         |         |        |         |
| `shift.open`                      | shifts       |     | ✓     | ✓       | ✓       |        |         |
| `shift.close`                     | shifts       |     | ✓     | ✓       | ✓       |        |         |
| `shift.view_all`                  | shifts       |     | ✓     | ✓       |         |        |         |
| `cash_voucher.create`             | shifts       | ⚠   | ✓     | ✓       | ✓       |        |         |
| `cash_voucher.approve`            | shifts       | ⚠   | ✓     | ✓       |         |        |         |
| `report.view`                     | reports      |     | ✓     | ✓       |         |        |         |
| `report.export`                   | reports      | ⚠   | ✓     | ✓       |         |        |         |
| `inventory.view`                  | inventory    |     | ✓     | ✓       |         |        |         |
| `inventory.manage`                | inventory    |     | ✓     | ✓       |         |        |         |
| `inventory.adjust`                | inventory    | ⚠   | ✓     | ✓       |         |        |         |
| `qr_ordering.manage`              | qr_ordering  |     | ✓     | ✓       |         |        |         |
| `qr_ordering.confirm`             | qr_ordering  |     | ✓     | ✓       | ✓       | ✓      |         |
| `einvoice.issue`                  | einvoice     | ⚠   | ✓     | ✓       | ✓       |        |         |
| `einvoice.configure`              | einvoice     | ⚠   | ✓     |         |         |        |         |

## 4. Quyền được tính thế nào (mỗi request)

```
quyền hiệu lực = (quyền của các vai trò của user) ∩ (quyền thuộc module đang bật của tenant)
truy cập route  = route có khai báo quy tắc  ∧  module của route đang bật
                  ∧ đủ quyền  ∧  chi nhánh trong URL thuộc chi nhánh được phép
```

- Tắt một module ⇒ mọi quyền của module đó mất hiệu lực ngay ở API, không chỉ ẩn menu.
- Route không khai báo quy tắc truy cập ⇒ **bị từ chối** (fail-closed; có test liệt kê
  mọi route và danh sách route công khai được phép).
- Chi nhánh: RLS ở DB lọc thêm một lớp (`app.branch_allowed()`), kể cả khi code API sai.
- Giao diện (web/app) ẩn mục không có quyền chỉ để **dễ dùng**; quyết định cuối cùng
  luôn ở API + DB.
