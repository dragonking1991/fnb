import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/network/api_problem.dart';
import '../../generated/i18n.g.dart';
import '../common/widgets.dart';
import 'industry_forms.dart';

class PatientRecordsScreen extends ConsumerStatefulWidget {
  const PatientRecordsScreen({super.key});
  @override
  ConsumerState<PatientRecordsScreen> createState() => _PatientRecordsScreenState();
}

class _PatientRecordsScreenState extends ConsumerState<PatientRecordsScreen>
    with WidgetsBindingObserver {
  String? _branch, _customer, _after, _next, _error;
  int _consentVersion = 0;
  bool _granted = false, _busy = false;
  int _generation = 0;
  List<Map<String, Object?>> _notes = [];
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    _generation++;
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) {
      _generation++;
      setState(() {
        _notes = [];
        _busy = false;
      });
    }
  }

  Future<void> _load(String branch) async {
    final customer = _customer;
    if (customer == null) return;
    final generation = ++_generation;
    final t = ref.read(translatorProvider);
    setState(() {
      _busy = true;
      _error = null;
      _notes = [];
    });
    final client = ref.read(apiClientProvider);
    try {
      final config = ref.read(appConfigProvider).value!;
      if (config.can('patient_record.consent')) {
        final consent = industryMap(
          await client.get('/v1/branches/$branch/patients/$customer/consent'),
        );
        if (mounted && generation == _generation) {
          setState(() {
            _consentVersion = industryInt(consent, 'version');
            if (consent['granted'] is! bool) throw const FormatException('Invalid consent');
            _granted = consent['granted'] == true;
          });
        }
      }
      final result = industryMap(
        await client.get(
          '/v1/branches/$branch/patients/$customer/notes${_after == null ? '' : '?after=$_after'}',
        ),
      );
      final notes = industryRows(result, 'notes');
      for (final row in notes) {
        industryString(row, 'id');
        industryString(row, 'text');
        industryString(row, 'createdAt');
      }
      final consent = industryMap(result['consent']);
      if (result['nextCursor'] != null && result['nextCursor'] is! String) {
        throw const FormatException('Invalid note cursor');
      }
      if (mounted && generation == _generation) {
        setState(() {
          _notes = notes;
          _next = result['nextCursor'] as String?;
          _granted = true;
          _consentVersion = industryInt(consent, 'version');
        });
      }
    } on ApiProblem catch (error) {
      if (mounted && generation == _generation) {
        setState(() {
          _error = t.errorText(error.code);
          if (error.status == 403) _granted = false;
        });
      }
    } on NetworkFailure {
      if (mounted && generation == _generation) setState(() => _error = t(T.commonStatesOffline));
    } on FormatException {
      if (mounted && generation == _generation) setState(() => _error = t(T.commonStatesError));
    } finally {
      if (mounted && generation == _generation) setState(() => _busy = false);
    }
  }

  Future<void> _edit(String branch, bool consent) async {
    if (_customer == null) return;
    final saved = await editIndustry(
      context,
      sensitive: true,
      title: consent ? 'industry.consent' : 'industry.note',
      path: '/v1/branches/$branch/patients/$_customer/${consent ? 'consent' : 'notes'}',
      fields: consent
          ? [
              IndustryInput(
                'granted',
                'industry.consent',
                value: _granted ? 'true' : 'false',
                options: const {
                  'false': 'industry.consentRevoked',
                  'true': 'industry.consentGranted',
                },
              ),
              const IndustryInput(
                'method',
                'industry.method',
                value: 'written',
                options: {'written': 'industry.written', 'verbal': 'industry.verbal'},
              ),
              const IndustryInput('evidence', 'industry.evidence'),
            ]
          : const [IndustryInput('text', 'industry.note', multiline: true)],
      body: (values) => consent
          ? {
              'version': _consentVersion,
              'granted': values['granted'] == 'true',
              'method': values['method'],
              'evidence': values['evidence'],
            }
          : {'text': values['text']},
    );
    if (saved && mounted) {
      _after = null;
      await _load(branch);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final config = ref.watch(appConfigProvider).value;
    if (config == null ||
        !config.modules.contains('patient_records') ||
        !config.can('patient_record.view') ||
        config.branches.isEmpty) {
      return StateMessage(icon: LucideIcons.lock, title: t(T.posNoAccess));
    }
    final branch = config.branches.any((b) => b.id == _branch)
        ? _branch!
        : config.branches.first.id;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(t('industry.clinicHint')),
        DropdownButtonFormField<String>(
          key: ValueKey(branch),
          initialValue: branch,
          decoration: InputDecoration(labelText: t('common.labels.branch')),
          items: [
            for (final b in config.branches) DropdownMenuItem(value: b.id, child: Text(b.name)),
          ],
          onChanged: _busy
              ? null
              : (value) => setState(() {
                  _generation++;
                  _branch = value;
                  _customer = null;
                  _notes = [];
                  _granted = false;
                  _after = null;
                  _next = null;
                  _consentVersion = 0;
                }),
        ),
        if (config.can('customer.view'))
          IndustryCustomerPicker(
            key: ValueKey(branch),
            onChanged: (id) {
              setState(() {
                _customer = id;
                _granted = false;
                _consentVersion = 0;
                _after = null;
                _next = null;
              });
              _load(branch);
            },
          ),
        if (_customer != null) ...[
          Text(t(_granted ? 'industry.consentGranted' : 'industry.consentRequired')),
          if (config.can('patient_record.consent'))
            TextButton.icon(
              onPressed: _busy ? null : () => _edit(branch, true),
              icon: const Icon(LucideIcons.shieldCheck),
              label: Text(t('industry.consent')),
            ),
          if (_granted && config.can('patient_record.edit'))
            TextButton.icon(
              onPressed: _busy ? null : () => _edit(branch, false),
              icon: const Icon(LucideIcons.plus),
              label: Text(t('industry.note')),
            ),
          TextButton.icon(
            onPressed: _busy ? null : () => _load(branch),
            icon: const Icon(LucideIcons.refreshCw),
            label: Text(t('common.guidance.reload')),
          ),
        ],
        if (_busy) const Center(child: CircularProgressIndicator()),
        if (_error != null) Text(_error!),
        for (final note in _notes)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(industryString(note, 'createdAt')),
                  Text(industryString(note, 'text')),
                ],
              ),
            ),
          ),
        if (_next != null)
          TextButton(
            onPressed: _busy
                ? null
                : () {
                    _after = _next;
                    _load(branch);
                  },
            child: Text(t('industry.nextPage')),
          ),
        if (_after != null)
          TextButton(
            onPressed: _busy
                ? null
                : () {
                    _after = null;
                    _load(branch);
                  },
            child: Text(t('industry.firstPage')),
          ),
      ],
    );
  }
}
