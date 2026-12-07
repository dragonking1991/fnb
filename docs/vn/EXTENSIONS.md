# Hướng mở rộng đáng làm

Ưu tiên: **P1** nên làm ngay sau MVP · **P2** tạo khác biệt/tăng gói · **P3** khi có quy mô.
Công sức: S (≤ 1 tuần) · M (2–3 tuần) · L (> 1 tháng). Mỗi mục nên là **một module** trong
catalog để quán tự bật/tắt và tính vào gói cước (xem [MODULES.md](MODULES.md)).

## 1. Vận hành tại quán

| Ưu tiên | Mở rộng                                                                                                             | Giá trị                                           | Công sức | Ghi chú kỹ thuật / bảo mật                                                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1      | **Ghép thiết bị + chế độ kiosk** (mã kích hoạt 10 số, khoá riêng mỗi thiết bị, thu hồi từ xa, MDM/kiosk cho tablet) | Chống dùng trộm tài khoản, quản lý thiết bị mất   | M        | Ghép thiết bị, khoá riêng, ràng buộc phiên và thu hồi đã có; Play Integrity / App Attest, MDM/kiosk cho tablet còn lại                                                      |
| P1      | **Offline-first** (DB cục bộ, hàng đợi sự kiện ký số, đối soát)                                                     | Không mất đơn khi rớt mạng                        | L        | Bảng `device_events` (seq, append-only) đã sẵn; ký Ed25519 theo khoá thiết bị                                                                                               |
| P1      | Máy in Bluetooth/USB, SDK Sunmi/iMin (in tiếng Việt có dấu bằng raster đã có từ Sprint 3.2)                         | Hoá đơn đẹp, hỗ trợ máy POS Android phổ biến ở VN | M        | Giữ bộ lọc byte điều khiển; MethodChannel cho SDK hãng                                                                                                                      |
| P2      | **Trạm in dự phòng** (2 tablet, tự chuyển khi một máy tắt)                                                          | Không gián đoạn giờ cao điểm                      | M        | Bầu "leader" qua presence realtime; job in idempotent                                                                                                                       |
| P2      | **Đặt bàn & hàng chờ**, nhắn Zalo/SMS                                                                               | Tăng lấp đầy bàn                                  | M        | Mã hoá/băm SĐT; giới hạn gửi tin chống spam                                                                                                                                 |
| P2      | Chấm công, chia tip                                                                                                 | Giảm việc tay                                     | M        | Chống chấm hộ: gắn thiết bị quán + vị trí mạng                                                                                                                              |
| P1      | **Nút "Mở cài đặt"** khi quyền micro bị chặn; **giữ bản nháp gọi món** khi app bị đóng/rớt mạng                     | Không phải nói lại, không mất món đã đọc          | S        | Nháp lưu cục bộ, hết hạn theo ca; `Idempotency-Key` sẵn có nên gửi lại không tạo đơn trùng                                                                                  |
| P2      | **Tên gọi riêng của món cho giọng nói** ("nâu đá" = "cà phê sữa đá", tên tắt của quán)                              | Nhận dạng đúng món hơn ở quán đông, ồn            | S        | Cột `products.voice_aliases` có trần số lượng/độ dài; bộ phân tích đã có bảng đồng nghĩa chung ("cafe" = "cà phê"); đưa vào gợi ý cụm từ (phrase biasing) ở nền tảng hỗ trợ |
| P2      | **Nhận dạng giọng nói trên cloud** (gói cao) cho máy yếu, quán rất ồn                                               | Chính xác hơn, không phụ thuộc máy khách          | M        | Âm thanh rời thiết bị → cần đồng ý rõ ràng, không lưu, chọn vùng dữ liệu (Nghị định 13/2023); tính phí theo phút, giới hạn theo quán                                        |
| P3      | **Bếp tự chọn giọng/ngôn ngữ đọc**, ngưỡng "món trễ" theo quán (mặc định 10′/20′)                                   | Hợp với bếp từng quán                             | S        | Thêm cài đặt module `kitchen` có giới hạn min/max; giọng đọc lưu theo thiết bị                                                                                              |
| P3      | Bump bar KDS, phân trạm bếp, thống kê thời gian chế biến                                                            | Bếp nhanh hơn                                     | S        | Dựa `kitchen.ticket` / `kitchen.item_updated` và `PATCH …/kitchen/items` sẵn có; thống kê cần lưu thời điểm chuyển trạng thái (hiện chưa lưu)                               |
| P1      | **Ảnh món** cho thực đơn QR và màn gọi món                                                                          | Khách chọn nhanh hơn, tăng giá trị đơn            | M        | Tải lên qua URL ký ngắn hạn, bucket riêng tư; server mã hoá lại ảnh (bỏ EXIF, chặn SVG/HTML), giới hạn dung lượng + kích thước; phục vụ qua CDN có cache                    |
| P2      | **Tự mở bán lại mỗi ngày** theo giờ mở cửa của chi nhánh                                                            | Không quên bật lại món đã hết hôm trước           | S        | Job theo `branches.timezone`, idempotent; ghi audit là hệ thống; quán bật/tắt trong cài đặt module `menu`                                                                   |
| P2      | **Tên món song ngữ** (vi/en) cho khách du lịch                                                                      | Khách nước ngoài tự gọi được                      | M        | Bảng tên theo ngôn ngữ, kiểm tra như `tenant_texts` (không HTML, trần độ dài); thiếu bản dịch ⇒ dùng tên gốc                                                                |
| P2      | **Nói cả tuỳ chọn** ("hai trà sữa size L ít đá")                                                                    | Gọi món bằng giọng nói trọn vẹn hơn               | S        | Bộ phân tích khớp tên tuỳ chọn trong nhóm của món; nhóm bắt buộc chưa rõ ⇒ dòng **Cần kiểm tra**                                                                            |
| P3      | **Web QR tự cập nhật** khi món hết/đổi giá                                                                          | Khách không chọn phải món vừa hết                 | S        | Phòng realtime công khai theo bàn chỉ phát `menu.changed` (không kèm dữ liệu); giới hạn kết nối theo IP                                                                     |

