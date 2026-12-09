# Bảo mật

> Báo lỗ hổng: gửi riêng tới đội phát triển (email bảo mật của dự án), **không** mở
> issue công khai. Chúng tôi phản hồi trong 72 giờ.

Nguyên tắc: **phòng thủ nhiều lớp**. Mỗi bất biến quan trọng được giữ ở tầng thấp nhất
có thể (ràng buộc DB/RLS → guard API → kiểm tra ở client chỉ để dễ dùng) và có test CI.

## 1. Mô hình mối đe doạ & biện pháp

| #   | Mức | Mối đe doạ                                                                                                                       | Biện pháp đã cài                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Ở đâu                                                                                                                                                                         |
| --- | --- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | 🔴  | Rò dữ liệu chéo tenant/chi nhánh                                                                                                 | Mọi bảng tenant `ENABLE`+`FORCE` RLS; role runtime `fnb_app` `NOBYPASSRLS`, không sở hữu bảng; ngữ cảnh đặt bằng `set_config(…, true)` theo transaction; FK kép `(tenant_id, id)`; policy chi nhánh `RESTRICTIVE`; hàm `SECURITY DEFINER` chỉ trong allowlist, `search_path=''`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `db/migrations/0001`, `infra/database/database.ts`, `test/database.int.test.ts`                                                                                               |
| C2  | 🔴  | Webhook ngân hàng giả/không khớp → tự đóng đơn                                                                                   | HMAC theo tài liệu chính thức (SePay SHA-256 + timestamp ±300 s; Casso V2 SHA-512 JSON sắp khoá); secret mỗi endpoint mã hoá AES-256-GCM (AAD gắn tenant+endpoint); idempotent theo `(tenant, provider, txn_id)`; khớp nghiêm ngặt (chiều tiền vào, STK, mã, hạn, phiên bản đơn, số tiền); lệch → hàng chờ duyệt                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `modules/payments/*`                                                                                                                                                          |
| C3  | 🔴  | Chiếm phòng realtime / giả sự kiện                                                                                               | Chỉ websocket; phòng do server gán từ token + surface + quyền; client không có handler nào; giới hạn 60 gói/phút, 16 KB/gói; ngắt khi token hết hạn; kiểm tra Origin                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `modules/realtime/*`                                                                                                                                                          |
| C4  | 🔴  | Giả mạo dữ liệu đồng bộ offline                                                                                                  | Bảng `device_events` append-only, khoá `(device, seq)`; **ký sự kiện bằng khoá thiết bị: Giai đoạn 2**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `db/migrations/0004`                                                                                                                                                          |
| H1  | 🟠  | Gian lận tiền mặt nội bộ                                                                                                         | Tiền do trigger DB tính (client không gửi giá/tổng); thu thừa bị CHECK chặn; ca đóng bị khoá; kiểm két "mù"; hoàn tiền/phiếu chi/huỷ món/giảm giá cần người duyệt ≠ người làm (CHECK ở DB), người duyệt nhập mật khẩu ngay trên máy, sổ giảm giá append-only; in lại luôn đánh số "IN LẠI #n" và ghi audit; audit append-only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `db/migrations/0003`, `0013`                                                                                                                                                  |
| H2  | 🟠  | Tráo tài khoản nhận tiền / lừa chuyển khoản                                                                                      | Chỉ owner có `payout_account.manage`; QR sinh ở server từ tài khoản đã lưu; khoá `payments.*`, `auth.*`, `errors.*`, `vietqr.*`, `paymentReview.*`, `payoutAccounts.*` không cho tenant sửa chữ (chống chèn "chuyển vào STK…"); văn bản trang khách (`qr.*`, `common.*`) chỉ người có `settings.manage` (chủ quán) được sửa và **không được chứa số tài khoản, số điện thoại hay từ khoá thanh toán** (kiểm ở API khi ghi/đọc và cả trên app); audit ghi giá trị cũ → mới; đổi STK qua 2 bước: yêu cầu (nhập lại mật khẩu) → duyệt trên máy POS/chủ khác, đã ghép trước yêu cầu → chờ 24 giờ, trigger DB quyết định; chuyển khoản lệch vào hàng chờ duyệt, không tự đóng đơn                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `packages/i18n`, `app-config/*`, `payments/*`, `db/migrations/0014`                                                                                                           |
| H3  | 🟠  | Lạm dụng gọi món QR (spam bếp, dò mã bàn)                                                                                        | Token QR 192-bit, tra cứu bằng hash (bản mã chỉ để in lại, xem H8), xoay vòng được; bàn phải do nhân viên mở; mỗi bàn tối đa 5 đơn chờ xác nhận và 10 đơn QR/10′ trong **mọi** cấu hình (kể cả tự xác nhận, không cần mở bàn), các lần gửi của một bàn được tuần tự hoá bằng advisory lock; rate-limit theo **(bàn, IP)** + khoá IP dò token (20 lần sai/10′); giá do server tính; ghi chú được làm sạch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `modules/public-qr/*`, `common/throttle`                                                                                                                                      |
| H4  | 🟠  | Chèn lệnh ESC/POS, SSRF qua máy in LAN                                                                                           | Mọi chữ in đi qua bộ lọc byte điều khiển (ESC/GS/DLE…); chỉ IPv4 RFC 1918 + cổng 9100, cấm hostname; lệnh in do API tạo, máy trạm chỉ nhận khi có `payment.collect` trên POS, mỗi lệnh nhận một lần (DB); app kiểm và làm sạch tài liệu in; raster gửi ảnh, không gửi chữ thô                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `apps/mobile/lib/{core,features}/printing/*`, `modules/printing/*`, `db/migrations/0015`                                                                                      |
| H5  | 🟠  | XSS / prototype pollution qua văn bản tuỳ chỉnh                                                                                  | Override chỉ là văn bản thuần: cấm `<>`, ngoặc nhọn lạ, phải giữ nguyên biến, giới hạn độ dài; kiểm lúc ghi + lúc đọc + ở client; React/Flutter render dạng text; CSP nonce `strict-dynamic`; lint cấm `dangerouslySetInnerHTML`; merge an toàn với `__proto__`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `packages/i18n`, `packages/web-kit`, `apps/*/proxy.ts`                                                                                                                        |
| H6  | 🟠  | Chiếm tài khoản nhân viên/thiết bị                                                                                               | Argon2id; khoá theo tài khoản 5 lần/15′ — lượt thử được giữ chỗ nguyên tử (Redis Lua) **trước** khi kiểm mật khẩu nên gửi song song không lách được + rate-limit IP; so sánh thời gian đồng đều (dummy verify); thông báo lỗi chung; JWT 15′ thuật toán cố định; refresh xoay vòng + phát hiện tái sử dụng (thu hồi cả phiên); web: cookie `__Host-` HttpOnly (BFF), app: Keychain/Keystore                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `modules/auth/*`, `apps/admin-web/src/lib/session.ts`                                                                                                                         |
| H7  | 🟠  | Leo thang đặc quyền qua quản lý nhân viên/vai trò (tự nâng quyền, chiếm tài khoản mạnh hơn, cài tài khoản cửa sau)               | Chỉ gán/tạo vai trò có quyền ⊆ quyền người làm; chỉ quản lý tài khoản yếu hơn và trong chi nhánh của mình, không tự sửa mình; vai trò mẫu bất biến (trigger DB); luôn ≥ 1 chủ quán (advisory lock); cấp quyền ⚠/đặt lại mật khẩu người khác cần **nhập lại mật khẩu** (sudo 5′ theo phiên, sai thì trừ vào bộ đếm khoá đăng nhập); khoá tài khoản/đổi mật khẩu thu hồi phiên + ngắt realtime; mọi thay đổi ghi audit (cũ → mới)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `modules/staff/*`, `modules/auth/step-up.service.ts`, `db/migrations/0006`, `test/staff.int.test.ts`                                                                          |
| H8  | 🟠  | Lộ/lạm dụng mã QR bàn khi in lại; dùng sơ đồ bàn để phá hoặc lách chi nhánh đã đóng                                              | Token bàn lưu hash (để tra cứu) + bản mã AES-256-GCM (khoá ngoài DB, AAD gắn tenant + bàn) nên in lại không cần xoay; bản mã cũ tự bị xoá khi hash đổi (trigger); xuất mã cần `table.manage` + module `qr_ordering`, ghi audit, `no-store`, link in không prefetch; xoay vòng cần nhập lại mật khẩu, mã cũ vô hiệu ngay; URL trong QR chỉ lấy từ `ORDER_WEB_ORIGIN` (https ở production); tên in ra máy in cấm ký tự điều khiển ở DB; trần số lượng chi nhánh/khu vực/bàn (API dưới khoá + trigger); đóng chi nhánh cần nhập lại mật khẩu, DB chặn đơn/ca/phiên bàn mới ở chi nhánh đã đóng                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `modules/floor/*`, `db/migrations/0007`, `apps/admin-web/src/lib/order-web.ts`, `test/floor.int.test.ts`                                                                      |
| M1  | 🟡  | SSRF/XML khi gọi nhà cung cấp hoá đơn điện tử                                                                                    | Schema + interface sẵn; adapter (Giai đoạn 2) phải dùng allowlist host, timeout, parser XML tắt entity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `db/migrations/0004`                                                                                                                                                          |
| M2  | 🟡  | "Tắt module" chỉ ẩn UI                                                                                                           | Guard API loại quyền của module tắt; test liệt kê toàn bộ route                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `common/security/access.guard.ts`                                                                                                                                             |
| M3  | 🟡  | Sửa kho để che thất thoát                                                                                                        | Sổ kho append-only, dấu số lượng theo loại phiếu, four-eyes cho điều chỉnh                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `db/migrations/0004`                                                                                                                                                          |
| M4  | 🟡  | CSV formula injection khi xuất báo cáo                                                                                           | `escapeSpreadsheetCell`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `packages/contracts/src/text.ts`                                                                                                                                              |
| M5  | 🟡  | Hạ tầng (Redis/CORS/headers/proxy)                                                                                               | Redis có mật khẩu, chỉ bind 127.0.0.1 (dev); CORS allowlist; giới hạn body 64 KB; header bảo mật; `TRUST_PROXY` phải liệt kê địa chỉ cụ thể (cấm `true`/số hop); rate-limit chọn bucket theo quy tắc của route — chỉ dùng bucket theo phiên khi JWT đã xác minh chữ ký (header `Authorization` bịa không tạo bucket mới) — cộng giới hạn thô 3000 req/phút/IP cho mọi route                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `bootstrap.ts`, `config/config.ts`, `common/throttle`                                                                                                                         |
| M6  | 🟡  | Giả IP qua `X-Forwarded-For` ở BFF Next.js (lách rate-limit, sai audit)                                                          | BFF chỉ tin mục do proxy của mình ghi (`TRUSTED_PROXY_HOPS`) và gửi **một** IP đã kiểm tra sang API                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `packages/web-kit/src/server.ts`                                                                                                                                              |
| M7  | 🟡  | Đăng xuất hàng loạt khi API quá tải / refresh song song                                                                          | BFF chỉ xoá phiên khi refresh bị từ chối dứt khoát (400/401 không phải race); 429/5xx/mất mạng giữ phiên                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `apps/admin-web/src/proxy.ts`                                                                                                                                                 |
| M8  | 🟡  | Gọi món bằng giọng nói: nghe lén/lộ giọng nói, chèn nội dung độc qua câu nói, spam API dựng đơn nháp, bếp bị đọc to nội dung độc | Nhận dạng giọng nói **trên điện thoại/trình duyệt**; app/web **không ghi âm, không lưu hay gửi âm thanh** — chỉ gửi chữ; giao diện nói rõ giọng nói có thể được Google/Apple xử lý. Micro chỉ mở khi người dùng bấm, tự tắt sau 20 s; `Permissions-Policy: microphone=(self)` **chỉ ở web khách** (web quản trị `microphone=()`, iframe/origin khác không dùng được); Android `RECORD_AUDIO`, iOS có lời giải thích song ngữ cho micro + nhận dạng. Câu nói là dữ liệu không tin cậy: `plainText` ≤ 500 ký tự (bỏ ký tự điều khiển/ẩn, NFC), `strictObject`; bộ phân tích thuần, độ phức tạp có chặn (≤ 200 từ, chỉ mục theo từ đầu), trần phần/dòng theo nhân viên (99/50) hoặc khách (20/≤ 30); **không log, không lưu** câu nói. API nháp **không có tác dụng phụ**: đơn chỉ được tạo khi người dùng kiểm tra rồi gửi qua API đơn hàng (giá do server tính, idempotency, giới hạn QR ở H3). Rate-limit: nhân viên 30/phút; khách 20/phút theo (bàn, IP) + khoá IP dò token; cần module `voice_ordering` (+ `guestVoice` cho khách). Đọc to ở bếp: chữ được làm sạch trước khi đọc (bỏ `<` `>` để engine không hiểu nhầm thành SSML, gộp khoảng trắng, ≤ 3900 ký tự), hàng đợi ≤ 5 phiếu, chỉ thiết bị Bếp & Bar tự đọc, rời màn hoặc tắt module là dừng ngay | `modules/voice/*`, `modules/public-qr/*`, `packages/web-kit/src/{server,speech}.ts`, `apps/mobile/lib/core/speech/*`, `apps/mobile/lib/features/kitchen/kitchen_tickets.dart` |

