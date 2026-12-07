# Cơ sở dữ liệu

PostgreSQL 18, **một schema dùng chung cho mọi tenant**, cô lập bằng Row-Level Security.
Migration là file SQL thuần, đánh số, **chỉ thêm** (`apps/api/db/migrations`), chạy bằng
`pnpm db:migrate` (advisory lock + checksum — sửa file đã chạy sẽ bị từ chối).

## 1. Vai trò (least privilege)

| Role           | Dùng bởi                                 | Quyền                                                                                                                           |
| -------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `fnb_owner`    | Job migrate                              | Sở hữu schema; không dùng trong request                                                                                         |
| `fnb_app`      | API runtime                              | `NOBYPASSRLS`, không sở hữu bảng, GRANT theo cột (không UPDATE cột tiền, không đọc `secret_ciphertext`); `statement_timeout 5s` |
| `fnb_platform` | Tạo tenant, seed, back-office            | Cũng chịu RLS (phải đặt ngữ cảnh)                                                                                               |
| `fnb_lookup`   | (NOLOGIN) chủ các hàm `SECURITY DEFINER` | Chỉ 3 hàm tra cứu: `resolve_tenant`, `resolve_qr_token`, `resolve_webhook_endpoint` (`search_path=''`)                          |

## 2. Cô lập tenant/chi nhánh

```sql
-- Mọi bảng tenant:
SELECT app.apply_tenant_rls('orders', 'branch_id');  -- ENABLE + FORCE RLS,
-- policy tenant_isolation:  tenant_id = (SELECT app.current_tenant_id())
-- policy branch_scope (RESTRICTIVE): app.branch_allowed(branch_id)
```

API đặt ngữ cảnh **trong từng transaction** (`Database.withTenant`):
`app.tenant_id`, `app.user_id`, `app.all_branches`, `app.branch_ids` bằng
`set_config(…, true)` — hết transaction là mất, không rò sang request khác qua pool.
Khoá ngoại kép `(tenant_id, id)` ngăn tham chiếu chéo tenant ngay cả khi code sai.

## 3. Bảng theo migration

