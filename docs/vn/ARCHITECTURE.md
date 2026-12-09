# Kiến trúc

## 1. Tổng quan

```mermaid
flowchart LR
  subgraph Quán["Tại quán (LAN)"]
    POS["App POS (tablet)<br/>trạm in"]
    W["App phục vụ"]
    KDS["App bếp (KDS)"]
    PR1["Máy in thu ngân<br/>192.168.x.x:9100"]
    PR2["Máy in bếp/bar"]
    POS -- ESC/POS TCP --> PR1 & PR2
  end
  Guest["Khách (điện thoại)"] -- HTTPS --> OW["order-web<br/>(Next.js, QR)"]
  Owner["Chủ/Quản lý"] -- HTTPS --> AW["admin-web<br/>(Next.js BFF)"]
  OW -- "HTTPS (1 IP client đã kiểm)" --> API
  AW -- "HTTPS + Bearer (cookie HttpOnly)" --> API
  POS & W & KDS -- "HTTPS + WSS" --> API["API NestJS<br/>(Fastify)"]
  Bank["SePay / Casso"] -- "Webhook HMAC" --> API
  API --> PG[("PostgreSQL 18<br/>RLS")]
  API --> RD[("Valkey/Redis<br/>rate-limit, pub/sub")]
```

- **Một API** cho mọi client; web dùng mô hình **BFF**: token nằm trong cookie HttpOnly
  phía server Next.js, trình duyệt không bao giờ thấy token.
- **Đa tenant chung schema** + Row-Level Security; mọi truy vấn chạy trong transaction có
  ngữ cảnh tenant/chi nhánh.
- **Realtime** qua Socket.io (websocket-only) với Redis adapter để scale nhiều instance.
- **In trực tiếp qua LAN** từ tablet POS (Print Hub) như đề xuất trong `note.md` — không
  cần máy tính trung gian.

## 2. Monorepo

```
apps/
  api/          NestJS 12 + Fastify, Kysely, SQL migrations (db/migrations), CLI migrate/seed
  admin-web/    Next.js 16 — quản trị (BFF, CSP nonce, server actions)
  order-web/    Next.js 16 — gọi món QR cho khách (ẩn danh, nhẹ, mobile-first)
  mobile/       Flutter — POS / phục vụ / bếp / chủ quán (một app, chọn chế độ)
packages/
  contracts/    Quyền, vai trò, catalog module, DTO zod, mã lỗi (nguồn sự thật)
  i18n/         Thông điệp vi/en, kiểm tra override, định dạng
  design-tokens/ Màu/khoảng cách/typography sáng-tối → CSS (Tailwind v4) + Dart
  web-kit/      Dùng chung cho 2 app Next: i18n, CSP, header bảo mật, IP client, API client
  eslint-config/ Cấu hình lint (TS type-checked, React, a11y)
tools/
  codegen/      Sinh Dart từ contracts/i18n/tokens (`pnpm codegen`, CI `codegen:check`)
  scripts/      setup-env (sinh secret ngẫu nhiên cho dev)
infra/docker/   Postgres + Valkey cho dev (bind 127.0.0.1)
docs/           Tài liệu này, ADR
```

Quy tắc phụ thuộc: `apps/*` → `packages/*`; `packages/*` không phụ thuộc `apps/*`;
app Flutter chỉ nhận mã **sinh ra** từ `packages/*` (không sửa tay `lib/generated`).

## 3. Luồng chính

### 3.1 Request có xác thực

```
Client → [Throttle (Redis, theo token/IP/(bàn,IP))] → [AccessGuard: route phải có quy tắc;
module bật; đủ quyền; chi nhánh được phép] → Controller (zod validate) → Service
→ Database.withTenant(tx: SET LOCAL app.tenant_id/branch_ids) → Postgres (RLS + trigger)
→ Problem Details (RFC 9457) nếu lỗi
```

