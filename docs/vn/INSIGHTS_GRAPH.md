# Bản đồ kinh doanh (Insight graph)

Thiết kế trang báo cáo trung tâm dạng đồ thị (giống graph view của Obsidian) để chủ/quản lý
nắm cấu hình gói ngành, tính năng, chi nhánh, vai trò và tình trạng vận hành hiện tại.
Bản tiếng Anh: [../en/INSIGHTS_GRAPH.md](../en/INSIGHTS_GRAPH.md).

> **Dành cho phiên AI/dev sau:** đọc hết tài liệu này trước khi sửa graph. Khi thêm module,
> số liệu, loại nút hoặc đổi màu/trạng thái, cập nhật code **và** mục tương ứng ở đây (cả
> bản EN), rồi ghi vào [§9 Lịch sử thay đổi](#9-lịch-sử-thay-đổi).

## 1. Phạm vi

| Phạm vi                                                    | Trạng thái           | Ghi chú                                                                 |
| ---------------------------------------------------------- | -------------------- | ----------------------------------------------------------------------- |
| **Tenant** (một doanh nghiệp, các chi nhánh của người xem) | ✅ đã làm            | Admin web `/insights`, API `GET /v1/insights/graph`, RLS hiện có        |
| **Platform console** (nhà vận hành xem mọi tenant)         | 📐 chỉ thiết kế (§7) | Cần tài khoản/MFA/API riêng; chưa có code — không dùng tài khoản tenant |

Trang chỉ đọc: không có thao tác ghi nào; nút "Mở trang này" dẫn tới trang quản lý tương ứng,
nơi quyền ghi được kiểm tra như bình thường.

## 2. Dữ liệu và API

| Thành phần    | Vị trí                                                               |
| ------------- | -------------------------------------------------------------------- |
| Contract      | `packages/contracts/src/schemas/insights.ts` (`InsightGraphView`)    |
| Quyền         | `insight.view` (module `core`), mặc định owner + manager             |
| Migration     | `apps/api/db/migrations/0027_insights.sql` — cấp quyền cho tenant cũ |
| API           | `apps/api/src/modules/reports/insights.controller.ts`                |
| Test tích hợp | `apps/api/test/insights.int.test.ts`                                 |
| Điều hướng    | `core` nav admin `/insights`, icon `network`, order 5                |

### 2.1 Nút (node)

| Loại `kind` | `id`             | Nguồn                                             | Kích thước (`weight`)                    |
| ----------- | ---------------- | ------------------------------------------------- | ---------------------------------------- |
| `tenant`    | `tenant:self`    | bảng `tenants`                                    | 10 (luôn ở tâm, ghim)                    |
| `industry`  | `industry:<key>` | `INDUSTRY_CATALOG` (cả 5 gói)                     | 8 nếu đang dùng, 3 nếu không             |
| `module`    | `module:<key>`   | `MODULE_CATALOG` (mọi module) + `loadModuleState` | 5 vertical / 4 khác khi bật, 2 khi tắt   |
| `branch`    | `branch:<uuid>`  | `branches` **trong `principal.branchIds`**        | 4 + log2(1 + đơn + lịch + bàn đang dùng) |
| `role`      | `role:<uuid>`    | `roles` — chỉ khi người xem có `role.manage`      | 2 + log2(1 + số user hoạt động)          |

### 2.2 Cạnh (edge)

| `kind`     | Từ → tới                                              | Ý nghĩa                                    |
| ---------- | ----------------------------------------------------- | ------------------------------------------ |
| `uses`     | tenant → industry đang dùng; tenant → module đang bật | Cấu hình đang hiệu lực                     |
| `depends`  | module → module phụ thuộc                             | `dependsOn` trong catalog                  |
| `preset`   | industry → module `vertical`                          | Module ngành mà preset bật (theo gói cước) |
| `operates` | tenant → branch                                       | Chi nhánh người xem được phép              |
| `staffs`   | tenant → role                                         | Vai trò của doanh nghiệp                   |

### 2.3 Trạng thái

| `status`    | Khi nào                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| `ok`        | Đang bật/đang dùng và không có số liệu cần chú ý                                                       |
| `attention` | Có số liệu tone `attention`, **hoặc** module được bật nhưng thiếu phụ thuộc (fact `missingDependency`) |
| `critical`  | Có số liệu tone `critical` (hiện: tin nhắn gửi lỗi)                                                    |
| `off`       | Module tắt, chi nhánh đóng, gói ngành không dùng, vai trò không có user                                |
| `locked`    | Module ngoài gói cước                                                                                  |

Tenant lấy trạng thái xấu nhất của chi nhánh và số liệu cấp tenant. Module lấy trạng thái
xấu nhất của số liệu thuộc module đó.

### 2.4 Số liệu — quy tắc không mở rộng quyền

Mỗi số liệu chỉ trả về khi **module bật** _và_ người xem **đã có quyền xem cùng con số ở
trang khác**. Số đếm, không bao giờ trả nội dung (không tên khách, không ghi chú lâm sàng).
"Hôm nay" theo **múi giờ của từng chi nhánh**. Mọi số của chi nhánh lấy trong **một câu SQL**
(cùng snapshot).

| Số liệu                       | Quyền cần                         | Module gom về         | Tone khi > 0 |
| ----------------------------- | --------------------------------- | --------------------- | ------------ |
| `receiptsTodayVnd`            | `dashboard.view`                  | —                     |              |
| `paidOrdersToday`             | `dashboard.view`                  | `orders`              |              |
| `openTables`                  | `table.view`                      | `tables`              |              |
| `appointmentsToday`           | `appointment.view`                | `appointments`        |              |
| `checkedInToday`              | `appointment.view`                | `appointments`        |              |
| `noShowToday`                 | `appointment.view`                | `appointments`        | attention    |
| `pendingCashbook`             | `cashbook.view`                   | `cashbook`            | attention    |
| `queuedMessages`              | `message.view`                    | `reminders`           |              |
| `failedMessages`              | `message.view`                    | `reminders`           | critical     |
| `activeMemberships`           | `membership.view`                 | `memberships`         |              |
| `activePackages`              | `treatment_package.view`          | `treatment_packages`  |              |
| `overdueRecalls`              | `recall.manage`                   | `recall`              | attention    |
| `openQuotes`                  | `quote.view`                      | `quotes`              |              |
| `acceptedQuotes`              | `quote.view`                      | `quotes`              |              |
| `outstandingInstallmentsVnd`  | `installment.view`                | `installment_billing` |              |
| `staff`                       | `staff.manage`                    | —                     |              |
| `activeDevices`               | `device.manage`                   | —                     |              |
| `customers` (tenant)          | `customer.view`                   | `customers`           |              |
| `transfersToReview` (tenant)  | `payment.confirm_manual_transfer` | `vietqr`              | attention    |
| `users`, `permissions` (role) | `role.manage`                     | —                     |              |

Bảng chuẩn nằm trong `METRIC_PERMISSION`, `METRIC_MODULE`, `ATTENTION` của controller.

## 3. Bảo mật

- `@RequirePermissions('insight.view')`; dữ liệu đọc trong `withTenant(contextOf(principal))`
  nên RLS chặn tenant khác; chi nhánh lọc thêm bằng `principal.branchIds`.
- Không có endpoint xuyên tenant. Không trả SĐT, tên khách, nội dung ghi chú lâm sàng hay
  bí mật thanh toán. Tên chi nhánh/vai trò/doanh nghiệp là dữ liệu tenant tự nhập, hiển thị
  dạng text (React escape), không HTML.
- Test tích hợp chứng minh: 401/403, quản lý chi nhánh chỉ thấy chi nhánh của mình và không
  thấy vai trò; waiter được cấp `insight.view` vẫn không thấy doanh thu/lịch hẹn/khách.

## 4. Giao diện và UX

Tệp: `apps/admin-web/src/app/(app)/insights/{page.tsx,insight-graph.tsx}`, bố cục lực
`apps/admin-web/src/lib/insight-graph.ts` (test `apps/admin-web/test/insight-graph.test.mjs`),
animation trong `apps/admin-web/src/app/globals.css` (tiền tố `insight-`).

### 4.1 Bố cục trang

1. Thẻ tóm tắt: chi nhánh, tính năng bật/tổng, số mục cần chú ý, giờ cập nhật (chấm "live").
2. Hàng "Cần chú ý": chip cho từng nút `attention`/`critical` — bấm để bay tới nút.
3. Graph (SVG) + thanh công cụ: tìm kiếm không dấu, lọc loại nút, công tắc "Hiện mục đang tắt",
   chú giải, nút phóng to/thu nhỏ/vừa màn hình/tạm dừng/làm mới.
4. Panel chi tiết (phải trên desktop, dưới graph trên mobile): biểu tượng, loại, lớp, trạng thái
   (icon + chữ), mô tả module, lưới số liệu (tô cảnh báo), fact, "Mở trang này", danh sách liên
   kết bấm để đi tiếp (điều hướng kiểu Obsidian).
5. "Dạng danh sách": toàn bộ nút theo loại — phương án truy cập không cần chuột/graph.

### 4.2 Màu theo đối tượng (đọc được cả sáng/tối)

| Đối tượng         | Màu       | Biểu tượng (Lucide) |
| ----------------- | --------- | ------------------- |
| Doanh nghiệp      | `#14B8A6` | Building2           |
| Gói ngành         | `#8B5CF6` | Layers              |
| Chi nhánh         | `#10B981` | Store               |
| Vai trò           | `#EC4899` | ShieldCheck         |
| Module lõi        | `#3B82F6` | icon của module     |
| Module dùng chung | `#06B6D4` | icon của module     |
| Module theo ngành | `#F97316` | icon của module     |

Trạng thái **không chỉ bằng màu**: viền + vòng nhấp nháy (warning/danger token), huy hiệu "!",
nút tắt mờ + viền nét đứt, và luôn có icon + chữ trong panel/aria-label.

### 4.3 Tương tác và chuyển động

- Mô phỏng lực tự viết (đẩy nhau, va chạm, lò xo theo loại cạnh, kéo nhẹ về tâm), tenant ghim
  ở tâm. Vị trí được vẽ **trực tiếp vào DOM mỗi frame** (không re-render React) → mượt 60 fps
  với ~50–150 nút. Khi làm mới, nút cũ **giữ vị trí** nên không nhảy.
- Kéo nền = di chuyển; cuộn/`+`/`−` = zoom quanh con trỏ; `0` = vừa màn hình; kéo nút = ghim;
  bấm đúp = thả; Tab tới nút + Enter = mở chi tiết; Esc = bỏ chọn.
- Hover/chọn: làm mờ nút không liên quan, cạnh liên quan sáng và có dòng chảy (dash animation).
- Xuất hiện: nút "nở" lần lượt; nút cần chú ý có vòng sóng lan; panel trượt lên.
- Tự vừa màn hình khi đổi kích thước và khi bố cục ổn định — dừng tự động khi người dùng tự
  pan/zoom/kéo/chọn từ danh sách; nút "Vừa màn hình" bật lại.
- Nhãn module ẩn khi zoom xa (< 0.65); nhãn mục đang tắt chỉ hiện khi hover/chọn/zoom gần (> 1.3).
- Tự làm mới mỗi 60 giây khi tab đang hiển thị (`router.refresh()`); nút tạm dừng dừng cả chuyển
  động và tự làm mới.
- `prefers-reduced-motion`: chạy bố cục đồng bộ tới ổn định, không tween/animation.

## 5. Mở rộng (checklist)

**Thêm số liệu**

1. Thêm khoá vào `InsightMetricKey` (contract).
2. Thêm vào `METRIC_PERMISSION` (quyền đã hiển thị cùng số ở nơi khác), `METRIC_MODULE`,
   `ATTENTION` nếu cần, và cột trong câu SQL chi nhánh (hoặc truy vấn tenant).
3. Nhãn `insights.metrics.<key>` trong `packages/i18n/src/locales/{vi,en}/admin.json`.
4. Bổ sung test trong `apps/api/test/insights.int.test.ts` (giá trị đúng + bị ẩn khi thiếu quyền).
5. Cập nhật bảng §2.4 (vi + en).

**Thêm module mới**: graph tự hiện nút từ `MODULE_CATALOG` (màu theo `layer`, icon theo `icon`);
chỉ cần thêm số liệu nếu module có tình trạng vận hành đáng xem.

**Thêm loại nút**: contract `INSIGHT_NODE_KINDS`, controller, `KIND_COLOR`/`KIND_ICON`, vòng
`RING` trong `insight-graph.ts`, nhãn `insights.kinds.*`, bảng §2.1 + §4.2.

## 6. Dữ liệu giả để thử

```bash
pnpm infra:up && pnpm build && pnpm db:migrate
SEED_PASSWORD='mật-khẩu-dev' pnpm db:seed:demo
```

`apps/api/src/cli/seed-demo.ts` (từ chối `NODE_ENV=production`, chạy lại không tạo trùng) tạo
5 doanh nghiệp, mỗi ngành một, user `owner` / `manager` (chi nhánh đầu) / `staff` (thu ngân).
Hoạt động được tạo **qua API thật chạy trong tiến trình** nên đi qua đủ quyền, RLS, idempotency
và trigger:

| Mã              | Ngành      | Dữ liệu                                                                                |
| --------------- | ---------- | -------------------------------------------------------------------------------------- |
| `demo-fnb`      | FnB        | Thực đơn, bàn, 3 bàn đang có đơn                                                       |
| `demo-spa`      | Spa        | 4 gói liệu trình, phòng/KTV, lịch hôm nay + mai, check-in trừ buổi, vắng mặt           |
| `demo-clinic`   | Phòng khám | Đồng ý lâm sàng, ghi chú mã hoá (nội dung giả), tái khám (1 quá hạn, 1 nối lịch)       |
| `demo-fitness`  | Fitness    | 5 gói tập (buổi/thời hạn), HLV, check-in trừ buổi, 1 bảo lưu                           |
| `demo-services` | Dịch vụ    | 3 báo giá (1 đã chấp nhận qua link công khai, 1 đang chờ, 1 nháp), hạng mục, 3 đợt thu |

Mọi doanh nghiệp: 8 khách (một nửa đồng ý nhận tin → tin nhắc trong hàng chờ), sổ thu chi với
1 phiếu đã duyệt (người khác duyệt) và 2 phiếu chờ. Số liệu "hôm nay" phụ thuộc giờ chạy seed:
khung giờ đã qua thành check-in/hoàn thành/vắng mặt.

## 7. Thiết kế Platform console (chưa làm)

Mục tiêu: nhà vận hành SaaS xem **tất cả tenant** theo ngành/gói, sức khoẻ và mức dùng tính năng.

- **Bề mặt riêng** `apps/ops-web` (domain riêng, không chung cookie admin) + API `v1/ops/*`.
- **Tài khoản riêng** bảng `platform_operators` (không phải user tenant), MFA bắt buộc
  (WebAuthn), danh sách IP cho phép, phiên ngắn, step-up cho mọi xuất dữ liệu.
- **DB**: role mới `fnb_ops` chỉ `SELECT` các **view tổng hợp** (đếm theo tenant/chi nhánh),
  không quyền đọc bảng nghiệp vụ, không cột cá nhân/lâm sàng/bí mật. Không `SECURITY DEFINER` mới
  trừ khi review riêng.
- **Graph**: nút platform → ngành → tenant (màu theo ngành, kích thước theo hoạt động 7 ngày) →
  chi nhánh; tenant có trạng thái từ: tin lỗi, chuyển khoản chờ đối soát lâu, module bật thiếu
  phụ thuộc, không hoạt động N ngày. Tái sử dụng `insight-graph.ts` và component graph (tách
  thành package dùng chung khi làm).
- **Không** "đăng nhập thay" tenant; truy cập dữ liệu chi tiết cần quy trình break-glass có
  sự đồng ý của tenant, hai người duyệt và audit.
- **Audit** mọi lượt xem/xuất của operator; cảnh báo khi truy vấn bất thường.
- Thứ tự: (1) view tổng hợp + role `fnb_ops` + test RLS; (2) auth operator + MFA; (3) API chỉ
  đọc; (4) UI graph; (5) review bảo mật riêng trước khi bật.

## 8. Giới hạn hiện tại

Xem KL-37 trong [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md): làm mới theo chu kỳ 60 giây
(không đẩy realtime), không có lịch sử/xu hướng, thuật toán O(n²) phù hợp ≤ ~300 nút, platform
console chưa làm, mới kiểm trình duyệt Chromium (desktop + 390 px, sáng/tối, vi/en) chưa có
thiết bị thật/trình đọc màn hình.

## 9. Lịch sử thay đổi

| Ngày       | Thay đổi                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-09 | Bản đầu: API `/v1/insights/graph`, quyền `insight.view` (migration 0027), trang `/insights`, seed `db:seed:demo`, thiết kế platform console |