## 2. Chuỗi cung ứng (supply chain)

- pnpm: chỉ cài bản phát hành ≥ 3 ngày (`minimumReleaseAge`), `trustPolicy: no-downgrade`,
  chặn dependency "lạ" (git/tarball), chỉ cho phép build script trong allowlist, lockfile
  bắt buộc (`--frozen-lockfile`).
- CI vẫn chặn audit mức high/critical. Override `cross-spawn` 7.x bị ảnh hưởng lên `7.1.1`
  vá GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh và GHSA-w3gc-668g-rf8f; không bỏ qua advisory.
- Flutter: `pubspec.lock` được commit; CI chạy `pub get --enforce-lockfile`; ít dependency,
  ưu tiên publisher `flutter.dev`/`dart.dev`.
- GitHub Actions: pin theo **commit SHA**, `permissions: contents: read`,
  `persist-credentials: false`; CodeQL (JS/TS + chính workflow), dependency review (chặn
  mức high+), gitleaks; Dependabot có `cooldown` 7 ngày.
- Build Android dùng cache Gradle chính thức, chỉ nhánh main được ghi cache. Lỗi tải
  dependency tạm thời (429/5xx/timeout) thử lại tối đa 3 lần, chờ 30/60 giây; lỗi biên dịch
  không thử lại. Hết số lần thử vẫn làm CI thất bại; không đổi repository hoặc bỏ kiểm tra
  APK/cold-start. Chạy `pnpm test:ci` để kiểm tra cơ chế retry bằng fixture không cần Android SDK.

