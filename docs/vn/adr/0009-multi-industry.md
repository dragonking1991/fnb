# ADR 0009 — Nền tảng đa ngành: lõi dùng chung + gói ngành

- Trạng thái: Chấp thuận · Đang triển khai nền tảng catalog và thuật ngữ · Ngày: 2026-12-07

## Bối cảnh

Bộ khung hiện phục vụ FnB. Nhiều ngành dịch vụ nhỏ có cùng khoảng 80% nhu cầu: **lịch hẹn,
khách hàng, thu chi, nhắc hẹn, báo tin nhắn**, cộng nhân viên/vai trò/chi nhánh/thanh toán/báo
cáo đã có. Chỉ khoảng 20% là nghiệp vụ đặc thù và cách gọi tên:

| Ngành                            | Lõi dùng chung                 | Phần đặc thù (gói ngành)                            |
| -------------------------------- | ------------------------------ | --------------------------------------------------- |
| Spa / Thẩm mỹ                    | Lịch hẹn, khách, thu chi, nhắc | **Liệu trình** (gói N buổi, trừ buổi, hạn dùng)     |
| Phòng khám / Nha khoa            | Lịch hẹn, khách, thu chi, nhắc | **Hồ sơ bệnh nhân**, **nhắc tái khám**              |
| PT / Studio Yoga / Pilates       | Lịch hẹn, khách, thu chi, nhắc | **Chia ca HLV**, **gói tập** (buổi/thời hạn)        |
| Nội thất / Sửa chữa / Agency nhỏ | Khách, thu chi, nhắc, tin nhắn | **Báo giá**, **tiến độ hạng mục**, **thu tiền đợt** |
| FnB (hiện tại)                   | Khách, thu chi, ca, báo cáo    | Thực đơn, bàn, bếp, gọi món QR, giọng nói           |

Mỗi tài khoản phải tự chọn và đổi được tổ hợp tính năng, mà không tách thành nhiều sản phẩm
hay rẽ nhánh mã theo ngành.

## Quyết định

1. **Ba tầng module trong cùng catalog** (`packages/contracts/src/modules/catalog.ts`):
   - `core`: nền tảng (tenant, nhân viên, vai trò, chi nhánh, thanh toán, audit, i18n).
   - `shared`: dùng cho mọi ngành — `customers`, `appointments`, `cashbook`, `reminders`,
     `messaging`, cùng `shifts`, `reports` hiện có.
   - `vertical`: nghiệp vụ đặc thù — `treatment_packages`, `patient_records`, `recall`,
     `trainer_shifts`, `memberships`, `quotes`, `project_milestones`, `installment_billing`,
     và các module FnB hiện có (`menu`, `tables`, `kitchen`, `qr_ordering`, …).

   Quy tắc gói cước, phụ thuộc, bật/tắt (`checkModuleToggle`) giữ nguyên cho cả ba tầng; API
   vẫn là nơi thực thi.

2. **Gói ngành (industry preset) là dữ liệu, không phải nhánh mã.** Mỗi ngành là một khai báo
   trong `packages/contracts/src/industries/catalog.ts`: module bật mặc định, cấu hình mặc định
   từng module, gói thuật ngữ, thứ tự điều hướng theo surface, vai trò mẫu, dữ liệu mẫu. Chọn
   khi tạo tài khoản; sau đó chủ tài khoản bật/tắt từng module như hiện nay. Đổi ngành cần
   nhập lại mật khẩu, **không xoá dữ liệu** — module bị tắt chỉ bị ẩn và từ chối ở API. Mã lõi
   **không** có điều kiện `if (industry === …)`; CI kiểm bằng lint/grep.

3. **Thuật ngữ theo ba lớp:** bản dịch gốc (vi/en) → gói thuật ngữ của ngành → tuỳ chỉnh của
   tài khoản (cơ chế text override hiện có). Khoá dùng tên trung tính, ví dụ
   `terms.resource` = "Bàn" / "Giường" / "Ghế nha" / "HLV"; `terms.client` = "Khách" /
   "Bệnh nhân" / "Hội viên"; `terms.site` = "Quán" / "Cơ sở" / "Phòng khám". Khoá nhạy cảm
   (thông báo bảo mật, pháp lý) vẫn bị khoá như hiện nay.

