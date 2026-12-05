// GENERATED CODE - DO NOT MODIFY BY HAND.
// Source: packages/contracts/src/schemas/{orders,voice,kitchen}.ts
// Regenerate with `pnpm codegen` (CI runs `pnpm codegen:check`).
// coverage:ignore-file
// ignore_for_file: type=lint

// The API enforces these; the app applies them first only to explain.

/// Order line caps (`ORDER_LIMITS`).
abstract final class OrderLimits {
  static const int itemsMax = 50;
  static const int quantityMax = 99;
  static const int qrItemsMax = 30;
  static const int qrQuantityMax = 20;
  static const int noteMax = 140;
  static const int optionsPerLine = 20;
}

/// Voice draft caps (`VOICE_LIMITS`).
abstract final class VoiceLimits {
  static const int transcriptMaxChars = 500;
  static const int alternativesPerLine = 3;
  static const int unmatchedMax = 10;
}

/// Kitchen screen caps (`KITCHEN_LIMITS`).
abstract final class KitchenLimits {
  static const int ticketsMax = 100;
  static const int ticketWindowHours = 24;
  static const int itemsPerUpdate = 50;
}

/// Statuses the kitchen sets; voiding is a cashier/manager action.
const List<String> kKitchenSettableStatuses = ['pending', 'preparing', 'ready', 'served'];

/// Allowed kitchen moves: one step back undoes a mis-tap.
const Map<String, List<String>> kKitchenTransitions = {
  'pending': ['preparing', 'ready'],
  'preparing': ['pending', 'ready'],
  'ready': ['preparing', 'served'],
  'served': [],
  'voided': [],
};
