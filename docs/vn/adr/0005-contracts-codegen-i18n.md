# ADR 0005 — Contract dùng chung, sinh mã Dart, i18n tự viết

- Trạng thái: Chấp nhận · Ngày: 2026-11-26

## Bối cảnh

Quyền, catalog module, thông điệp và màu phải giống hệt giữa API, 2 web và app Flutter;
tenant được ghi đè văn bản (cần kiểm tra chặt), web và app dùng chung một bộ thông điệp.

## Quyết định

- `packages/contracts`, `packages/i18n`, `packages/design-tokens` là nguồn sự thật;
  `tools/codegen` sinh Dart, CI `codegen:check` chặn lệch.
- i18n tự viết (JSON lồng nhau + `{biến}` + `one/other`) thay vì next-intl/ARB: một định dạng
  cho cả web lẫn Dart, kiểm tra override giống nhau ở mọi nơi, không cần ICU runtime.

## Hệ quả

Định dạng ICU nâng cao (giới tính, select) chưa hỗ trợ — thêm khi thực sự cần.
