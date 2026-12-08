import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';

class Customer {
  const Customer({
    required this.id,
    required this.name,
    required this.phone,
    required this.tags,
    required this.notes,
    required this.messagingConsent,
    required this.version,
  });

  factory Customer.fromJson(Object? value) {
    if (value case {
      'id': final String id,
      'name': final String name,
      'phone': final String phone,
      'tags': final List<Object?> tags,
      'notes': final String notes,
      'messagingConsent': final bool consent,
      'version': final int version,
    }) {
      if (version > 0 && tags.every((tag) => tag is String)) {
        return Customer(
          id: id,
          name: name,
          phone: phone,
          tags: tags.cast<String>().toList(growable: false),
          notes: notes,
          messagingConsent: consent,
          version: version,
        );
      }
    }
    throw const FormatException('Invalid customer');
  }

  final String id;
  final String name;
  final String phone;
  final List<String> tags;
  final String notes;
  final bool messagingConsent;
  final int version;
}

class CustomerPage {
  const CustomerPage(this.customers, this.nextCursor);

  factory CustomerPage.fromJson(Object? value) {
    if (value case {'customers': final List<Object?> rows, 'nextCursor': final Object? cursor}) {
      if (cursor == null || cursor is String) {
        return CustomerPage(rows.map(Customer.fromJson).toList(), cursor as String?);
      }
    }
    throw const FormatException('Invalid customer page');
  }

  final List<Customer> customers;
  final String? nextCursor;
}

typedef CustomerQuery = ({String search, String? after});

final customersProvider = FutureProvider.autoDispose.family<CustomerPage, CustomerQuery>((
  ref,
  query,
) async {
  final config = await ref.watch(appConfigProvider.future);
  if (!config.modules.contains('customers') || !config.can('customer.view')) {
    throw const ApiProblem(403, 'forbidden');
  }
  final params = Uri(
    queryParameters: {
      'q': query.search,
      'limit': '30',
      if (query.after != null) 'after': query.after!,
    },
  ).query.replaceAll('+', '%20');
  final json = await ref.watch(apiClientProvider).get('/v1/customers?$params');
  return CustomerPage.fromJson(json);
});