| Migration                      | Bảng                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Append-only                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `0001_foundation`              | tenants, branches, users, roles, role_permissions, user_roles, user_branches, auth_sessions, refresh_tokens, devices, tenant_modules, tenant_texts, audit_log, idempotency_keys                                                                                                                                                                                                                                                                                                                                                                                                                                           | audit_log                                                    |
| `0002_catalog_orders`          | areas, dining_tables, table_sessions, menu_categories, products, modifiers, product_modifiers, order_counters, orders, order_items, order_item_modifiers                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | —                                                            |
| `0003_payments_shifts`         | shifts, bank_accounts, payment_webhook_endpoints, bank_transactions, payment_intents, payments, cash_vouchers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | payments                                                     |
| `0004_inventory_einvoice_sync` | ingredients, recipes, recipe_lines, inventory_transactions, einvoice_configs, einvoices, device_events                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | recipes, recipe_lines, inventory_transactions, device_events |
| `0005_qr_order_caps`           | (index `orders_qr_table_recent` cho giới hạn đơn QR theo bàn)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | —                                                            |
| `0006_roles_admin`             | (trigger `roles_guard`, `role_permissions_guard`: API chỉ tạo/sửa/xoá vai trò **tuỳ chỉnh** `custom_*`; vai trò mẫu và quyền của nó chỉ migration/provisioning đổi được; không xoá vai trò đang gán)                                                                                                                                                                                                                                                                                                                                                                                                                      | —                                                            |
| `0007_floor_admin`             | (cột `dining_tables.qr_token_ciphertext` + trigger xoá bản mã cũ khi hash đổi; tên chi nhánh/khu vực/bàn không trùng bất kể hoa thường, cấm ký tự điều khiển; trần số lượng `enforce_floor_caps`; `require_active_branch` chặn đơn/ca/phiên bàn mới ở chi nhánh đã đóng)                                                                                                                                                                                                                                                                                                                                                  | —                                                            |
| `0008_kitchen_progress`        | (trigger `guard_order_items`: bếp vẫn chuyển trạng thái món của đơn đã thanh toán nhưng không sửa gì khác, không huỷ; chỉ cho các bước chuyển của bếp — lùi một bước để sửa bấm nhầm, "đã phục vụ" là cuối; đơn chưa xác nhận chưa được nấu; tiến độ nấu không tính lại tiền đơn, chỉ huỷ món mới tính lại)                                                                                                                                                                                                                                                                                                               | —                                                            |
| `0009_menu`                    | modifier_groups, product_modifier_groups, branch_products, branch_modifiers (nhóm tuỳ chọn dùng chung có quy tắc chọn tối thiểu/tối đa, món gắn cả nhóm; giá riêng và "hết món" theo chi nhánh — bỏ cột `is_available` cũ, chỉ giữ dòng khác mặc định; tên danh mục/món/nhóm/tuỳ chọn không trùng bất kể hoa thường; `require_store_wide` chỉ cho ngữ cảnh mọi chi nhánh sửa thực đơn chung; trần `enforce_menu_caps` khớp `MENU_LIMITS`; `price_order_item` / `price_order_item_modifier` chép tên + giá từ thực đơn, chặn món/tuỳ chọn ẩn hoặc hết; `check_order_item_options` (deferred) kiểm quy tắc nhóm khi commit) | —                                                            |
| `0010_device_enrollment`       | `devices.enrollment_expires_at`, `devices.device_secret_hash`; `auth_sessions` có FK tenant-kèm-device; index unique cho hash mã enrollment chưa dùng                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | —                                                            |
| `0011_shift_payment_lock`      | Khoá ca khi ghi thanh toán; index tối ưu báo cáo doanh thu theo chi nhánh/ngày                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | —                                                            |
| `0012_industry_preset`         | `tenants.industry_key`, mặc định `fnb`, CHECK chỉ nhận preset đã đăng ký                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | —                                                            |
| `0013_table_operations`        | order_discounts (sổ giảm giá có người duyệt, người duyệt ≠ người yêu cầu); `guard_orders` chỉ cho đổi `discount_vnd` khi có dòng sổ trong cùng giao dịch; dòng món bị huỷ phải có người duyệt; tách hoá đơn chỉ được **chuyển** dòng món (`UPDATE order_id`) giữa hai lượt chưa thu của cùng bàn, không chèn lại (tránh tính lại giá)                                                                                                                                                                                                                                                                                     | order_discounts                                              |
| `0014_payment_review_payout`   | `guard_payments`: thanh toán chuyển khoản phải đúng số tiền, chiều "vào" của giao dịch ngân hàng; `guard_bank_transactions`: quyết định duyệt là cuối cùng, ghi người duyệt; `bank_accounts` thêm cột yêu cầu/duyệt/vô hiệu, `guard_bank_accounts` bắt buộc duyệt trên máy khác đã ghép trước yêu cầu, trong 24 giờ, chờ 24 giờ mới dùng; vô hiệu là vĩnh viễn; nhân viên chỉ tạo được yêu cầu `pending`                                                                                                                                                                                                                  | —                                                            |
| `0015_print_hub`               | `menu_categories.station` (`kitchen`/`bar`); print_jobs (lệnh in phiếu bếp/hoá đơn/biên lai, số bản 1–20, unique theo loại + lượt + số bản); `guard_print_jobs`: lượt phải thuộc chi nhánh, mỗi lệnh chỉ được nhận một lần; app chỉ được ghi cột nhận                                                                                                                                                                                                                                                                                                                                                                     | —                                                            |

## 4. Tiền & trạng thái do DB giữ

