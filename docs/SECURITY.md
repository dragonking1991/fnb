# Bảo mật

> Báo lỗ hổng: gửi riêng tới đội phát triển (email bảo mật của dự án), **không** mở
> issue công khai. Chúng tôi phản hồi trong 72 giờ.

Nguyên tắc: **phòng thủ nhiều lớp**. Mỗi bất biến quan trọng được giữ ở tầng thấp nhất
có thể (ràng buộc DB/RLS → guard API → kiểm tra ở client chỉ để dễ dùng) và có test CI.

## 1. Mô hình mối đe doạ & biện pháp

| #   | Mức | Mối đe doạ                                                              | Biện pháp đã cài                                                                                                                                                                                                                                                                                                                                                                                                                                              | Ở đâu                                                                           |
| --- | --- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| C1  | 🔴  | Rò dữ liệu chéo tenant/chi nhánh                                        | Mọi bảng tenant `ENABLE`+`FORCE` RLS; role runtime `fnb_app` `NOBYPASSRLS`, không sở hữu bảng; ngữ cảnh đặt bằng `set_config(…, true)` theo transaction; FK kép `(tenant_id, id)`; policy chi nhánh `RESTRICTIVE`; hàm `SECURITY DEFINER` chỉ trong allowlist, `search_path=''`                                                                                                                                                                               | `db/migrations/0001`, `infra/database/database.ts`, `test/database.int.test.ts` |
| C2  | 🔴  | Webhook ngân hàng giả/không khớp → tự đóng đơn                          | HMAC theo tài liệu chính thức (SePay SHA-256 + timestamp ±300 s; Casso V2 SHA-512 JSON sắp khoá); secret mỗi endpoint mã hoá AES-256-GCM (AAD gắn tenant+endpoint); idempotent theo `(tenant, provider, txn_id)`; khớp nghiêm ngặt (chiều tiền vào, STK, mã, hạn, phiên bản đơn, số tiền); lệch → hàng chờ duyệt                                                                                                                                              | `modules/payments/*`                                                            |
| C3  | 🔴  | Chiếm phòng realtime / giả sự kiện                                      | Chỉ websocket; phòng do server gán từ token + surface + quyền; client không có handler nào; giới hạn 60 gói/phút, 16 KB/gói; ngắt khi token hết hạn; kiểm tra Origin                                                                                                                                                                                                                                                                                          | `modules/realtime/*`                                                            |
| C4  | 🔴  | Giả mạo dữ liệu đồng bộ offline                                         | Bảng `device_events` append-only, khoá `(device, seq)`; **ký sự kiện bằng khoá thiết bị: Giai đoạn 2**                                                                                                                                                                                                                                                                                                                                                        | `db/migrations/0004`                                                            |
| H1  | 🟠  | Gian lận tiền mặt nội bộ                                                | Tiền do trigger DB tính (client không gửi giá/tổng); thu thừa bị CHECK chặn; ca đóng bị khoá; kiểm két "mù"; hoàn tiền/phiếu chi/huỷ món cần người duyệt ≠ người làm (CHECK ở DB); audit append-only                                                                                                                                                                                                                                                          | `db/migrations/0003`                                                            |
| H2  | 🟠  | Tráo tài khoản nhận tiền / lừa chuyển khoản                             | Chỉ owner có `payout_account.manage`; QR sinh ở server từ tài khoản đã lưu; khoá `payments.*`, `auth.*`, `errors.*` không cho tenant sửa chữ (chống chèn "chuyển vào STK…"); văn bản trang khách (`qr.*`, `common.*`) chỉ người có `settings.manage` (chủ quán) được sửa và **không được chứa số tài khoản, số điện thoại hay từ khoá thanh toán** (kiểm ở API khi ghi/đọc và cả trên app); audit ghi giá trị cũ → mới; xác minh 2 bước khi đổi STK: Sprint 3 | `packages/i18n`, `app-config/*`, `payments/vietqr.ts`                           |
| H3  | 🟠  | Lạm dụng gọi món QR (spam bếp, dò mã bàn)                               | Token QR 192-bit, chỉ lưu hash, xoay vòng được; bàn phải do nhân viên mở; mỗi bàn tối đa 5 đơn chờ xác nhận và 10 đơn QR/10′ trong **mọi** cấu hình (kể cả tự xác nhận, không cần mở bàn), các lần gửi của một bàn được tuần tự hoá bằng advisory lock; rate-limit theo **(bàn, IP)** + khoá IP dò token (20 lần sai/10′); giá do server tính; ghi chú được làm sạch                                                                                          | `modules/public-qr/*`, `common/throttle`                                        |
| H4  | 🟠  | Chèn lệnh ESC/POS, SSRF qua máy in LAN                                  | Mọi chữ in đi qua bộ lọc byte điều khiển (ESC/GS/DLE…); chỉ IPv4 RFC 1918 + cổng 9100, cấm hostname                                                                                                                                                                                                                                                                                                                                                           | `apps/mobile/lib/core/printing/*`                                               |
| H5  | 🟠  | XSS / prototype pollution qua văn bản tuỳ chỉnh                         | Override chỉ là văn bản thuần: cấm `<>`, ngoặc nhọn lạ, phải giữ nguyên biến, giới hạn độ dài; kiểm lúc ghi + lúc đọc + ở client; React/Flutter render dạng text; CSP nonce `strict-dynamic`; lint cấm `dangerouslySetInnerHTML`; merge an toàn với `__proto__`                                                                                                                                                                                               | `packages/i18n`, `packages/web-kit`, `apps/*/proxy.ts`                          |
| H6  | 🟠  | Chiếm tài khoản nhân viên/thiết bị                                      | Argon2id; khoá theo tài khoản 5 lần/15′ — lượt thử được giữ chỗ nguyên tử (Redis Lua) **trước** khi kiểm mật khẩu nên gửi song song không lách được + rate-limit IP; so sánh thời gian đồng đều (dummy verify); thông báo lỗi chung; JWT 15′ thuật toán cố định; refresh xoay vòng + phát hiện tái sử dụng (thu hồi cả phiên); web: cookie `__Host-` HttpOnly (BFF), app: Keychain/Keystore                                                                   | `modules/auth/*`, `apps/admin-web/src/lib/session.ts`                           |
| M1  | 🟡  | SSRF/XML khi gọi nhà cung cấp hoá đơn điện tử                           | Schema + interface sẵn; adapter (Giai đoạn 2) phải dùng allowlist host, timeout, parser XML tắt entity                                                                                                                                                                                                                                                                                                                                                        | `db/migrations/0004`                                                            |
| M2  | 🟡  | "Tắt module" chỉ ẩn UI                                                  | Guard API loại quyền của module tắt; test liệt kê toàn bộ route                                                                                                                                                                                                                                                                                                                                                                                               | `common/security/access.guard.ts`                                               |
| M3  | 🟡  | Sửa kho để che thất thoát                                               | Sổ kho append-only, dấu số lượng theo loại phiếu, four-eyes cho điều chỉnh                                                                                                                                                                                                                                                                                                                                                                                    | `db/migrations/0004`                                                            |
| M4  | 🟡  | CSV formula injection khi xuất báo cáo                                  | `escapeSpreadsheetCell`                                                                                                                                                                                                                                                                                                                                                                                                                                       | `packages/contracts/src/text.ts`                                                |
| M5  | 🟡  | Hạ tầng (Redis/CORS/headers/proxy)                                      | Redis có mật khẩu, chỉ bind 127.0.0.1 (dev); CORS allowlist; giới hạn body 64 KB; header bảo mật; `TRUST_PROXY` phải liệt kê địa chỉ cụ thể (cấm `true`/số hop); rate-limit chọn bucket theo quy tắc của route — chỉ dùng bucket theo phiên khi JWT đã xác minh chữ ký (header `Authorization` bịa không tạo bucket mới) — cộng giới hạn thô 3000 req/phút/IP cho mọi route                                                                                   | `bootstrap.ts`, `config/config.ts`, `common/throttle`                           |
| M6  | 🟡  | Giả IP qua `X-Forwarded-For` ở BFF Next.js (lách rate-limit, sai audit) | BFF chỉ tin mục do proxy của mình ghi (`TRUSTED_PROXY_HOPS`) và gửi **một** IP đã kiểm tra sang API                                                                                                                                                                                                                                                                                                                                                           | `packages/web-kit/src/server.ts`                                                |
| M7  | 🟡  | Đăng xuất hàng loạt khi API quá tải / refresh song song                 | BFF chỉ xoá phiên khi refresh bị từ chối dứt khoát (400/401 không phải race); 429/5xx/mất mạng giữ phiên                                                                                                                                                                                                                                                                                                                                                      | `apps/admin-web/src/proxy.ts`                                                   |