## 3. Checklist trước khi lên production

- [ ] TLS mọi nơi (HSTS preload cho domain); web sau reverse proxy/CDN ghi đè
      `X-Forwarded-For`, đặt `TRUSTED_PROXY_HOPS` và `TRUST_PROXY` (API) đúng địa chỉ proxy.
- [ ] Postgres managed: TLS, mã hoá at-rest, PITR, thử khôi phục định kỳ; tài khoản
      `fnb_owner` chỉ dùng cho job migrate.
- [ ] Redis/Valkey managed có TLS + ACL; không mở ra Internet.
- [ ] Secret (JWT, khoá SecretBox, mật khẩu DB) trong secret manager; quy trình xoay khoá.
- [ ] `ORDER_WEB_ORIGIN` (admin web) = origin **https** của web gọi món; để trống thì tắt in mã
      QR. Mã QR đã in là "chìa khoá" của bàn: nghi bị chụp/sao chép thì xoay vòng ngay.
- [ ] Webhook: allowlist IP nhà cung cấp ở WAF — SePay: `172.236.138.20`, `172.233.83.68`,
      `171.244.35.2`, `151.158.108.68`, `151.158.109.79`, `103.255.238.139`, `45.57.137.67`
      (kiểm tra lại danh sách trên tài liệu SePay trước khi áp dụng).