Principal (user, vai trò, chi nhánh, module) được nạp lại từ DB mỗi request — đổi quyền,
khoá user hay tắt module có hiệu lực ngay.

### 3.2 Gọi món & bếp

1. POS/phục vụ gửi `POST /v1/branches/:id/orders` kèm `Idempotency-Key`; khách QR gửi qua
   order-web → `POST /v1/public/qr/:token/orders` (trạng thái `pending_confirmation`, hoặc
   `open` nếu quán bật `autoConfirm`).
2. API tính giá từ catalog, trigger DB tính tổng/phiên bản đơn.
3. API phát `order.created` / `qr.order_requested` tới phòng nhân viên của chi nhánh; đơn đã
   xác nhận còn phát `kitchen.ticket` tới phòng bếp và, nếu bật module `printing`, tạo lệnh
   in phiếu bếp rồi phát `print.job` tới trạm in. Khách QR **không** có socket: trang bàn hỏi
   `POST /v1/public/qr/:token/live` mỗi 15 s khi còn đơn đang làm (30 s khi không, dừng khi ẩn
   trang) kèm **vé đơn** (HMAC của shop + bàn + đơn, khoá dẫn xuất HKDF từ
   `SECRETS_ENCRYPTION_KEY`) mà API trả lúc gửi đơn; API trả `menuStamp` (trang tải lại thực đơn
   khi đổi: hết món, giá, chữ) và tiến độ **chỉ các đơn của trình duyệt đó** trong 12 giờ.
4. KDS tải `GET /v1/branches/:id/kitchen/tickets` (tối đa 100 phiếu trong 24 giờ), thêm
   phiếu mới khi nhận `kitchen.ticket` (đọc to nếu bật). Bếp chuyển trạng thái món bằng
   `PATCH /v1/branches/:id/kitchen/items` → API phát `kitchen.item_updated` tới bếp và nhân
   viên. Bước chuyển hợp lệ được kiểm ở API **và** trigger DB (`0008_kitchen_progress`).
5. POS (trạm in) nhận lệnh, in phiếu theo trạm bếp/bar qua LAN (xem §3.5).

Gọi món bằng giọng nói chỉ thêm một bước **trước** bước 1 — bản nháp không ghi gì vào DB:

```
Mic → nhận dạng giọng nói trên điện thoại/trình duyệt (vi-VN / en-US) → văn bản ≤ 500 ký tự
→ POST /v1/branches/:id/voice-drafts (nhân viên, quyền order.create)
  hoặc POST /v1/public/qr/:token/voice-drafts (khách)
→ bộ phân tích so với thực đơn hiện tại → bản nháp (món, số lượng, ghi chú, chỗ chưa chắc)
→ người dùng xem lại, sửa → gửi đơn như bước 1
```

API chỉ nhận **văn bản**, không nhận âm thanh, không lưu và không ghi log câu nói. Lý do chọn
cách này và cách xử lý tiếng ồn: [ADR 0008](adr/0008-voice-ordering.md).

### 3.3 Thanh toán VietQR

```mermaid
sequenceDiagram
  participant POS
  participant API
  participant Bank as SePay/Casso
  POS->>API: POST /orders/:id/payment-intents
  API-->>POS: mã FNB…, số tiền, chuỗi VietQR (EMVCo + CRC)
  Note over POS: Khách quét & chuyển khoản
  Bank->>API: Webhook (HMAC, timestamp)
  API->>API: xác thực chữ ký → lưu giao dịch (idempotent) → khớp intent
  alt khớp đủ điều kiện
    API->>API: ghi payment → trigger đóng đơn khi đủ tiền
    API-->>POS: realtime payment.succeeded
  else lệch (tiền, hạn, phiên bản…)
    API-->>POS: payment.review_required (quản lý duyệt tay)
  end
```

