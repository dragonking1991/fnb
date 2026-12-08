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
- Rủi ro đã biết: mất phản hồi của lệnh nhận thì lệnh coi như đã nhận mà không in; nhân viên
  dùng **In hoá đơn** hoặc in lại. `print_jobs` chưa có dọn dẹp định kỳ.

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