- [ ] Cảnh báo: webhook sai chữ ký, giao dịch `needs_review`, `auth.refresh_reuse_detected`,
      tỉ lệ 401/429 bất thường, lỗi in.
- [ ] App: ký bản phát hành bằng khoá trong secret manager (không dùng debug key);
      `--obfuscate --split-debug-info`; cân nhắc certificate pinning khi có domain cố định.
- [ ] Pentest độc lập trước khi bán rộng; rà soát quyền định kỳ.

## 4. Kết quả rà soát bảo mật (2026-11-27)

Rà soát độc lập toàn bộ code sau khi dựng khung. Không có lỗi CRITICAL/HIGH; 4 lỗi đã sửa,
mỗi lỗi có test tích hợp **fail trên code cũ, pass trên code mới** (`apps/api/test/http.int.test.ts`).

| #   | Mức | Lỗ hổng                                                                                                                                  | Cách sửa                                                                                                                          |
| --- | --- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 🟡  | Gửi `Authorization: Bearer <bịa>` khác nhau mỗi lần ⇒ mỗi request một bucket mới, lách mọi rate-limit công khai (đăng nhập, QR, webhook) | Bucket chọn theo quy tắc route; bucket theo phiên chỉ sau khi xác minh JWT; giới hạn thô theo IP cho mọi route                    |
| 2   | 🟡  | Gửi song song nhiều lần đoán mật khẩu ⇒ tất cả đều đọc "chưa khoá" trước khi ghi lỗi                                                     | Giữ chỗ lượt thử nguyên tử (Lua `INCR`+`EXPIRE`) trước khi kiểm mật khẩu; thành công thì xoá                                      |
| 3   | ⚪  | Giới hạn 5 đơn chờ/phiên bị vượt khi gửi song song; không áp dụng khi tự xác nhận hoặc không cần mở bàn                                  | Advisory lock theo bàn; đếm đơn chờ theo phiên (kể cả không phiên) + 10 đơn QR/10′/bàn mọi trạng thái; index `0005_qr_order_caps` |
| 4   | 🟡  | Quản lý (có `text.customize`) đặt hướng dẫn "chuyển khoản tới STK…" trên trang khách, vượt quyền chỉ chủ quán đổi STK                    | Văn bản trang khách chỉ chủ quán sửa; chặn số tài khoản/số điện thoại/từ khoá thanh toán (TS + Dart); audit giá trị cũ → mới      |