Giao dịch lệch nằm trong hàng chờ duyệt (`/payments/review` trên web quản trị): người duyệt
chọn đơn để ghi nhận đúng số ngân hàng báo, hoặc bỏ qua; quyết định là cuối cùng. QR luôn lấy
từ tài khoản nhận tiền đang dùng; đổi tài khoản phải qua 2 bước và chờ 24 giờ (xem
[SECURITY.md](SECURITY.md), H2).

### 3.4 Tuỳ biến theo tenant

- **Module**: `tenant_modules` + catalog (`packages/contracts`) quyết định module bật,
  phụ thuộc, gói cước; app-config trả điều hướng theo surface. Xem [MODULES.md](MODULES.md).
- **Văn bản**: `tenant_texts` (đã kiểm tra) ghi đè thông điệp mặc định theo ngôn ngữ; đổi
  là đẩy `config.changed` để mọi thiết bị tải lại. Xem [I18N.md](I18N.md).

### 3.5 Trạm in (Print Hub)

```
API tạo lệnh in trong cùng giao dịch: phiếu bếp khi gửi bếp, biên lai khi thu xong lượt,
  hoá đơn tạm và bản in lại khi nhân viên bấm
→ sau commit phát print.job {jobId, kind, copy} tới phòng trạm in của chi nhánh
→ máy trạm: POST /v1/branches/:b/print-jobs/:id/claim → nhận tài liệu (máy khác nhận 409)
→ định tuyến: phiếu bếp tách theo trạm của danh mục (bếp → bếp, thu ngân;
  bar → bar, bếp, thu ngân); hoá đơn, biên lai → máy thu ngân
→ vẽ raster (hoặc chữ không dấu) → TCP 9100 trong mạng nội bộ
```

- Trạm in bật riêng trên từng máy POS (**Máy in** trong app), cần `payment.collect`. Khi bật,
  lúc nối mạng và mỗi 45 giây, máy hỏi `GET /v1/branches/:b/print-jobs/pending` (lệnh chưa
  nhận trong 120 phút, tối đa 50) nên mất realtime không làm sót lệnh.
- Máy chỉ nhận loại lệnh mà nó có máy in phù hợp. In lỗi thì thử lại sau 2 s và 5 s, chỉ
  trên máy in bị lỗi; sau đó app báo kèm nút thử lại. Danh sách in gần đây có thử lại / in lại.
- Biên lai: mỗi lần thu làm xong lượt nào thì in một biên lai cho các lượt đó, nên thu chia
  nhiều lần qua nhiều lượt có thể ra nhiều biên lai.
- Cài đặt module `printing`: `paperWidthMm` (58/80), `printKitchenTicketOnSend`,
  `printReceiptOnPayment`.
- Lệnh nhận có hạn 2 phút: hub in xong thì xác nhận `POST …/print-jobs/:id/printed`; lệnh chưa
  xác nhận quay lại hàng chờ, tối đa 3 lần nhận (migration 0029). Lệnh in quá 90 ngày được job nền
  xoá theo từng tenant dưới RLS; DB từ chối xoá lệnh trẻ hơn.

### 3.6 Bán hàng trên web & đồng bộ offline

Cho tiệm chưa có máy POS hay app: `/pos` (sơ đồ bàn, gọi món, hoá đơn, thu tiền, ca) và `/kitchen`
(màn bếp) chạy trong admin web.

- Trình duyệt gọi server action của Next.js; server action chuyển tới API bằng phiên httpOnly
  (BFF), nên quyền và RLS kiểm y như app. Trình duyệt không giữ token.
- Hàng chờ (outbox) lưu trong `localStorage` theo từng người dùng (`fnb.pos.v1.outbox.<userId>`),
  tối đa 200 thao tác, mỗi thao tác có Idempotency-Key cố định. Tự gửi mỗi 15 giây theo đúng thứ
  tự; lỗi mạng/máy chủ, quá tải, cùng khoá đang xử lý hoặc phiên hết hạn giữ lại và chặn các thao tác sau, lỗi khác đánh dấu **bị từ chối** để người
  dùng xem lý do rồi bỏ.
