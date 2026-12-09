import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/plain_text.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../customers/customers.dart';
import '../orders/order_cart.dart';

/// The scrolling page of an industry screen: hint, filters, actions and cards
/// with a steady gap, so a field's floating label never touches the text above.
class IndustryList extends StatelessWidget {
  const IndustryList({required this.children, super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => ListView.separated(
    padding: const EdgeInsets.all(FnbSpacing.s4),
    itemCount: children.length,
    itemBuilder: (_, index) => children[index],
    separatorBuilder: (_, _) => const SizedBox(height: FnbSpacing.s3),
  );
}

enum IndustryInputType { text, date, time, weekdays }

class IndustryInput {
  const IndustryInput(
    this.key,
    this.label, {
    this.value = '',
    this.number = false,
    this.options,
    this.multiline = false,
    this.type = IndustryInputType.text,
  });
  final String key;
  final String label;
  final String value;
  final bool number;
  final bool multiline;
  final Map<String, String>? options;
  final IndustryInputType type;
}

Future<bool> editIndustry(
  BuildContext context, {
  required String title,
  required String path,
  required List<IndustryInput> fields,
  required Map<String, Object?> Function(Map<String, String>) body,
  bool put = false,
  bool patch = false,
  bool sensitive = false,
}) async =>
    await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _IndustryEditor(
        title: title,
        path: path,
        fields: fields,
        body: body,
        put: put,
        patch: patch,
        sensitive: sensitive,
      ),
    ) ??
    false;

class _IndustryEditor extends ConsumerStatefulWidget {
  const _IndustryEditor({
    required this.title,
    required this.path,
    required this.fields,
    required this.body,
    required this.put,
    required this.patch,
    required this.sensitive,
  });
  final String title;
  final String path;
  final List<IndustryInput> fields;
  final Map<String, Object?> Function(Map<String, String>) body;
  final bool put;
  final bool patch;
  final bool sensitive;
  @override
  ConsumerState<_IndustryEditor> createState() => _IndustryEditorState();
}

class _IndustryEditorState extends ConsumerState<_IndustryEditor> with WidgetsBindingObserver {
  late final _controllers = {
    for (final field in widget.fields)
      field.key: TextEditingController(
        text: field.value.isEmpty ? field.options?.keys.first ?? '' : field.value,
      ),
  };
  final _key = newIdempotencyKey();
  Map<String, Object?>? _pending;
  bool _busy = false;
  String? _error;
  bool _privacyMasked = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (widget.sensitive && state != AppLifecycleState.resumed) {
      setState(() => _privacyMasked = true);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final t = ref.read(translatorProvider);
    try {
      final body =
          _pending ??
          widget.body({
            for (final entry in _controllers.entries)
              entry.key: sanitizePlainText(entry.value.text),
          });
      setState(() {
        _busy = true;
        _pending = body;
        _error = null;
      });
      final client = ref.read(apiClientProvider);
      if (widget.put) {
        await client.put(widget.path, body: body);
      } else if (widget.patch) {
        await client.patch(widget.path, body: body);
      } else {
        await client.post(widget.path, body: body, idempotencyKey: _key);
      }
      if (mounted) Navigator.of(context).pop(true);
    } on ApiProblem catch (error) {
      if (mounted) {
        setState(() {
          _error = error.status >= 500 || error.status == 429
              ? t('industry.uncertain')
              : t.errorText(error.code);
          if (error.status < 500 && error.status != 429) _pending = null;
        });
      }
    } on NetworkFailure {
      if (mounted) setState(() => _error = t('industry.uncertain'));
    } on FormatException {
      if (mounted) {
        setState(
          () => _error = t(_pending == null ? 'errors.validation_failed' : 'industry.uncertain'),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pick(IndustryInput field) async {
    final controller = _controllers[field.key]!;
    String? value;
    if (field.type == IndustryInputType.date) {
      final date = await showDatePicker(
        context: context,
        initialDate: DateTime.tryParse(controller.text) ?? DateTime.now(),
        firstDate: DateTime(2000),
        lastDate: DateTime(2100),
      );
      if (date != null) {
        value =
            '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
      }
    } else {
      final parts = controller.text.split(':');
      final time = await showTimePicker(
        context: context,
        initialTime: parts.length == 2
            ? TimeOfDay(hour: int.parse(parts[0]), minute: int.parse(parts[1]))
            : const TimeOfDay(hour: 9, minute: 0),
      );
      if (time != null) {
        value = '${time.hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}';
      }
    }
    if (mounted && value != null) setState(() => controller.text = value!);
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final locked = _busy || _pending != null;
    return PopScope(
      canPop: !locked,
      child: AlertDialog(
        title: Text(t(widget.title)),
        content: SizedBox(
          width: 460,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_privacyMasked) Text(ref.read(translatorProvider)('industry.hiddenForPrivacy')),
                if (!_privacyMasked)
                  for (final field in widget.fields)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: field.type == IndustryInputType.weekdays
                          ? Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(t(field.label)),
                                Wrap(
                                  children: [
                                    for (final day in [1, 2, 3, 4, 5, 6, 0])
                                      Padding(
                                        padding: const EdgeInsets.only(right: 6),
                                        child: FilterChip(
                                          label: Text(t('industry.weekday$day')),
                                          selected: _controllers[field.key]!.text
                                              .split(',')
                                              .contains('$day'),
                                          onSelected: locked
                                              ? null
                                              : (selected) {
                                                  final days = _controllers[field.key]!.text
                                                      .split(',')
                                                      .where((value) => value.isNotEmpty)
                                                      .toSet();
                                                  if (selected) {
                                                    days.add('$day');
                                                  } else {
                                                    days.remove('$day');
                                                  }
                                                  setState(
                                                    () => _controllers[field.key]!.text = days.join(
                                                      ',',
                                                    ),
                                                  );
                                                },
                                        ),
                                      ),
                                  ],
                                ),
                              ],
                            )
                          : field.options == null
                          ? TextField(
                              controller: _controllers[field.key],
                              enabled: !locked,
                              readOnly: field.type != IndustryInputType.text,
                              onTap: field.type == IndustryInputType.text
                                  ? null
                                  : () => _pick(field),
                              maxLines: field.multiline ? 4 : 1,
                              maxLength: field.multiline ? 4000 : 200,
                              keyboardType: field.number
                                  ? TextInputType.number
                                  : TextInputType.text,
                              decoration: InputDecoration(
                                labelText: t(field.label),
                                suffixIcon: field.type == IndustryInputType.text
                                    ? null
                                    : Icon(
                                        field.type == IndustryInputType.date
                                            ? LucideIcons.calendarDays
                                            : LucideIcons.clock,
                                      ),
                              ),
                            )
                          : DropdownButtonFormField<String>(
                              initialValue: _controllers[field.key]!.text.isEmpty
                                  ? field.options!.keys.first
                                  : _controllers[field.key]!.text,
                              decoration: InputDecoration(labelText: t(field.label)),
                              items: [
                                for (final option in field.options!.entries)
                                  DropdownMenuItem(value: option.key, child: Text(t(option.value))),
                              ],
                              onChanged: locked
                                  ? null
                                  : (value) => _controllers[field.key]!.text = value ?? '',
                            ),
                    ),
                if (_error != null && !_privacyMasked)
                  Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
              ],
            ),
          ),
        ),
        actions: [
          if (_privacyMasked)
            TextButton.icon(
              onPressed: () => setState(() => _privacyMasked = false),
              icon: const Icon(LucideIcons.eye),
              label: Text(t('industry.showDraft')),
            ),
          TextButton(
            onPressed: _busy ? null : () => Navigator.of(context).pop(false),
            child: Text(t(T.commonActionsCancel)),
          ),
          FilledButton.icon(
            onPressed: _busy || _privacyMasked ? null : _save,
            icon: const Icon(LucideIcons.save),
            label: Text(t(_pending == null ? 'industry.save' : 'industry.retry')),
          ),
        ],
      ),
    );
  }
}

