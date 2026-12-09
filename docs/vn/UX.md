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
   sheet, nút cố định ở đáy, chừa vùng an toàn). Thanh dưới tối đa 5 mục; nhiều hơn thì giữ 4
   mục (màn hình đã ghim trước) + **Thêm** mở danh sách đầy đủ.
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

## 6. Thực đơn, tuỳ chọn & hết món

**Chọn tuỳ chọn** (sheet giống nhau trên app nhân viên và web khách):

1. Món có tuỳ chọn ⇒ chạm là mở sheet; món không có tuỳ chọn vẫn thêm bằng một chạm. Mỗi nhóm
   ghi quy tắc bằng chữ ("Bắt buộc · chọn 1", "Không bắt buộc · tối đa 3"). Nhóm chọn một dùng
   nút radio (nhóm không bắt buộc có thêm "Không chọn"); nhóm chọn nhiều dùng ô đánh dấu, đủ
   tối đa thì các ô còn lại bị khoá.
2. Nhóm bắt buộc được **chọn sẵn** các tuỳ chọn còn bán đầu tiên (đủ số tối thiểu), nên món
   quen vẫn chỉ cần bấm **Thêm**; tuỳ chọn đã hết mang nhãn **Đã hết** và không chọn được.
3. Giá cộng thêm hiện cạnh từng tuỳ chọn (+5.000 ₫); nút cuối sheet luôn có **tổng tiền theo
   lựa chọn và số lượng**, chiếm trọn bề ngang — nhãn có thể rút gọn, giá thì không bị cắt.
4. Chưa đúng quy tắc ⇒ chỉ báo sau khi bấm Thêm (không đỏ ngay khi mở), ngay tại nhóm cần sửa
   (icon + chữ), và đưa người dùng tới nhóm đầu tiên cần sửa (app cuộn tới, web chuyển focus).
5. Cùng món + cùng tuỳ chọn ⇒ gộp một dòng; dòng ghi các tuỳ chọn đã chọn, chạm để **Đổi tuỳ
   chọn**. Tuỳ chọn vừa hết hoặc bị đổi ⇒ dòng được đánh dấu "chạm để chọn lại" và chưa gửi
   được cho tới khi chọn lại.

**Báo hết món** (tab Hết món của web quản trị và màn Hết món của app — cùng một cách làm):

1. Mỗi món và mỗi tuỳ chọn (xếp theo nhóm) có một công tắc; tìm theo tên không cần dấu; lọc
   **Tất cả / Đang hết**; đầu trang đếm số mục đang hết.
2. Công tắc đổi **ngay khi chạm**; việc lưu chạy nền, lần lượt đúng thứ tự đã chạm. Lưu lỗi ⇒
   công tắc tự trở lại như cũ và báo "Chưa lưu được thay đổi…"; server từ chối ⇒ hiện lý do và
   tải lại thực đơn.
3. Đang lọc "Đang hết" mà bật bán lại một mục ⇒ mục đó **vẫn nằm yên** tới khi đổi bộ lọc, để
   danh sách không nhảy dưới ngón tay và bấm nhầm thì sửa được ngay.
4. Món còn bán nhưng nhóm tuỳ chọn bắt buộc đã hết sạch ⇒ cảnh báo "Không gọi được: nhóm tuỳ
   chọn bắt buộc đã hết", vì khách vẫn không gọi được món đó.
5. **Bán lại tất cả** luôn hỏi lại, liệt kê đúng các món/tuỳ chọn sẽ mở bán (tuỳ chọn kèm tên
   nhóm, vd. "L · Size"); bấm Huỷ thì không gửi gì.
6. Mỗi thay đổi có thông báo ngắn kèm icon ("Đã báo hết Phở bò." / "Đã mở bán lại Phở bò.").
   App tự tải lại khi nhận `menu.changed` hoặc khi có mạng trở lại; tải lỗi ⇒ giữ dữ liệu cũ
   kèm cảnh báo, kéo xuống để thử lại. Web quản trị có nút **Tải lại**.

**Sửa thực đơn** (web quản trị):

- Người không phụ trách mọi chi nhánh thấy ghi chú giải thích vì sao chỉ được xem — thực đơn
  dùng chung cho cả quán — và việc họ vẫn làm được (giá chi nhánh, báo hết).
- Sắp xếp danh mục, món, nhóm, tuỳ chọn bằng nút mũi tên có nhãn (không kéo thả), chỉ lưu khi
  bấm **Lưu thứ tự**. Mục đã ẩn được giấu mặc định, có công tắc "Hiện {count} mục đã ẩn".
