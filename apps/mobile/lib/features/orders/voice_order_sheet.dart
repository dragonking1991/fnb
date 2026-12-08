import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/session.dart';
import '../../core/config/app_config.dart';
import '../../core/format/money.dart';
import '../../core/i18n/translator.dart';
import '../../core/network/api_problem.dart';
import '../../core/speech/speech_input.dart';
import '../../core/speech/speech_locale.dart';
import '../../core/theme/app_theme.dart';
import '../../generated/design_tokens.g.dart';
import '../../generated/i18n.g.dart';
import '../../generated/order_rules.g.dart';
import '../common/widgets.dart';
import 'draft_recovery.dart';
import 'menu.dart';
import 'order_draft.dart';
import 'voice_draft.dart';

const Map<String, String> _languageNames = {'vi': T.commonLanguageVi, 'en': T.commonLanguageEn};

/// What the last match found, shown until the next attempt.
typedef _Report = ({
  int found,
  bool unclear,
  List<String> unmatched,
  List<String> unavailable,
  bool truncated,
});

/// Dictating an order: the phone turns speech into text, the API matches the
/// text against the menu, and every line is checked here before it joins the
/// order. Nothing reaches the kitchen from this sheet. Pops with the number of
/// dishes added to the order.
///
/// Noise is handled in layers: [SpeechInput] ends a listen that never hears a
/// pause, drops sound without words and flags phrases the recogniser was
/// unsure of; flagged lines are marked for checking with what was heard; and
/// typing is always available.
class VoiceOrderSheet extends ConsumerStatefulWidget {
  const VoiceOrderSheet({required this.target, super.key});

  final OrderTarget target;

  @override
  ConsumerState<VoiceOrderSheet> createState() => _VoiceOrderSheetState();
}

class _VoiceOrderSheetState extends ConsumerState<VoiceOrderSheet> {
  late final SpeechInput _speech;
  final _typed = TextEditingController();
  final _level = ValueNotifier<double>(0);

  bool _listening = false;

  /// The person pressed stop: ending without words is not a problem then.
  bool _stopping = false;
  String _words = '';
  String? _heard;
  SpeechProblem? _problem;
  bool _matching = false;
  String? _failure;
  _Report? _report;

  /// Follows the app language until the person picks one.
  String? _speechLanguage;

  /// Results of an older listen or match are dropped.
  int _attempt = 0;

  @override
  void initState() {
    super.initState();
    _speech = ref.read(speechInputProvider);
  }

  @override
  void dispose() {
    _attempt++;
    unawaited(_speech.cancel());
    _typed.dispose();
    _level.dispose();
    super.dispose();
  }

  void _toggleMic(String language) {
    if (_listening) {
      _stopping = true;
      unawaited(_speech.stop());
      return;
    }
    final attempt = ++_attempt;
    bool current() => mounted && attempt == _attempt;
    void ended() {
      _listening = false;
      _stopping = false;
      _words = '';
      _level.value = 0;
    }

    setState(() {
      _listening = true;
      _stopping = false;
      _words = '';
      _heard = null;
      _problem = null;
      _failure = null;
      _report = null;
    });
    unawaited(
      _speech.listen(
        localeId: speechLocale(language),
        onWords: (words) {
          if (current()) setState(() => _words = words);
        },
        onLevel: (level) {
          if (current()) _level.value = level;
        },
        onHeard: (heard) {
          if (!current()) return;
          setState(() {
            ended();
            _heard = heard.text;
          });
          unawaited(_match(heard.text, unsure: heard.unsure));
        },
        onProblem: (problem) {
          if (!current()) return;
          setState(() {
            if (!(_stopping && problem == SpeechProblem.noSpeech)) _problem = problem;
            ended();
          });
        },
      ),
    );
  }

