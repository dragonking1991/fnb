# Quy ước code

Áp dụng cho mọi ngôn ngữ trong repo. Công cụ tự động hoá phần lớn (Prettier, ESLint,
`dart format`, `flutter analyze`) — CI fail nếu lệch.

## Chung

- **Ranh giới tin cậy**: dữ liệu từ ngoài (HTTP, webhook, storage, file) luôn được kiểm tra
  bằng schema (zod / parser Dart chặt) trước khi dùng; không tin giá, tổng tiền, quyền,
  tenant từ client.
- Không bí mật trong code/log; cấu hình qua env được validate khi khởi động.
- Đặt tên tiếng Anh trong code; chuỗi hiển thị chỉ qua i18n.
- Comment giải thích **vì sao**, không lặp lại code.
- Định dạng: Prettier (TS/JSON/MD/YAML, rộng 100, nháy đơn), `dart format` (rộng 100).
- Giới hạn **300 dòng/file**, tính cả dòng trống và comment. File dài phải tách theo trách
  nhiệm, không dồn code vào một dòng để né kiểm tra.

## TypeScript (API, web, packages)

- `strict`, `noUncheckedIndexedAccess`, ESM với hậu tố `.js` trong import, không `any`.
- DTO dùng `z.strictObject` từ `packages/contracts` (một nguồn cho API + web + Dart).
- Lỗi API: ném `ApiError` → bộ lọc trả **RFC 9457 Problem Details** có `code` ổn định.
- Lint cấm: `eval`, `sql.raw`, `dangerouslySetInnerHTML`, `innerHTML`, `console` (trừ CLI).
- ESLint dùng chung bật `max-lines` ở mức `error`, `max: 300`, không bỏ dòng trống/comment;
  áp dụng cả API, web, packages, codegen và test được ESLint kiểm tra.
- Tên file `kebab-case.ts`; class `PascalCase`; hằng `UPPER_SNAKE`; test cạnh code
  (`*.spec.ts`, `*.test.ts`), test tích hợp ở `apps/api/test/*.int.test.ts`.

### NestJS

- Một module cho mỗi tính năng (`apps/api/src/modules/<feature>`): controller mỏng,
  service chứa nghiệp vụ, truy vấn trong `db.withTenant(...)`.
- Mọi route có `@RequirePermissions`/`@Authenticated`/`@Public` (+ `@RequireModule`);
  route công khai mới phải được thêm vào allowlist của test.
- Thao tác ghi tiền/đơn bắt buộc `Idempotency-Key`.

### Next.js

- Server Component mặc định; `'use client'` chỉ cho phần tương tác.
- Gọi API **chỉ ở server** (`apiFetch`/`publicApi`); token trong cookie HttpOnly.
- Server Action luôn validate input lại; không dùng biến `NEXT_PUBLIC_*` cho bí mật.
- Style chỉ bằng class token (`bg-surface`, `text-fg-muted`), không mã màu cứng, không
  `style={}` inline (CSP).

## Dart / Flutter

- Cấu trúc **feature-first** (`lib/features/<feature>`), phần dùng chung ở `lib/core`.
- Riverpod: provider đặt cạnh code dùng nó; widget không chứa nghiệp vụ/gọi HTTP trực tiếp.
- Parse JSON phòng thủ (ném `FormatException` khi sai kiểu); `strict-casts`,
  `strict-inference`, `strict-raw-types` bật.
- Chuỗi của tenant chỉ hiển thị bằng `Text` (không HTML/Markdown widget).
- Không sửa `lib/generated/**` — chạy `pnpm codegen`.
- `pnpm mobile:check-lines` kiểm mọi file Dart được Git theo dõi hoặc chưa được thêm vào Git
  (không tính file bị Git ignore) trong `apps/mobile`, trừ `lib/generated/**`; CI chạy lệnh này.
  Cấu hình `dart_code_metrics` ghi ngưỡng 300 nhưng chưa cài plugin DCM nên không tự chạy trong
  `flutter analyze`. Script là bước thực thi giới hạn, tính cả dòng trống/comment như ESLint.
- Các file hiện có vượt 300 dòng sẽ làm lint/kiểm tra độ dài thất bại; phải tách file để CI xanh,
  không có baseline hay ngoại lệ tạm cho file cũ.

## SQL

- Migration mới cho mọi thay đổi; `snake_case`; mọi bảng tenant có `tenant_id` + RLS;
  tiền `bigint` VND; thời gian `timestamptz`; ràng buộc nghiệp vụ bằng `CHECK`/trigger.
- Hàm `SECURITY DEFINER` chỉ qua `app.publish_lookup` và phải có `SET search_path = ''`.

## Git & review

- Conventional Commits: `feat(api): …`, `fix(order-web): …`, `docs: …`, `chore(deps): …`.
- PR nhỏ, một mục đích; checklist = Definition of Done trong [ROADMAP.md](ROADMAP.md).
- Quyết định kiến trúc ghi ADR trong `docs/adr/`.