Ghi nhận thêm (không khai thác được):

- `ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE EXECUTE … FROM PUBLIC` (0001) không có tác
  dụng (quyền mặc định theo schema không gỡ được quyền toàn cục của `PUBLIC`). Các hàm helper/
  trigger trong `app` vẫn gọi được bởi mọi role nhưng chạy với quyền của người gọi nên vô hại;
  3 hàm `SECURITY DEFINER` đã bị thu hồi quyền riêng. Siết lại bằng migration khi rà quyền DB.
- `TRUSTED_PROXY_HOPS` mặc định `1` chỉ đúng khi web chạy sau đúng một proxy ghi
  `X-Forwarded-For` (đã có trong checklist §3).

### Rà soát nhân viên & vai trò (Sprint 1)

Không có lỗi CRITICAL/HIGH; 2 lỗi đã sửa, mỗi lỗi có test tích hợp fail trên code cũ, pass
trên code mới (`apps/api/test/staff.int.test.ts`, nhóm "authority boundaries").

| #   | Mức | Lỗ hổng                                                                                                                                                             | Cách sửa                                                                                                                                                                                         |
| --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | 🟡  | Sửa quyền của vai trò tuỳ chỉnh tác động tới mọi người đang giữ vai trò — kể cả nhân viên chi nhánh khác hoặc người nhiều quyền hơn mà người sửa không được quản lý | Chỉ đổi quyền khi mọi người giữ vai trò (trừ chính mình) nằm trong phạm vi quản lý (quyền ⊆ và trong chi nhánh của người sửa); lỗi `role_holders_out_of_reach`; giao diện khoá vai trò kèm lý do |
| 2   | 🟡  | Mở rộng chi nhánh (vd. "tất cả chi nhánh") cho tài khoản có quyền ⚠ không cần nhập lại mật khẩu                                                                     | Mở rộng phạm vi được coi là cấp quyền ⇒ cần xác nhận mật khẩu; thu hẹp thì không                                                                                                                 |

### Rà soát gọi món bằng giọng nói & màn bếp (Sprint 2, 2026-12-02)

Phạm vi: API draft giọng nói (nhân viên và khách QR), API bếp, migration `0008_kitchen_progress`,
contracts, header của web-kit, phần giọng nói trên order-web, công tắc module ở admin, phần
nhận dạng/đọc to/bếp/gọi món trên app. **Không tìm thấy lỗ hổng khai thác được.** Đã kiểm:

- **Chỉ văn bản tới API:** lời đọc ≤ 500 ký tự, schema strict, không lưu, không ghi log; draft
  không có side effect, đơn vẫn đi qua endpoint gọi món thường.
- **Quyền & cô lập:** nhân viên cần `order.create` + module `voice_ordering` + chi nhánh trong
  phạm vi (RLS), 30 lượt/phút; khách cần token QR + module + tuỳ chọn `guestVoice`, 20 lượt/phút,
  giới hạn số món/số lượng như đơn QR; bếp cần `kitchen.view` / `kitchen.update_status` +
  module `kitchen`.
- **Trạng thái bếp do DB giữ (0008):** chỉ cho các bước chuyển hợp lệ; đơn đã thanh toán chỉ đổi
  được trạng thái bếp, không huỷ món; đơn chưa xác nhận không bắt đầu nấu được.
- **Micro:** `Permissions-Policy: microphone=(self)` chỉ trên order-web, các web khác
  `microphone=()`.
- **Nội dung hiện & đọc to:** app kiểm phiếu (id UUID, số lượng, trạng thái) và bỏ ký tự điều
  khiển hướng chữ/ký tự vô hình trước khi hiện và đọc.

