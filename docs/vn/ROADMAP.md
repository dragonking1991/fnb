# Lộ trình triển khai (ROADMAP)

> Bám theo ý tưởng trong [`note.md`](../note.md): **Giai đoạn 1 (MVP) bán được hàng
> và chốt được tiền** trong ~8 tuần; **Giai đoạn 2** giữ chân khách và nâng gói cước.
> Bộ khung hiện tại (Giai đoạn 0) đã dựng sẵn phần móng: bảo mật, đa tenant,
> module bật/tắt, tuỳ chỉnh văn bản, đa ngôn ngữ, giao diện sáng/tối.

Ký hiệu: ✅ đã có trong khung · 🟡 có móng (schema/contract/API một phần) · ⬜ chưa làm.

---

## Giai đoạn 0 — Nền móng (đã xong trong bộ khung)

| Hạng mục                                                                                                          | Trạng thái | Ở đâu                                        |
| ----------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------- |
| Monorepo pnpm + Turborepo, chính sách supply-chain (release age, trust policy, build allowlist)                   | ✅         | `pnpm-workspace.yaml`, `turbo.json`          |
| Contract dùng chung: quyền, vai trò, module, DTO (zod), mã lỗi                                                    | ✅         | `packages/contracts`                         |
| i18n vi/en + override theo tenant (khoá nhạy cảm bị khoá)                                                         | ✅         | `packages/i18n`                              |
| Design tokens sáng/tối (WCAG AA) → CSS + Dart                                                                     | ✅         | `packages/design-tokens`, `tools/codegen`    |
| API NestJS: auth (Argon2id, JWT 15', refresh xoay vòng + phát hiện tái sử dụng), RLS đa tenant, guard fail-closed | ✅         | `apps/api`                                   |
| Module bật/tắt + phụ thuộc + gói cước; tuỳ chỉnh văn bản                                                          | ✅         | `/v1/settings/modules`, `/v1/settings/texts` |
| Đơn hàng (giá do server tính), idempotency, VietQR (EMVCo), webhook SePay/Casso, khớp giao dịch                   | ✅         | `apps/api/src/modules/{orders,payments}`     |
| Realtime (Socket.io, phòng do server gán)                                                                         | ✅         | `apps/api/src/modules/realtime`              |
| Gọi món QR tại bàn (web khách)                                                                                    | ✅         | `apps/order-web`                             |
| Web quản trị: đăng nhập, tổng quan, tính năng, văn bản                                                            | ✅         | `apps/admin-web`                             |
| App Flutter: đăng nhập, chọn chế độ thiết bị, điều hướng theo module, sơ đồ bàn, cài đặt, máy in LAN              | ✅         | `apps/mobile`                                |
| Ca/thu chi, kho BOM, hoá đơn điện tử, đồng bộ offline: **schema + ràng buộc DB**                                  | 🟡         | `apps/api/db/migrations/0003-0004`           |
| CI: lint, typecheck, test, integration (Postgres + Valkey), Flutter, CodeQL, dependency review, gitleaks          | ✅         | `.github/workflows`                          |

---

## Giai đoạn 1 — MVP "bán được hàng & chốt được tiền" (8 tuần)

Mỗi sprint 2 tuần. Mỗi tính năng phải đạt **Definition of Done** (cuối tài liệu).

### Sprint 1 (tuần 1–2) — Thiết lập quán

| #      | Việc                                                                                    | Bề mặt                                       | Ghi chú kỹ thuật                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------ | --------------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1 ✅ | CRUD nhân viên, gán vai trò, chi nhánh được phép; tự đổi mật khẩu                       | Admin web                                    | `staff.manage`; chỉ quản lý người có quyền ⊆ mình và trong chi nhánh của mình (không tự sửa mình); khoá thay vì xoá → đăng xuất mọi thiết bị ngay; đổi vai trò/chi nhánh có hiệu lực từ request kế tiếp, app tự nối lại realtime; luôn còn ≥ 1 chủ quán                                                                                                                                                                                                                                                                                                                                                                           |
| 1.2 ✅ | Vai trò tuỳ chỉnh (nhân bản từ vai trò mẫu)                                             | Admin web                                    | `role.manage`; vai trò mẫu chỉ đọc (khoá cả ở DB, `0006`); cấp quyền ⚠ hoặc đặt lại mật khẩu người khác cần nhập lại mật khẩu (5′/phiên, chung bộ đếm khoá đăng nhập); tên không trùng, không giả tên vai trò mẫu                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 1.3 ✅ | Chi nhánh, khu vực, sơ đồ bàn; in/xoay vòng mã QR bàn                                   | Admin web                                    | `branch.manage` (chỉ người phụ trách mọi chi nhánh), `table.manage` (trong chi nhánh của mình); đóng chi nhánh/xoay QR cần nhập lại mật khẩu; chi nhánh đã đóng thì DB chặn đơn/ca/phiên bàn mới (`0007`); token QR mã hoá AES-GCM để in lại không cần xoay, xoay vòng = QR cũ vô hiệu ngay; mỗi lần xuất QR ghi audit; app tự tải lại khi sơ đồ đổi (`floor.changed`)                                                                                                                                                                                                                                                            |
| 1.4 ✅ | Thực đơn: danh mục, món, tuỳ chọn (size/topping), giá theo chi nhánh, bật/tắt "hết món" | Admin web + app (POS, Phục vụ, Bếp) + web QR | `menu.manage`: thực đơn là **một danh sách cho cả quán**, chỉ người phụ trách mọi chi nhánh mới sửa (API + trigger DB `0009`); quản lý chi nhánh đặt giá riêng cho chi nhánh của mình. Nhóm tuỳ chọn dùng chung với quy tắc chọn tối thiểu/tối đa; tên và giá của dòng món, tuỳ chọn do DB chép từ thực đơn, quy tắc nhóm kiểm khi commit. `menu.toggle_availability`: báo hết từng món/tuỳ chọn theo chi nhánh trên web quản trị và màn **Hết món** của app; mọi màn cập nhật ngay (`menu.changed`), API từ chối đơn có món/tuỳ chọn đã hết. Mọi thay đổi ghi audit (`menu.*`, kể cả giá cũ → mới). Ảnh món: để sau (EXTENSIONS) |
| 1.5 ✅ | Ghép thiết bị bằng mã kích hoạt 10 số do quản lý tạo                                    | Admin web + App                              | `device.manage`; mã HMAC-SHA-256 hết hạn sau 10 phút, chỉ trả một lần; giới hạn thử theo IP và theo tenant; app giữ khoá thiết bị ngẫu nhiên trong Keychain/Keystore; đăng nhập, chi nhánh và surface bị ràng buộc vào thiết bị; thu hồi kết thúc mọi phiên ngay                                                                                                                                                                                                                                                                                                                                                                  |
| 1.6    | Màn "Nhật ký hoạt động" (audit)                                                         | Admin web                                    | `audit.view`; đã có bảng append-only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

**Nghiệm thu:** chủ quán tự dựng 1 quán 2 chi nhánh, 20 món, 15 bàn, 5 nhân viên trong < 30 phút, không cần hỗ trợ.

### Sprint 2 (tuần 3–4) — Gọi món realtime

| #      | Việc                                                                                                                                                                       | Bề mặt                        | Ghi chú kỹ thuật                                                                                                                                                                                                                                                                                                                               |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 ✅ | Mở bàn → màn gọi món (lưới món, tìm kiếm, tuỳ chọn, ghi chú) → gửi bếp                                                                                                     | POS + Waiter                  | Chạm bàn → lưới món theo danh mục, tìm kiếm, ghi chú, xem lại rồi gửi (Idempotency-Key mỗi lần gửi; giá luôn do server tính). Món có tuỳ chọn mở sheet chọn size/topping (nhóm bắt buộc được chọn sẵn, tuỳ chọn đã hết không chọn được); cùng món cùng tuỳ chọn gộp một dòng; tuỳ chọn vừa hết ⇒ dòng bị đánh dấu để chọn lại rồi mới gửi được |
| 2.2    | Chuyển bàn, gộp bàn, tách hoá đơn                                                                                                                                          | POS                           | `order.split_merge`, `table.transfer`; khoá phiên bản đơn (`version`) chống ghi đè                                                                                                                                                                                                                                                             |
| 2.3    | Huỷ món / giảm giá có duyệt                                                                                                                                                | POS                           | ⚠ `order.void_item`, `order.discount`; người duyệt ≠ người yêu cầu; ghi audit                                                                                                                                                                                                                                                                  |
| 2.4 ✅ | Màn bếp (KDS): phiếu theo thời gian thực, đổi trạng thái, cảnh báo phiếu lâu                                                                                               | KDS                           | `kitchen.view` / `kitchen.update_status`; mỗi bàn một ô, chờ lâu nhất đứng trước; tuổi phiếu theo màu + icon (≥ 10′ vàng, ≥ 20′ đỏ); hoàn tác 5 s, "Đã ra món" chỉ gửi khi hết hạn hoàn tác; nối lại mạng thì tự tải lại, tải lỗi thì báo đang xem dữ liệu cũ                                                                                  |
| 2.5 ✅ | Xác nhận yêu cầu gọi món QR                                                                                                                                                | POS + Waiter                  | Hàng chờ tối đa 50 đơn, xem lại món/tuỳ chọn/ghi chú rồi xác nhận; `qr_ordering.confirm` + `order.view`; khoá đơn và kiểm phiên bản, retry cùng Idempotency-Key không gửi bếp/in lại; tự tải lại sau reconnect                                                                                                                                 |
| 2.6 ✅ | **Gọi món bằng giọng nói**: nhân viên (app) hoặc khách (web QR) đọc món + ghi chú → kiểm tra, sửa → gửi; bếp chạm bàn để **nghe máy đọc phiếu**, hoặc bật tự đọc phiếu mới | POS + Waiter + khách QR + KDS | Module `voice_ordering`. Nhận dạng giọng nói trên điện thoại/trình duyệt, chỉ **chữ** (≤ 500 ký tự) tới API dựng **đơn nháp** theo thực đơn thật (không lưu, không tạo đơn); đơn chỉ được tạo khi người dùng bấm gửi qua API đơn hàng thường. Chống ồn nhiều lớp. Xem [ADR 0008](adr/0008-voice-ordering.md)                                   |

**Nghiệm thu:** 3 thiết bị (POS, waiter, KDS) cùng chi nhánh thấy thay đổi < 1 giây; mất mạng 30 s không mất đơn.

### Sprint 3 (tuần 5–6) — In ấn & thanh toán

| #      | Việc                                                                                                             | Bề mặt          | Ghi chú kỹ thuật                                                                                                                                                              |
| ------ | ---------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1    | Trạm in (Print Hub) trên POS: nhận `print.job`, định tuyến bếp/bar theo danh mục, in lại có đánh dấu "IN LẠI #n" | POS             | Chỉ IP nội bộ + cổng 9100; lọc byte điều khiển (đã có `EscPosBuilder`)                                                                                                        |
| 3.2    | Mẫu hoá đơn 58/80 mm; in tiếng Việt có dấu bằng raster                                                           | POS             | Hiện in ASCII bỏ dấu; raster là bước nâng cấp                                                                                                                                 |
| 3.3 🟡 | Thanh toán tiền mặt, nhiều hình thức trong 1 đơn                                                                 | POS             | API thu toàn bộ số dư còn thiếu vào ca của người thu, tính tiền thối, chống thu lặp; chỉ giải phóng bàn khi hết lượt chưa thanh toán. Còn màn thu tiền và thanh toán chia nhỏ |
| 3.4    | VietQR động: hiển thị QR đúng số tiền, tự xác nhận qua webhook                                                   | POS + màn khách | Intent hết hạn, khớp số tiền/phiên bản đơn; giao dịch lệch → hàng chờ duyệt                                                                                                   |
| 3.5    | Tài khoản nhận tiền (payout) có xác minh 2 bước                                                                  | Admin web       | ⚠ `payout_account.manage`; chống tráo STK (H2)                                                                                                                                |

**Nghiệm thu:** chuyển khoản đúng nội dung được xác nhận tự động < 5 s; sai số tiền không bao giờ tự đóng đơn.

### Sprint 4 (tuần 7–8) — Giao ca, báo cáo, sẵn sàng bán

| #      | Việc                                                                                                                   | Bề mặt            | Ghi chú kỹ thuật                                                                                                                                                                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1 ✅ | Mở/đóng ca, kiểm két "mù" (nhập số đếm trước khi xem số dự kiến)                                                       | POS               | Màn ca riêng của nhân viên; chỉ trả số dự kiến sau commit số đếm; ca đóng bất biến; DB khoá ca để thu tiền đồng thời không làm lệch số dự kiến (`0011`)                                                                                                                                |
| 4.2    | Phiếu thu/chi có duyệt                                                                                                 | POS + Admin       | ⚠ `cash_voucher.approve`                                                                                                                                                                                                                                                               |
| 4.3 🟡 | Báo cáo: thu ròng theo ngày/ca/phương thức, món bán chạy; xuất CSV an toàn                                             | Admin + Owner app | Admin web đã có bộ lọc chi nhánh/ngày (1–93 ngày), dùng múi giờ chi nhánh, cùng snapshot DB; CSV cần `report.export`, ghi audit, chống formula injection. Thu ròng dựa trên ngày giao dịch, không phải doanh thu kế toán; món bán chạy dựa trên ngày đóng đơn đã trả đủ. Còn Owner app |
| 4.4    | App chủ quán: tổng quan realtime                                                                                       | Owner app         | Chỉ đọc                                                                                                                                                                                                                                                                                |
| 4.5    | Vận hành: backup PITR, giám sát (logs, metrics, alert), rate-limit theo môi trường, kiểm thử tải 50 quán × 10 thiết bị | Hạ tầng           | Xem ARCHITECTURE §Triển khai                                                                                                                                                                                                                                                           |
| 4.6    | Tài liệu hướng dẫn, dữ liệu mẫu, phát hành store nội bộ (TestFlight / Internal testing)                                | Tất cả            | Ký bản phát hành bằng khoá trong secret manager                                                                                                                                                                                                                                        |

**Nghiệm thu (đi chào bán):** 2 quán thí điểm chạy 2 tuần liên tục, không lệch tiền cuối ca do lỗi phần mềm.

---

## Giai đoạn 2 — Giữ chân khách & nâng gói (tuần 9–16)

| Ưu tiên | Tính năng                                                                  | Móng sẵn có                                              | Việc chính                                                              |
| ------- | -------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1       | **Kho & định lượng (BOM)**: nhập kho, tự trừ nguyên liệu, cảnh báo sắp hết | Sổ kho append-only, công thức có phiên bản, view tồn kho | Màn nhập/xuất/kiểm kê; trừ kho khi đơn `paid`; four-eyes cho điều chỉnh |
| 2       | **QR tại bàn nâng cao**: ảnh món, thanh toán VietQR tại bàn, gọi nhân viên | Web khách + rate-limit theo bàn                          | Ảnh qua CDN; VietQR intent cho khách                                    |
| 3       | **Hoá đơn điện tử** (Viettel, VNPT, MISA)                                  | Bảng einvoice, khoá đơn sau khi xuất                     | Adapter từng nhà cung cấp; hàng đợi gửi lại; chống SSRF/XML             |
| 4       | **Offline-first hoàn chỉnh**                                               | Bảng `device_events` (seq, append-only)                  | DB cục bộ trên app; ký sự kiện bằng khoá thiết bị; đối soát xung đột    |
| 5       | Khách hàng thân thiết, voucher                                             | —                                                        | Xem EXTENSIONS                                                          |

---

## Giai đoạn 2B — Nền tảng đa ngành (song song/sau Giai đoạn 2, ~12 tuần)

Mục tiêu: giữ ~80% mã dùng chung (lịch hẹn, khách hàng, thu chi, nhắc hẹn, báo tin nhắn),
chỉ ~20% là nghiệp vụ và thuật ngữ riêng từng ngành. Mỗi tài khoản chọn gói ngành khi tạo,
sau đó tự bật/tắt từng module. Thiết kế: [ADR 0009](adr/0009-multi-industry.md).

| Gói ngành                        | Module dùng chung                   | Module đặc thù                                           |
| -------------------------------- | ----------------------------------- | -------------------------------------------------------- |
| Spa / Thẩm mỹ                    | Lịch hẹn, khách, thu chi, nhắc, tin | `treatment_packages` (liệu trình)                        |
| Phòng khám / Nha khoa            | Lịch hẹn, khách, thu chi, nhắc, tin | `patient_records` (hồ sơ bệnh nhân), `recall` (tái khám) |
| PT / Studio Yoga / Pilates       | Lịch hẹn, khách, thu chi, nhắc, tin | `trainer_shifts` (chia ca HLV), `memberships` (gói tập)  |
| Nội thất / Sửa chữa / Agency nhỏ | Khách, thu chi, nhắc, tin           | `quotes`, `project_milestones`, `installment_billing`    |
| FnB (hiện tại)                   | Khách, thu chi, ca, báo cáo         | Thực đơn, bàn, bếp, gọi món QR, giọng nói                |

| #       | Việc                                                                                                               | Bề mặt              | Ghi chú kỹ thuật                                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| M1.1 🟡 | Catalog 3 tầng `core` / `shared` / `vertical`; registry gói ngành (`packages/contracts/src/industries/catalog.ts`) | Contracts + codegen | Đã có catalog và dependency test; còn preset modules thực, UI chọn ngành và kiểm tra CI `if industry`            |
| M1.2 🟡 | Lớp thuật ngữ: gốc → gói ngành → tuỳ chỉnh tài khoản; khoá trung tính `terms.*`                                    | i18n + mọi bề mặt   | Đã nối API config, web, mobile; còn thay thuật ngữ trên giao diện và kiểm tra toàn bộ surface                    |
| M1.3 ⬜ | Chọn ngành khi tạo tài khoản; đổi ngành (nhập lại mật khẩu, không xoá dữ liệu)                                     | Admin web           | Màn xem trước module/thuật ngữ sẽ đổi; audit                                                                     |
| M2.1 ⬜ | `customers`: hồ sơ khách, tag, ghi chú, đồng ý nhận tin                                                            | Admin + App         | SĐT chuẩn hoá + chống trùng; tìm không dấu; quyền xem/sửa/xuất riêng                                             |
| M2.2 ⬜ | `appointments` + `resources`: lịch theo người/phòng/ghế, khung giờ làm, đặt/dời/huỷ, check-in, vắng mặt            | Admin + App         | Chống trùng lịch bằng exclusion constraint `tstzrange` ở DB; múi giờ chi nhánh; realtime `appointment.changed`   |
| M2.3 ⬜ | `cashbook`: sổ thu chi chung (tái dùng `payments`, `cash_vouchers`)                                                | App + Admin         | Phiếu có duyệt (người duyệt ≠ người lập); báo cáo theo danh mục                                                  |
| M3.1 ⬜ | `reminders`: nhắc hẹn tự động theo quy tắc (VD 24 h và 2 h trước)                                                  | Worker              | Job idempotent, giờ yên lặng, huỷ khi lịch đổi                                                                   |
| M3.2 ⬜ | `messaging`: báo tin qua Zalo ZNS / SMS / email / push                                                             | Worker + Admin      | Outbox cùng transaction; mẫu đã duyệt; giới hạn theo tài khoản; từ chối nhận tin; không log nội dung nhạy cảm    |
| M3.3 ⬜ | Cổng đặt lịch online cho khách                                                                                     | Web công khai       | Chỉ lộ khung giờ trống; chống spam (rate-limit, captcha mềm); xác nhận qua tin nhắn                              |
| M4.1 ⬜ | Spa: `treatment_packages` — bán gói N buổi, trừ buổi khi check-in, hạn dùng                                        | App + Admin         | Số buổi còn lại do DB giữ (không âm); hoàn buổi cần duyệt                                                        |
| M4.2 ⬜ | Fitness: `trainer_shifts` (chia ca HLV) + `memberships` (gói buổi/thời hạn, bảo lưu)                               | App + Admin         | Ca HLV dùng `resource_availability`; check-in trừ buổi                                                           |
| M5.1 ⬜ | Phòng khám: `patient_records` + `recall` (nhắc tái khám)                                                           | App + Admin         | Dữ liệu sức khoẻ: mã hoá cột, quyền riêng, audit cả lượt đọc, đồng ý; **rà soát bảo mật riêng trước khi mở bán** |
| M6.1 ⬜ | Dịch vụ: `quotes` (báo giá có phiên bản, khách duyệt qua link) → `project_milestones` → `installment_billing`      | Admin + App + link  | Đợt thu gắn hạng mục; dùng VietQR/MoMo; link khách ký HMAC, hết hạn                                              |

**Nghiệm thu:** tạo mới một tài khoản spa, phòng khám, studio và agency, mỗi cái dùng được
trong < 10 phút với thuật ngữ đúng ngành; mã riêng của gói ngành ≤ 20% số dòng mã tính năng;
mọi test module chạy cả khi module tắt.

---

## Giai đoạn 3 — Mở rộng quy mô (sau tuần 16)

Thu phí thuê bao tự động, cổng đối tác (API key theo phạm vi), SSO cho chuỗi, đa vùng
dữ liệu, kho dữ liệu báo cáo (read replica / OLAP), marketplace module.

---

## Definition of Done (áp dụng cho mọi tính năng)

1. **Contract** trong `packages/contracts` (zod `strictObject`, không nhận giá/tổng tiền từ client).
2. **API**: route có quy tắc truy cập (module + quyền + chi nhánh); test unit + integration
   (gồm cả trường hợp tenant khác, chi nhánh khác, thiếu quyền, module tắt).
3. **DB**: bảng mới có RLS `FORCE` + policy tenant/chi nhánh; ràng buộc tiền/trạng thái ở DB.
4. **UI**: chuỗi qua i18n (vi + en), sáng/tối, trạng thái loading/rỗng/lỗi, a11y (nhãn,
   tương phản, vùng chạm ≥ 44 px), không dùng màu làm tín hiệu duy nhất.
5. **Module**: khai báo trong catalog (+ nav theo surface), chạy `pnpm codegen`.
6. **Bảo mật**: đi qua checklist trong [SECURITY.md](SECURITY.md); hành động nhạy cảm có audit.
7. **CI xanh**: lint, typecheck, test, integration, codegen:check, Flutter, CodeQL.
8. **Tài liệu**: cập nhật doc liên quan (MODULES/ROLES/SECURITY) và ADR nếu có quyết định kiến trúc.
9. **Ưu tiên tốc độ & UX mobile**: đạt ngân sách hiệu năng trong [UX.md §10](UX.md) (mở app
   ≤ 2 s, phản hồi chạm ≤ 100 ms, thao tác chính ≤ 3 chạm, cuộn 60 fps, có dữ liệu cache khi
   mạng chậm); kiểm trên điện thoại Android tầm trung ở chế độ profile, không chỉ trên máy dev.
10. **Đa ngành**: không viết `if industry` trong mã lõi; chữ hiển thị dùng khoá thuật ngữ
    `terms.*` khi khái niệm thay đổi theo ngành; module mới khai báo đúng tầng
    (`core`/`shared`/`vertical`) — xem [ADR 0009](adr/0009-multi-industry.md).