- Danh mục còn món (kể cả món ẩn) không xoá được và được nói rõ cách làm (chuyển món sang danh
  mục khác trước). Giá chi nhánh để trống = bán theo giá chung.

## 7. Ghép thiết bị

- Web quản trị `/devices`: chọn chi nhánh, tên và vai trò; mã 10 số hiện đúng một lần, kèm giờ
  hết hạn 10 phút. Hộp xác nhận trước khi thu hồi cho biết thiết bị sẽ bị đăng xuất ngay.
- App đăng nhập có luồng **Kích hoạt thiết bị** riêng: nhập mã quán + mã kích hoạt, báo lỗi
  không tiết lộ trạng thái mã; khoá riêng lưu trong Keychain/Keystore, không trong preferences.
- Sau khi đăng nhập, chỉ surface đúng với vai trò thiết bị được phép chọn; API cũng kiểm tra
  surface và chi nhánh, không chỉ ẩn lựa chọn ở giao diện.

## 8. Xác nhận QR, ca làm và báo cáo

- App POS/phục vụ có hàng chờ QR theo chi nhánh; chạm đơn để đọc đầy đủ món, tuỳ chọn,
  ghi chú trước khi xác nhận. Lỗi mạng giữ nguyên khoá lần gửi để thử lại an toàn;
  đơn đã đổi thì tải lại. Reconnect tự tải lại hàng chờ và sơ đồ bàn.
- Màn **Ca làm** chỉ thao tác ca của người đăng nhập. Nhập tiền đầu ca; khi chốt,
  nhập số đếm trước khi thấy số dự kiến. Chỉ sau khi server chốt thành công mới hiện
  số dự kiến, số đếm và chênh lệch; lỗi giữ dữ liệu để thử lại.
- Web `/reports` chọn chi nhánh và ngày (1–93 ngày). Thu ròng tính theo ngày giao dịch
  trong múi giờ chi nhánh; món bán chạy tính theo ngày đóng đơn đã trả đủ.
  Xuất CSV cần quyền riêng, lỗi xuất được báo thay vì tải file rỗng.
- Màn thu tiền mặt, MoMo Business, báo cáo Owner app và cập nhật trực tiếp của khách
  vẫn còn trong lộ trình; không coi API thu tiền là luồng thanh toán UI hoàn chỉnh.

## 9. Ảnh chụp tham chiếu

Đăng nhập, Tổng quan, Tính năng (bật/tắt kèm giải thích phụ thuộc), Tuỳ chỉnh văn bản
(chặn HTML ngay tại dòng), trang gọi món QR (sáng/tối, vi/en, bottom sheet, xác nhận đơn,
gọi món bằng giọng nói) đã được kiểm tra trên trình duyệt ở cả hai theme và hai ngôn ngữ.
Màn bếp của app được kiểm tra ở kích thước điện thoại và tablet, sáng/tối, cỡ chữ 130% và 200%.
Thực đơn admin (ba tab, báo hết rồi bán lại một tuỳ chọn) và bảng tuỳ chọn của khách (tuỳ chọn
đã hết bị khoá, chọn sẵn, tổng tiền trên nút, đổi tuỳ chọn từ giỏ) được kiểm tra ở cả hai theme
và hai ngôn ngữ.

## 10. Ưu tiên tốc độ & UX mobile (checklist bắt buộc)

Người dùng chính cầm điện thoại một tay, giữa giờ cao điểm, mạng chập chờn. Mỗi tính năng phải
qua checklist này (DoD mục 9 trong [ROADMAP.md](ROADMAP.md)). Các ngưỡng đo trên Android tầm
trung (RAM 4 GB), bản build profile/release, mạng 4G:

| Hạng mục             | Ngân sách                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------- |
| Mở app (cold start)  | ≤ 2 s tới màn đầu tiên dùng được; hiện dữ liệu cache trước, tải mới ở nền                    |
| Phản hồi chạm        | ≤ 100 ms có phản hồi thấy được (nhấn, spinner trong nút, thay đổi lạc quan)                  |
| Chuyển màn / cuộn    | 60 fps, không giật khi cuộn danh sách 500 dòng (`ListView.builder`, không dựng cả danh sách) |
| Thao tác chính       | ≤ 3 chạm cho việc lặp lại nhiều (gọi món, đặt lịch, check-in, thu tiền)                      |
| API đọc              | p95 ≤ 300 ms trong vùng; phân trang ≤ 50 dòng; chỉ trả trường màn hình cần                   |
| Web khách / quản trị | LCP ≤ 2,5 s, INP ≤ 200 ms trên 4G; JS tải lần đầu của web khách ≤ 150 KB gzip                |
| Mạng chậm / mất mạng | Giữ dữ liệu cũ kèm cảnh báo; gửi lại an toàn bằng Idempotency-Key; không mất dữ liệu đã nhập |