4. **Dữ liệu: bảng lõi tổng quát + bảng riêng của gói ngành, không dùng EAV.**
   - Lõi: `customers`, `resources` (người/phòng/ghế/máy), `resource_availability`,
     `appointments` (chống trùng lịch ở DB bằng exclusion constraint trên `tstzrange` theo
     tài nguyên), `reminder_jobs`, `message_outbox`; thu chi dùng `payments`/`cash_vouchers`.
   - Gói ngành: migration riêng, FK kép `(tenant_id, id)` vào bảng lõi, RLS `FORCE` như mọi
     bảng khác.
   - Trường tuỳ chỉnh (nếu cần): định nghĩa có kiểu (text/số/ngày/lựa chọn), tối đa 20 trường
     mỗi đối tượng, kiểm tra ở API (zod sinh từ định nghĩa) và ở DB; không dùng cho tiền,
     trạng thái hay dữ liệu cần truy vấn báo cáo.

5. **Mã nguồn theo module, đặt cạnh nhau:** API `apps/api/src/modules/<module>`, app
   `apps/mobile/lib/features/<module>`, web `apps/admin-web/src/app/(app)/<route>`. Màn hình
   đăng ký qua registry hiện có (route chưa có màn thì tự ẩn). Surface giữ nguyên
   (`admin`, `pos`, `waiter`, `kds`, `owner`) và đổi tên hiển thị theo thuật ngữ; cổng đặt
   lịch cho khách là web công khai riêng (giống web gọi món QR).

6. **Nhắc hẹn & tin nhắn qua outbox.** Ghi `message_outbox` trong cùng transaction với nghiệp
   vụ; worker gửi qua adapter (Zalo ZNS, SMS, email, push), có idempotency, giờ yên lặng,
   giới hạn tốc độ theo tài khoản, tôn trọng từ chối nhận tin; chỉ gửi mẫu đã duyệt; log
   trạng thái, không lưu nội dung nhạy cảm.

7. **Dữ liệu sức khoẻ là dữ liệu nhạy cảm** (Nghị định 13/2023): hồ sơ bệnh nhân mã hoá cột
   (AES-GCM, khoá ngoài DB, AAD gắn tenant + bản ghi), quyền riêng `patient_record.view` /
   `patient_record.edit`, audit **cả lượt đọc**, có ghi nhận đồng ý, không đưa vào CSV/báo cáo
   chung, không gửi qua tin nhắn.

## Hệ quả

- (+) Một mã nguồn phục vụ nhiều ngành; thêm ngành mới chủ yếu là khai báo preset + thuật ngữ +
  vài module đặc thù.
- (+) Mỗi tài khoản tự lắp tổ hợp tính năng (VD spa có thêm bán lẻ, quán cà phê có thêm đặt
  bàn) mà không cần bản dựng riêng.
- (−) Catalog và ma trận kiểm thử lớn dần: mỗi module phải test với module tắt, tenant khác,
  chi nhánh khác như DoD hiện tại; preset cần test "bật đủ phụ thuộc".
- (−) Thuật ngữ trung tính đòi hỏi kỷ luật đặt khoá i18n; cần kiểm tra mọi khoá `terms.*` có
  bản dịch cho mỗi gói ngành.
- (−) Dữ liệu y tế nâng yêu cầu bảo mật/pháp lý; ngành phòng khám chỉ mở bán sau rà soát bảo
  mật riêng.

## Phương án đã loại

- **Tách sản phẩm theo ngành (fork):** nhân đôi sửa lỗi và bảo mật.
- **EAV/JSON tự do cho mọi thứ:** mất ràng buộc DB, khó báo cáo, dễ lỗi tiền.
- **`if industry` rải trong mã:** khó test, mỗi ngành mới phải sửa lõi.
