import 'dart:async';
import 'dart:math' as math;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:speech_to_text/speech_recognition_error.dart';
import 'package:speech_to_text/speech_recognition_result.dart';
import 'package:speech_to_text/speech_to_text.dart';

import 'speech_reading.dart';

/// Why a listen produced nothing to match.
enum SpeechProblem {
  /// The microphone or speech recognition permission was refused.
  blocked,

  /// Only silence or noise reached the recogniser.
  noSpeech,

  /// No recogniser on this device, or none for the language.
  unsupported,

  /// Network, service or audio failure; trying again may work.
  failed,
}

/// In steady noise the recogniser may never hear the sentence end: stop anyway.
const Duration kMaxListen = Duration(seconds: 20);

/// Silence that ends an utterance once words were heard.
const Duration kListenPause = Duration(seconds: 3);

/// Time to start speaking after the tap.
const Duration kFirstWordsWait = Duration(seconds: 6);

/// One utterance per call, as on the web ordering page.
abstract interface class SpeechInput {
  /// Listens in [localeId] (BCP 47, e.g. `vi-VN`) until a pause, [kMaxListen]
  /// or [stop]. [onWords] gets the words heard so far and [onLevel] the
  /// microphone level (0..1). Exactly one of [onHeard] and [onProblem] is
  /// called at the end, unless the listen is cancelled or replaced.
  Future<void> listen({
    required String localeId,
    required void Function(String words) onWords,
    required void Function(double level) onLevel,
    required void Function(HeardSpeech heard) onHeard,
    required void Function(SpeechProblem problem) onProblem,
  });

  /// Ends listening; what was heard so far is still delivered.
  Future<void> stop();

  /// Ends listening and drops what was heard.
  Future<void> cancel();
}

/// The phone's own recogniser via `speech_to_text`. The audio is not filtered:
/// recognisers are tuned for raw microphone input, so noise is handled on the
/// result (see [readSpeech]): a phrase the recogniser never finalised, or
/// scored low, is flagged for checking.
///
/// The listen limits are timed here: the plugin's `listenFor`/`pauseFor`
/// timer (7.5.0) takes the elapsed time off twice on every reschedule, which
/// cut continuous speech off after a few seconds.
class DeviceSpeechInput implements SpeechInput {
  DeviceSpeechInput({
    SpeechToText? engine,
    this.settle = const Duration(milliseconds: 300),
    this.grace = const Duration(seconds: 2),
  }) : _engine = engine ?? SpeechToText();

  final SpeechToText _engine;

  /// Wait after the recogniser reports done: Android posts its error after that.
  final Duration settle;

  /// Wait for the final result once the microphone has closed.
  final Duration grace;

  _Listen? _active;

  @override
  Future<void> listen({
    required String localeId,
    required void Function(String words) onWords,
    required void Function(double level) onLevel,
    required void Function(HeardSpeech heard) onHeard,
    required void Function(SpeechProblem problem) onProblem,
  }) async {
    await cancel();
    final session = _Listen(onWords, onLevel, onHeard, onProblem);
    _active = session;

    final bool ready;
    try {
      ready = await _engine.initialize(
        onError: _onError,
        onStatus: _onStatus,
        // Keep an unfinished phrase unfinished (flagged) instead of promoting it.
        finalTimeout: Duration.zero,
        // Phone microphone only: no Bluetooth permission to ask for.
        options: [SpeechToText.androidNoBluetooth],
      );
    } on Exception {
      _end(session, fallback: SpeechProblem.unsupported);
      return;
    }
    // The plugin keeps the callbacks of its first successful initialisation.
    _engine
      ..errorListener = _onError
      ..statusListener = _onStatus;
    if (!identical(_active, session)) return;
    if (!ready) {
      final allowed = await _engine.hasPermission;
      _end(session, fallback: allowed ? SpeechProblem.unsupported : SpeechProblem.blocked);
      return;
    }
    if (session.stopped) {
      _end(session);
      return;
    }

    try {
      await _engine.listen(
        onResult: (result) => _onResult(session, result),
        onSoundLevelChange: (level) {
          if (identical(_active, session)) session.onLevel(session.normalise(level));
        },
        listenOptions: SpeechListenOptions(
          localeId: localeId,
          listenMode: ListenMode.dictation,
          cancelOnError: true,
        ),
      );
    } on ListenFailedException {
      _end(session, fallback: SpeechProblem.failed);
      return;
    }
    if (!identical(_active, session)) return;
    // The plugin reports "listening" before `listen` returns when it started.
    if (!_engine.isListening) {
      session.endAfter(settle, () => _end(session, fallback: SpeechProblem.failed));
      return;
    }
    session
      ..cap = Timer(kMaxListen, () => _close(session))
      ..quiet = Timer(kFirstWordsWait, () => _close(session));
  }

