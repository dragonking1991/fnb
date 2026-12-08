// GENERATED CODE - DO NOT MODIFY BY HAND.
// Source: packages/contracts/src/{schemas/{orders,voice,kitchen,menu},modules/catalog}.ts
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

/// Orders module quick note chips (`QUICK_NOTE_LIMITS`).
abstract final class QuickNoteLimits {
  static const int countMax = 12;
  static const int lengthMax = 40;
}

/// Menu caps (`MENU_LIMITS`).
abstract final class MenuLimits {
  static const int categoriesPerTenant = 100;
  static const int productsPerTenant = 1000;
  static const int optionGroupsPerTenant = 100;
  static const int optionsPerGroup = 30;
  static const int optionGroupsPerProduct = 10;
  static const int selectMax = 10;
  static const int optionPriceMax = 100000000;
  static const int itemsPerUpdate = 100;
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
