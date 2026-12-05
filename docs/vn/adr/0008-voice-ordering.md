# ADR 0008 — Gọi món bằng giọng nói & bếp đọc phiếu

- Trạng thái: Chấp nhận · Ngày: 2026-12-02

## Bối cảnh

Nhân viên phục vụ (và khách qua QR) muốn đọc order vào điện thoại, kèm ghi chú, thay vì chạm
từng món; bếp muốn **nghe** phiếu mới thay vì phải nhìn màn hình. Quán ăn thường ồn (quạt,
nhạc, máy xay, khách nói chuyện), điện thoại đủ loại, khách không cài thêm gì. Giọng nói không
được tạo ra đơn sai mà không ai kiểm; không giữ giọng nói của khách (dữ liệu cá nhân — Nghị
định 13/2023); không phát sinh phí theo phút khi chưa có gói trả phí.

## Quyết định

1. **Nhận dạng ngay trên thiết bị.** App dùng `speech_to_text` (bộ nhận dạng của Android/iOS),
   web khách dùng Web Speech API của trình duyệt; ngôn ngữ nói `vi-VN`/`en-US` do người nói
   chọn. Không có máy chủ nhận dạng riêng.
2. **API chỉ nhận văn bản, trả về bản nháp.** Văn bản ≤ 500 ký tự (`plainText`); bộ phân tích
   chạy trên server với thực đơn hiện tại (giá và tình trạng hết món theo server), có trần
   token/dòng/số lượng, so khớp không dấu và chấp nhận sai nhẹ, kèm gợi ý thay thế. Không tạo
   đơn, không ghi DB, không ghi log câu nói. Người dùng luôn xem lại rồi gửi đơn qua API gọi món
   thường (`Idempotency-Key`, giá tính lại, mọi kiểm tra như gọi bằng tay).
3. **Tiếng ồn xử lý theo lớp, không lọc âm thanh (DSP).** Bộ nhận dạng của Google/Apple được
   huấn luyện trên âm thanh thô — khử ồn/tự chỉnh âm lượng trước khi nhận dạng thường làm
   **giảm** độ chính xác; trang web trên điện thoại cũng không chèn được bộ lọc vào luồng mic
   của Web Speech API (`start(audioTrack)` mới có trên Chrome desktop). Thay vào đó:
   - màn hình nhắc cách nói ở chỗ ồn, có thanh mức âm thanh để biết mic đang nghe;
   - ngừng nghe khi người nói dừng, tối đa 20 s nếu tiếng ồn không dứt;
   - kết quả không có chữ/số (chỉ tạp âm) coi như "chưa nghe thấy", không gửi lên server;
   - cụm từ bộ nhận dạng chưa chốt hoặc chấm điểm < 0,6 → cảnh báo "Nghe chưa rõ";
   - server bỏ từ ậm ừ ("ờ", "ừm", "uh"…); dòng khớp gần đúng, số lượng bị cắt theo trần hoặc
     ghi chú dài bất thường (> 8 từ) được đánh dấu "chưa chắc" để người dùng kiểm.
4. **Module `voice_ordering`** (mặc định bật, phụ thuộc `orders` + `menu`) với cài đặt
   `guestVoice` để tắt riêng cho khách. Tắt module → API trả 403, nút mic biến mất, bếp ngừng
   đọc. Không có quyền riêng: ai có `order.create` thì dùng được. Giới hạn 30 lần/phút (nhân
   viên), 20 lần/phút theo bàn + IP (khách); khách có trần số lượng/số dòng chặt hơn.
5. **Bếp đọc to ngay trên thiết bị** bằng `flutter_tts`: chỉ ở chế độ bếp (KDS) khi module bật;
   tự đọc phiếu mới là tuỳ chọn theo từng máy, mặc định tắt; hàng đợi tối đa 5 câu, bỏ ký tự
   markup, rời màn hình, đổi chi nhánh hoặc tắt module thì dừng ngay. Câu đọc là văn bản dịch được
   (`kitchen.speech.*`), quán tuỳ chỉnh được.
6. **Né lỗi plugin.** `speech_to_text` 7.5.0 tính sai hẹn giờ `listenFor`/`pauseFor` (cắt câu
   sau vài giây) → app tự hẹn giờ (3 s im lặng, 6 s chờ lời đầu, tối đa 20 s), `finalTimeout`
   bằng 0 và chờ thêm 300 ms sau "done" vì Android báo lỗi sau đó. `flutter_tts` 4.2.5: không
   dùng `awaitSpeakCompletion` (trên iOS `stop` không giải phóng lời chờ); iOS phát qua
   category `playback` + `duckOthers`.

## Hệ quả

- Không tốn phí nhận dạng và không có máy chủ nào của hệ thống giữ âm thanh. Đổi lại, độ chính
  xác phụ thuộc máy/trình duyệt, và bộ nhận dạng của Google/Apple có thể xử lý âm thanh trên
  máy chủ của họ — giao diện nói rõ điều này (dòng quyền riêng tư cạnh nút mic, lời xin quyền
  micro trên iOS).
- Firefox và vài trình duyệt không có Web Speech API → nút mic tự ẩn, khách vẫn chạm để gọi
  món. Safari có thể không chấm điểm kết quả (điểm 0 = không chấm), khi đó chỉ dựa vào trạng
  thái đã chốt.
- Bản nháp có thể sai → bước xem lại là bắt buộc; giọng nói không mở thêm đường nào vào đơn.
- Hướng mở rộng: tên gọi riêng theo món, gợi ý cụm từ cho bộ nhận dạng, nhận dạng trên cloud cho
  gói cao (cần khách đồng ý rõ ràng) — xem [EXTENSIONS.md](../EXTENSIONS.md).
