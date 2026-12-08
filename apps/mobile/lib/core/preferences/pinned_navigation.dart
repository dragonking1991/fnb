import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'preferences.dart';

typedef PinScope = ({String tenantId, String userId});

class PinnedNavigation extends Notifier<List<String>> {
  PinnedNavigation(this.scope);
  final PinScope scope;

  String get _scopeKey => jsonEncode([scope.tenantId, scope.userId]);

  Map<String, Object?> _saved() {
    try {
      final raw = ref.read(sharedPreferencesProvider).getString(PrefKeys.pinnedNavigation);
      final decoded = raw == null ? null : jsonDecode(raw);
      return decoded is Map<String, Object?> ? decoded : {};
    } on FormatException {
      return {};
    }
  }

  static bool _valid(Object? route) =>
      route is String && RegExp(r'^/[a-z][a-z-]*$').hasMatch(route);

  @override
  List<String> build() {
    final saved = _saved()[_scopeKey];
    return saved is List ? saved.where(_valid).cast<String>().toSet().toList() : const [];
  }

  Future<void> toggle(String route, Iterable<String> accessibleRoutes) async {
    if (!_valid(route) || !accessibleRoutes.contains(route)) return;
    final next = state.contains(route)
        ? state.where((entry) => entry != route).toList()
        : [...state, route];
    final saved = _saved()..[_scopeKey] = next;
    await ref
        .read(sharedPreferencesProvider)
        .setString(PrefKeys.pinnedNavigation, jsonEncode(saved));
    if (ref.mounted) state = next;
  }
}

final pinnedNavigationProvider = NotifierProvider.family<PinnedNavigation, List<String>, PinScope>(
  PinnedNavigation.new,
);