Quy tắc trình bày cho mobile:

- Nút chính ở **vùng ngón cái** (đáy màn), vùng chạm ≥ 48 dp; không có thao tác chỉ dùng
  được bằng hover hay nhấn giữ.
- Nhập tiền/số lượng dùng **bàn phím số**; gợi ý mệnh giá thường dùng; định dạng tiền ngay
  khi gõ.
- Cập nhật **lạc quan** khi an toàn (công tắc, trạng thái bếp) và hoàn tác được; thao tác về
  tiền thì chờ server xác nhận nhưng khoá nút để không gửi trùng.
- Skeleton thay cho màn trắng; lỗi nói rõ việc cần làm và có nút thử lại.
- Ảnh luôn có kích thước cố định, được resize/cache; không tải ảnh gốc trong danh sách.
- Không chặn luồng UI bằng việc nặng (phân tích JSON lớn, tạo PDF/ảnh in) — chạy ở isolate.

Cách kiểm: Flutter DevTools (profile mode) và trace của integration test cho thời gian mở/cuộn;
Lighthouse cho web. CI đã khai báo smoke gate Android: arm64 APK ≤ 50 MiB và trung vị
5 lần `am start -W` ≤ 5 giây trên emulator. Đây **không phải** phép đo Flutter tới màn
dùng được ≤ 2 giây trên máy thật, cũng chưa xác nhận lần CI đầu sau khi thêm scanner.
Benchmark frame/jank, iOS và bundle web vẫn chưa có; theo dõi [KL-12/KL-20](KNOWN_LIMITATIONS.md).

## 11. Tiện ích thao tác và phục hồi

- **Header admin:** nút cao 44 px, icon không bị co, nhãn không xuống dòng; chừa riêng
  chỗ cho menu trên màn nhỏ. Tên/vai trò dài được rút gọn, vẫn có tên đầy đủ cho trình đọc
  màn hình và tooltip. Tìm kiếm và đăng xuất dùng icon trên màn hẹp; giao diện dùng bộ chọn
  native trên điện thoại, nhóm ba icon trên desktop; ngôn ngữ hiện VI/EN.
- **Thiết lập ban đầu:** dashboard chỉ kiểm các bước người dùng được quản lý, trong chi
  nhánh được truy cập. Phần trăm dựa trên dữ liệu thật; API lỗi hiện rõ và không tính bước
  đó hoàn tất. Đây không phải chứng nhận đủ điều kiện mở bán.
- **Hoàn tác:** dòng nháp/giọng nói có 5 giây khôi phục. Huỷ món đã gọi chờ 5 giây trước
  khi gửi; hoàn tác hoặc đóng bảng sẽ huỷ hẹn gửi, không bỏ qua người duyệt khác tài khoản.
- **Mất mạng:** trạng thái máy chủ và hàng chờ hiện rõ; mở lại lần gửi bếp chưa rõ kết quả
  để thử lại đúng payload/Idempotency-Key. Không cho sửa trong khi chưa rõ kết quả,
  không tự gửi lại và không đưa thanh toán vào hàng chờ. Hàng chờ chỉ giữ trong phiên
  ([KL-19](KNOWN_LIMITATIONS.md)), không phải offline-first đầy đủ.
- **Web chỉ dùng trình duyệt (`/pos`, `/kitchen`):** huy hiệu **Đã kết nối / Mất kết nối / Đang
  đồng bộ** kèm số **chờ gửi** và **bị từ chối**, bấm để xem hàng chờ (**Gửi ngay**, **Bỏ thao tác
  này**). Gọi món, trạng thái bếp, mở/đóng ca, phiếu thu/chi được giữ bền trên trình duyệt và gửi
  lần lượt khi có mạng (mỗi 15 giây, theo đúng thứ tự, dừng ở lỗi mạng để không vượt thứ tự). Thao
  tác về tiền, chuyển/gộp/tách và xác nhận QR bị khoá khi mất mạng, kèm lý do. Dữ liệu cũ hiện kèm
  giờ lưu; đơn chờ gửi hiện ngay trong hoá đơn với nhãn chờ. Giới hạn: [KL-39](KNOWN_LIMITATIONS.md).
- **Một tay/chữ lớn:** cài đặt từng máy; một tay đưa vùng nội dung xuống thấp khi bàn phím
  đóng; chữ lớn tối thiểu 130% và không thu nhỏ cỡ chữ hệ thống. Gửi bếp/thu tiền thành công
  mới rung phản hồi.