Ghi nhận (không khai thác được):

- Draft giọng nói của khách không cần bàn đang mở: không có side effect và chỉ trả dữ liệu thực
  đơn mà `GET` thực đơn công khai đã trả.
- Gửi đơn bị mất phản hồi rồi sửa giỏ ⇒ lần gửi lại mang Idempotency-Key mới và có thể thành đơn
  thứ hai — đúng thiết kế: giỏ đã đổi là một yêu cầu mới.
- **Đã sửa:** đổi chi nhánh trên màn bếp (hoặc bị gỡ quyền chi nhánh đang xem) vẫn có thể đọc tiếp
  tới 5 phiếu đang chờ của chi nhánh cũ. Nay dừng đọc và bỏ hàng chờ; test widget "readings stop
  with the branch they were for" (`apps/mobile/test/kitchen_test.dart`).

### Rà soát thực đơn (Sprint 1.4, 2026-12-05)

Phạm vi: migration `0009_menu`, API thực đơn (danh mục, món, nhóm tuỳ chọn, giá theo chi nhánh,
hết món), tuỳ chọn khi tạo/sửa đơn, thực đơn QR công khai, realtime `menu.changed`, server action
`/menu` của admin, bảng tuỳ chọn trên order-web, màn Hết món và bảng tuỳ chọn trên app. **Không
tìm thấy lỗ hổng khai thác được.** Đã kiểm:

- **Cô lập dữ liệu (0009):** 4 bảng mới (`modifier_groups`, `product_modifier_groups`,
  `branch_products`, `branch_modifiers`) đều bật RLS, hai bảng `branch_*` giới hạn theo chi nhánh;
  khoá ngoại kèm `tenant_id` nên không gắn được id của quán khác; role runtime chỉ được sửa đúng
  các cột cần (GRANT theo cột).
- **Quyền:** sửa thực đơn cần `menu.manage` và phạm vi toàn quán — API kiểm, trigger
  `require_store_wide` kiểm lại (thiếu biến phiên vẫn coi là không toàn quán); giá chi nhánh kiểm
  từng `branchId` bằng `canAccessBranch`; hết món cần `menu.toggle_availability` và chi nhánh
  trong phạm vi. Báo hết chỉ ghi `is_available`, đặt giá chỉ ghi `price_vnd` — quyền này không
  sửa được dữ liệu của quyền kia.
- **Không tin giá từ client:** client chỉ gửi id, số lượng, ghi chú; trigger DB chép tên/giá lúc
  insert và từ chối món/tuỳ chọn đang ẩn, đã hết hoặc không thuộc món; quy tắc tối thiểu/tối đa
  của nhóm kiểm lại khi commit, nên thực đơn đổi giữa lúc API kiểm và lúc ghi cũng không lách
  được; tuỳ chọn trùng bị schema bỏ và index unique chặn.
- **Khách QR:** token được kiểm trước khi dùng; khách chỉ thấy món không bị ẩn của chi nhánh có
  bàn đó (món/tuỳ chọn đã hết hiện là "Đã hết", không chọn được), đúng giá của chi nhánh đó, không
  có giá vốn; khách không có kết nối realtime (socket chỉ dành cho nhân viên đã xác thực).
- **Trạng thái đơn cho khách (`/live`):** chỉ trả đơn có **vé** HMAC hợp lệ gắn với shop + bàn +
  đơn (vé của bàn/quán khác hoặc bị sửa bị bỏ qua), nguồn `qr`, trong 12 giờ; tối đa 10 vé/lượt,
  120 lượt/phút theo bàn + IP; chỉ tên món, số lượng, trạng thái bếp, trạng thái đơn và tổng —
  không ghi chú, tên nhân viên hay thanh toán. Khách sau dùng lại link QR không thấy đơn khách
  trước. Vé đi bằng POST (không nằm trong URL/log), lưu `localStorage` theo bàn.
- **Realtime:** `menu.changed` chỉ mang `{}` (phòng của quán) hoặc `{branchId}` (phòng nhân viên
  của chi nhánh đó).
- **Hiển thị & đọc to:** React/Flutter tự escape văn bản; tên món, tuỳ chọn, ghi chú được làm sạch
  và bỏ `<`, `>` trước khi màn bếp đọc to.
- **SQL & mass assignment:** query tham số hoá, tên bảng động chỉ lấy từ danh sách cố định;
  insert/update liệt kê từng cột; schema strict, giới hạn `MENU_LIMITS`.

