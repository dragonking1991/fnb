import '../core/modules/module_registry.dart';
import '../features/appointments/appointments_screen.dart';
import '../features/cashbook/cashbook_screen.dart';
import '../features/customers/customers_screen.dart';
import '../features/industry_packs/memberships_screen.dart';
import '../features/industry_packs/patient_records_screen.dart';
import '../features/industry_packs/recall_screen.dart';
import '../features/industry_packs/resources_screen.dart';
import '../features/industry_packs/services_screen.dart';
import '../features/kitchen/kitchen_screen.dart';
import '../features/menu/sold_out_screen.dart';
import '../features/orders/orders_screen.dart';
import '../features/orders/qr_requests_screen.dart';
import '../features/reports/reports_screen.dart';
import '../features/settings/payout_accounts_screen.dart';
import '../features/settings/printers_screen.dart';
import '../features/settings/settings_screen.dart';
import '../features/shifts/cash_vouchers_screen.dart';
import '../features/shifts/shift_screen.dart';
import '../features/tables/tables_screen.dart';
import '../features/treatment_packages/treatment_packages_screen.dart';

/// Screens implemented in this build. To ship a new module screen: add the
/// module + nav entry in packages/contracts (catalog), run `pnpm codegen`,
/// then register its route here. See docs/MODULES.md.
final ScreenRegistry kScreenRegistry = ScreenRegistry({
  '/memberships': (_) => const MembershipsScreen(),
  '/resources': (_) => const ResourcesScreen(),
  '/trainer-shifts': (_) => const ResourcesScreen(trainers: true),
  '/patient-records': (_) => const PatientRecordsScreen(),
  '/recall': (_) => const RecallScreen(),
  '/quotes': (_) => const ServicesScreen(),
  '/projects': (_) => const ServicesScreen(view: ServiceView.projects),
  '/installments': (_) => const ServicesScreen(view: ServiceView.installments),
  '/treatment-packages': (_) => const TreatmentPackagesScreen(),
  '/cashbook': (_) => const CashbookScreen(),
  '/cash-vouchers': (_) => const CashVouchersScreen(),
  '/dashboard': (_) => const ReportsScreen(overview: true),
  '/reports': (_) => const ReportsScreen(),
  '/appointments': (_) => const AppointmentsScreen(),
  '/customers': (_) => const CustomersScreen(),
  '/tables': (_) => const TablesScreen(),
  '/orders': (_) => const OrdersScreen(),
  '/qr-requests': (_) => const QrRequestsScreen(),
  '/shift': (_) => const ShiftScreen(),
  '/kitchen': (_) => const KitchenScreen(),
  '/sold-out': (_) => const SoldOutScreen(),
  '/printers': (_) => const PrintersScreen(),
  '/payout-accounts': (_) => const PayoutAccountsScreen(),
  '/settings': (_) => const SettingsScreen(),
});
