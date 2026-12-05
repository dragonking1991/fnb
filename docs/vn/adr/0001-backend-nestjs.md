# ADR 0001 — Backend NestJS (TypeScript) thay vì Go

- Trạng thái: Chấp nhận · Ngày: 2026-11-26

## Bối cảnh

Cần một API đa tenant, nhiều tính năng nghiệp vụ, đội nhỏ, chia sẻ kiểu dữ liệu với 2 web
Next.js và app Flutter (qua codegen).

## Quyết định

NestJS 12 (ESM) + TypeScript strict. Contract (zod) dùng chung `packages/contracts` cho API,
web và sinh Dart.

## Hệ quả

- (+) Một ngôn ngữ cho API + web; DI, guard, pipe chuẩn; hệ sinh thái lớn.
- (−) Hiệu năng thô thấp hơn Go — bù bằng Fastify, truy vấn SQL gọn, scale ngang.
- Bất biến bảo mật không dựa vào framework: nằm ở DB (RLS, trigger) và test.