  void _submitTyped() {
    if (_matching || transcriptOf(_typed.text).isEmpty) return;
    if (_listening) unawaited(_speech.cancel());
    setState(() {
      _listening = false;
      _stopping = false;
      _words = '';
      _heard = null;
      _problem = null;
    });
    _level.value = 0;
    unawaited(_match(_typed.text, typed: true));
  }

  Future<void> _match(String input, {bool unsure = false, bool typed = false}) async {
    final menu = ref.read(menuProvider(widget.target.branchId)).value;
    final transcript = transcriptOf(input);
    if (menu == null || transcript.isEmpty) return;
    final t = ref.read(translatorProvider);
    final api = ref.read(apiClientProvider);
    final attempt = ++_attempt;
    setState(() {
      _matching = true;
      _failure = null;
      _report = null;
    });
    try {
      final draft = await fetchVoiceDraft(api, widget.target.branchId, transcript);
      if (!mounted || attempt != _attempt) return;
      final drafts = ref.read(orderDraftProvider(widget.target).notifier);
      final before = ref.read(orderDraftProvider(widget.target)).voice.length;
      final fits = drafts.appendVoice(draft.lines, unsure: unsure, menu: menu);
      final appended = ref.read(orderDraftProvider(widget.target)).voice.skip(before);
      setState(() {
        _matching = false;
        _report = (
          found: appended.fold(0, (sum, line) => sum + line.quantity),
          unclear: unsure && appended.isNotEmpty,
          unmatched: draft.unmatched,
          unavailable: [
            for (final product in draft.unavailable) product.name,
            for (final line in draft.lines)
              if (!menu.isAvailable(line.product.productId)) line.product.name,
          ],
          truncated: draft.truncated || !fits,
        );
      });
      if (typed) _typed.clear();
    } on Exception catch (error) {
      if (!mounted || attempt != _attempt) return;
      // Voice ordering was switched off: the composer hides the microphone.
      if (error is ApiProblem && error.code == 'module_disabled') {
        ref.invalidate(appConfigProvider);
      }
      setState(() {
        _matching = false;
        _failure = _matchFailure(t, error);
      });
    } finally {
      if (mounted && attempt == _attempt && _matching) setState(() => _matching = false);
    }
  }