## 2. Chuỗi cung ứng (supply chain)

- pnpm: chỉ cài bản phát hành ≥ 3 ngày (`minimumReleaseAge`), `trustPolicy: no-downgrade`,
  chặn dependency "lạ" (git/tarball), chỉ cho phép build script trong allowlist, lockfile
  bắt buộc (`--frozen-lockfile`).
- Flutter: `pubspec.lock` được commit; CI chạy `pub get --enforce-lockfile`; ít dependency,
  ưu tiên publisher `flutter.dev`/`dart.dev`.
- GitHub Actions: pin theo **commit SHA**, `permissions: contents: read`,
  `persist-credentials: false`; CodeQL (JS/TS + chính workflow), dependency review (chặn
  mức high+), gitleaks; Dependabot có `cooldown` 7 ngày.

## 3. Checklist trước khi lên production

- [ ] TLS mọi nơi (HSTS preload cho domain); web sau reverse proxy/CDN ghi đè
      `X-Forwarded-For`, đặt `TRUSTED_PROXY_HOPS` và `TRUST_PROXY` (API) đúng địa chỉ proxy.
- [ ] Postgres managed: TLS, mã hoá at-rest, PITR, thử khôi phục định kỳ; tài khoản
      `fnb_owner` chỉ dùng cho job migrate.
- [ ] Redis/Valkey managed có TLS + ACL; không mở ra Internet.
- [ ] Secret (JWT, khoá SecretBox, mật khẩu DB) trong secret manager; quy trình xoay khoá.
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

## 5. Còn lại theo lộ trình

Ghép thiết bị (khoá riêng/thiết bị), ký sự kiện offline, xác minh 2 bước khi đổi STK nhận
tiền, MFA cho owner, cache principal (hiện tải lại từ DB mỗi request — an toàn nhưng tốn),
giới hạn tốc độ theo tenant. Xem [ROADMAP.md](ROADMAP.md) và [EXTENSIONS.md](EXTENSIONS.md).