class IndustryCustomerPicker extends ConsumerStatefulWidget {
  const IndustryCustomerPicker({required this.onChanged, super.key});
  final ValueChanged<String> onChanged;
  @override
  ConsumerState<IndustryCustomerPicker> createState() => _IndustryCustomerPickerState();
}

class _IndustryCustomerPickerState extends ConsumerState<IndustryCustomerPicker> {
  final _search = TextEditingController();
  List<Customer> _customers = [];
  String? _selected;
  String? _error;
  bool _busy = false;
  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _find() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final t = ref.read(translatorProvider);
    try {
      final page = await ref.read(customersProvider((search: _search.text, after: null)).future);
      if (mounted) {
        setState(() {
          _customers = page.customers;
          _selected = null;
          if (_customers.isEmpty) _error = t('sharedScheduling.noCustomers');
        });
      }
    } on ApiProblem catch (error) {
      if (mounted) setState(() => _error = t.errorText(error.code));
    } on NetworkFailure {
      if (mounted) setState(() => _error = t(T.commonStatesOffline));
    } on FormatException {
      if (mounted) setState(() => _error = t(T.commonStatesError));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    return Column(
      children: [
        TextField(
          controller: _search,
          enabled: !_busy,
          maxLength: 120,
          decoration: InputDecoration(labelText: t('industry.searchCustomer')),
        ),
        OutlinedButton.icon(
          onPressed: _busy ? null : _find,
          icon: const Icon(LucideIcons.search),
          label: Text(t('sharedScheduling.search')),
        ),
        if (_error != null) Text(_error!),
        if (_customers.isNotEmpty)
          DropdownButtonFormField<String>(
            key: ValueKey(_customers),
            initialValue: _selected,
            decoration: InputDecoration(labelText: t('terms.client')),
            items: [
              for (final customer in _customers)
                DropdownMenuItem(
                  value: customer.id,
                  child: Text('${customer.name} · ${customer.phone}'),
                ),
            ],
            onChanged: (value) {
              if (value != null) {
                setState(() => _selected = value);
                widget.onChanged(value);
              }
            },
          ),
      ],
    );
  }
}

