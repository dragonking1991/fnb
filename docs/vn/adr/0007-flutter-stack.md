# ADR 0007 — Ngăn xếp Flutter: material_ui, Riverpod 3, go_router

- Trạng thái: Chấp nhận · Ngày: 2026-11-27

## Bối cảnh

Flutter 3.47+ tách Material khỏi SDK lõi (`package:flutter/material.dart` deprecated). App cần
DI/test dễ, điều hướng có guard, ít dependency (supply chain).

## Quyết định

`material_ui` (publisher flutter.dev), `flutter_riverpod` 3 (Notifier/AsyncNotifier, retry chỉ cho
lỗi mạng), `go_router` 18 (guard theo phiên + chế độ thiết bị), `flutter_secure_storage`,
`shared_preferences` (allowlist khoá), `http`, `socket_io_client`. Một app, nhiều chế độ (surface).

## Hệ quả

Màn hình được đăng ký trong `ScreenRegistry`; route server gửi mà app chưa có → "Sắp ra mắt",
nên bật module mới không làm vỡ bản app cũ.
