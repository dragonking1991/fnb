import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/ids.dart';
import '../customers/customers.dart';

const kAppointmentStatuses = {'booked', 'checked_in', 'completed', 'cancelled', 'no_show'};

/// Transitions the API accepts; mirrors AppointmentsService.status.
List<String> nextStatuses(Appointment appointment, DateTime now) => switch (appointment.status) {
  'booked' => ['checked_in', 'cancelled', if (!appointment.startsAt.isAfter(now)) 'no_show'],
  'checked_in' => ['completed', 'cancelled'],
  _ => const [],
};

class Appointment {
  const Appointment({
    required this.id,
    required this.customerId,
    required this.resourceId,
    required this.startsAt,
    required this.endsAt,
    required this.status,
    required this.version,
    this.online = false,
  });

  factory Appointment.fromJson(Object? value) {
    if (value case {
      'id': final String id,
      'customerId': final String customerId,
      'resourceId': final String resourceId,
      'startsAt': final String startsAt,
      'endsAt': final String endsAt,
      'status': final String status,
      'version': final int version,
    }) {
      // Servers before online booking send no source; their appointments are all staff-made.
      final source = (value as Map)['source'] ?? 'staff';
      final start = DateTime.tryParse(startsAt);
      final end = DateTime.tryParse(endsAt);
      if (isUuid(id) &&
          isUuid(customerId) &&
          isUuid(resourceId) &&
          start != null &&
          end != null &&
          end.isAfter(start) &&
          kAppointmentStatuses.contains(status) &&
          (source == 'staff' || source == 'online') &&
          version > 0) {
        return Appointment(
          id: id,
          customerId: customerId,
          resourceId: resourceId,
          startsAt: start.toUtc(),
          endsAt: end.toUtc(),
          status: status,
          version: version,
          online: source == 'online',
        );
      }
    }
    throw const FormatException('Invalid appointment');
  }

  final String id;
  final String customerId;
  final String resourceId;
  final DateTime startsAt;
  final DateTime endsAt;
  final String status;
  final int version;

  /// Booked by the customer on the public booking page.
  final bool online;
}

class TreatmentPackageChoice {
  const TreatmentPackageChoice({
    required this.id,
    required this.name,
    required this.sessions,
    required this.sessionsRemaining,
  });

  factory TreatmentPackageChoice.fromJson(Object? value) {
    if (value
        case {
          'id': final String id,
          'name': final String name,
          'sessions': final int sessions,
          'sessionsRemaining': final int remaining,
          'status': 'active',
        }
        when isUuid(id) &&
            name.isNotEmpty &&
            sessions > 0 &&
            remaining > 0 &&
            remaining <= sessions) {
      return TreatmentPackageChoice(
        id: id,
        name: name,
        sessions: sessions,
        sessionsRemaining: remaining,
      );
    }
    throw const FormatException('Invalid treatment package');
  }

  final String id;
  final String name;
  final int sessions;
  final int sessionsRemaining;
}

class AppointmentPage {
  const AppointmentPage(this.appointments, this.timezone, this.nextCursor);

  factory AppointmentPage.fromJson(Object? value) {
    if (value case {
      'appointments': final List<Object?> rows,
      'timezone': final String timezone,
      'nextCursor': final Object? cursor,
    }) {
      if (cursor == null || cursor is String) {
        final appointments = rows.map(Appointment.fromJson).toList()
          ..sort((a, b) => a.startsAt.compareTo(b.startsAt));
        return AppointmentPage(appointments, timezone, cursor as String?);
      }
    }
    throw const FormatException('Invalid appointment page');
  }

  final List<Appointment> appointments;
  final String timezone;
  final String? nextCursor;
}

class Resource {
  const Resource({
    required this.id,
    required this.name,
    required this.kind,
    required this.isActive,
  });

  factory Resource.fromJson(Object? value) {
    if (value case {
      'id': final String id,
      'name': final String name,
      'kind': final String kind,
      'isActive': final bool isActive,
    }) {
      if (isUuid(id) && {'person', 'room', 'chair', 'equipment'}.contains(kind)) {
        return Resource(id: id, name: name, kind: kind, isActive: isActive);
      }
    }
    throw const FormatException('Invalid resource');
  }

  final String id;
  final String name;
  final String kind;
  final bool isActive;
}

bool canViewAppointments(AppConfig config, String branch) =>
    config.modules.contains('appointments') &&
    config.can('appointment.view') &&
    config.branches.any((b) => b.id == branch);

/// Booking and rescheduling need to pick both a customer and a resource.
bool canBook(AppConfig config) =>
    config.can('appointment.edit') && config.can('customer.view') && config.can('resource.view');

/// [from]/[to] are device-local midnights; the API receives UTC instants.
typedef AppointmentQuery = ({
  String branch,
  DateTime from,
  DateTime to,
  String? resource,
  String? after,
});

final appointmentsProvider = FutureProvider.autoDispose.family<AppointmentPage, AppointmentQuery>((
  ref,
  query,
) async {
  final config = await ref.watch(appConfigProvider.future);
  if (!canViewAppointments(config, query.branch)) throw const ApiProblem(403, 'forbidden');
  final params = Uri(
    queryParameters: {
      'startsAt': query.from.toUtc().toIso8601String(),
      'endsAt': query.to.toUtc().toIso8601String(),
      'limit': '100',
      if (query.resource != null) 'resourceId': query.resource!,
      if (query.after != null) 'after': query.after!,
    },
  ).query;
  return AppointmentPage.fromJson(
    await ref.watch(apiClientProvider).get('/v1/branches/${query.branch}/appointments?$params'),
  );
});

final resourcesProvider = FutureProvider.autoDispose.family<List<Resource>, String>((
  ref,
  branch,
) async {
  final config = await ref.watch(appConfigProvider.future);
  if (!canViewAppointments(config, branch) || !config.can('resource.view')) {
    throw const ApiProblem(403, 'forbidden');
  }
  final json = await ref.watch(apiClientProvider).get('/v1/branches/$branch/resources');
  if (json case {'resources': final List<Object?> rows}) {
    return rows.map(Resource.fromJson).toList(growable: false);
  }
  throw const FormatException('Invalid resources');
});

final appointmentCustomerProvider = FutureProvider.autoDispose.family<Customer, String>((
  ref,
  id,
) async {
  final config = await ref.watch(appConfigProvider.future);
  if (!config.modules.contains('customers') || !config.can('customer.view') || !isUuid(id)) {
    throw const ApiProblem(403, 'forbidden');
  }
  return Customer.fromJson(await ref.watch(apiClientProvider).get('/v1/customers/$id'));
});
