# Hạ tầng cần để chạy app

Danh sách hạ tầng, tài khoản và thiết bị cần có để chạy FnB Cloud ở máy dev, staging,
production và tại quán. Trạng thái nghiệm thu của từng hạng mục nằm ở
[ROADMAP.md](ROADMAP.md) (Sprint 4.5–4.6) và [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)
(KL-25, KL-26). Runbook chi tiết ở [ARCHITECTURE.md](ARCHITECTURE.md) §4–§6.

Ký hiệu: ✅ đã có trong repo · ⬜ cần cấp hoặc quyết định · 🔒 là secret, chỉ để trong
secret manager.

## 1. Thành phần chạy

| Thành phần    | Công nghệ                                 | Vai trò                                                           | Cổng dev |
| ------------- | ----------------------------------------- | ----------------------------------------------------------------- | -------- |
| `apps/api`    | Node 24 · NestJS/Fastify · Socket.io      | REST `/v1`, realtime (chỉ WebSocket), webhook                     | 4000     |
| Migrate job   | `pnpm db:migrate` bằng role `fnb_owner`   | Chạy migration SQL có checksum, trước mỗi bản API                 | —        |
| `admin-web`   | Next.js 16 (`next start`), BFF cookie     | Quản trị; bán hàng tại quầy `/pos`, màn bếp `/kitchen`; in QR bàn | 3000     |
| `order-web`   | Next.js 16 (`next start`)                 | Khách gọi món QR tại bàn                                          | 3001     |
| PostgreSQL 18 | RLS, 4 role (xem §3.2)                    | Dữ liệu chính, bất biến tiền, audit                               | 55432    |
| Valkey 8      | Tương thích Redis, có mật khẩu/ACL        | Rate-limit, khoá đăng nhập, pub/sub Socket.io                     | 56379    |
| App Flutter   | Android/iOS (POS, phục vụ, bếp, chủ quán) | Gọi món, bếp, in qua LAN, giọng nói, quét QR                      | —        |
| Máy in        | ESC/POS qua LAN (TCP 9100)                | In bếp/hoá đơn qua một máy POS làm trạm in (Print Hub)            | —        |
| Máy in (web)  | Hộp thoại in của trình duyệt              | Máy in USB/mạng/văn phòng cài trên máy tính dùng web              | —        |

## 2. Máy dev ✅

- Node 24 (`.nvmrc`), pnpm 12, Docker (Postgres + Valkey qua
  `infra/docker/docker-compose.yml`, chỉ bind `127.0.0.1`).
- Flutter 3.50 cho app. Build native cần thêm Android SDK (AAB/APK) và Xcode +
  CocoaPods (iOS). Không có SDK thì vẫn chạy được `flutter analyze` và `flutter test`.