  void _add(Menu menu) {
    final result = ref.read(orderDraftProvider(widget.target).notifier).addVoice(menu);
    if (result.added > 0) {
      Navigator.of(context).pop(result.added);
      return;
    }
    if (result.failure case final failure?) {
      setState(() => _failure = failure.describe(ref.read(translatorProvider)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final menu = ref.watch(menuProvider(widget.target.branchId)).value;
    final lines = ref.watch(orderDraftProvider(widget.target).select((draft) => draft.voice));
    final language = _speechLanguage ?? t.locale;
    final example = menu?.spokenExample;
    final report = _report;
    final count = lines.fold(0, (sum, line) => sum + line.quantity);

    final micLabel = _listening
        ? t(T.commonVoiceStop)
        : _problem != null || report?.found == 0
        ? t(T.commonVoiceSpeakAgain)
        : t(T.commonVoiceStart);
    final Widget? status = _listening
        ? Text(t(T.commonVoiceListening))
        : _matching
        ? Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox.square(
                dimension: 14,
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
              const SizedBox(width: FnbSpacing.s2),
              Flexible(child: Text(t(T.commonVoiceMatching))),
            ],
          )
        : _heard != null
        ? Text(t(T.commonVoiceHeard, {'text': _heard!}), textAlign: TextAlign.center)
        : null;
    final notes = [
      if (report != null) ...[
        if (report.unclear) t(T.commonVoiceUnclear),
        if (report.found == 0 && report.unavailable.isEmpty) t(T.commonVoiceNoMatch),
        if (report.unmatched.isNotEmpty)
          t(T.commonVoiceUnmatched, {'items': report.unmatched.join(', ')}),
        if (report.unavailable.isNotEmpty)
          t(T.commonVoiceUnavailable, {'items': report.unavailable.join(', ')}),
        if (report.truncated) t(T.commonVoiceTruncated),
      ],
    ];
    final mutedSmall = TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.sm);

    return FractionallySizedBox(
      heightFactor: 0.9,
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SheetHeader(
              icon: LucideIcons.mic,
              title: t(T.commonVoiceTitle),
              onClose: () => Navigator.of(context).maybePop(),
            ),
            DraftUndoBar(target: widget.target),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(FnbSpacing.s5, 0, FnbSpacing.s5, FnbSpacing.s4),
                children: [
                  Text(t(T.commonVoiceHint), style: mutedSmall),
                  if (example != null) ...[
                    const SizedBox(height: FnbSpacing.s1),
                    Text(
                      t(T.commonVoiceExample, {'example': example}),
                      style: const TextStyle(
                        fontSize: FnbTypeScale.sm,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                  const SizedBox(height: FnbSpacing.s4),
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: FnbSpacing.s2,
                    runSpacing: FnbSpacing.s2,
                    children: [
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(LucideIcons.languages, size: 16, color: palette.fgMuted),
                          const SizedBox(width: FnbSpacing.s1),
                          Text(
                            t(T.commonVoiceLanguage),
                            style: mutedSmall.copyWith(fontWeight: FontWeight.w600),
                          ),
                        ],
                      ),
                      SegmentedButton<String>(
                        segments: [
                          for (final code in kSupportedLocales)
                            ButtonSegment(
                              value: code,
                              label: Text(t(_languageNames[code] ?? code)),
                            ),
                        ],
                        selected: {language},
                        showSelectedIcon: false,
                        onSelectionChanged: _listening
                            ? null
                            : (selected) => setState(() => _speechLanguage = selected.first),
                      ),
                    ],
                  ),
                  const SizedBox(height: FnbSpacing.s3),
                  DecoratedBox(
                    decoration: BoxDecoration(
                      color: palette.canvas,
                      border: Border.all(color: palette.line),
                      borderRadius: BorderRadius.circular(FnbRadii.lg),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: FnbSpacing.s4,
                        vertical: FnbSpacing.s4,
                      ),
                      child: Column(
                        children: [
                          _MicButton(
                            listening: _listening,
                            level: _level,
                            label: micLabel,
                            onPressed: _matching || menu == null
                                ? null
                                : () => _toggleMic(language),
                          ),
                          const SizedBox(height: FnbSpacing.s1),
                          ExcludeSemantics(
                            child: Text(
                              micLabel,
                              style: const TextStyle(
                                fontSize: FnbTypeScale.sm,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                          Semantics(
                            liveRegion: true,
                            child: ConstrainedBox(
                              constraints: const BoxConstraints(minHeight: 20),
                              child: DefaultTextStyle.merge(
                                style: mutedSmall,
                                child: status ?? const SizedBox.shrink(),
                              ),
                            ),
                          ),
                          if (_listening) ...[
                            const SizedBox(height: FnbSpacing.s2),
                            if (_words.isNotEmpty)
                              Text(
                                '“$_words”',
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontSize: FnbTypeScale.md,
                                  fontWeight: FontWeight.w500,
                                ),
                              )
                            else
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Padding(
                                    padding: const EdgeInsets.only(top: 1),
                                    child: Icon(
                                      LucideIcons.audioLines,
                                      size: 14,
                                      color: palette.fgMuted,
                                    ),
                                  ),
                                  const SizedBox(width: FnbSpacing.s2),
                                  Expanded(
                                    child: Text(
                                      t(T.commonVoiceNoisyTip),
                                      style: TextStyle(
                                        color: palette.fgMuted,
                                        fontSize: FnbTypeScale.xs,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  if (_problem case final problem?) ...[
                    const SizedBox(height: FnbSpacing.s3),
                    Notice(tone: FnbTone.warning, text: _problemText(t, problem), alert: true),
                  ],
                  if (_failure case final failure?) ...[
                    const SizedBox(height: FnbSpacing.s3),
                    Notice(tone: FnbTone.danger, text: failure, alert: true),
                  ],
                  const SizedBox(height: FnbSpacing.s4),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _typed,
                          minLines: 1,
                          maxLines: 3,
                          maxLength: VoiceLimits.transcriptMaxChars,
                          textInputAction: TextInputAction.search,
                          onSubmitted: (_) => _submitTyped(),
                          decoration: InputDecoration(
                            isDense: true,
                            counterText: '',
                            labelText: t(T.commonVoicePlaceholder),
                            hintText: example,
                          ),
                        ),
                      ),
                      const SizedBox(width: FnbSpacing.s2),
                      ValueListenableBuilder<TextEditingValue>(
                        valueListenable: _typed,
                        builder: (context, value, _) => FilledButton.tonalIcon(
                          onPressed: _matching || menu == null || transcriptOf(value.text).isEmpty
                              ? null
                              : _submitTyped,
                          style: FilledButton.styleFrom(
                            minimumSize: const Size(0, FnbTouchTarget.comfortable),
                          ),
                          icon: const Icon(LucideIcons.search, size: 18),
                          label: Text(t(T.commonVoiceMatch)),
                        ),
                      ),
                    ],
                  ),
                  for (final note in notes) ...[
                    const SizedBox(height: FnbSpacing.s3),
                    Notice(tone: FnbTone.warning, text: note, alert: true),
                  ],
                  if (lines.isNotEmpty) ...[
                    const SizedBox(height: FnbSpacing.s4),
                    Semantics(
                      header: true,
                      liveRegion: true,
                      child: Row(
                        children: [
                          Icon(LucideIcons.listChecks, size: 16, color: palette.fgMuted),
                          const SizedBox(width: FnbSpacing.s2),
                          Text(
                            t.plural('orders.itemCount', count),
                            style: mutedSmall.copyWith(fontWeight: FontWeight.w600),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: FnbSpacing.s2),
                    DecoratedBox(
                      decoration: BoxDecoration(
                        color: palette.surface,
                        border: Border.all(color: palette.line),
                        borderRadius: BorderRadius.circular(FnbRadii.lg),
                      ),
                      child: Column(
                        children: [
                          for (final (index, line) in lines.indexed) ...[
                            if (index > 0) Divider(height: 1, color: palette.line),
                            _VoiceLineRow(
                              key: ValueKey(line.key),
                              line: line,
                              preset: _presetOf(menu, line.product.productId),
                              target: widget.target,
                            ),
                          ],
                        ],
                      ),
                    ),
                    if (lines.any(
                      (line) => menu?.product(line.product.productId)?.hasOptions ?? false,
                    )) ...[
                      const SizedBox(height: FnbSpacing.s2),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Padding(
                            padding: const EdgeInsets.only(top: 1),
                            child: Icon(
                              LucideIcons.slidersHorizontal,
                              size: 14,
                              color: palette.fgMuted,
                            ),
                          ),
                          const SizedBox(width: FnbSpacing.s2),
                          Expanded(
                            child: Text(
                              t(T.ordersVoiceOptionsHint),
                              style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.xs),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                  const SizedBox(height: FnbSpacing.s4),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 1),
                        child: Icon(LucideIcons.shieldCheck, size: 14, color: palette.fgMuted),
                      ),
                      const SizedBox(width: FnbSpacing.s2),
                      Expanded(
                        child: Text(
                          t(T.ordersVoicePrivacy),
                          style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.xs),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            DecoratedBox(
              decoration: BoxDecoration(
                border: Border(top: BorderSide(color: palette.line)),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(
                    FnbSpacing.s5,
                    FnbSpacing.s3,
                    FnbSpacing.s5,
                    FnbSpacing.s4,
                  ),
                  child: FilledButton.icon(
                    onPressed: lines.isEmpty || _matching || menu == null ? null : () => _add(menu),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(FnbTouchTarget.pos),
                    ),
                    icon: const Icon(LucideIcons.listPlus, size: 20),
                    label: Text(t(T.ordersVoiceAddToOrder)),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String _problemText(Translator t, SpeechProblem problem) => switch (problem) {
  SpeechProblem.blocked => t(T.ordersVoiceBlocked),
  SpeechProblem.noSpeech => t(T.commonVoiceNoSpeech),
  SpeechProblem.unsupported => t(T.ordersVoiceUnsupported),
  SpeechProblem.failed => t(T.ordersVoiceFailed),
};

/// Why matching failed; typing or the menu still work.
String _matchFailure(Translator t, Exception error) => switch (error) {
  ApiProblem(status: 429) => t.errorText('rate_limited'),
  ApiProblem(:final code) when code == 'module_disabled' || code == 'forbidden' => t.errorText(
    code,
  ),
  _ => t(T.commonVoiceError),
};

/// Round microphone button; while listening a ring follows the input level,
/// so the person sees that their voice (not just the room) is picked up.
class _MicButton extends StatelessWidget {
  const _MicButton({
    required this.listening,
    required this.level,
    required this.label,
    required this.onPressed,
  });

  final bool listening;
  final ValueNotifier<double> level;
  final String label;
  final VoidCallback? onPressed;

  static const double _size = 64;
  static const double _ring = 32;

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final still = MediaQuery.disableAnimationsOf(context);
    return SizedBox.square(
      dimension: _size + _ring,
      child: Stack(
        alignment: Alignment.center,
        children: [
          if (listening)
            ValueListenableBuilder<double>(
              valueListenable: level,
              builder: (context, value, _) {
                final size = _size + _ring * (still ? 0.75 : value);
                return Container(
                  width: size,
                  height: size,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: palette.dangerSoft),
                );
              },
            ),
          IconButton.filled(
            onPressed: onPressed,
            tooltip: label,
            style: IconButton.styleFrom(
              fixedSize: const Size.square(_size),
              backgroundColor: listening ? palette.danger : palette.primary,
              foregroundColor: listening ? palette.onDanger : palette.onPrimary,
            ),
            icon: Icon(listening ? LucideIcons.square : LucideIcons.mic, size: 28),
          ),
        ],
      ),
    );
  }
}

/// What a dictated dish goes into the order with: its default options
/// ([Menu.defaultOptionIds], changed in the review) and the price that makes.
({int priceVnd, List<String> options}) _presetOf(Menu? menu, String productId) {
  final product = menu?.product(productId);
  if (menu == null || product == null) return (priceVnd: 0, options: const []);
  final optionIds = menu.defaultOptionIds(product) ?? const <String>[];
  return (
    priceVnd: menu.unitPrice(product, optionIds),
    options: [
      for (final (:option, group: _) in menu.pickedOptions(product, optionIds)) option.name,
    ],
  );
}

/// A dictated line under review: quantity, dish (alternatives), note.
class _VoiceLineRow extends ConsumerStatefulWidget {
  const _VoiceLineRow({required this.line, required this.preset, required this.target, super.key});

  final VoiceLine line;

  /// Unit price and names of the options the dish will be added with.
  final ({int priceVnd, List<String> options}) preset;
  final OrderTarget target;

  @override
  ConsumerState<_VoiceLineRow> createState() => _VoiceLineRowState();
}

class _VoiceLineRowState extends ConsumerState<_VoiceLineRow> {
  late final _note = TextEditingController(text: widget.line.note);

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translatorProvider);
    final palette = context.palette;
    final drafts = ref.read(orderDraftProvider(widget.target).notifier);
    final line = widget.line;
    final name = line.product.name;
    final warning = toneColors(palette, FnbTone.warning);

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        FnbSpacing.s4,
        FnbSpacing.s3,
        FnbSpacing.s2,
        FnbSpacing.s3,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: const TextStyle(fontWeight: FontWeight.w600)),
                    Text(
                      formatVnd(t.locale, widget.preset.priceVnd * line.quantity),
                      style: TextStyle(
                        color: palette.fgMuted,
                        fontSize: FnbTypeScale.sm,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                    if (widget.preset.options case final options when options.isNotEmpty)
                      Row(
                        children: [
                          Icon(LucideIcons.slidersHorizontal, size: 14, color: palette.fgMuted),
                          const SizedBox(width: FnbSpacing.s1),
                          Expanded(
                            child: Semantics(
                              label: '${t(T.ordersOptionsLabel)}: ${options.join(', ')}',
                              excludeSemantics: true,
                              child: Text(
                                options.join(', '),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.xs),
                              ),
                            ),
                          ),
                        ],
                      ),
                  ],
                ),
              ),
              QuantityStepper(
                name: name,
                quantity: line.quantity,
                removable: false,
                onChanged: (quantity) =>
                    drafts.updateVoice(line.key, (current) => current.copyWith(quantity: quantity)),
              ),
              IconButton(
                onPressed: () => drafts.removeVoice(line.key),
                tooltip: t(T.commonVoiceRemoveLine, {'name': name}),
                color: palette.danger,
                icon: const Icon(LucideIcons.trash2, size: 18),
              ),
            ],
          ),
          if (line.check) ...[
            const SizedBox(height: FnbSpacing.s2),
            Padding(
              padding: const EdgeInsets.only(right: FnbSpacing.s2),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: warning.background,
                  borderRadius: BorderRadius.circular(FnbRadii.md),
                ),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: FnbSpacing.s2,
                    vertical: FnbSpacing.s1,
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Icon(LucideIcons.triangleAlert, size: 14, color: warning.foreground),
                      ),
                      const SizedBox(width: FnbSpacing.s2),
                      Expanded(
                        child: Text.rich(
                          TextSpan(
                            children: [
                              TextSpan(
                                text: t(T.commonVoiceCheck),
                                style: const TextStyle(fontWeight: FontWeight.w700),
                              ),
                              TextSpan(text: ' · ${t(T.commonVoiceHeard, {'text': line.heard})}'),
                            ],
                          ),
                          style: TextStyle(color: warning.foreground, fontSize: FnbTypeScale.xs),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
          if (line.alternatives.isNotEmpty) ...[
            const SizedBox(height: FnbSpacing.s2),
            Wrap(
              spacing: FnbSpacing.s2,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(LucideIcons.replace, size: 14, color: palette.fgMuted),
                    const SizedBox(width: FnbSpacing.s1),
                    Text(
                      t(T.commonVoiceAlternatives),
                      style: TextStyle(color: palette.fgMuted, fontSize: FnbTypeScale.xs),
                    ),
                  ],
                ),
                // The swapped-out dish takes the chip's place: pressing again swaps back.
                for (final (index, alternative) in line.alternatives.indexed)
                  ActionChip(
                    key: ValueKey(index),
                    label: Text(alternative.name),
                    onPressed: () =>
                        drafts.updateVoice(line.key, (current) => current.swappedTo(alternative)),
                  ),
              ],
            ),
          ],
          const SizedBox(height: FnbSpacing.s2),
          Padding(
            padding: const EdgeInsets.only(right: FnbSpacing.s2),
            child: TextField(
              controller: _note,
              maxLength: OrderLimits.noteMax,
              textInputAction: TextInputAction.done,
              onChanged: (note) =>
                  drafts.updateVoice(line.key, (current) => current.copyWith(note: note)),
              decoration: InputDecoration(
                isDense: true,
                counterText: '',
                labelText: t(T.ordersNoteFor, {'name': name}),
                hintText: t(T.ordersNotePlaceholder),
                prefixIcon: const Icon(LucideIcons.stickyNote, size: 18),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
