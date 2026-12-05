# ADR 0004 — Web dùng BFF với cookie HttpOnly

- Trạng thái: Chấp nhận · Ngày: 2026-11-26

## Bối cảnh

Token trong `localStorage` bị XSS đánh cắp; app quản trị có quyền nhạy cảm.

## Quyết định

Next.js là Backend-for-Frontend: đăng nhập qua Server Action, access/refresh token nằm trong
cookie `__Host-` HttpOnly Secure SameSite=Lax; mọi gọi API diễn ra ở server; refresh âm thầm
trong `proxy.ts`. CSP nonce + `strict-dynamic`. Server Actions kiểm tra Origin (CSRF).
BFF chỉ chuyển **một** IP client đã kiểm tra (`TRUSTED_PROXY_HOPS`) sang API.

## Hệ quả

- (+) JavaScript trình duyệt không chạm vào token; một nơi xử lý refresh.
- (−) Trang phải render động (nonce); `proxy.ts` chỉ là UX, API vẫn ủy quyền mọi request.