Migration `0011_shift_payment_lock` bổ sung khoá ca `FOR UPDATE` trong
`app.guard_payments`: ca và thanh toán cùng transaction, không để đóng ca bỏ sót tiền
vừa thu. Đồng thời thêm index `(tenant_id, branch_id, created_at)` cho payments và
index ngày đóng của đơn đã trả đủ để lọc báo cáo theo khoảng ngày.

- Tiền là số nguyên **VND** (`bigint`), không có số lẻ.
- `app.guard_orders` (trigger): đơn mới luôn bắt đầu với tiền = 0; mỗi khi món/thanh toán
  đổi, tổng được **tính lại** từ dòng món; tự chuyển `paid` khi đã thu đủ; cấm sửa đơn đã
  thanh toán/huỷ/đã xuất hoá đơn; tăng `version` khi tổng đổi (huỷ intent VietQR cũ).
- `payments`: CHECK theo phương thức (chuyển khoản phải có giao dịch ngân hàng hoặc người
  duyệt; tiền mặt phải gắn ca), hoàn tiền âm + người duyệt khác người nhận; thu thừa bị chặn.
- Giá dòng món và tuỳ chọn (`0009`): trigger chép tên + giá từ thực đơn (giá riêng của chi
  nhánh trước) bất kể client gửi gì; món/tuỳ chọn đã ẩn hoặc hết ở chi nhánh không gọi được,
  tuỳ chọn chỉ thêm được trước khi bếp bắt đầu làm dòng đó; khi commit, mỗi nhóm tuỳ chọn của
  món phải có số lựa chọn trong khoảng tối thiểu–tối đa.
- `app.guard_shifts`: ca đóng bị đóng băng, tiền dự kiến do DB tính, không đóng ca khi
  còn phiếu chờ duyệt.
- API tiền mặt/chuyển khoản và tạo đơn dùng chung khoá bàn. Chỉ đóng phiên bàn và đưa bàn
  về trống khi không còn lượt `open`, `awaiting_payment` hay `pending_confirmation`.
- Huỷ món, giảm giá (`0013`): dòng huỷ phải ghi người duyệt; `discount_vnd` chỉ đổi khi có
  dòng `order_discounts` cùng giao dịch (`xact_id`), giảm giá không vượt tạm tính.
- Chuyển khoản (`0014`): một thanh toán gắn giao dịch ngân hàng phải bằng đúng số tiền
  ngân hàng báo (chiều vào); giao dịch đã khớp/bỏ qua không mở lại được.
- Tài khoản nhận tiền (`0014`): chỉ trigger quyết định lúc có hiệu lực (≥ 24 giờ sau khi
  duyệt trên máy POS/chủ khác máy người tạo, ghép trước yêu cầu); vô hiệu không đảo ngược.
- Lệnh in (`0015`): API tạo lệnh, máy trạm chỉ ghi được người/máy nhận; nhận lần hai bị
  từ chối (`FN409` → `print_job_claimed`).
- Mã lỗi tuỳ biến: `FN409` → HTTP 409, `FN422` → HTTP 422.

## 5. Thêm bảng mới — mẫu

```sql
-- 0010_loyalty.sql
CREATE TABLE loyalty_cards (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  tenant_id  uuid NOT NULL,
  branch_id  uuid NOT NULL,
  phone_hash bytea NOT NULL CHECK (length(phone_hash) = 32),   -- không lưu SĐT thô
  points     integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, branch_id, id),                           -- đích cho FK kép
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branches (tenant_id, id)
);
SELECT app.apply_tenant_rls('loyalty_cards', 'branch_id');
GRANT SELECT, INSERT, UPDATE (points) ON loyalty_cards TO fnb_app;  -- GRANT theo cột
GRANT SELECT, INSERT, UPDATE ON loyalty_cards TO fnb_platform;
```

Sau đó: thêm kiểu vào `apps/api/src/infra/database/schema.ts`, viết test integration chứng
minh tenant B không đọc/ghi được dữ liệu tenant A.
