import 'package:material_ui/material_ui.dart';

/// Lucide icon names used by the shared module catalog → Material icons.
const Map<String, IconData> kNavIcons = {
  'layout-grid': Icons.grid_view_rounded,
  'layout-dashboard': Icons.dashboard_outlined,
  'receipt': Icons.receipt_long_outlined,
  'bell': Icons.notifications_active_outlined,
  'clock': Icons.schedule_outlined,
  'printer': Icons.print_outlined,
  'chef-hat': Icons.soup_kitchen_outlined,
  'bar-chart': Icons.bar_chart_rounded,
  'settings': Icons.settings_outlined,
};

IconData navIcon(String name) => kNavIcons[name] ?? Icons.extension_outlined;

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
