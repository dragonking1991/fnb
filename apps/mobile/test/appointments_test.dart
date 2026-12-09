import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/auth/session.dart';
import 'package:fnb_mobile/core/auth/token_store.dart';
import 'package:fnb_mobile/core/config/app_config.dart';
import 'package:fnb_mobile/core/network/api_client.dart';
import 'package:fnb_mobile/core/preferences/preferences.dart';
import 'package:fnb_mobile/core/realtime/realtime_client.dart';
import 'package:fnb_mobile/core/theme/app_theme.dart';
import 'package:fnb_mobile/features/appointments/appointments_screen.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

const _branch = 'branch-1';
const _customer = '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _resource = '7f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _early = '8f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const _late = '9f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';

class _English extends PreferencesController {
  @override
  Preferences build() => const Preferences(themeMode: ThemeMode.light, locale: 'en');
}

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

DateTime get _today {
  final now = DateTime.now();
  return DateTime(now.year, now.month, now.day);
}

Map<String, Object?> _appointment(String id, int hour, {String status = 'booked', int v = 1}) => {
  'id': id,
  'branchId': _branch,
  'customerId': _customer,
  'resourceId': _resource,
  'startsAt': _today.add(Duration(hours: hour)).toUtc().toIso8601String(),
  'endsAt': _today.add(Duration(hours: hour, minutes: 30)).toUtc().toIso8601String(),
  'status': status,
  'version': v,
};

const _customerJson = {
  'id': _customer,
  'name': 'Lan',
  'phone': '+84912345678',
  'tags': <String>[],
  'notes': '',
  'messagingConsent': false,
  'version': 1,
  'consentUpdatedAt': '2026-12-08T00:00:00Z',
};

const _resources = {
  'timezone': 'Asia/Ho_Chi_Minh',
  'resources': [
    {
      'id': _resource,
      'branchId': _branch,
      'name': 'Room A',
      'kind': 'room',
      'isActive': true,
      'version': 1,
    },
  ],
};

AppConfig _config({Set<String>? permissions, bool enabled = true, bool packages = false}) =>
    AppConfig(
      industryKey: 'spa',
      tenantName: 'Demo',
      userDisplayName: 'Staff',
      roles: const [],
      branches: const [Branch(id: _branch, name: 'Main')],
      nav: const [],
      permissions:
          permissions ?? {'appointment.view', 'appointment.edit', 'customer.view', 'resource.view'},
      modules: {'customers', if (enabled) 'appointments', if (packages) 'treatment_packages'},
      textOverrides: const {},
      configVersion: '1',
    );

/// Default handler serves one day of appointments, the resource and customer.
Future<http.Response> _serve(http.Request request, List<Map<String, Object?>> rows) async {
  final path = request.url.path;
  if (path.endsWith('/resources')) return _json(_resources);
  if (path == '/v1/customers/$_customer') return _json(_customerJson);
  if (path == '/v1/customers') {
    return _json({
      'customers': [_customerJson],
      'nextCursor': null,
    });
  }
  return _json({'appointments': rows, 'timezone': 'Asia/Ho_Chi_Minh', 'nextCursor': null});
}