  @override
  Future<void> stop() async {
    final session = _active;
    if (session != null) await _close(session);
  }

  /// Stops the microphone and waits a little for the final result.
  Future<void> _close(_Listen session) async {
    if (!identical(_active, session) || session.stopped) return;
    session
      ..stopped = true
      ..endAfter(grace, () => _end(session));
    await _engine.stop();
  }

  @override
  Future<void> cancel() async {
    final session = _active;
    if (session == null) return;
    _active = null;
    session.close();
    await _engine.cancel();
  }

  void _onResult(_Listen session, SpeechRecognitionResult result) {
    if (!identical(_active, session)) return;
    final words = result.recognizedWords;
    if (words != session.phrase?.transcript && !session.stopped) {
      session.quiet?.cancel();
      session.quiet = Timer(kListenPause, () => _close(session));
    }
    session.phrase = SpeechPhrase(
      words,
      confidence: result.confidence,
      isFinal: result.finalResult,
    );
    session.onWords(readSpeech([session.phrase!])?.text ?? '');
    if (result.finalResult) _end(session);
  }

  void _onStatus(String status) {
    final session = _active;
    if (session == null) return;
    switch (status) {
      // Everything was delivered (the plugin holds this back after partial results).
      case SpeechToText.doneStatus:
        session.endAfter(settle, () => _end(session), replace: true);
      // The microphone closed (Android ends at its own end of speech).
      case SpeechToText.notListeningStatus:
        session
          ..stopped = true
          ..endAfter(grace, () => _end(session));
    }
  }

  void _onError(SpeechRecognitionError error) {
    final session = _active;
    if (session == null) return;
    final problem = speechProblemFor(error.errorMsg);
    if (problem == null) return;
    session.problem = problem;
    if (error.permanent) _end(session);
  }

  /// Delivers what was heard; with no words, the recogniser's problem.
  void _end(_Listen session, {SpeechProblem fallback = SpeechProblem.noSpeech}) {
    if (!identical(_active, session)) return;
    _active = null;
    session.close();
    final phrase = session.phrase;
    final heard = phrase == null ? null : readSpeech([phrase]);
    if (heard != null) {
      session.onHeard(heard);
    } else {
      session.onProblem(session.problem ?? fallback);
    }
  }
}

/// Maps `speech_to_text` error codes; null for those a stop or cancel causes.
SpeechProblem? speechProblemFor(String errorMsg) {
  switch (errorMsg) {
    case 'error_request_cancelled':
    case 'error_client':
      return null;
    case 'error_permission':
    case 'error_speech_recognizer_request_not_authorized':
      return SpeechProblem.blocked;
    case 'error_no_match':
    case 'error_speech_timeout':
    case 'error_retry':
    case 'error_audio_error':
      return SpeechProblem.noSpeech;
    case 'error_speech_recognizer_disabled':
    case 'error_language_not_supported':
    case 'error_language_unavailable':
    case 'error_assets_not_installed':
      return SpeechProblem.unsupported;
    default:
      return SpeechProblem.failed;
  }
}

class _Listen {
  _Listen(this.onWords, this.onLevel, this.onHeard, this.onProblem);

  final void Function(String words) onWords;
  final void Function(double level) onLevel;
  final void Function(HeardSpeech heard) onHeard;
  final void Function(SpeechProblem problem) onProblem;

  SpeechPhrase? phrase;
  SpeechProblem? problem;
  bool stopped = false;
  Timer? cap;
  Timer? quiet;
  Timer? _ending;
  double _low = double.infinity;
  double _high = double.negativeInfinity;

  /// Levels are dB on iOS and RMS on Android: scale to what this listen has seen.
  double normalise(double level) {
    _low = math.min(_low, level);
    _high = math.max(_high, level);
    return ((level - _low) / math.max(_high - _low, 10)).clamp(0, 1).toDouble();
  }

  /// Ends after [delay]; only [replace] overrides an end already scheduled.
  void endAfter(Duration delay, void Function() end, {bool replace = false}) {
    if (!replace && (_ending?.isActive ?? false)) return;
    _ending?.cancel();
    _ending = Timer(delay, end);
  }

  void close() {
    cap?.cancel();
    quiet?.cancel();
    _ending?.cancel();
  }
}

/// Overridden in tests with a scripted input.
final speechInputProvider = Provider<SpeechInput>((ref) {
  final input = DeviceSpeechInput();
  ref.onDispose(() => unawaited(input.cancel()));
  return input;
});
