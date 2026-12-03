import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';

/// Reads text aloud with the device's own voices.
abstract interface class Speaker {
  /// Whether something is being read aloud.
  ValueListenable<bool> get speaking;

  /// Reads [text] in [locale] (BCP 47, e.g. `vi-VN`), cutting off whatever is
  /// being read. False when the device has no voice for [locale].
  Future<bool> speak(String text, {required String locale});

  Future<void> stop();
}

/// `flutter_tts` without `awaitSpeakCompletion`: on iOS a stopped utterance
/// never completes that future, so [speaking] follows the plugin's handlers.
class DeviceSpeaker implements Speaker {
  DeviceSpeaker([FlutterTts? tts]) : _tts = tts ?? FlutterTts() {
    // A cancel only follows a stop, which has already updated [speaking].
    _tts
      ..setCompletionHandler(_ended)
      ..setErrorHandler((_) => _ended());
  }

  final FlutterTts _tts;
  final ValueNotifier<bool> _speaking = ValueNotifier(false);

  /// Bumped by every speak and stop; a call that is no longer the latest gives up.
  int _turn = 0;

  @override
  ValueListenable<bool> get speaking => _speaking;

  @override
  Future<bool> speak(String text, {required String locale}) async {
    final turn = ++_turn;
    await _tts.stop();
    final available = await _tts.isLanguageAvailable(locale) == true;
    if (turn != _turn) return available;
    if (!available) {
      _speaking.value = false;
      return false;
    }
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      // The default category is muted by the ring/silent switch; lower other audio instead.
      await _tts.setIosAudioCategory(IosTextToSpeechAudioCategory.playback, const [
        IosTextToSpeechAudioCategoryOptions.duckOthers,
      ]);
    }
    await _tts.setLanguage(locale);
    if (turn != _turn) return true;
    _speaking.value = true;
    final started = await _tts.speak(text);
    if (started != 1 && turn == _turn) _speaking.value = false;
    return true;
  }

  @override
  Future<void> stop() async {
    _turn++;
    _speaking.value = false;
    await _tts.stop();
  }

  void _ended() {
    if (!_disposed) _speaking.value = false;
  }

  bool _disposed = false;

  /// After [stop]; late plugin callbacks are ignored.
  void dispose() {
    _turn++;
    _disposed = true;
    _speaking.dispose();
  }
}

/// Overridden in tests with a recording speaker.
final speakerProvider = Provider<Speaker>((ref) {
  final speaker = DeviceSpeaker();
  ref.onDispose(() {
    unawaited(speaker.stop().whenComplete(speaker.dispose));
  });
  return speaker;
});