- **Tổng tiền cho khách:** mở từ hoá đơn bàn; số tiền lớn luôn lấy số còn nợ hiện tại.
  Đọc theo ngôn ngữ giao diện; dừng khi tổng đổi, app ra nền hoặc rời màn; không có giọng
  đọc/lỗi dừng đều báo rõ. Không thay thế màn thanh toán QR.
- **Quét bàn:** camera hoặc dán link; không truy cập URL quét được. API chỉ tra token trên
  tenant/chi nhánh đã chọn, bàn còn hoạt động; luôn xác nhận tên chi nhánh/bàn trước khi
  mở; kiểm lại quyền/module sau xác nhận; không tạo phiên hay gửi đơn.
- **Ghim:** chỉ lưu route theo tenant/tài khoản và thiết bị/trình duyệt; nav hiện tại quyết
  định mục được hiển thị. Có bỏ ghim; admin báo lỗi storage và cho reset dữ liệu hỏng.
- **Thao tác hàng loạt:** xem số lượng và tên trước khi xác nhận. Nếu một batch bán lại
  trên admin lỗi, dừng ngay, báo số đã lưu và các tên thuộc batch lỗi; không hiện thành
  công toàn bộ hay tự thử lại.
- **Hướng dẫn tại chỗ:** bàn trống/lỗi/quyền và lỗi/404 admin có bước tiếp theo bằng vi/en,
  tuỳ chỉnh được chữ; link trở về dùng nav được phép, không gợi ý lặp giao dịch chưa rõ kết quả.

## 12. Hướng dẫn MVP: thu/chi và app chủ quán

1. Quản lý bật module **Ca làm việc** và **Báo cáo**, gán chi nhánh cùng quyền phù hợp.
   POS cần `shift.open`, `cash_voucher.create`; người duyệt cần `cash_voucher.approve`.
2. Nhân viên mở ca trên POS, vào **Phiếu thu/chi**, chọn chi nhánh, thu/chi, số tiền,
   danh mục và lý do rồi **Gửi duyệt**. Đây là tiền vào/ra két, không phải tiền bán hàng.
   Số tiền nào cũng phải duyệt; không tự duyệt theo ngưỡng.
3. Nếu gửi chưa rõ kết quả, trường nhập bị khoá. Bấm **Thử lại** sẽ gửi cùng nội dung
   và khoá chống trùng. Không lập phiếu mới để thay cho một lần gửi chưa rõ kết quả.
   Nếu đã rời màn/khởi động lại, tải danh sách và kiểm phiếu trước; khoá thử lại không
   được lưu bền trên máy.
4. Người khác đăng nhập web quản trị → **Phiếu thu/chi**, chọn chi nhánh, kiểm số tiền/
   danh mục/lý do, chọn **Duyệt** hoặc **Từ chối**, xác nhận lần nữa. Không tự xử lý
   phiếu mình lập; quyết định là cuối cùng. Phiếu duyệt mới vào tiền két; phiếu từ chối
   không ảnh hưởng tiền. Không dùng phiếu này thay luồng chuyển tiền bàn giao.
5. Đóng ca: xử lý hết phiếu chờ trước, sau đó nhập tiền đếm thực tế. Chỉ sau khi đóng
   thành công mới xem số dự kiến/chênh lệch; không mở endpoint số dự kiến giữa ca.
6. App chế độ **Chủ quán** → **Tổng quan**: chọn chi nhánh để xem tiền thực thu, đơn trả
   đủ hôm nay và bàn có khách. Ngày theo múi giờ chi nhánh; có thời điểm chụp UTC,
   cập nhật theo sự kiện/nối lại mạng và tối đa 30 giây khi đang xem. Không phải số
   doanh thu kế toán hay màn thay thế đối soát thanh toán.
7. **Báo cáo**: chọn khoảng ngày tối đa 93 ngày và chi nhánh. Khoảng ban đầu là hôm nay
   UTC, nhưng API tính ngày theo chi nhánh. Xem theo ngày/phương thức, ca, món trả đủ;
   xuất CSV trên web bằng tài khoản có `report.export`. Lỗi tải được báo rõ, không
   hiển thị số 0 hoặc số mẫu như thể dữ liệu thật.
8. Quán một người cần thêm người duyệt được uỷ quyền; không bỏ quy tắc khác người.
   Cần kiểm thiết bị thật và hoàn tất phát hành theo [ARCHITECTURE §6](ARCHITECTURE.md).