- Được xếp hàng: gọi món, trạng thái bếp, mở/đóng ca, phiếu thu/chi. Luôn cần mạng: thanh toán,
  huỷ, giảm giá, chuyển/gộp/tách, xác nhận QR.
- Bản lưu sơ đồ/hoá đơn/bếp (cache) cho phép xem khi mất mạng, kèm giờ lưu. Sơ đồ và hoá đơn tải
  lại mỗi 10 giây, bếp mỗi 5 giây. Đăng xuất xoá cache; hàng chờ giữ cho đúng người đó.
- In: phiếu khổ 72 mm qua `window.print` (lớp CSS `.fnb-print`); in qua mạng LAN vẫn dùng trạm in
  ở §3.5. Giới hạn: KL-38, KL-39.

## 4. Triển khai (đề xuất)

| Thành phần           | Production                                                      | Ghi chú                                                                |
| -------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| API                  | Container (≥ 2 instance) sau load balancer; `node dist/main.js` | `TRUST_PROXY` = dải IP LB; healthcheck `/health/live`, `/health/ready` |
| Migrate              | Job riêng chạy `pnpm db:migrate` bằng role `fnb_owner`          | Advisory lock + checksum, không chạy từ API                            |
| admin-web, order-web | Container Node (`next start`) sau CDN/WAF                       | `TRUSTED_PROXY_HOPS` theo số proxy; domain riêng mỗi app               |
| PostgreSQL 18        | Managed (TLS, PITR, at-rest encryption)                         | Roles `fnb_app`, `fnb_platform`, `fnb_owner`, `fnb_lookup`             |
| Valkey/Redis         | Managed, TLS + ACL                                              | Rate-limit, lockout, pub/sub realtime                                  |
| App                  | Store (iOS/Android) + MDM cho tablet quán                       | `API_URL` https qua `--dart-define`                                    |
| Quan sát             | Log JSON (pino) không chứa token/URL thật, metrics, tracing     | Cảnh báo theo SECURITY §3                                              |

Môi trường: `dev` (docker compose local), `staging` (dữ liệu giả, giống prod),
`production`. Cấu hình qua biến môi trường được validate bằng zod khi khởi động
(`apps/api/src/config/config.ts`) — thiếu/sai là không khởi động.

## 5. Runbook nghiệm thu vận hành (Sprint 4.5)

Các bước này **chưa có bằng chứng chạy trên staging/production**; không coi cấu hình
hay unit test của công cụ là nghiệm thu hạ tầng.

1. Chọn nhà cung cấp, vùng dữ liệu, domain staging và người chịu trách nhiệm. Dùng dữ
   liệu giả, secret manager riêng; không đưa production secret vào local hoặc CI PR.
2. Bật TLS, mã hoá at-rest và PITR ở dịch vụ PostgreSQL managed. Đặt retention/RPO/RTO
   theo yêu cầu vận hành trước khi triển khai. Khôi phục vào **DB mới**, không ghi đè DB
   đang chạy; kiểm tenant/RLS, số dư đơn và kết ca, checksum migration. Lưu thời gian
   phục hồi thực tế và bằng chứng đối soát; xoá DB diễn tập theo chính sách lưu giữ.
3. Thu log JSON đã che bí mật; theo dõi readiness, tỷ lệ HTTP 5xx/429, p95 request,
   pool DB, kết nối Valkey/socket, độ trễ xác nhận thanh toán và lỗi in. Khởi tạo alert
   readiness lỗi liên tục, HTTP 5xx > 1%/5 phút, p95 > 1 giây/5 phút; hiệu chỉnh bằng
   tải staging, phân biệt 429 do bảo vệ khỏi lỗi server. Thử gửi alert tới người trực.