Map<String, Object?> industryMap(Object? value) {
  if (value is Map<String, Object?>) return value;
  throw const FormatException('Invalid industry response');
}

String industryString(Map<String, Object?> row, String key) {
  if (row[key] case final String value) return value;
  throw const FormatException('Invalid industry string');
}

int industryInt(Map<String, Object?> row, String key) {
  if (row[key] case final int value) return value;
  throw const FormatException('Invalid industry integer');
}

List<Map<String, Object?>> industryRows(Object? value, String key) {
  final row = industryMap(value);
  if (row[key] case final List<Object?> values) return values.map(industryMap).toList();
  throw const FormatException('Invalid industry list');
}

int industryNumber(Map<String, String> input, String key) {
  final value = int.tryParse(input[key] ?? '');
  if (value == null) throw const FormatException('Invalid integer');
  return value;
}

typedef IndustryListQuery = ({
  String branch,
  String module,
  String permission,
  String path,
  String listKey,
  String? after,
});
final industryListProvider = FutureProvider.autoDispose
    .family<({List<Map<String, Object?>> rows, String? next}), IndustryListQuery>((
      ref,
      query,
    ) async {
      final config = await ref.watch(appConfigProvider.future);
      if (!config.modules.contains(query.module) ||
          !config.can(query.permission) ||
          !config.branches.any((b) => b.id == query.branch)) {
        throw const ApiProblem(403, 'forbidden');
      }
      final result = industryMap(
        await ref
            .watch(apiClientProvider)
            .get('${query.path}${query.after == null ? '' : '?after=${query.after}'}'),
      );
      if (result['nextCursor'] != null && result['nextCursor'] is! String) {
        throw const FormatException('Invalid industry cursor');
      }
      return (rows: industryRows(result, query.listKey), next: result['nextCursor'] as String?);
    });
