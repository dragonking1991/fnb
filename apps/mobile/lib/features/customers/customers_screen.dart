import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/text/plain_text.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'customers.dart';

String _message(Translator t, Object error) => switch (error) {
  ApiProblem(detail: 'stale_version') => t('sharedScheduling.errors.stale_version'),
  ApiProblem(detail: 'customer_phone_taken') => t('sharedScheduling.errors.customer_phone_taken'),
  ApiProblem(:final code) => t.errorText(code),
  NetworkFailure() => t(T.commonStatesOffline),
  _ => t(T.commonStatesError),
};

class CustomersScreen extends ConsumerStatefulWidget {
  const CustomersScreen({super.key});

  @override
  ConsumerState<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends ConsumerState<CustomersScreen> {
  final _search = TextEditingController();
  CustomerQuery _query = (search: '', after: null);

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _refresh() => ref.invalidate(customersProvider(_query));

  Future<void> _open([Customer? customer]) async {
    final saved = await Navigator.of(context)
        .push<bool>(MaterialPageRoute(builder: (_) => _CustomerEditor(customer: customer)));
    if (saved == true && mounted) {
      setState(() => _query = (search: _query.search, after: null));
      _refresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null || !config.modules.contains('customers') || !config.can('customer.view')) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final state = ref.watch(customersProvider(_query));
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(t('sharedScheduling.customersHint')),
              const SizedBox(height: 12),
              TextField(
                controller: _search,
                maxLength: 120,
                textInputAction: TextInputAction.search,
                decoration: InputDecoration(
                  labelText: t('sharedScheduling.searchCustomer'),
                  prefixIcon: const Icon(LucideIcons.search),
                  counterText: '',
                ),
                onSubmitted: (_) =>
                    setState(() => _query = (search: _search.text.trim(), after: null)),
              ),
              Wrap(
                spacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: () =>
                        setState(() => _query = (search: _search.text.trim(), after: null)),
                    icon: const Icon(LucideIcons.search),
                    label: Text(t('sharedScheduling.search')),
                  ),
                  if (config.can('customer.edit'))
                    FilledButton.icon(
                      onPressed: () => _open(),
                      icon: const Icon(LucideIcons.userPlus),
                      label: Text(t('sharedScheduling.addCustomer')),
                    ),
                  IconButton(
                    onPressed: _refresh,
                    tooltip: t('sharedScheduling.refresh'),
                    icon: const Icon(LucideIcons.refreshCw),
                  ),
                ],
              ),
            ],
          ),
        ),
        Expanded(
          child: state.when(
            skipLoadingOnRefresh: false,
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (error, _) => StateMessage(
              icon: LucideIcons.cloudOff,
              title: t(T.commonStatesError),
              description: _message(t, error),
              action: FilledButton.icon(
                onPressed: _refresh,
                icon: const Icon(LucideIcons.refreshCw),
                label: Text(t(T.commonActionsRetry)),
              ),
            ),
            data: (page) => ListView(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              children: [
                if (page.customers.isEmpty)
                  StateMessage(icon: LucideIcons.users, title: t('sharedScheduling.noCustomers')),
                for (final customer in page.customers)
                  ListTile(
                    leading: const Icon(LucideIcons.user),
                    title: Text(customer.name),
                    subtitle: Text(
                      '${customer.phone}\n${t(customer.messagingConsent ? 'sharedScheduling.consented' : 'sharedScheduling.noConsent')}',
                    ),
                    trailing: const Icon(LucideIcons.chevronRight),
                    onTap: () => _open(customer),
                  ),
                Wrap(
                  spacing: 8,
                  children: [
                    if (_query.after != null)
                      OutlinedButton(
                        onPressed: () =>
                            setState(() => _query = (search: _query.search, after: null)),
                        child: Text(t('sharedScheduling.firstPage')),
                      ),
                    if (page.nextCursor != null)
                      OutlinedButton(
                        onPressed: () => setState(
                          () => _query = (search: _query.search, after: page.nextCursor),
                        ),
                        child: Text(t('sharedScheduling.nextPage')),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _CustomerEditor extends ConsumerStatefulWidget {
  const _CustomerEditor({this.customer});

  final Customer? customer;

  @override
  ConsumerState<_CustomerEditor> createState() => _CustomerEditorState();
}

class _CustomerEditorState extends ConsumerState<_CustomerEditor> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _tags = TextEditingController();
  final _notes = TextEditingController();
  Customer? _customer;
  bool _consent = false;
  bool _busy = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _fill(widget.customer);
  }

  void _fill(Customer? customer) {
    _customer = customer;
    _name.text = customer?.name ?? '';
    _phone.text = customer?.phone ?? '';
    _tags.text = customer?.tags.join(', ') ?? '';
    _notes.text = customer?.notes ?? '';
    _consent = customer?.messagingConsent ?? false;
  }

  @override
  void dispose() {
    for (final controller in [_name, _phone, _tags, _notes]) {
      controller.dispose();
    }
    super.dispose();
  }

  bool get _stale => _error is ApiProblem && (_error! as ApiProblem).detail == 'stale_version';

  Future<void> _perform({bool reload = false}) async {
    if (_busy || (!reload && !(_form.currentState?.validate() ?? false))) return;
    final config = ref.read(appConfigProvider).value;
    if (config == null ||
        !config.modules.contains('customers') ||
        !config.can('customer.view') ||
        (!reload && !config.can('customer.edit'))) {
      setState(() => _error = const ApiProblem(403, 'forbidden'));
      return;
    }
    setState(() {
      _busy = true;
      if (!reload) _error = null;
    });
    try {
      final api = ref.read(apiClientProvider);
      final customer = _customer;
      if (reload && customer != null) {
        final fresh = Customer.fromJson(await api.get('/v1/customers/${customer.id}'));
        if (mounted) {
          setState(() {
            _fill(fresh);
            _error = null;
          });
        }
      } else {
        final body = {
          'name': sanitizePlainText(_name.text),
          'phone': _phone.text.trim(),
          'tags': _tags.text.trim().isEmpty
              ? <String>[]
              : _tags.text.split(',').map(sanitizePlainText).toList(),
          'notes': sanitizePlainText(_notes.text),
          'messagingConsent': _consent,
          if (customer != null) 'version': customer.version,
        };
        Customer.fromJson(
          customer == null
              ? await api.post('/v1/customers', body: body)
              : await api.patch('/v1/customers/${customer.id}', body: body),
        );
        if (mounted) Navigator.of(context).pop(true);
      }
    } on ApiProblem catch (error) {
      if (mounted) setState(() => _error = error);
    } on NetworkFailure catch (error) {
      if (mounted) setState(() => _error = error);
    } on FormatException catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    final allowed =
        config != null && config.modules.contains('customers') && config.can('customer.view');
    final editable = allowed && config.can('customer.edit') && !_busy;
    String? requiredText(String? value) =>
        sanitizePlainText(value ?? '').isEmpty ? t(T.errorsValidationFailed) : null;
    return PopScope(
      canPop: !_busy,
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            t(
              _customer == null
                  ? 'sharedScheduling.addCustomer'
                  : 'sharedScheduling.customerDetails',
            ),
          ),
        ),
        body: !allowed
            ? StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess))
            : Form(
                key: _form,
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (!config.can('customer.edit')) Text(t('sharedScheduling.readOnly')),
                      if (_error != null)
                        Semantics(liveRegion: true, child: Text(_message(t, _error!))),
                      TextFormField(
                        controller: _name,
                        enabled: editable,
                        maxLength: 120,
                        decoration: InputDecoration(labelText: t('sharedScheduling.name')),
                        validator: requiredText,
                      ),
                      TextFormField(
                        controller: _phone,
                        enabled: editable,
                        maxLength: 40,
                        keyboardType: TextInputType.phone,
                        decoration: InputDecoration(
                          labelText: t('sharedScheduling.phone'),
                          helperText: t('sharedScheduling.phoneHint'),
                          helperMaxLines: 4,
                        ),
                        validator: requiredText,
                      ),
                      TextFormField(
                        controller: _tags,
                        enabled: editable,
                        maxLength: 820,
                        decoration: InputDecoration(
                          labelText: t('sharedScheduling.tags'),
                          helperText: t('sharedScheduling.tagsHint'),
                          helperMaxLines: 4,
                        ),
                      ),
                      TextFormField(
                        controller: _notes,
                        enabled: editable,
                        maxLength: 2000,
                        maxLines: 4,
                        decoration: InputDecoration(labelText: t('sharedScheduling.notes')),
                      ),
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        value: _consent,
                        onChanged: editable
                            ? (value) => setState(() => _consent = value == true)
                            : null,
                        title: Text(t('sharedScheduling.consentLabel')),
                      ),
                      if (_stale)
                        OutlinedButton.icon(
                          onPressed: _busy ? null : () => _perform(reload: true),
                          icon: const Icon(LucideIcons.refreshCw),
                          label: Text(t('sharedScheduling.reloadDiscard')),
                        ),
                      if (config.can('customer.edit'))
                        FilledButton.icon(
                          onPressed: editable && !_stale ? () => _perform() : null,
                          icon: _busy
                              ? const SizedBox.square(
                                  dimension: 20,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                )
                              : const Icon(LucideIcons.save),
                          label: Text(t(T.commonActionsSave)),
                        ),
                    ],
                  ),
                ),
              ),
      ),
    );
  }
}
