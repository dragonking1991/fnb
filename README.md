# FnB Cloud

Nền tảng SaaS quản lý nhà hàng / quán cà phê cho thị trường Việt Nam: **đa chi nhánh, đa
tenant**, gọi món realtime, in bếp/hoá đơn qua LAN, thanh toán **VietQR tự xác nhận**, gọi
món QR tại bàn, **gọi món bằng giọng nói** (nhân viên & khách) và **bếp nghe máy đọc phiếu**,
giao ca — mỗi quán **tự bật/tắt tính năng** và **tự đặt tên gọi** theo nhu cầu. Giao diện
sáng/tối, Tiếng Việt / English.

| Ứng dụng         | Công nghệ                                                      | Dành cho                                     |
| ---------------- | -------------------------------------------------------------- | -------------------------------------------- |
| `apps/api`       | NestJS 12 · Fastify · PostgreSQL 18 (RLS) · Valkey · Socket.io | Mọi client                                   |
| `apps/admin-web` | Next.js 16 · React 19 · Tailwind v4                            | Chủ quán, quản lý                            |
| `apps/order-web` | Next.js 16                                                     | Khách gọi món bằng QR tại bàn                |
| `apps/mobile`    | Flutter 3.50 · Riverpod 3 · go_router                          | Thu ngân (POS), phục vụ, bếp (KDS), chủ quán |

## Chạy nhanh (máy dev)

Yêu cầu: Node 24 (`.nvmrc`), pnpm 12, Docker; Flutter 3.50 cho app.

```sh
pnpm install
pnpm setup:env        # sinh secret ngẫu nhiên → infra/docker/.env, apps/*/.env*
pnpm infra:up         # Postgres 18 + Valkey, chỉ bind 127.0.0.1
pnpm build            # build packages + apps (CLI migrate/seed của API)
pnpm db:migrate
SEED_PASSWORD='mật-khẩu-dev' pnpm db:seed   # tạo quán "demo" (owner, manager, cashier, waiter, kitchen)
SEED_PASSWORD='mật-khẩu-dev' pnpm db:seed:demo   # 5 doanh nghiệp mẫu đủ 5 ngành, có hoạt động giả (xem docs/vn/INSIGHTS_GRAPH.md §6)
pnpm dev              # API :4000 · admin :3000 · QR :3001
```

App: `cd apps/mobile && flutter run --dart-define=API_URL=http://10.0.2.2:4000`
(Android emulator). Đăng nhập: mã cửa hàng `demo`, tài khoản ở trên.

## Lệnh thường dùng

| Lệnh                                         | Việc                                               |
| -------------------------------------------- | -------------------------------------------------- |
| `pnpm lint` · `pnpm typecheck` · `pnpm test` | Kiểm tra toàn repo (Turborepo)                     |
| `pnpm test:int`                              | Test tích hợp API trên DB tạm (cần `infra:up`)     |
| `pnpm codegen` · `pnpm codegen:check`        | Sinh Dart từ contracts/i18n/tokens · kiểm tra lệch |
| `pnpm mobile:analyze` · `pnpm mobile:test`   | Flutter analyze / test (headless)                  |
| `pnpm format` · `pnpm format:check`          | Prettier                                           |
| `pnpm audit:prod`                            | Audit dependency production (mức high+)            |

## Tài liệu

| Tài liệu                                                            | Nội dung                                                                                  |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [docs/vn/ROADMAP.md](docs/vn/ROADMAP.md)                            | **Kế hoạch chi tiết**: giai đoạn, sprint, nghiệm thu, Definition of Done                  |
| [docs/vn/ARCHITECTURE.md](docs/vn/ARCHITECTURE.md)                  | Kiến trúc, cấu trúc monorepo, luồng chính, triển khai                                     |
| [docs/vn/ROLES.md](docs/vn/ROLES.md)                                | Vai trò × thiết bị × quyền                                                                |
| [docs/vn/MODULES.md](docs/vn/MODULES.md)                            | Bật/tắt module, cấu hình, thêm module mới, tuỳ chỉnh văn bản                              |
| [docs/vn/INSIGHTS_GRAPH.md](docs/vn/INSIGHTS_GRAPH.md)              | Bản đồ kinh doanh `/insights`: dữ liệu, bảo mật, UX, seed demo, thiết kế platform console |
| [docs/vn/USER_GUIDE.md](docs/vn/USER_GUIDE.md)                      | Hướng dẫn sử dụng web và app kèm hình chụp, xử lý tình huống                              |
| [docs/vn/SECURITY.md](docs/vn/SECURITY.md)                          | Mô hình mối đe doạ, biện pháp, checklist production                                       |
| [docs/vn/DATABASE.md](docs/vn/DATABASE.md)                          | Vai trò DB, RLS, bất biến tiền, mẫu bảng mới                                              |
| [docs/vn/UX.md](docs/vn/UX.md) · [docs/vn/I18N.md](docs/vn/I18N.md) | Hệ thiết kế, sáng/tối, a11y · đa ngôn ngữ                                                 |
| [docs/vn/CONVENTIONS.md](docs/vn/CONVENTIONS.md)                    | Quy ước code TS/Dart/SQL, git                                                             |
| [docs/vn/EXTENSIONS.md](docs/vn/EXTENSIONS.md)                      | Hướng mở rộng đáng làm, xếp ưu tiên                                                       |
| [docs/vn/KNOWN_LIMITATIONS.md](docs/vn/KNOWN_LIMITATIONS.md)        | Giới hạn đã biết, rủi ro còn lại — kiểm tra và cập nhật dần                               |
| [docs/vn/INFRASTRUCTURE.md](docs/vn/INFRASTRUCTURE.md)              | Hạ tầng, tài khoản, thiết bị cần để chạy app                                              |
| [docs/vn/adr/](docs/vn/adr)                                         | Các quyết định kiến trúc                                                                  |
| [English documentation](docs/en/README.md)                          | English versions of the documentation and ADRs                                            |

Ý tưởng ban đầu: [note.md](note.md).