Ghi nhận:

- Trang gọi món của khách chưa nhận realtime thực đơn: khách có thể thấy trạng thái cũ tới khi tải
  lại, nhưng DB vẫn từ chối khi gửi (`422 validation_failed`: `product_unavailable` /
  `option_unavailable`) nên không lách được — là việc UX (EXTENSIONS: Web QR tự cập nhật).
- **Đã sửa:** audit `menu.branch_prices_updated` trước chỉ ghi giá mới. Nay ghi
  `changes: [{ branchId, from, to }]` (null = theo giá quán) giống sửa giá món, và lần lưu không
  đổi gì thì không ghi audit, không phát `menu.changed`; test tích hợp "prices products per
  branch…" (`apps/api/test/menu.int.test.ts`).

### Ghép thiết bị (1.5)

- Mã kích hoạt 10 chữ số được HMAC-SHA-256, chỉ dùng một lần, hết hạn sau 10 phút; endpoint
  giới hạn 5 lần/phút theo IP và 60 lần/phút theo tenant để giảm dò mã phân tán.
- Khoá thiết bị ngẫu nhiên 256-bit chỉ trả về khi kích hoạt; server lưu SHA-256, app lưu trong
  Keychain/Keystore. API bắt buộc ID + khoá khi đăng nhập app, ràng buộc phiên vào chi nhánh và
  surface; thu hồi vô hiệu hoá phiên và ngắt realtime.
- Đăng nhập web được tách sang endpoint BFF có secret 256-bit dùng chung giữa API và admin-web,
  chỉ cấu hình ở máy chủ.

### QR, tiền mặt, ca và xuất báo cáo

- Xác nhận QR kiểm quyền, chi nhánh, phiên bản và trạng thái dưới khoá đơn; idempotency
  ngăn gửi bếp/in lại khi thử lại. Realtime cũng kiểm surface của thiết bị đã ghép trước
  khi cho vào phòng; không nhận surface chỉ do client khai báo.
- Thu tiền mặt cần `payment.collect` + `shift.open`, chỉ ghi vào ca mở của người thu;
  số tiền do server tính từ số dư, không từ tiền khách đưa. Khoá ca ở DB ngăn cuộc đua
  đóng ca/thu tiền; số dự kiến chỉ trả sau khi số đếm đã commit.
- Báo cáo cần `report.view`, CSV cần thêm `report.export` và ghi audit; phạm vi tenant/
  chi nhánh dùng RLS, ngày bị giới hạn 1–93 ngày, các phần dùng cùng snapshot SQL.
  CSV quote từng ô và xử lý formula injection; tổng quá phạm vi số nguyên an toàn bị từ chối.

### Thao tác bàn, thanh toán, STK nhận tiền & trạm in (Sprint 1.6–3.5)

- Nhật ký hoạt động chỉ đọc, cần `audit.view`; nhân viên giới hạn chi nhánh chỉ thấy chi
  nhánh của mình, mục toàn quán (vai trò, cài đặt, đăng nhập) chỉ người phụ trách mọi chi
  nhánh thấy.
- Huỷ món, giảm giá: người duyệt nhập tên đăng nhập + mật khẩu ngay trên máy, dùng chung bộ
  đếm khoá đăng nhập (khoá → 429); sai → `approval_invalid` và audit `auth.approval_failed`.
  Người duyệt phải khác người yêu cầu, có quyền (đã lọc theo module đang bật) và thuộc chi
  nhánh, không thì `approval_not_allowed`. DB buộc dòng huỷ ghi người duyệt và giảm giá đi
  kèm sổ `order_discounts` (`0013`).
- Chuyển, gộp, tách: khoá hai bàn theo thứ tự id (tránh deadlock), kiểm `version` từng lượt;
  tách chỉ chuyển dòng món nên không đổi được giá. Thu tiền và giảm giá dựa trên ảnh chụp
  `{orderId, version}` của hoá đơn, lệch thì `bill_changed`; tiền mặt chỉ vào ca mở của
  người thu; Idempotency-Key gắn với người gửi.
- Hàng chờ duyệt chuyển khoản: `payment.confirm_manual_transfer` chuyển sang module `vietqr`
  (tắt VietQR là mất quyền duyệt); người duyệt chỉ thấy giao dịch và đơn trong chi nhánh của
  mình (RLS); thanh toán ghi đúng số ngân hàng báo; quyết định là cuối cùng (`0014`).
