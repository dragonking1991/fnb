import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

/// Icon names of the shared module catalog (Lucide names, see
/// packages/contracts `IconName`) → the same Lucide icons the web apps use.
const Map<String, IconData> kNavIcons = {
  'layout-dashboard': LucideIcons.layoutDashboard,
  'layout-grid': LucideIcons.layoutGrid,
  'utensils': LucideIcons.utensilsCrossed,
  'receipt': LucideIcons.receipt,
  'chef-hat': LucideIcons.chefHat,
  'wallet': LucideIcons.wallet,
  'landmark': LucideIcons.landmark,
  'qr-code': LucideIcons.qrCode,
  'clock': LucideIcons.clock,
  'bar-chart': LucideIcons.chartColumn,
  'package': LucideIcons.package,
  'file-text': LucideIcons.fileText,
  'printer': LucideIcons.printer,
  'settings': LucideIcons.settings,
  'users': LucideIcons.users,
  'store': LucideIcons.store,
  'bell': LucideIcons.bell,
  'puzzle': LucideIcons.puzzle,
  'languages': LucideIcons.languages,
  'shield': LucideIcons.shieldCheck,
  'scroll-text': LucideIcons.scrollText,
  'mic': LucideIcons.mic,
  'ban': LucideIcons.ban,
  'inbox': LucideIcons.inbox,
  'book-open': LucideIcons.bookOpen,
  'calendar-check': LucideIcons.calendarCheck,
  'network': LucideIcons.network,
};

IconData navIcon(String name) => kNavIcons[name] ?? LucideIcons.puzzle;

/// Screens implemented by this build, keyed by navigation route.
///
/// The server decides which routes a user sees (enabled modules +
/// permissions + surface). A route the server sends that this build does not
/// implement yet renders a "coming soon" screen, so turning a module on for a
/// tenant never breaks an older app version.
class ScreenRegistry {
  const ScreenRegistry(this._screens);

  final Map<String, WidgetBuilder> _screens;

  bool implements(String route) => _screens.containsKey(route);

  WidgetBuilder? builderFor(String route) => _screens[route];
}
