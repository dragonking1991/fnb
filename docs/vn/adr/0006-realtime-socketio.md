# ADR 0006 — Realtime bằng Socket.io, chỉ server đẩy

- Trạng thái: Chấp nhận · Ngày: 2026-11-26

## Bối cảnh

POS/KDS/phục vụ cần cập nhật < 1 giây; client Flutter + web; scale nhiều instance.

## Quyết định

Socket.io chỉ transport `websocket`, path `/realtime`, Redis adapter. Phòng do server gán theo
token + surface + quyền (tenant, chi nhánh, KDS, trạm in, duyệt thanh toán). Client **không
gửi sự kiện nghiệp vụ** — mọi thay đổi đi qua REST có kiểm tra quyền. Ngắt kết nối khi token
hết hạn; giới hạn gói tin.

## Hệ quả

Logic nằm ở REST (dễ test, idempotent); realtime chỉ là kênh thông báo.