- STK nhận tiền: tối đa 3 yêu cầu chờ, mỗi yêu cầu hết hạn sau 24 giờ. Duyệt cần phiên trên
  máy POS/chủ (`device_approval_required`) và nhập lại mật khẩu; máy duyệt phải được ghép
  **trước** khi tạo yêu cầu và khác máy người tạo; có hiệu lực sau 24 giờ. Mọi bước ghi
  audit và báo realtime cho chủ quán. Rủi ro còn lại: phiên chủ quán bị chiếm có thể ghép máy
  mới để duyệt yêu cầu tạo sau đó; được giảm nhờ 24 giờ chờ, thông báo và audit.
- Trạm in: máy chỉ vào phòng trạm in khi bắt tay có `printHub: true`, surface POS, module
  `printing` bật và có `payment.collect`. Mỗi lệnh chỉ một máy nhận (trigger `0015`, lần sau
  409); chỉ trả lệnh chưa nhận trong 120 phút gần nhất, tối đa 50. In lại cần Idempotency-Key,
  tối đa 20 bản, luôn in "IN LẠI #n" và ghi audit `print.reprinted`; hoá đơn tạm theo ảnh chụp
  hoá đơn (`print.bill_requested`). App kiểm từng trường của tài liệu in (uuid, số bản, số tiền,
  kiểu) và làm sạch mọi chữ trước khi in; máy in chỉ IP nội bộ.
- Khoá thêm văn bản `vietqr.*`, `paymentReview.*`, `payoutAccounts.*`: tenant không sửa được
  chữ trên các màn chuyển tiền (chống lừa đảo, H2).

### Bán hàng trên web `/pos`, `/kitchen` (KL-39)

- Mọi thao tác đi qua server action → API bằng phiên httpOnly; quyền, phê duyệt (giảm giá, huỷ)
  và RLS kiểm ở API như app. Web không có đường tắt riêng.
- Hàng chờ chỉ chứa nội dung đơn/ca/phiếu thu chi; không bao giờ chứa token, mật khẩu người duyệt
  hay thanh toán. Mỗi lần ghi có Idempotency-Key nên gửi lại không tạo bản trùng.
- Hàng chờ và bản lưu tách theo người dùng; đăng xuất xoá bản lưu. `localStorage` không mã hoá là
  rủi ro đã chấp nhận (người có quyền vào máy đọc được đơn đã lưu) — xem KL-39.

### MoMo (3.6, `0016`)

- Chỉ chủ quán có `momo.manage`; lưu cần nhập lại mật khẩu (`reauth_required`). `secretKey`
  mã hoá AES-256-GCM, AAD `momo:<tenant>:<id>`; role `fnb_app` không có quyền SELECT cột
  `secret_ciphertext`, API không bao giờ trả lại secret (chỉ 4 ký tự cuối của accessKey).
- Thông tin production có hiệu lực sau **24 giờ** (trigger DB, không rút ngắn được); mỗi lúc
  chỉ một thay đổi chờ (`momo_change_pending`); tắt là vĩnh viễn. Sandbox mặc định bị chặn ở
  production (`MOMO_ALLOW_SANDBOX`). Mọi bước ghi audit và báo realtime.
- Tạo giao dịch: server tính số tiền từ các lượt chưa thu theo ảnh chụp `{orderId, version}`,
  ghi dòng trước rồi mới gọi MoMo; MoMo lỗi → huỷ dòng, 503. Phản hồi MoMo được kiểm
  (`payUrl` https, deeplink `momo://`, khớp orderId/số tiền).
- IPN `POST /v1/webhooks/momo/:merchantId`: công khai nhưng giới hạn 300/phút, body ≤ 16 KB,
  kiểm partnerCode + chữ ký HMAC-SHA256 (so sánh hằng thời gian), sai → 401. Xử lý idempotent
  theo `momo_order_id`; chỉ khớp đúng số tiền và đúng phiên bản đơn mới ghi thanh toán, còn lại
  `needs_review` (không bao giờ tự đóng đơn). Nút kiểm tra trạng thái giới hạn 20/phút.
- Khoá văn bản `momo.*`, `momoSettings.*`. Rủi ro còn lại: KL-14, KL-15 trong
  [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

## 5. Còn lại theo lộ trình

Ký sự kiện offline, MFA cho owner, màn VietQR cho khách, cache principal (hiện
tải lại từ DB mỗi request — an toàn nhưng tốn), giới hạn tốc độ theo tenant. Xem
[ROADMAP.md](ROADMAP.md) và [EXTENSIONS.md](EXTENSIONS.md).
