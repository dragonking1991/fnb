# UX/UI — nguyên tắc & hệ thiết kế

Mục tiêu: **gọn, sáng sủa, chuyên nghiệp, dễ hiểu, khó bấm nhầm** — cho nhân viên đang
bận, tay ướt, ánh sáng bếp yếu, và cho chủ quán không rành công nghệ.

## 1. Design tokens (một nguồn cho web + app)

`packages/design-tokens/src/tokens.ts` → CSS variables + Tailwind v4 (`bg-surface`,
`text-fg-muted`, `bg-primary-soft`…) và Dart (`FnbPalette`, `FnbSpacing`, `FnbRadii`…).

| Nhóm                                                                      | Vai trò                        |
| ------------------------------------------------------------------------- | ------------------------------ |
| `canvas`, `surface`, `surface-muted`                                      | Nền trang, thẻ, vùng phụ       |
| `fg`, `fg-muted`, `line`, `line-strong`                                   | Chữ chính/phụ, viền            |
| `primary`(+`-soft`)                                                       | Hành động chính, mục đang chọn |
| `success` / `warning` / `danger` / `info` / `reserved` (+`-soft`, `on-*`) | Trạng thái                     |
| `ring`                                                                    | Viền focus bàn phím            |

Mọi cặp nền/chữ được **test tương phản WCAG AA** ở cả sáng và tối. Không dùng mã màu cứng
trong component.

## 2. Sáng / tối

- Ba lựa chọn: **Sáng**, **Tối**, **Theo hệ thống** — ở thanh trên (web), trang khách QR,
  và Cài đặt thiết bị (app).
- Web: lưu cookie, áp ở server (`<html data-theme>`) ⇒ **không nháy trắng** khi tải trang,
  không cần script inline (giữ CSP chặt).
- App: `ThemeMode` + `ThemeData` sinh từ token, lưu trên máy.

## 3. Quy tắc trình bày

1. **Một hành động chính mỗi màn** (nút đặc màu `primary`); hành động phụ dạng viền/ghost.
2. **Trạng thái = icon + chữ + màu**, không bao giờ chỉ màu (người mù màu, màn hình bếp).
3. Vùng chạm ≥ **44 px** (web, khách), **48 px** (app), **56 px** cho màn POS đông khách.
4. Mọi danh sách có trạng thái **đang tải / rỗng (kèm hướng dẫn) / lỗi (kèm Thử lại)**.
5. Lỗi viết bằng ngôn ngữ người dùng, nói **làm gì tiếp** ("Hãy tắt Gọi món QR tại bàn
   trước"), hiện ngay cạnh chỗ sai; không lộ chi tiết kỹ thuật.
6. Hành động không hoàn tác được (huỷ món, hoàn tiền, đóng ca) ⇒ xác nhận + lý do + người
   duyệt khi là quyền ⚠.
7. Số tiền canh phải, `tabular-nums`, định dạng theo ngôn ngữ; tổng tiền luôn do server tính,
   web khách ghi rõ "Giá cuối cùng do quán xác nhận".
8. Bố cục thích ứng: web có sidebar + topbar; app dùng **NavigationRail** trên tablet và
   **thanh dưới** trên điện thoại; trang khách QR thiết kế cho điện thoại trước (bottom
   sheet, nút cố định ở đáy, chừa vùng an toàn).
9. Chữ do quán đặt (tên món, văn bản tuỳ chỉnh) có thể dài: không bao giờ vỡ khung. **Tên dùng
   để nhận ra đối tượng** (chi nhánh, khu vực, bàn) luôn **xuống dòng** (`wrap-break-word`),
   không cắt "…", vì hai tên dài trùng phần đầu sẽ trông giống hệt nhau; chỉ chữ phụ (địa chỉ,
   mô tả) mới được cắt gọn (`line-clamp`).
10. **Icon SVG Lucide đi kèm chữ** ở mọi nơi người dùng cần nhận ra nhanh: tiêu đề trang (cùng
    icon với mục menu), nút hành động (Lưu, Huỷ, Thêm, Xoá…), trạng thái, tiêu đề hộp thoại,
    nhóm lựa chọn, trạng thái rỗng/lỗi. Web dùng `lucide-react` (SVG), app dùng
    `lucide_icons_flutter`; tên icon trong catalog module dùng chung (`IconName`) và được ánh xạ
    1-1 ở `apps/admin-web/src/components/icons.tsx` và `apps/mobile/lib/core/modules/module_registry.dart`
    (có test bảo đảm đủ). Icon chỉ để minh hoạ (`aria-hidden`); nghĩa luôn nằm ở chữ đi kèm.
    Hành động nguy hiểm dùng icon + màu `danger` (vd. Khoá tài khoản, Xoá vai trò).
11. **Sắp xếp không cần kéo thả**: chế độ "Sắp xếp" của sơ đồ bàn dùng nút có nhãn (khu vực:
    Lên/Xuống, bàn: Trước/Sau), dùng được bằng bàn phím và trình đọc màn hình; thứ tự chỉ lưu
    khi bấm Lưu.
12. **Trang in** (`/tables/print`): chỉ in nội dung (ẩn sidebar/topbar bằng `print:hidden`),
    A4 6 thẻ/trang, nền trắng chữ đen bất kể theme; mỗi thẻ có tên chi nhánh, tên bàn, khu vực,
    mã QR và lời nhắc quét bằng **cả hai ngôn ngữ** (theo văn bản tuỳ chỉnh của quán). Tên bàn
    không bao giờ bị cắt: tên dài tự giảm cỡ chữ và xuống dòng; lời nhắc quét (quán sửa được)
    tối đa 2 dòng mỗi ngôn ngữ; chỉ mã QR co lại cho vừa thẻ cao cố định 92 mm, nên thẻ không tràn
    qua đường cắt và chữ không bị xén dấu.

## 4. Tiếp cận (a11y)

- Liên kết "Bỏ qua tới nội dung chính", landmark (`header`, `nav`, `main`), tiêu đề theo
  cấp; nhóm lựa chọn dùng `radiogroup`.
- Mọi nút chỉ có icon đều có nhãn (`aria-label`/`tooltip`), nhãn chứa phần chữ nhìn thấy.
- Thông báo động (`role="alert"`, `aria-live`, `Semantics(liveRegion)`), focus chuyển tới
  kết quả sau khi gửi đơn.
- Tôn trọng `prefers-reduced-motion`; dialog dùng `<dialog>` gốc (bẫy focus, phím Esc).
- Hộp thoại chồng nhau (vd. xác thực lại trên hộp "Tạo mã QR mới"): khi hộp trên đóng mà focus
  rơi ra `body` (nút mở nó đang bị khoá lúc chờ), focus quay về hộp thoại còn mở bên dưới,
  không lọt ra trang phía sau.
- Ô nhập bị khoá phân biệt rõ với ô sửa được (nền `surface-muted`, chữ `fg-muted`, con trỏ
  "không cho phép") mà vẫn đọc được ở cả hai theme.
- Lint a11y (`jsx-a11y`) chạy trong CI.

## 5. Ảnh chụp tham chiếu

Đăng nhập, Tổng quan, Tính năng (bật/tắt kèm giải thích phụ thuộc), Tuỳ chỉnh văn bản
(chặn HTML ngay tại dòng), trang gọi món QR (sáng/tối, vi/en, bottom sheet, xác nhận đơn)
đã được kiểm tra trên trình duyệt ở cả hai theme và hai ngôn ngữ.