## 2. Doanh thu & khách hàng

| Ưu tiên | Mở rộng                                                             | Giá trị                   | Công sức | Ghi chú                                                                               |
| ------- | ------------------------------------------------------------------- | ------------------------- | -------- | ------------------------------------------------------------------------------------- |
| P1      | **Thanh toán VietQR tại bàn** trên trang QR, màn hình phụ cho khách | Giảm thời gian thanh toán | S        | Dùng lại payment intent; khoá `payments.*` không cho sửa chữ                          |
| P2      | **Khách hàng thân thiết & voucher**                                 | Giữ chân khách, tăng gói  | M        | Không lưu SĐT thô (hash + salt theo tenant); chống lạm dụng voucher (giới hạn, audit) |
| P2      | **Kết nối GrabFood/ShopeeFood/BeFood** (đồng bộ thực đơn, nhận đơn) | Gom đơn về một chỗ        | L        | Webhook đối tác: HMAC + allowlist IP như SePay/Casso                                  |
| P2      | Quy tắc giá: combo, giờ vàng, giá theo kênh                         | Tăng doanh thu            | M        | Vẫn tính ở server/DB, client không gửi giá                                            |
| P3      | Đặt trước/mang đi online (tái dùng order-web)                       | Kênh bán mới              | M        | Rate-limit + xác minh SĐT/OTP                                                         |

## 3. Quản trị & dữ liệu

| Ưu tiên | Mở rộng                                                         | Giá trị                    | Công sức | Ghi chú                                                               |
| ------- | --------------------------------------------------------------- | -------------------------- | -------- | --------------------------------------------------------------------- |
| P1      | **Thu phí thuê bao tự phục vụ** (dùng thử, nâng/hạ gói)         | Tự động hoá doanh thu SaaS | M        | `tenants.plan` chỉ đổi qua `fnb_platform` (API không có quyền UPDATE) |
| P2      | Báo cáo đa chi nhánh nâng cao (giỏ hàng, giờ cao điểm, so sánh) | Chủ chuỗi ra quyết định    | M        | Read replica/OLAP; xuất CSV an toàn công thức                         |
| P2      | Xuất kế toán (MISA, Fast), hoá đơn điện tử hàng loạt            | Giảm việc kế toán          | M        | Adapter allowlist host, timeout, parser XML an toàn                   |
| P3      | API đối tác + webhook gửi đi có ký HMAC                         | Hệ sinh thái               | L        | API key theo phạm vi, xoay vòng, rate-limit theo key                  |

## 4. Nền tảng kỹ thuật

| Ưu tiên | Mở rộng                                                                     | Giá trị                 | Công sức   | Ghi chú                                                |
| ------- | --------------------------------------------------------------------------- | ----------------------- | ---------- | ------------------------------------------------------ |
| P1      | **E2E tests** (Playwright cho web, `integration_test` cho Flutter) trong CI | Bắt lỗi luồng chính     | M          | Chạy headless, dữ liệu seed riêng                      |
| P1      | **Quan sát**: OpenTelemetry, Sentry (lọc PII), SLO + cảnh báo               | Phát hiện sự cố sớm     | M          | Không log token/URL chứa mã QR (đã dùng route pattern) |
| P2      | Gói UI dùng chung cho 2 app Next (`@fnb/ui`) + Storybook/visual test        | Đồng nhất giao diện     | M          | Tailwind v4 `@source` tới package                      |
| P2      | Sinh OpenAPI từ contract zod → client có kiểu, contract test                | Tích hợp đối tác dễ     | S          |                                                        |
| P2      | Cache principal ở Redis (vô hiệu theo `config_version`)                     | Giảm tải DB mỗi request | S          | Giữ thu hồi tức thì khi khoá user                      |
| P3      | Feature flag theo tenant (gói "beta"), triển khai dần                       | Ra mắt an toàn          | S          | Mở rộng catalog module                                 |
| P3      | Thêm ngôn ngữ (ko, zh, ja cho khu du lịch)                                  | Mở thị trường           | S/ngôn ngữ | Xem [I18N.md](I18N.md)                                 |

## 5. Bảo mật & tuân thủ

| Ưu tiên | Mở rộng                                                                  | Ghi chú                                               |
| ------- | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| P1      | **MFA (TOTP/passkey)** cho chủ quán/quản lý; xác thực lại khi thao tác ⚠ | Step-up auth cho đổi STK, vai trò, xuất báo cáo       |
| P1      | **Đổi tài khoản nhận tiền: xác minh 2 bước + chờ 24h + thông báo**       | Chặn tráo STK (H2)                                    |
| P2      | Phát hiện bất thường: huỷ món/giảm giá/chênh lệch két theo nhân viên     | Cảnh báo cho chủ quán                                 |
| P2      | Certificate pinning, App Attest/Play Integrity                           | Khi domain API cố định                                |
| P2      | Xuất/xoá dữ liệu theo yêu cầu, chính sách lưu trữ                        | Tuân thủ quy định bảo vệ dữ liệu cá nhân của Việt Nam |
| P3      | Lưu audit sang kho WORM, ký chuỗi băm                                    | Chống chối bỏ                                         |
