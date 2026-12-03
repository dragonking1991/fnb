import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/speech/speech_input.dart';
import 'package:fnb_mobile/core/speech/speech_reading.dart';
import 'package:speech_to_text/speech_to_text.dart';
import 'package:speech_to_text_platform_interface/speech_to_text_platform_interface.dart';

/// Plays the native side of `speech_to_text` (event order as in its Android
/// and iOS sources).
class _Recogniser extends SpeechToTextPlatform {
  bool initializes = true;
  bool permitted = true;
  List<SpeechConfigOption>? configOptions;
  SpeechListenOptions? listenOptions;
  final List<String> calls = [];

  @override
  Future<bool> hasPermission() async => permitted;

  @override
  Future<bool> initialize({debugLogging = false, List<SpeechConfigOption>? options}) async {
    configOptions = options;
    return initializes;
  }

  @override
  Future<bool> listen({
    String? localeId,
    partialResults = true,
    onDevice = false,
    int listenMode = 0,
    sampleRate = 0,
    SpeechListenOptions? options,
  }) async {
    listenOptions = options;
    status('listening');
    return true;
  }

  /// What the recogniser makes of the audio once the microphone closes.
  String? finalWords;
  bool _resultSent = false;

  @override
  Future<void> stop() async {
    calls.add('stop');
    if (finalWords != null) heard(finalWords!);
    status('notListening');
    status(_resultSent ? 'done' : 'doneNoResult');
  }

  @override
  Future<void> cancel() async => calls.add('cancel');

  void status(String status) => onStatus!(status);

  void heard(String words, {double confidence = 0.9, bool isFinal = true}) {
    _resultSent = true;
    onTextRecognition!(
      jsonEncode({
        'alternates': [
          {'recognizedWords': words, 'confidence': confidence},
        ],
        'resultType': isFinal ? 2 : 0,
      }),
    );
  }

  void error(String message) => onError!(jsonEncode({'errorMsg': message, 'permanent': true}));
}

class _Outcome {
  final List<String> words = [];
  final List<double> levels = [];
  final List<HeardSpeech> heard = [];
  final List<SpeechProblem> problems = [];
}

Future<(_Recogniser, DeviceSpeechInput, _Outcome)> _listen({
  void Function(_Recogniser)? setUp,
}) async {
  final platform = _Recogniser();
  setUp?.call(platform);
  SpeechToTextPlatform.instance = platform;
  final input = DeviceSpeechInput(engine: SpeechToText.withMethodChannel());
  final outcome = _Outcome();
  await input.listen(
    localeId: 'vi-VN',
    onWords: outcome.words.add,
    onLevel: outcome.levels.add,
    onHeard: outcome.heard.add,
    onProblem: outcome.problems.add,
  );
  return (platform, input, outcome);
}