Future<void> _mount(
  WidgetTester tester,
  Future<http.Response> Function(http.Request) handler, {
  AppConfig? config,
}) async {
  final api = ApiClient(
    baseUrl: Uri.parse('https://api.test'),
    tokens: MemoryTokenStore(),
    httpClient: MockClient(handler),
  );
  final container = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      preferencesProvider.overrideWith(_English.new),
      apiClientProvider.overrideWithValue(api),
      realtimeProvider.overrideWithValue(null),
      appConfigProvider.overrideWith((ref) async => config ?? _config()),
    ],
  );
  addTearDown(() {
    container.dispose();
    api.close();
  });
  await container.read(appConfigProvider.future);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(
        theme: buildTheme(Brightness.light),
        home: const Scaffold(body: AppointmentsScreen()),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('check-in chooses a package and excludes exhausted packages', (tester) async {
    final writes = <http.Request>[];
    await _mount(
      tester,
      config: _config(
        packages: true,
        permissions: {
          'appointment.view',
          'appointment.edit',
          'customer.view',
          'resource.view',
          'treatment_package.view',
        },
      ),
      (request) async {
        if (request.url.path.endsWith('/treatment-packages')) {
          return _json({
            'packages': [
              {
                'id': _late,
                'name': 'Facial course',
                'sessions': 5,
                'sessionsRemaining': 4,
                'status': 'active',
              },
              {
                'id': _resource,
                'name': 'Used course',
                'sessions': 5,
                'sessionsRemaining': 0,
                'status': 'exhausted',
              },
            ],
            'nextCursor': null,
          });
        }
        if (request.method == 'POST') {
          writes.add(request);
          return _json(_appointment(_early, 9, status: 'checked_in', v: 2));
        }
        return _serve(request, [_appointment(_early, 9)]);
      },
    );
    await tester.tap(find.text('Lan'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Checked in'));
    await tester.pumpAndSettle();
    expect(find.text('Used course'), findsNothing);
    await tester.tap(find.text('Facial course'));
    await tester.pumpAndSettle();
    expect(jsonDecode(writes.single.body), {
      'version': 1,
      'status': 'checked_in',
      'treatmentPackageId': _late,
    });
  });
  testWidgets('lists the local day sorted by start time and moves between days', (tester) async {
    final requests = <http.Request>[];
    await _mount(tester, (request) {
      requests.add(request);
      return _serve(request, [
        {..._appointment(_late, 15), 'source': 'online'},
        _appointment(_early, 9),
      ]);
    });
    final list = requests.lastWhere((r) => r.url.path.endsWith('/appointments'));
    expect(list.url.queryParameters['startsAt'], _today.toUtc().toIso8601String());
    expect(
      list.url.queryParameters['endsAt'],
      DateTime(_today.year, _today.month, _today.day + 1).toUtc().toIso8601String(),
    );
    expect(find.textContaining('Room A · Booked'), findsNWidgets(2));
    // Only the customer-made booking is labelled; a missing source means staff-made.
    expect(find.text('Room A · Booked · Booked online'), findsOneWidget);
    expect(find.text('Lan'), findsNWidgets(2));
    final early = tester.getTopLeft(find.textContaining('09:00')).dy;
    final late = tester.getTopLeft(find.textContaining('15:00')).dy;
    expect(early, lessThan(late));

    await tester.tap(find.byTooltip('Next day'));
    await tester.pumpAndSettle();
    final next = requests.lastWhere((r) => r.url.path.endsWith('/appointments'));
    expect(
      next.url.queryParameters['startsAt'],
      DateTime(_today.year, _today.month, _today.day + 1).toUtc().toIso8601String(),
    );
  });

  testWidgets('disabled module or missing view permission sends no request', (tester) async {
    for (final config in [
      _config(enabled: false),
      _config(permissions: {'appointment.edit'}),
    ]) {
      var calls = 0;
      await _mount(tester, (request) async {
        calls++;
        return _json({});
      }, config: config);
      expect(find.text('Book appointment'), findsNothing);
      expect(calls, 0);
    }
  });

  testWidgets('check-in sends the current version; cancel asks for confirmation first', (
    tester,
  ) async {
    final posts = <http.Request>[];
    await _mount(tester, (request) async {
      if (request.method == 'POST') {
        posts.add(request);
        final body = jsonDecode(request.body) as Map<String, Object?>;
        return _json(_appointment(_early, 9, status: body['status']! as String, v: 4));
      }
      return _serve(request, [_appointment(_early, 9, v: 3)]);
    });
    await tester.tap(find.byIcon(LucideIcons.ellipsis));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Checked in'));
    await tester.pumpAndSettle();
    expect(posts.single.url.path, '/v1/branches/$_branch/appointments/$_early/status');
    expect(jsonDecode(posts.single.body), {'version': 3, 'status': 'checked_in'});

    await tester.tap(find.byIcon(LucideIcons.ellipsis));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancelled'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(posts, hasLength(1));
  });

  testWidgets('booking picks customer and resource; overlap keeps the form open', (tester) async {
    final posts = <http.Request>[];
    await _mount(tester, (request) async {
      if (request.method == 'POST') {
        posts.add(request);
        return _json({
          'code': 'conflict',
          'detail': 'appointment_overlap',
          'status': 409,
          'title': 'Conflict',
        }, 409);
      }
      return _serve(request, const []);
    });
    await tester.tap(find.text('Book appointment'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(posts, isEmpty);

    await tester.tap(find.widgetWithText(OutlinedButton, 'Search'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Lan'));
    await tester.tap(find.text('Select active resource'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Room A').last);
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Save'));
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();

    final body = jsonDecode(posts.single.body) as Map<String, Object?>;
    expect(body['customerId'], _customer);
    expect(body['resourceId'], _resource);
    final start = DateTime.parse(body['startsAt']! as String);
    final end = DateTime.parse(body['endsAt']! as String);
    expect(end.difference(start), const Duration(minutes: 60));
    expect((body['startsAt']! as String).endsWith('Z'), isTrue);
    expect(find.textContaining('already booked'), findsOneWidget);
    expect(find.text('Book appointment'), findsOneWidget);
  });

  testWidgets('lost booking response tells staff to check the list before rebooking', (
    tester,
  ) async {
    await _mount(tester, (request) async {
      if (request.method == 'POST') throw http.ClientException('offline');
      return _serve(request, const []);
    });
    await tester.tap(find.text('Book appointment'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(OutlinedButton, 'Search'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Lan'));
    await tester.tap(find.text('Select active resource'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Room A').last);
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Save'));
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(find.textContaining('unclear whether the appointment was saved'), findsOneWidget);
  });
}
