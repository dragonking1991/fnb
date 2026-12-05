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

## 5. Gọi món bằng giọng nói & màn bếp

**Gọi món bằng giọng nói** (bottom sheet giống nhau trên app nhân viên và web khách):

1. **Không bao giờ tự gửi đơn từ giọng nói.** Nói → câu đã nghe hiện ra (sửa được, hoặc gõ
   thay) → **Tìm món** dựng danh sách món + số lượng + ghi chú → người dùng sửa/bỏ từng dòng →
   **Thêm vào đơn** (app) / **Thêm vào món đã chọn** (khách) → xem lại giỏ/đơn → mới gửi.
2. **Chỗ không chắc phải lộ ra.** Dòng là phỏng đoán (khớp một phần/gần đúng, số lượng bị
   giới hạn, ghi chú dài bất thường, nhận dạng kém tin cậy) mang nhãn **Cần kiểm tra** (icon +
   chữ), kèm "Nghe được: …" và gợi ý **Hay là: …** để đổi món bằng một chạm. Món không nhận
   ra, món đã hết, đơn quá dài được báo riêng, ngay trong sheet.
3. **Chống ồn nhiều lớp** (không dùng bộ lọc DSP — lý do ở [ADR 0008](adr/0008-voice-ordering.md)):
   - hướng dẫn ngay trên màn ("Chỗ ồn? Để micro gần miệng…") và câu ví dụ lấy từ chính thực
     đơn của quán;
   - ngừng nghe khi người nói dừng (app: 3 s im lặng, 6 s nếu chưa nghe được gì; web: theo
     trình duyệt), tối đa 20 s kể cả khi tiếng ồn không dứt;
   - chỉ thu được tiếng ồn (không có chữ/số) ⇒ "Chưa nghe rõ…", không gọi API;
   - độ tin cậy nhận dạng < 0,6 hoặc câu chưa chốt ⇒ mọi dòng của câu đó bị **Cần kiểm tra**
     và hiện "Nghe chưa rõ (có thể do ồn)";
   - server bỏ tiếng ậm ừ ("ờ", "ừm", "uh"…); ghi chú dài hơn 8 từ bị đánh dấu cần kiểm tra.
4. **Ngôn ngữ nói** chọn riêng (Tiếng Việt / English), mặc định theo ngôn ngữ giao diện. Trình
   duyệt không hỗ trợ (vd. Firefox) ⇒ ẩn micro, vẫn gõ được; micro bị chặn ⇒ hướng dẫn mở
   quyền và gõ thay. Một dòng ghi rõ: giọng nói được chuyển thành chữ trên máy (có thể qua dịch
   vụ của Google/Apple), chỉ phần chữ được gửi.

**Màn bếp (KDS)**:

1. Mỗi bàn (hoặc đơn mang về) **một ô**, chờ lâu nhất đứng đầu. Ô ghi tên bàn (tối đa 2 dòng;
   đơn mang về ghi "Mang về" + mã đơn trên dòng riêng), trạng thái chậm nhất của bàn, số món và
   tuổi phiếu — **≥ 10′ vàng, ≥ 20′ đỏ kèm icon đồng hồ báo thức**, cập nhật mỗi 30 s.
2. Bố cục tự thích ứng: số cột theo bề rộng màn **và cỡ chữ hệ thống** (chữ to ⇒ ít cột, ô
   rộng hơn); mỗi hàng cao bằng ô cao nhất nên không có chữ bị cắt ở cỡ chữ 130–200%.
3. Chạm ô ⇒ trang của bàn: từng đợt gọi, từng món kèm ghi chú, nút **Bắt đầu làm / Báo xong /
   Đã ra món**, **Báo xong cả phiếu**. Bấm nhầm ⇒ **Hoàn tác** trong 5 s; "Đã ra món" là bước
   cuối nên chỉ gửi lên server khi hết 5 s hoàn tác.
4. **Đọc to** (nút cố định ở đáy trang bàn) đọc các món còn phải làm: "Bàn B1. 2 Phở bò, ghi
   chú: ít hành. 1 Trà đá"; bấm lại để **Dừng đọc**. Thiết bị Bếp & Bar có công tắc **Tự đọc
   phiếu mới** (riêng từng máy, mặc định tắt): phiếu mới được đọc lần lượt, không chen ngang.
   Máy không có giọng đọc cho ngôn ngữ đó ⇒ báo rõ thay vì im lặng.
5. Phiếu mới luôn hiện thông báo "Phiếu mới · {bàn}" trong 8 s (kể cả khi không đọc to); mất
   mạng rồi có lại ⇒ tự tải lại; tải lỗi ⇒ giữ dữ liệu cũ trên màn kèm cảnh báo, kéo xuống để
   thử lại.

## 6. Ảnh chụp tham chiếu

Đăng nhập, Tổng quan, Tính năng (bật/tắt kèm giải thích phụ thuộc), Tuỳ chỉnh văn bản
(chặn HTML ngay tại dòng), trang gọi món QR (sáng/tối, vi/en, bottom sheet, xác nhận đơn,
gọi món bằng giọng nói) đã được kiểm tra trên trình duyệt ở cả hai theme và hai ngôn ngữ.
Màn bếp của app được kiểm tra ở kích thước điện thoại và tablet, sáng/tối, cỡ chữ 130% và 200%.