void main() {
  testWidgets('listens to the raw microphone and delivers the final phrase', (tester) async {
    final (platform, _, outcome) = await _listen();
    expect(platform.configOptions, [SpeechToText.androidNoBluetooth]);
    final options = platform.listenOptions!;
    expect(options.localeId, 'vi-VN');
    expect(options.partialResults, isTrue);
    expect(options.cancelOnError, isTrue);

    platform
      ..onSoundLevel!(-2)
      ..onSoundLevel!(8)
      ..heard('hai phở', confidence: 0, isFinal: false)
      ..heard('hai  phở bò ', confidence: 0.92);

    expect(outcome.levels, [0, 1]);
    expect(outcome.words, ['hai phở', 'hai phở bò']);
    expect(outcome.heard.single.text, 'hai phở bò');
    expect(outcome.heard.single.unsure, isFalse);
    expect(outcome.problems, isEmpty);
  });

  testWidgets('flags a phrase the recogniser scored low', (tester) async {
    final (platform, _, outcome) = await _listen();
    platform.heard('hai phở bò', confidence: 0.41);
    expect(outcome.heard.single.unsure, isTrue);
  });

  testWidgets('keeps a phrase never finalised after stop, flagged for checking', (tester) async {
    final (platform, input, outcome) = await _listen();
    platform.heard('một trà đá', confidence: 0, isFinal: false);
    await input.stop();
    await tester.pump(const Duration(seconds: 1));
    expect(outcome.heard, isEmpty, reason: 'still waiting for a final result');

    await tester.pump(const Duration(seconds: 1));
    expect(outcome.heard.single.text, 'một trà đá');
    expect(outcome.heard.single.unsure, isTrue);
  });

  testWidgets('ends the utterance after a pause in speech', (tester) async {
    final (platform, _, outcome) = await _listen(
      setUp: (platform) => platform.finalWords = 'hai phở bò',
    );
    await tester.pump(const Duration(seconds: 5));
    platform.heard('hai phở', confidence: 0, isFinal: false);
    await tester.pump(const Duration(seconds: 2));
    platform.heard('hai phở bò', confidence: 0, isFinal: false);
    await tester.pump(const Duration(seconds: 2));
    expect(platform.calls, isEmpty);

    await tester.pump(const Duration(seconds: 1));
    expect(platform.calls, ['stop']);
    expect(outcome.heard.single.text, 'hai phở bò');
    expect(outcome.heard.single.unsure, isFalse);
  });

  testWidgets('stops after 20 seconds of constant noise', (tester) async {
    final (platform, _, outcome) = await _listen();
    for (var second = 2; second <= 20; second += 2) {
      platform.heard('ồn $second', confidence: 0, isFinal: false);
      await tester.pump(const Duration(seconds: 2));
    }
    expect(platform.calls, ['stop']);

    await tester.pump(const Duration(seconds: 2));
    expect(outcome.heard.single.text, 'ồn 20');
    expect(outcome.heard.single.unsure, isTrue);
  });

  testWidgets('treats noise without words as no speech', (tester) async {
    final (platform, _, outcome) = await _listen();
    platform.heard('…', confidence: 0.2);
    expect(outcome.heard, isEmpty);
    expect(outcome.problems, [SpeechProblem.noSpeech]);
  });

  testWidgets('waits for the error Android sends after "done"', (tester) async {
    final (platform, _, outcome) = await _listen();
    platform
      ..status('notListening')
      ..status('doneNoResult');
    await tester.pump(const Duration(milliseconds: 100));
    platform.error('error_network');

    expect(outcome.problems, [SpeechProblem.failed]);
    expect(platform.calls, ['cancel']);
  });

  testWidgets('ends silence as no speech', (tester) async {
    final (platform, _, outcome) = await _listen();
    platform
      ..status('notListening')
      ..status('doneNoResult');
    await tester.pump(const Duration(milliseconds: 300));
    expect(outcome.problems, [SpeechProblem.noSpeech]);
  });

  testWidgets('tells a refused microphone from a missing recogniser', (tester) async {
    final (_, _, refused) = await _listen(
      setUp: (platform) => platform
        ..initializes = false
        ..permitted = false,
    );
    final (_, _, missing) = await _listen(setUp: (platform) => platform.initializes = false);
    expect(refused.problems, [SpeechProblem.blocked]);
    expect(missing.problems, [SpeechProblem.unsupported]);
  });

  testWidgets('cancel drops what was heard', (tester) async {
    final (platform, input, outcome) = await _listen();
    platform.heard('hai phở', isFinal: false);
    await input.cancel();
    platform.heard('hai phở bò');
    await tester.pump(const Duration(seconds: 30));

    expect(platform.calls, ['cancel']);
    expect(outcome.heard, isEmpty);
    expect(outcome.problems, isEmpty);
  });

  test('maps recogniser errors', () {
    expect(speechProblemFor('error_request_cancelled'), isNull);
    expect(speechProblemFor('error_permission'), SpeechProblem.blocked);
    expect(speechProblemFor('error_no_match'), SpeechProblem.noSpeech);
    expect(speechProblemFor('error_language_unavailable'), SpeechProblem.unsupported);
    expect(speechProblemFor('error_unknown (11)'), SpeechProblem.failed);
  });
}
