# ADR 0003 — Kysely + migration SQL thuần

- Trạng thái: Chấp nhận · Ngày: 2026-11-26

## Bối cảnh

Bảo mật dựa nhiều vào tính năng Postgres (RLS FORCE, policy RESTRICTIVE, trigger tiền,
GRANT theo cột, hàm SECURITY DEFINER) mà ORM thường che hoặc không sinh được.

## Quyết định

Migration là file `.sql` đánh số, chỉ thêm, có checksum + advisory lock; truy vấn bằng Kysely
(type-safe, không ORM). Lint cấm `sql.raw`.

## Hệ quả

- (+) Kiểm soát đầy đủ DB; review SQL trực tiếp; test integration chứng minh bất biến.
- (−) Viết SQL nhiều hơn; kiểu bảng khai báo tay trong `schema.ts`.
