/// Reading what a speech recogniser returned (Dart twin of `readSpeech` in
/// packages/web-kit). Recognisers are built for raw microphone audio
/// (filtering noise out first lowers their accuracy), so noise is handled on
/// the result instead: nothing usable counts as not heard, and words the
/// recogniser doubted or never settled on are flagged for checking.
library;

/// The best alternative of one recogniser result.
class SpeechPhrase {
  const SpeechPhrase(this.transcript, {required this.confidence, required this.isFinal});

  final String transcript;

  /// 0..1; 0 or -1 when the recogniser does not score its results.
  final double confidence;
  final bool isFinal;
}

class HeardSpeech {
  const HeardSpeech(this.text, {required this.unsure});

  final String text;

  /// Noise, distance or mumbling: what was made of these words needs a look.
  final bool unsure;
}

/// Below this the recogniser itself was guessing.
const double kSpeechUnsureBelow = 0.6;

final RegExp _usable = RegExp(r'[\p{L}\p{N}]', unicode: true);
final RegExp _spaces = RegExp(r'\s+');

/// One utterance from its phrases, or null when only noise came back.
HeardSpeech? readSpeech(Iterable<SpeechPhrase> phrases) {
  final spoken = phrases.where((phrase) => _usable.hasMatch(phrase.transcript)).toList();
  if (spoken.isEmpty) return null;
  return HeardSpeech(
    spoken.map((phrase) => phrase.transcript).join(' ').replaceAll(_spaces, ' ').trim(),
    unsure: spoken.any(
      (phrase) =>
          !phrase.isFinal || (phrase.confidence > 0 && phrase.confidence < kSpeechUnsureBelow),
    ),
  );
}