- Các bước chạy: [README](../../README.md#chạy-nhanh-máy-dev). `pnpm setup:env` sinh mọi
  secret dev ngẫu nhiên vào `infra/docker/.env` và `apps/*/.env*` (không commit).

## 3. Staging và production ⬜

Staging phải giống production (TLS, proxy, giới hạn tần suất) nhưng chỉ chứa dữ liệu giả.
Chưa có môi trường nào được cấp (KL-25).

### 3.1 Tính toán và mạng

| Hạng mục          | Yêu cầu                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Container runtime | Chạy image Node 24 cho API, admin-web, order-web; API ≥ 2 instance                                          |
| Load balancer     | HTTPS, hỗ trợ nâng cấp WebSocket, idle timeout ≥ 60 s. Không cần sticky session (client chỉ dùng WebSocket) |
| Health check      | `GET /health/live` (sống) và `GET /health/ready` (DB + Valkey sẵn sàng)                                     |
| Tên miền + TLS    | 3 tên miền: API, admin, order. **Tên miền order in lên QR bàn**, nên phải ổn định lâu dài                   |
| CDN/WAF           | Trước admin-web và order-web; khai báo đúng số proxy (`TRUSTED_PROXY_HOPS`)                                 |
| Mạng riêng        | DB và Valkey chỉ nhận kết nối từ mạng riêng của API/job, không mở ra Internet                               |
| Egress            | API gọi được MoMo (HTTPS). Webhook SePay/Casso/MoMo đi vào API qua Internet                                 |

Ước tính ban đầu cho pilot 50 quán × 10 thiết bị (cần kiểm lại bằng tải thật, KL-25):
API 2 × (1 vCPU, 1–2 GB RAM); PostgreSQL 2 vCPU, 4 GB RAM, SSD 50 GB; Valkey 1 GB. Tổng kết nối
`DATABASE_POOL_MAX × số instance` (mặc định 20) phải nhỏ hơn `max_connections` của DB.

### 3.2 PostgreSQL 18 (managed)

- TLS bắt buộc, mã hoá at-rest, PITR. Thời gian lưu, RPO/RTO cần chủ sản phẩm quyết định.
- Tạo 4 role giống `infra/docker/postgres/init/01-roles.sh`, tất cả `NOSUPERUSER NOBYPASSRLS`:

  | Role           | Đăng nhập | Dùng cho                                          |
  | -------------- | --------- | ------------------------------------------------- |
  | `fnb_owner`    | Có        | Chỉ migrate job (`MIGRATION_DATABASE_URL`)        |
  | `fnb_app`      | Có        | API khi chạy (`DATABASE_URL`), luôn chịu RLS      |
  | `fnb_platform` | Có        | Seed/provision (`PLATFORM_DATABASE_URL`)          |
  | `fnb_lookup`   | Không     | Chủ sở hữu các hàm tra cứu `SECURITY DEFINER` hẹp |

- Diễn tập khôi phục vào DB mới, không ghi đè DB đang chạy; đối chiếu tiền và RLS
  (ARCHITECTURE §5).

### 3.3 Valkey/Redis (managed)

TLS (`rediss://`, bắt buộc ở production), mật khẩu/ACL, chỉ mạng riêng. Dùng cho
rate-limit, khoá đăng nhập và adapter Socket.io giữa nhiều instance API.

### 3.4 Secret và biến môi trường

Mọi giá trị 🔒 để trong secret manager, cấp riêng cho từng môi trường, không đặt trong
image hay repo. API kiểm cấu hình bằng zod khi khởi động (`apps/api/src/config/config.ts`);
thiếu hoặc sai thì không chạy.

| Ứng dụng  | Biến                                                                                              | Ghi chú                                                                         |
| --------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| API       | `DATABASE_URL` 🔒, `MIGRATION_DATABASE_URL` 🔒 (chỉ job migrate), `PLATFORM_DATABASE_URL` 🔒      | Mỗi URL dùng đúng role ở §3.2                                                   |
| API       | `REDIS_URL` 🔒                                                                                    | `rediss://` ở production                                                        |
| API       | `JWT_ACCESS_SECRET` 🔒, `WEB_BFF_LOGIN_SECRET` 🔒                                                 | ≥ 32 byte ngẫu nhiên, base64url. Đổi khoá buộc đăng nhập lại                    |
| API       | `SECRETS_ENCRYPTION_KEY` 🔒                                                                       | Đúng 32 byte base64; mã hoá khoá webhook/MoMo. **Mất là mất khoá đã lưu**       |
| API       | `CORS_ORIGINS`, `TRUST_PROXY`                                                                     | Origin https chính xác; dải IP của load balancer                                |
| API       | `PUBLIC_API_URL`, `MOMO_REDIRECT_URL`, `MOMO_ALLOW_SANDBOX`                                       | Bỏ trống `PUBLIC_API_URL` thì MoMo tắt                                          |
| API       | `MESSAGING_PROVIDER` (`disabled`\|`log`\|`twilio`), `MESSAGING_POLL_SECONDS` (5–600, mặc định 30) | Giữ production tắt tới khi nghiệm thu provider/số gửi (KL-29).                  |
| API       | `WEBHOOK_IP_ALLOWLIST` (tuỳ chọn), `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT`                  |                                                                                 |
| admin-web | `API_URL`, `WEB_BFF_LOGIN_SECRET` 🔒, `APP_ORIGIN`, `ORDER_WEB_ORIGIN`, `TRUSTED_PROXY_HOPS`      | `ORDER_WEB_ORIGIN` https là tiền tố in lên QR bàn và link đặt lịch `/b/<token>` |
| order-web | `API_URL`, `APP_ORIGIN`, `TRUSTED_PROXY_HOPS`                                                     |                                                                                 |
| App       | `--dart-define=API_URL=https://…`                                                                 | Chỉ origin, không đường dẫn hay thông tin đăng nhập                             |

### 3.5 Quan sát và cảnh báo

- Thu log JSON (pino) của API và web; không ghi token, mật khẩu hay URL QR thật.
- Metrics và cảnh báo khởi điểm: readiness lỗi, tỷ lệ 5xx, 429, p95 độ trễ, pool DB,
  Valkey, số socket, lỗi thanh toán/in (ARCHITECTURE §5).
- Kênh nhận cảnh báo (email/chat/on-call) ⬜ cần chọn.

## 4. Dịch vụ bên ngoài

| Dịch vụ                        | Trạng thái     | Cần chuẩn bị                                                                                                                 |
| ------------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| VietQR + SePay/Casso           | ✅ code        | Tài khoản ngân hàng của quán, tài khoản SePay hoặc Casso; trỏ webhook về `https://<api>/v1/webhooks/<provider>/<endpointId>` |
| MoMo                           | ✅ code        | Hợp đồng MoMo Business mỗi quán (partner code, access key, secret key nhập ở admin); `PUBLIC_API_URL` https cho IPN          |
| Hoá đơn điện tử                | ⬜             | Mới có schema; cần chọn nhà cung cấp (VNPT, Viettel, MISA…) và tài khoản                                                     |
| Zalo ZNS / SMS / email / push  | 🟡 adapter SMS | Có code Twilio tuỳ chọn, mới test mock; cần tài khoản/số gửi/nghiệm thu giao tin thật. Còn adapter ZNS/email/push (KL-29).   |
| Nhận dạng giọng nói, đọc phiếu | ✅ code        | Dùng dịch vụ của hệ điều hành (Google/Apple). Thiết bị cần gói tiếng Việt và thường cần Internet                             |

### 4.1 Điều kiện cho SMS và gói ngành

- Twilio bật có chủ đích: `MESSAGING_PROVIDER=twilio`, secret manager giữ
  `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`. API từ chối thiếu/sai
  cấu hình. Đăng ký số gửi hợp lệ, kiểm giao tin tại Việt Nam, chi phí và điều kiện
  đồng ý với nhà cung cấp.
- Cho API HTTPS egress tới `api.twilio.com:443`; adapter chặn redirect, timeout 10 giây.
  Đợt kiểm tra không gửi SMS thật. Nhà cung cấp nhận yêu cầu chưa phải đã giao tin;
  retry chưa rõ có thể trùng vì Twilio không dedupe outbox ID. Chưa có callback giao tin.
- Chạy migrations **0023–0026** bằng role migration trước khi triển khai màn mới.
  Integration test dùng DB riêng, không migrate dữ liệu dev/staging/production thường.
- `SECRETS_ENCRYPTION_KEY` còn mã hoá ghi chú lâm sàng và quyền link báo giá.
  Backup có thể khôi phục trong secret manager và thử restore ghi chú mã hoá.
  **Không thay khoá tuỳ tiện:** ghi chú/credential cũ mất khả năng đọc và link báo giá
  vô hiệu. Chưa có job mã hoá lại/xoay khoá.
- Phát hành lâm sàng cần **review bảo mật/quyền riêng tư/pháp lý riêng**, bằng chứng
  đồng ý, role lâm sàng giới hạn, quyết định lưu/xoá và nghiệm thu riêng tư Android/iOS.
  Đây là cổng duyệt vận hành, chưa có runtime feature flag. Preset có code chưa đáp ứng
  điều kiện này.
- Dùng tên miền order-web HTTPS ổn định cho `/q/<token>`. Link bearer không xác minh
  danh tính và không phải biên nhận thanh toán. Đợt thu cần tài khoản/webhook ngân hàng
  xác minh; intent VietQR/MoMo riêng cho đợt chưa triển khai.

## 5. Phát hành app ⬜ (KL-26)

- Tài khoản Google Play Console và Apple Developer Program (kèm App Store Connect).
- Quyết định application ID / bundle ID và chủ sở hữu tên miền.
- Khoá ký Android (upload key) và chứng chỉ, provisioning profile iOS, lưu trong secret
  manager. Lệnh Android nội bộ `pnpm mobile:internal:android` đọc các biến
  `FNB_ANDROID_KEYSTORE`, `FNB_ANDROID_STORE_PASSWORD` 🔒, `FNB_ANDROID_KEY_ALIAS`,
  `FNB_ANDROID_KEY_PASSWORD` 🔒 và `FNB_PUBLIC_API_URL`.
- Máy build có Android SDK; máy macOS có Xcode và CocoaPods cho iOS.
- Tuỳ chọn: MDM để quản lý tablet tại quán.

## 6. Tại quán

| Hạng mục   | Yêu cầu                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------- |
| Internet   | Đường chính ổn định và một đường dự phòng (4G) cho thanh toán và đồng bộ                  |
| Wi-Fi/LAN  | App và máy in cùng mạng; tách mạng khách khỏi mạng thiết bị quán                          |
| Máy in     | Máy in nhiệt ESC/POS có cổng LAN, IP tĩnh (hoặc DHCP reservation), mở TCP 9100 trong LAN  |
| Trạm in    | Một máy POS bật Print Hub, luôn mở app và cắm sạc                                         |
| Thiết bị   | Tablet/điện thoại Android hoặc iPad có camera (quét QR) và micro (gọi món bằng giọng nói) |
| Tem QR bàn | In từ admin-web sau khi đã có tên miền order cố định                                      |

### 6.1 Chọn cách bố trí thiết bị

Mỗi cách dưới đây chạy đủ quy trình bán hàng; có thể bắt đầu bằng web rồi thêm app sau mà
không phải chuyển dữ liệu (cùng một tài khoản, cùng API).

| Cách bố trí                       | Thiết bị cần                                                                                       | Chạy được                                                                                                     | Chưa có / lưu ý                                                                                                                                                |
| --------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Chỉ web** (chưa có POS, app) | Một máy tính/laptop/tablet có Chrome, Edge hoặc Safari mới; tuỳ chọn máy thứ hai ở bếp; máy in USB | Gọi món, gửi bếp, xác nhận đơn QR, chuyển/gộp/tách, thu tiền mặt/VietQR, ca, phiếu thu/chi, màn bếp, in phiếu | In qua hộp thoại in của trình duyệt (không in thầm, không tách phiếu theo trạm bếp/bar); không quét QR, không giọng nói; offline chỉ khi trang đang mở (KL-39) |
| **B. Web + app**                  | Như A, thêm điện thoại/tablet cài app cho phục vụ hoặc bếp                                         | Như A; phục vụ gọi món tại bàn bằng app, quét QR mở bàn, giọng nói                                            | App phát hành nội bộ (KL-26)                                                                                                                                   |
| **C. Đầy đủ**                     | Máy POS chạy app bật Print Hub, máy in LAN ESC/POS, tablet bếp                                     | Tự in phiếu bếp/hoá đơn theo trạm, mọi thứ ở B                                                                | Máy in LAN cần IP tĩnh; máy Print Hub luôn mở app                                                                                                              |

Yêu cầu chung cho cách A:

- Trình duyệt: bản mới của Chrome/Edge (Windows, macOS, ChromeOS, Android tablet) hoặc Safari (iPad,
  macOS), màn ngang từ 1024 px; cho phép lưu dữ liệu trang (không dùng chế độ ẩn danh).
- Mỗi người một tài khoản; một máy dùng chung thì **Đăng xuất** khi đổi người (thao tác chưa gửi được giữ
  theo tài khoản và chỉ gửi khi chính người đó đăng nhập lại — nên gửi hết trước khi đổi người).
- Máy in: máy in nhiệt 80 mm cắm USB (hoặc máy in mạng) đã cài driver trên máy tính; lần đầu chọn
  máy in, khổ giấy và tắt lề/đầu trang trong hộp thoại in.
- Mạng: Wi-Fi/4G thường là đủ; thu tiền, huỷ/giảm giá, chuyển/gộp/tách và xác nhận QR cần mạng tại
  lúc làm. Mất mạng ngắn: gọi món, bếp, ca, phiếu thu/chi vẫn làm được và tự đồng bộ (xem
  [USER_GUIDE.md §4](USER_GUIDE.md#bán-hàng-tại-quầy-trên-web-không-cần-máy-pos-hay-app)).

## 7. CI/CD

- GitHub Actions (`.github/workflows/ci.yml`) đã chạy lint, typecheck, test, codegen,
  integration test và build APK debug cho kiểm tra hiệu năng ✅.
- Cần thêm ⬜: registry image, pipeline triển khai staging → production, bước migrate trước
  khi đổi phiên bản API, secret phát hành app trong GitHub Environments có người duyệt.

## 8. Quyết định còn mở ⬜

1. Nhà cung cấp cloud và vùng (ưu tiên đặt dữ liệu tại Việt Nam nếu yêu cầu pháp lý đòi hỏi).
2. Tên miền API/admin/order.
3. RPO/RTO và thời gian lưu backup.
4. Người vận hành, quyền truy cập staging/production, kênh cảnh báo.
5. Application ID / bundle ID, tài khoản store.
6. Nhà cung cấp hoá đơn điện tử và kênh nhắn tin.
