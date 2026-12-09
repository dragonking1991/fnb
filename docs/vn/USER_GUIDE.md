# Hướng dẫn sử dụng web và app

Tài liệu cho chủ quán, quản lý và nhân viên: cách dùng trang quản trị (web), trang của khách và
app trên máy POS/điện thoại, kèm cách xử lý các tình huống thường gặp. Mọi hình chụp lấy từ bản
chạy thật với dữ liệu mẫu (`pnpm db:seed:demo`). Bản tiếng Anh: [docs/en/USER_GUIDE.md](../en/USER_GUIDE.md).

> Thứ bạn thấy phụ thuộc vào **vai trò** (xem [ROLES.md](ROLES.md)), **tính năng đang bật** (xem
> [MODULES.md](MODULES.md)) và **ngành** của doanh nghiệp. Nếu một mục trong tài liệu không hiện ra,
> xem [§9 Xử lý tình huống](#9-xử-lý-tình-huống).

## Mục lục

1. [Chạy thử với dữ liệu mẫu](#1-chạy-thử-với-dữ-liệu-mẫu)
2. [Web: đăng nhập và thao tác chung](#2-web-đăng-nhập-và-thao-tác-chung)
3. [Web: bản đồ kinh doanh](#3-web-bản-đồ-kinh-doanh)
4. [Web: vận hành hằng ngày](#4-web-vận-hành-hằng-ngày)
5. [Web: theo từng ngành](#5-web-theo-từng-ngành)
6. [Web: thiết lập](#6-web-thiết-lập)
7. [Trang của khách](#7-trang-của-khách)
8. [App POS / điện thoại](#8-app-pos--điện-thoại)
9. [Xử lý tình huống](#9-xử-lý-tình-huống)
10. [Cập nhật hình chụp](#10-cập-nhật-hình-chụp)

## 1. Chạy thử với dữ liệu mẫu

```bash
pnpm infra:up
SEED_PASSWORD='mật-khẩu-dev' pnpm db:seed:demo   # chỉ dùng cho môi trường phát triển
```

Lệnh tạo 5 doanh nghiệp, mỗi ngành một doanh nghiệp. Mỗi doanh nghiệp có 3 tài khoản dùng chung
mật khẩu `SEED_PASSWORD`:

| Mã cửa hàng     | Ngành           | Tài khoản                                                 |
| --------------- | --------------- | --------------------------------------------------------- |
| `demo-fnb`      | Ăn uống         | `owner` (chủ), `manager` (quản lý chi nhánh đầu), `staff` |
| `demo-spa`      | Spa / làm đẹp   | như trên                                                  |
| `demo-clinic`   | Phòng khám      | như trên                                                  |
| `demo-fitness`  | Phòng tập       | như trên                                                  |
| `demo-services` | Dịch vụ / dự án | như trên                                                  |

`staff` có vai trò thu ngân. Chi tiết dữ liệu mẫu: [INSIGHTS_GRAPH.md §6](INSIGHTS_GRAPH.md).

## 2. Web: đăng nhập và thao tác chung

### Đăng nhập

Nhập **mã cửa hàng**, **tên đăng nhập** và **mật khẩu**. Nếu sai, trang báo chung một câu “Mã cửa
hàng, tên đăng nhập hoặc mật khẩu không đúng.” để không lộ thông tin nào đúng. Thử sai liên tục sẽ
bị chặn tạm thời (“Thao tác quá nhanh…”).

| Đăng nhập                                      | Sai thông tin                                            |
| ---------------------------------------------- | -------------------------------------------------------- |
| ![Đăng nhập](../assets/guide/vi/web-login.png) | ![Sai thông tin](../assets/guide/vi/web-login-error.png) |

### Trang tổng quan và thanh trên cùng

![Tổng quan](../assets/guide/vi/web-dashboard.png)

Thanh trên cùng, từ trái qua phải:

- **☰** (màn hình hẹp) mở menu bên trái.
- **Tìm màn hình** (hoặc `Ctrl+K` / `⌘K`): gõ tên màn hình, dùng ↑/↓ để chọn, Enter để mở, Esc để
  đóng. Danh sách chỉ gồm các màn hình bạn có quyền mở.
- **Giao diện**: sáng, tối hoặc theo hệ thống.
- **Ngôn ngữ**: VI / EN.
- **Tài khoản** và **Đăng xuất**.

Khung **Thiết lập ban đầu** liệt kê các bước còn thiếu (chi nhánh, thực đơn, bàn và QR, đồng đội,
tài khoản nhận tiền); bấm một bước để tới đúng màn hình.

Các thẻ “Hôm nay” trên trang tổng quan lấy **số thật** của chi nhánh trong ngày (theo múi giờ chi
nhánh): doanh thu, số đơn đã thanh toán, giá trị trung bình mỗi đơn và số bàn đang phục vụ (khi bật
sơ đồ bàn). Dòng “cập nhật lúc …” cho biết thời điểm lấy số; bấm **Làm mới** để lấy lại. Có nhiều chi
nhánh thì chọn chi nhánh ở ô bên cạnh. Theo khoảng ngày hoặc món bán chạy xem ở **Báo cáo**.

| Tìm màn hình (`Ctrl+K`)                            | Giao diện tối                                     |
| -------------------------------------------------- | ------------------------------------------------- |
| ![Tìm màn hình](../assets/guide/vi/web-search.png) | ![Giao diện tối](../assets/guide/vi/web-dark.png) |

### Ghim màn hình hay dùng

Trong menu bên trái, bấm **Chọn màn hình ghim** rồi đánh dấu các màn hình hay dùng; chúng hiện ở
nhóm **Màn hình đã ghim** trên cùng. Ghim lưu trên trình duyệt này cho tài khoản hiện tại; mục bạn mất
quyền sẽ tự ẩn. Nếu báo lỗi lưu, bấm **Đặt lại ghim**.

![Ghim](../assets/guide/vi/web-pins.png)

### Trên điện thoại

Menu bên trái thu vào nút **☰**; các bảng chuyển thành thẻ xếp dọc.

| Điện thoại                                      | Menu mở                                        |
| ----------------------------------------------- | ---------------------------------------------- |
| ![Điện thoại](../assets/guide/vi/web-phone.png) | ![Menu](../assets/guide/vi/web-phone-menu.png) |

## 3. Web: bản đồ kinh doanh

**Bản đồ kinh doanh** (`/insights`) vẽ cấu hình đang chạy thành sơ đồ nút–liên kết: doanh nghiệp, gói
ngành, chi nhánh, tính năng (lõi / dùng chung / theo ngành) và vai trò. Màu cho biết loại đối tượng,
biểu tượng cho biết trạng thái. Hàng trên cùng tóm tắt số chi nhánh, tính năng bật/tổng và số mục
**Cần chú ý**.

- Kéo nền để di chuyển; cuộn chuột hoặc **+/−** để phóng to; phím **0** để vừa màn hình.
- Bấm một nút để xem số liệu và liên kết ở bảng bên phải; **Mở trang này** đi tới màn hình quản lý.
- Kéo một nút để ghim vị trí, bấm đúp để thả. Bàn phím: Tab tới nút rồi Enter.
- **Tìm nút**, lọc **Hiện loại đối tượng**, bật **Hiện mục đang tắt**; **Dạng danh sách (mọi đối tượng)** cho xem mọi
  đối tượng dạng bảng.
- Tự làm mới mỗi phút; nút **Dừng chuyển động và tự làm mới** tạm dừng cả hai.
- Quản lý chỉ thấy các chi nhánh mình phụ trách; số liệu ngoài quyền không hiện.

| Toàn cảnh                                      | Chi tiết một nút                                      |
| ---------------------------------------------- | ----------------------------------------------------- |
| ![Bản đồ](../assets/guide/vi/web-insights.png) | ![Chi tiết](../assets/guide/vi/web-insights-node.png) |

Góc nhìn của quản lý: ![Quản lý](../assets/guide/vi/web-manager-insights.png)

Thiết kế đầy đủ: [INSIGHTS_GRAPH.md](INSIGHTS_GRAPH.md).

## 4. Web: vận hành hằng ngày

### Thực đơn và sơ đồ bàn (ăn uống)

- **Thực đơn**: danh mục, món, giá, nhóm tuỳ chọn; ẩn món thay vì xoá.
- **Sơ đồ bàn**: khu vực và bàn. Mỗi bàn có mã QR riêng (**In mã QR**). **Tạo mã mới** làm mã cũ
  ngừng hoạt động ngay — dùng khi mã bị chụp lại hoặc in nhầm, rồi in mã mới và thay lên bàn.

| Thực đơn                                     | Sơ đồ bàn                                       | Mã QR của bàn                               |
| -------------------------------------------- | ----------------------------------------------- | ------------------------------------------- |
| ![Thực đơn](../assets/guide/vi/web-menu.png) | ![Sơ đồ bàn](../assets/guide/vi/web-tables.png) | ![QR](../assets/guide/vi/web-tables-qr.png) |

### Bán hàng tại quầy trên web (không cần máy POS hay app)

Quán chưa có máy POS, chưa cài app điện thoại vẫn bán được trọn ngày chỉ bằng trình duyệt
(máy tính, laptop, tablet). Chọn cách bố trí thiết bị ở
[INFRASTRUCTURE.md §6](INFRASTRUCTURE.md#6-tại-quán).

| Trang                    | Ai dùng           | Việc làm được                                                                                      |
| ------------------------ | ----------------- | -------------------------------------------------------------------------------------------------- |
| **Bán hàng** `/pos`      | Thu ngân, phục vụ | Gọi món theo bàn hoặc mang về, gửi bếp, xác nhận đơn QR, chuyển/gộp/tách, thu tiền, mở/đóng ca, in |
| **Bếp & Bar** `/kitchen` | Bếp, bar          | Xem phiếu bếp, bấm **Bắt đầu làm** / **Báo xong** cho từng món                                     |

![Bán hàng tại quầy](../assets/guide/vi/web-pos.png)

1. **Mở ca**: thanh trên cùng cho biết ca đang mở hay chưa. Chưa mở ca thì vẫn gọi món được nhưng
   nút **Thanh toán** bị khoá.
2. **Chọn bàn** (hoặc **Đơn mang về mới**) → tab **Gọi món** → bấm món, đổi số lượng, thêm ghi chú
   → **Gửi bếp**. Bật **In phiếu bếp sau khi gửi** nếu bếp dùng phiếu giấy.
3. Tab **Hoá đơn**: các lượt gọi của bàn, huỷ món, **Giảm giá** (cần người duyệt), **In tạm tính**,
   **VietQR**, **Thanh toán**. Tiền mặt có nút mệnh giá nhanh; nút xác nhận chỉ bật khi tiền khách
   đưa đủ. Thu xong có **In hoá đơn**.

| Hoá đơn của bàn                                 | Thanh toán                                        |
| ----------------------------------------------- | ------------------------------------------------- |
| ![Hoá đơn](../assets/guide/vi/web-pos-bill.png) | ![Thanh toán](../assets/guide/vi/web-pos-pay.png) |

**Đơn QR, chuyển bàn, gộp bàn, tách hoá đơn**

![Yêu cầu từ QR](../assets/guide/vi/web-pos-qr.png)

- Khách gọi bằng QR: thẻ **Yêu cầu từ QR** hiện ở đầu cột trái, bàn có nhãn **Đơn QR mới**. Bấm
  yêu cầu → xem món, tuỳ chọn, ghi chú (lượt chờ luôn nằm trên cùng) → **Xác nhận và gửi bếp**.
  Nếu khách vừa sửa đơn, trang báo và tải lại để bạn xem bản mới trước khi xác nhận. Đơn QR chỉ
  nhận khi bàn đã mở (đang phục vụ).
- **Chuyển bàn**: chuyển toàn bộ hoá đơn sang một bàn **trống**. **Gộp bàn**: gộp vào bàn **đang
  phục vụ**. Hộp thoại chỉ liệt kê bàn hợp lệ và nút xác nhận ghi rõ “→ tên bàn”.
- **Tách hoá đơn** (trên từng lượt): chọn món chuyển sang hoá đơn riêng trên cùng bàn; phải giữ lại
  ít nhất một món. Chỉ tách được lượt chưa thu tiền và chưa giảm giá.
- Bàn còn đơn QR chờ xác nhận thì không chuyển/gộp được — xác nhận trước.

**Khi mất mạng**

![Mất mạng trên web](../assets/guide/vi/web-pos-offline.png)

- Góc trên hiện **Đã kết nối** / **Mất kết nối** / **Đang đồng bộ…** và số thao tác **chờ gửi**.
  Bấm vào để xem **Hàng chờ đồng bộ trên máy này**, **Gửi ngay** hoặc **Bỏ thao tác này**.
- Vẫn làm được khi mất mạng: gọi món và gửi bếp, trạng thái bếp, mở/đóng ca, phiếu thu/chi, in
  phiếu. Các thao tác được lưu trên trình duyệt và tự gửi lần lượt khi có mạng lại (thử lại mỗi 15
  giây); mỗi thao tác có mã chống trùng nên gửi lại không tạo đơn đôi.
- Cần mạng: thu tiền, huỷ món, giảm giá, chuyển/gộp/tách bàn, xác nhận đơn QR — nút bị khoá khi
  mất mạng. Hoá đơn và sơ đồ bàn hiện bản lưu gần nhất kèm giờ lưu.
- Máy chủ từ chối một thao tác (ví dụ món vừa hết): thao tác nằm ở **bị từ chối** kèm lý do; các
  thao tác sau vẫn gửi tiếp. Xem lại rồi làm lại hoặc bỏ.
- Phải **mở sẵn trang** trước khi mất mạng; tải lại trang khi đang mất mạng sẽ không mở được. Hàng
  chờ lưu theo tài khoản trên trình duyệt đó: **Đăng xuất** xoá bản lưu sơ đồ/hoá đơn nhưng giữ thao
  tác **chờ gửi**, gửi tiếp khi chính người đó đăng nhập lại trên trình duyệt này.

**Màn hình bếp trên web**

![Màn hình bếp](../assets/guide/vi/web-kitchen.png)

Mở **Bếp & Bar** trên máy tính hoặc tablet đặt ở bếp. Phiếu tự cập nhật mỗi 5 giây; bấm **Bắt đầu làm**
→ **Báo xong** (hoặc **Báo xong cả phiếu**). Mất mạng vẫn bấm được, trạng thái gửi khi có mạng lại.

**In không cần Print Hub**: các nút **In** mở hộp thoại in của trình duyệt — dùng máy in nhiệt USB,
máy in mạng hay máy in văn phòng đã cài trên máy tính. Phiếu rộng 72 mm (vừa giấy 80 mm, đọc được
trên A4). Chọn đúng máy in và tắt lề/đầu trang trong hộp thoại in lần đầu.

### Khách hàng, tin nhắn, đặt lịch

| Khách hàng                                          | Tin nhắn khách                                   | Đặt lịch online                                 |
| --------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------- |
| ![Khách hàng](../assets/guide/vi/web-customers.png) | ![Tin nhắn](../assets/guide/vi/web-messages.png) | ![Đặt lịch](../assets/guide/vi/web-booking.png) |

- **Tin nhắn khách**: hàng đợi nhắc hẹn/xác nhận. Chỉ gửi cho khách đã đồng ý nhận tin.
- **Đặt lịch online**: bật trang đặt lịch, chọn dịch vụ và người/phòng nhận lịch, xem lịch khách đặt.

### Tiền: chuyển khoản, phiếu thu/chi, sổ thu chi, báo cáo

| Chuyển khoản cần xử lý                                      | Phiếu thu/chi                                      |
| ----------------------------------------------------------- | -------------------------------------------------- |
| ![Chuyển khoản](../assets/guide/vi/web-payments-review.png) | ![Phiếu](../assets/guide/vi/web-cash-vouchers.png) |

| Sổ thu chi                                         | Báo cáo                                        |
| -------------------------------------------------- | ---------------------------------------------- |
| ![Sổ thu chi](../assets/guide/vi/web-cashbook.png) | ![Báo cáo](../assets/guide/vi/web-reports.png) |

- **Chuyển khoản cần xử lý**: tiền đã vào tài khoản nhưng hệ thống không tự khớp được với đơn (sai số
  tiền, sai tài khoản nhận). **Ghi chuyển khoản vào đơn** đúng, hoặc **Bỏ qua**. Mỗi quyết định là cuối
  cùng.
- **Phiếu thu/chi** ghi tiền mặt vào/ra trong ca; **Sổ thu chi** gom các khoản theo ngày và chi nhánh. Người có quyền xem sổ và xuất báo cáo bấm **Xuất CSV** để tải mọi khoản trong khoảng ngày (mỗi lần xuất đều ghi nhật ký).
  Kiểm tra số tiền và nội dung trước khi xác nhận — không hoàn tác được.
- **Báo cáo**: doanh thu, số đơn, món bán chạy theo khoảng ngày và chi nhánh. Ngày tính theo múi giờ
  chi nhánh; xuất CSV trên web.

### Đơn hàng, ca làm việc, gọi món QR, máy in

| Đơn hàng                                       | Ca làm việc                                       |
| ---------------------------------------------- | ------------------------------------------------- |
| ![Đơn hàng](../assets/guide/vi/web-orders.png) | ![Ca làm việc](../assets/guide/vi/web-shifts.png) |

| Gọi món QR                                            | Máy in                                         |
| ----------------------------------------------------- | ---------------------------------------------- |
| ![Gọi món QR](../assets/guide/vi/web-qr-ordering.png) | ![Máy in](../assets/guide/vi/web-printers.png) |

- **Đơn hàng**: đơn trong một ngày của chi nhánh, mới nhất trước; lọc theo ngày, trạng thái, nguồn
  (POS, QR, đặt trước). Bấm mã đơn để xem món, món đã huỷ, giảm giá, tổng và số đã thu. Trang chỉ xem;
  thao tác trên đơn làm ở **Bán hàng** (web) hoặc app. Ngày quá nhiều đơn chỉ hiện 200 đơn mới nhất (có ghi chú).
- **Ca làm việc**: các ca trong khoảng ngày (tối đa 31 ngày): ai mở/đóng, tiền đầu ca, tiền đếm, tiền
  dự kiến và chênh lệch (**Khớp** / **Thiếu** / **Thừa**). Ca đang mở ẩn tiền dự kiến (“đếm mù”) để thu
  ngân không đếm theo số máy.
- **Gọi món QR**: các bước chạy QR tại bàn, nút **In mã QR** / **Quản lý bàn**, và đơn QR hôm nay; đơn
  **Chờ xác nhận** được xác nhận ở **Bán hàng** trên web, app POS hoặc app phục vụ.
- **Máy in**: cho biết có **trạm in** (máy POS bật “Dùng thiết bị này làm trạm in”) đang trực tuyến
  không, số lệnh đang chờ, và các lệnh in trong 24 giờ qua (loại phiếu, đơn, bàn, người yêu cầu, máy đã
  in). Máy in và trạm bếp/bar cài trên app; trạm cho từng danh mục chọn ở **Thực đơn**.

## 5. Web: theo từng ngành

Mỗi gói ngành bật thêm màn hình riêng và đổi cách gọi (ví dụ “Khách” thành “Bệnh nhân”).

| Ngành      | Màn hình                                  | Hình                                                                                                                                                      |
| ---------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spa        | Lịch hẹn, Gói liệu trình, Phòng/nhân viên | ![Lịch hẹn](../assets/guide/vi/web-appointments.png) ![Gói](../assets/guide/vi/web-treatment-packages.png) ![Phòng](../assets/guide/vi/web-resources.png) |
| Phòng khám | Hồ sơ y tế, Tái khám                      | ![Hồ sơ](../assets/guide/vi/web-patient-records.png) ![Tái khám](../assets/guide/vi/web-recall.png)                                                       |
| Phòng tập  | Gói tập, Ca HLV                           | ![Gói tập](../assets/guide/vi/web-memberships.png) ![Ca HLV](../assets/guide/vi/web-trainer-shifts.png)                                                   |
| Dịch vụ    | Báo giá, Hạng mục dự án, Đợt thu          | ![Báo giá](../assets/guide/vi/web-quotes.png) ![Dự án](../assets/guide/vi/web-projects.png) ![Đợt thu](../assets/guide/vi/web-installments.png)           |

Lưu ý:

- **Hồ sơ y tế** cần đồng ý rõ ràng của bệnh nhân và quyền riêng; ghi chú được mã hoá và mọi lượt đọc
  đều ghi nhật ký. Ghi chú chỉ được thêm — muốn đính chính thì thêm ghi chú mới.
- **Tái khám**: lưu ngày tái khám và liên kết lịch hẹn; tin nhắc không chứa chi tiết y tế.
- **Báo giá** có phiên bản và gửi cho khách qua link có hạn. Link mới vô hiệu link cũ; **Tạo phiên bản
  tiếp** vô hiệu mọi link cũ. Báo giá được chấp nhận thành dự án; tổng các **Đợt thu** phải bằng báo
  giá đã chấp nhận.

## 6. Web: thiết lập

### Nhân viên và vai trò

| Danh sách                                      | Thêm nhân viên                                | Xem nhân viên                                 |
| ---------------------------------------------- | --------------------------------------------- | --------------------------------------------- |
| ![Nhân viên](../assets/guide/vi/web-staff.png) | ![Thêm](../assets/guide/vi/web-staff-new.png) | ![Xem](../assets/guide/vi/web-staff-view.png) |

- Mỗi nhân viên có tên đăng nhập riêng, vai trò và các chi nhánh được làm.
- Bạn chỉ giao được vai trò có quyền **không vượt quá** quyền của mình.
- Nhân viên nghỉ việc: **khoá tài khoản** (không xoá, để giữ lịch sử) và thu hồi thiết bị họ dùng.
- Thao tác nhạy cảm (đổi quyền, khoá chủ quán…) yêu cầu nhập lại mật khẩu.

**Vai trò & quyền**: vai trò mẫu của hệ thống chỉ xem; bấm **Nhân bản** để tạo vai trò riêng.

![Vai trò](../assets/guide/vi/web-roles.png)

### Chi nhánh và thiết bị

| Chi nhánh                                         | Thiết bị                                        | Mã kích hoạt                                   |
| ------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| ![Chi nhánh](../assets/guide/vi/web-branches.png) | ![Thiết bị](../assets/guide/vi/web-devices.png) | ![Mã](../assets/guide/vi/web-devices-code.png) |

Ghép một máy POS/điện thoại mới:

1. Vào **Thiết bị** → **Thêm thiết bị**, chọn chi nhánh và loại thiết bị (thu ngân, phục vụ, bếp,
   chủ quán).
2. Hệ thống hiện **mã kích hoạt 10 số**. Mã chỉ hiện **một lần** và hết hạn sau **10 phút**.
3. Trên app, nhập mã cửa hàng và mã kích hoạt (xem [§8.1](#81-bắt-đầu)).

Máy bị mất hoặc nhân viên nghỉ: bấm **Thu hồi thiết bị**; máy bị đăng xuất ngay.

### Tính năng, văn bản, tài khoản nhận tiền

| Tính năng                                        | Xem trước gói ngành                                      |
| ------------------------------------------------ | -------------------------------------------------------- |
| ![Tính năng](../assets/guide/vi/web-modules.png) | ![Xem trước](../assets/guide/vi/web-modules-preview.png) |

- **Tính năng**: bật/tắt từng module. Hệ thống tự kiểm tra phụ thuộc (phải bật module nền trước; không
  tắt được module đang có module khác dựa vào). Thay đổi tới mọi thiết bị trong vòng 1 phút.
- **Xem trước gói ngành** cho biết sẽ bật gì, đổi tên gọi nào trước khi áp dụng.
- **Tuỳ chỉnh văn bản**: đổi câu chữ hiển thị theo tab VI/EN; tìm theo khoá hoặc nội dung; lọc “chỉ
  mục đã sửa”; **Lưu**. Văn bản về thanh toán và đăng nhập bị khoá. Trang của khách không được chứa
  số tài khoản, số điện thoại hay hướng dẫn chuyển khoản.
- **Tài khoản nhận tiền**: tài khoản ngân hàng dùng cho VietQR. Thêm/đổi tài khoản cần duyệt trên một
  thiết bị đã ghép khác với thiết bị gửi yêu cầu.

| Tuỳ chỉnh văn bản                            | Tài khoản nhận tiền                                    |
| -------------------------------------------- | ------------------------------------------------------ |
| ![Văn bản](../assets/guide/vi/web-texts.png) | ![Tài khoản](../assets/guide/vi/web-bank-accounts.png) |

### Nhật ký hoạt động và tài khoản cá nhân

| Nhật ký hoạt động                            | Tài khoản                                        |
| -------------------------------------------- | ------------------------------------------------ |
| ![Nhật ký](../assets/guide/vi/web-audit.png) | ![Tài khoản](../assets/guide/vi/web-account.png) |

Nhật ký ghi ai làm gì, lúc nào, ở thiết bị nào — dùng khi cần tra lại một thay đổi.

### Khi không có quyền

Mở một địa chỉ ngoài quyền sẽ thấy trang “không tìm thấy” chung, không tiết lộ màn hình đó có tồn tại.

![Không có quyền](../assets/guide/vi/web-forbidden.png)

## 7. Trang của khách

Khách không cần đăng nhập. Trang hỗ trợ sáng/tối và VI/EN.

| Thực đơn QR tại bàn                        | Giỏ hàng                                        | Đặt lịch                                          | Báo giá                                        | Mã QR sai                                       |
| ------------------------------------------ | ----------------------------------------------- | ------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------- |
| ![Menu](../assets/guide/vi/guest-menu.png) | ![Giỏ](../assets/guide/vi/guest-cart-sheet.png) | ![Đặt lịch](../assets/guide/vi/guest-booking.png) | ![Báo giá](../assets/guide/vi/guest-quote.png) | ![QR sai](../assets/guide/vi/guest-invalid.png) |

- **Gọi món QR**: khách quét mã ở bàn, chọn món (hoặc **Nói để gọi món**), ghi chú, **Gửi gọi món**. Đơn
  vào mục **Yêu cầu từ QR** để nhân viên xác nhận; giá cuối do quán xác nhận. Có nút **Gọi nhân viên**
  và **Xin hoá đơn**.
- **Đặt lịch**: chọn người/phòng, ngày, giờ trống, nhập tên và số điện thoại. Ô đồng ý nhận tin nhắc
  hẹn không được chọn sẵn.
- **Báo giá**: khách xem hạng mục, tổng tiền, hạn link và đánh dấu đã xem trước khi **Chấp nhận**.
  Chấp nhận không phải là thanh toán.

## 8. App POS / điện thoại

### 8.1. Bắt đầu

| 1. Kích hoạt máy                                | 2. Đăng nhập                                   | 3. Chọn chế độ làm việc                     |
| ----------------------------------------------- | ---------------------------------------------- | ------------------------------------------- |
| ![Kích hoạt](../assets/guide/vi/app-enroll.png) | ![Đăng nhập](../assets/guide/vi/app-login.png) | ![Chế độ](../assets/guide/vi/app-setup.png) |

1. **Kích hoạt** (một lần cho mỗi máy): mã cửa hàng + mã 10 số tạo ở web **Thiết bị**.
2. **Đăng nhập** bằng mã cửa hàng, tên đăng nhập, mật khẩu của nhân viên.
3. **Chọn chế độ**: chỉ hiện các chế độ hợp với loại thiết bị đã kích hoạt (máy thu ngân chỉ thấy
   “Thu ngân”). Các chế độ: thu ngân (POS), phục vụ, bếp (KDS), chủ quán.

Hết phiên đăng nhập: app quay về màn đăng nhập với thông báo đỏ “Phiên đăng nhập đã hết hạn”.

![Hết phiên](../assets/guide/vi/app-login-expired.png)

### 8.2. Thu ngân: bàn → gọi món → thanh toán

| Sơ đồ bàn (máy tính bảng)                        | Gọi món                                      | Giỏ                                           | Hoá đơn                                     |
| ------------------------------------------------ | -------------------------------------------- | --------------------------------------------- | ------------------------------------------- |
| ![Bàn](../assets/guide/vi/app-tables-tablet.png) | ![Gọi món](../assets/guide/vi/app-order.png) | ![Giỏ](../assets/guide/vi/app-order-cart.png) | ![Hoá đơn](../assets/guide/vi/app-bill.png) |

1. Chạm một bàn trống để mở đơn, bàn có khách để xem hoá đơn.
2. Chọn món theo danh mục, hoặc bấm **micro** và đọc món (ví dụ “hai cà phê sữa đá”). Thanh dưới hiện
   số món và tổng tiền; bấm để gửi bếp.
3. Ở hoá đơn: **tách hoá đơn**, **huỷ món** (cần người duyệt nếu vượt quyền), **gọi thêm**, **giảm
   giá**, **thanh toán** (tiền mặt hoặc VietQR), **màn hình cho khách** (hiện QR toàn màn hình) và **in**.
4. Phải **mở ca** trước khi thu tiền.

### 8.3. Các màn hình khác của thu ngân

| Yêu cầu từ QR                                         | Hết món                                                 | Ca của tôi                                      | Đơn hàng                                          |
| ----------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------- |
| ![QR](../assets/guide/vi/app-fnb-pos-qr-requests.png) | ![Hết món](../assets/guide/vi/app-fnb-pos-sold-out.png) | ![Ca](../assets/guide/vi/app-fnb-pos-shift.png) | ![Đơn](../assets/guide/vi/app-fnb-pos-orders.png) |

| Phiếu thu/chi                                              | Sổ thu chi                                         | Máy in                                                 | Cài đặt                                                 |
| ---------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------- |
| ![Phiếu](../assets/guide/vi/app-fnb-pos-cash-vouchers.png) | ![Sổ](../assets/guide/vi/app-fnb-pos-cashbook.png) | ![Máy in](../assets/guide/vi/app-fnb-pos-printers.png) | ![Cài đặt](../assets/guide/vi/app-fnb-pos-settings.png) |

- **Yêu cầu từ QR**: xác nhận hoặc từ chối đơn khách tự gọi.
- **Đơn hàng**: đơn hôm nay của chi nhánh với trạng thái (biểu tượng + chữ); lọc **Đang phục vụ** /
  **Đã thanh toán** / **Đã huỷ** / **Tất cả**, kéo xuống để làm mới. Chạm một đơn để xem món và số đã
  thu. Danh sách tự cập nhật khi có đơn mới hoặc thanh toán.
- **Hết món**: tắt món tạm thời; trang QR của khách cập nhật ngay.
- **Máy in**: bật “máy in hub” trên một máy và gán máy in cho thu ngân, bếp, bar. In lỗi sẽ có thông
  báo kèm nút **Thử lại**.
- **Cài đặt**: giao diện sáng/tối/hệ thống, ngôn ngữ, đổi chế độ làm việc, chế độ một tay, chữ lớn,
  đăng xuất.

### 8.4. Phục vụ, bếp, chủ quán

| Phục vụ                                                  | Bếp (KDS)                                          |
| -------------------------------------------------------- | -------------------------------------------------- |
| ![Phục vụ](../assets/guide/vi/app-fnb-waiter-tables.png) | ![Bếp](../assets/guide/vi/app-fnb-kds-kitchen.png) |

- **Bếp**: phiếu theo thứ tự, chạm để chuyển trạng thái. Có thể bật **tự đọc phiếu mới** và **lệnh
  giọng nói**.

| Tổng quan                                                    | Báo cáo                                                  | Khách hàng                                               | Tài khoản nhận tiền                                                |
| ------------------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Tổng quan](../assets/guide/vi/app-fnb-owner-dashboard.png) | ![Báo cáo](../assets/guide/vi/app-fnb-owner-reports.png) | ![Khách](../assets/guide/vi/app-fnb-owner-customers.png) | ![Tài khoản](../assets/guide/vi/app-fnb-owner-payout-accounts.png) |

Chủ quán duyệt yêu cầu đổi tài khoản nhận tiền ngay trên app.

### 8.5. Điện thoại, ghim, giao diện tối

Trên điện thoại, thanh dưới hiện tối đa 5 mục. Khi có nhiều màn hình hơn: 4 mục đầu (ưu tiên màn hình
đã **ghim**) và nút **Thêm** mở danh sách đầy đủ. Ghim/bỏ ghim qua biểu tượng ghim trên thanh tiêu đề
(**Ghim màn hình này** / **Bỏ ghim màn hình này**).

| Thanh dưới + Thêm                        | Sơ đồ bàn trên điện thoại                                    | Giao diện tối                                  |
| ---------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------- |
| ![Thêm](../assets/guide/vi/app-more.png) | ![Điện thoại](../assets/guide/vi/app-fnb-cashier-tables.png) | ![Tối](../assets/guide/vi/app-tables-dark.png) |

### 8.6. Màn hình theo ngành

| Spa                                                                                                                                                                   | Phòng khám                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| ![Lịch hẹn](../assets/guide/vi/app-spa-appointments.png) ![Gói](../assets/guide/vi/app-spa-treatment-packages.png) ![Phòng](../assets/guide/vi/app-spa-resources.png) | ![Hồ sơ](../assets/guide/vi/app-clinic-patient-records.png) ![Tái khám](../assets/guide/vi/app-clinic-recall.png) |

| Phòng tập                                                                                                               | Dịch vụ                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Gói tập](../assets/guide/vi/app-fitness-memberships.png) ![Ca HLV](../assets/guide/vi/app-fitness-trainer-shifts.png) | ![Báo giá](../assets/guide/vi/app-services-quotes.png) ![Dự án](../assets/guide/vi/app-services-projects.png) ![Đợt thu](../assets/guide/vi/app-services-installments.png) |

## 9. Xử lý tình huống

![Mất kết nối](../assets/guide/vi/app-offline.png)

| Tình huống / thông báo                                                         | Nguyên nhân                                                              | Cách xử lý                                                                                                       |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| “Mã cửa hàng, tên đăng nhập hoặc mật khẩu không đúng.”                         | Sai một trong ba thông tin                                               | Kiểm tra mã cửa hàng (chữ thường, có gạch nối). Quên mật khẩu: nhờ quản lý đặt lại ở **Nhân viên**.              |
| “Thao tác quá nhanh. Vui lòng thử lại sau.”                                    | Thử sai/gửi quá nhiều lần                                                | Đợi vài phút rồi thử lại.                                                                                        |
| “Phiên đăng nhập đã hết hạn” / “Bạn đã bị đăng xuất khỏi thiết bị này.”        | Hết hạn, hoặc tài khoản/thiết bị bị khoá, thu hồi                        | Đăng nhập lại. Nếu vẫn bị đăng xuất, hỏi quản lý xem tài khoản hoặc thiết bị có bị khoá/thu hồi không.           |
| “Mã không hợp lệ, đã hết hạn hoặc đã được sử dụng.” (kích hoạt máy)            | Mã quá 10 phút hoặc đã dùng                                              | Tạo mã mới ở web **Thiết bị**.                                                                                   |
| “Thiết bị này được đăng ký cho vai trò khác.”                                  | Chọn chế độ không hợp với loại thiết bị                                  | Chọn đúng chế độ, hoặc thu hồi và kích hoạt lại máy với loại khác.                                               |
| App báo mất kết nối, có **Thử lại** / **Đăng xuất**                            | Mất mạng hoặc máy chủ không phản hồi                                     | Kiểm tra Wi-Fi, bấm **Thử lại**. Lần gửi bếp bị lỗi hiện “… lần gửi bếp đang chờ thử lại” — thử lại khi có mạng. |
| Web **Bán hàng**/**Bếp & Bar** báo **Mất kết nối**, có “… chờ gửi”             | Mất mạng; thao tác đang được giữ trên trình duyệt                        | Cứ làm tiếp; máy tự gửi khi có mạng. Không tải lại trang khi đang mất mạng; đổi người thì đợi hết “chờ gửi”.     |
| “Thao tác này cần mạng (thu tiền, huỷ món, …)”                                 | Thu tiền, huỷ/giảm giá, chuyển/gộp/tách, xác nhận QR không xếp hàng được | Đợi có mạng; tạm in **tạm tính** cho khách nếu cần.                                                              |
| Hàng chờ có thao tác **bị từ chối**                                            | Máy chủ không nhận (món hết, ca đã đóng, hết quyền…)                     | Mở hàng chờ xem lý do, làm lại đúng thao tác hoặc **Bỏ thao tác này**.                                           |
| “Hàng chờ trên máy đã đầy.”                                                    | Quá 200 thao tác chờ gửi                                                 | Kết nối mạng để gửi bớt; dùng thêm máy khác nếu mất mạng lâu.                                                    |
| Bấm **In** trên web nhưng không ra phiếu                                       | Chọn sai máy in hoặc khổ giấy trong hộp thoại in                         | Chọn máy in nhiệt/USB, tắt lề và đầu trang; thử in một phiếu tạm tính.                                           |
| In lỗi                                                                         | Máy in tắt, hết giấy, sai địa chỉ                                        | Bấm **Thử lại** trên thông báo; kiểm tra ở **Máy in**. Chỉ một máy hub in mỗi phiếu.                             |
| “Hãy mở ca trước khi thu tiền.”                                                | Chưa mở ca                                                               | App: **Ca của tôi** → mở ca; web: **Mở ca** ở đầu trang **Bán hàng**.                                            |
| “Hoá đơn của bàn vừa thay đổi…” / “Dữ liệu vừa được người khác thay đổi.”      | Máy khác vừa sửa cùng đơn                                                | Xem lại hoá đơn rồi làm lại thao tác.                                                                            |
| “Bàn còn đơn QR chờ xác nhận.”                                                 | Khách vừa gửi đơn QR                                                     | Xác nhận hoặc từ chối ở **Yêu cầu từ QR** trước.                                                                 |
| Khách chuyển khoản nhưng hoá đơn chưa tự đóng                                  | Sai số tiền hoặc thiếu nội dung                                          | Xử lý ở web **Chuyển khoản cần xử lý**.                                                                          |
| Mã QR bàn bị lộ, khách lạ gọi món                                              | Mã bị chụp lại                                                           | **Sơ đồ bàn** → **Đổi mã QR**, in lại mã mới.                                                                    |
| Khách thấy “Mã QR không hợp lệ”                                                | Mã cũ đã đổi, bàn bị ẩn hoặc link sai                                    | In lại mã hiện tại của bàn.                                                                                      |
| Không thấy một màn hình/nút                                                    | Tính năng đang tắt hoặc vai trò thiếu quyền                              | Chủ quán bật ở **Tính năng** hoặc thêm quyền ở **Vai trò & quyền**.                                              |
| Mở địa chỉ thì ra trang “không tìm thấy”                                       | Không có quyền xem màn hình đó                                           | Như trên.                                                                                                        |
| “Tính năng này đang tắt.”                                                      | Module bị tắt (có thể vừa đổi trên web)                                  | Bật lại ở **Tính năng**; thiết bị nhận thay đổi trong 1 phút.                                                    |
| Không thấy **Ví MoMo**                                                         | Module MoMo chưa bật hoặc thiếu quyền `momo.manage`                      | Bật module và cấp quyền.                                                                                         |
| Số trên thẻ “Hôm nay” khác số đang nghĩ                                        | Khác chi nhánh, hoặc số lấy trước khi có đơn mới                         | Chọn đúng chi nhánh, bấm **Làm mới**; ngày tính theo múi giờ chi nhánh.                                          |
| **Máy in** báo “Không có trạm in nào hoạt động”, lệnh in nằm chờ               | Không máy POS nào đang bật trạm in                                       | Mở app POS trên máy nối máy in, vào **Máy in** và bật “Dùng thiết bị này làm trạm in”.                           |
| “Người duyệt phải là một người khác…” / “Hãy duyệt trên một thiết bị đã ghép…” | Thao tác cần người hoặc máy thứ hai duyệt                                | Nhờ quản lý/chủ quán duyệt trên máy của họ.                                                                      |
| “Văn bản này đã bị khoá…” / “Trang của khách không được chứa số tài khoản…”    | Quy tắc an toàn cho văn bản                                              | Giữ nguyên biến `{...}`, bỏ số tài khoản/số điện thoại khỏi văn bản cho khách.                                   |
| “Quán phải luôn còn ít nhất một chủ quán đang hoạt động.”                      | Đang khoá/đổi vai trò chủ quán cuối cùng                                 | Giao vai trò chủ quán cho người khác trước.                                                                      |
| Nhân viên nghỉ việc                                                            | —                                                                        | **Nhân viên** → khoá tài khoản; **Thiết bị** → thu hồi máy họ giữ.                                               |
| Cần biết ai đã sửa gì                                                          | —                                                                        | Xem **Nhật ký hoạt động**.                                                                                       |

Các giới hạn đã biết khác: [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

## 10. Cập nhật hình chụp

Hình nằm ở `docs/assets/guide/{vi,en}/`, đặt tên `web-*`, `guest-*`, `app-*`.

- **Web/khách**: chụp bằng Playwright từ bản build chạy với dữ liệu mẫu, khung 1440×900 (điện thoại
  390×844), mỗi ngôn ngữ một lượt.
- **App**: `apps/mobile/guide_shots/guide_shots_test.dart` dựng `FnbApp` thật trong môi trường test
  (không mở cửa sổ app) với phản hồi API đã ghi từ dữ liệu mẫu:

  ```bash
  cd apps/mobile
  flutter test guide_shots/guide_shots_test.dart --update-goldens \
    --dart-define=SHOTS=/tmp/fnb-shots   # đọc fixtures/<hồ-sơ>.json, ghi app/{vi,en}/*.png
  ```

  Tuỳ chọn: `--dart-define=LOCALES=vi`, `--dart-define=ONLY=app-login,app-bill`. Yêu cầu chưa có
  trong fixtures được ghi vào `.missing`; chạy API với dữ liệu mẫu rồi
  `SEED_PASSWORD='…' node guide_shots/record.mjs` để ghi chúng, sau đó chụp lại. Thư mục `guide_shots/` nằm ngoài `test/` nên không chạy
  trong `flutter test` thường.

Khi đổi giao diện đáng kể, chụp lại cả hai ngôn ngữ và cập nhật tài liệu này cùng bản tiếng Anh.
