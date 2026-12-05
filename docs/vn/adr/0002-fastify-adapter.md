# ADR 0002 — Fastify adapter cho NestJS

- Trạng thái: Chấp nhận · Ngày: 2026-11-26

## Bối cảnh

NestJS 12 khuyến nghị `NodeAdapter` mới; Fastify trưởng thành, nhanh, có sẵn giới hạn body,
`trustProxy` linh hoạt, logger pino, raw body cho webhook.

## Quyết định

Dùng `@nestjs/platform-fastify`: `bodyLimit` 64 KB, `routerOptions.maxParamLength` 200, không tin
`x-request-id` của client, `trustProxy` chỉ nhận danh sách địa chỉ, raw body cho xác thực HMAC.

## Hệ quả

Xem lại khi NodeAdapter ổn định và có đủ tính năng tương đương (rawBody, trust proxy).