4. Cấu hình rate-limit/proxy theo môi trường trong `apps/api/.env.example`; không tắt
   rate-limit khi đo tải. Chạy `pnpm test:int` trước để kiểm số tiền/RLS/idempotency.
5. Smoke app-config: tạo **50 tenant giả × 10 phiên thiết bị khác nhau**, token còn hạn.
   File JSON ngoài repository, quyền `0600`, chứa mảng `{ tenantId, token, surface }`.
   Không commit/upload/log file; thu hồi token và xoá fixture khi xong.

   ```sh
   FNB_LOAD_ENV=staging \
   FNB_LOAD_URL=https://staging-api.example.com \
   FNB_LOAD_CONFIRM_HOST=staging-api.example.com \
   FNB_LOAD_FIXTURES=/absolute/private/devices.json \
   pnpm test:load:smoke
   ```

   Công cụ chạy 60 giây, tối đa 20 request đồng thời, không theo redirect, timeout
   10 giây/request. Chỉ đọc app-config; kiểm tenant trả về, đủ 500 phiên được gọi,
   lỗi ≤ 1%, p95 ≤ 1 giây; trả exit khác 0 nếu không đạt. Không tự tạo tài khoản hay
   nới rate-limit. Đây **không phải** kiểm tải gọi món/thanh toán/500 websocket.

6. Trước khi mở bán, bổ sung kịch bản 500 socket, gọi món/gửi bếp/thanh toán, mất mạng
   và reconnect trên staging; đo p95 đồng bộ < 1 giây, xác nhận chuyển khoản < 5 giây,
   không thu/gửi trùng và đối soát tiền trước/sau. Lưu cấu hình máy, số request, lỗi,
   p95 và bằng chứng alert/PITR; hai quán thí điểm vẫn phải chạy đủ hai tuần.

## 6. Phát hành nội bộ (Sprint 4.6)

- Dữ liệu demo: chạy `pnpm db:migrate` rồi `pnpm db:seed` theo README trên môi trường
  dành riêng cho demo; không seed vào production đang dùng.
- Android: xác nhận application ID/quyền sở hữu Play Console và tăng version trước
  mỗi lần upload. Nạp `FNB_ANDROID_KEYSTORE` (đường dẫn tuyệt đối), `FNB_ANDROID_STORE_PASSWORD`,
  `FNB_ANDROID_KEY_ALIAS`, `FNB_ANDROID_KEY_PASSWORD` từ secret manager vào môi trường
  job riêng, không dùng tham số dòng lệnh cho mật khẩu. Tệp khoá nằm ngoài repository.
- Đặt `FNB_PUBLIC_API_URL` là HTTPS origin staging, `FLUTTER_BIN` nếu Flutter không ở
  PATH, rồi chạy `pnpm mobile:internal:android`. Lệnh tạo AAB, bật
  `fnbInternalRelease=true`; thiếu signing sẽ dừng, không rơi về debug key. APK của
  CI đo hiệu năng vẫn dùng debug key như trước, **không phải bản phân phối**.
- Kiểm chữ ký, package ID và version của AAB; upload **Internal testing**, giới hạn
  nhóm tester, kiểm nâng cấp từ bản trước. Không đưa AAB/khoá ký/token vào log công khai.
- iOS: cần Xcode/CocoaPods, bundle ID/team, certificate/profile trong secret manager
  và App Store Connect. Build IPA đã ký bằng Flutter/Xcode, upload TestFlight internal;
  chưa có cấu hình tài khoản hoặc lần build/upload nào được xác nhận trong repository.
- Thử trên Android/iOS thật: đăng nhập/ghép máy, phân quyền/module tắt, offline/retry,
  gọi món/thanh toán không trùng, camera/TTS/in, chữ 130–200%, mở app và cuộn. Chỉ đánh
  dấu phát hành hoàn tất sau khi tester cài từ store nội bộ và lưu kết quả.
