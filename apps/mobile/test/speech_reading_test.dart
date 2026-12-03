import 'package:flutter_test/flutter_test.dart';
import 'package:fnb_mobile/core/speech/speech_reading.dart';

SpeechPhrase _final(String transcript, [double confidence = 0.9]) =>
    SpeechPhrase(transcript, confidence: confidence, isFinal: true);

void main() {
  test('treats noise without words as nothing heard', () {
    expect(readSpeech(const []), isNull);
    expect(readSpeech([_final(' '), _final('…?!', 0.2)]), isNull);
  });

  test('joins the phrases and trusts confident or unscored ones', () {
    final heard = readSpeech([_final(' hai phở bò '), _final('một  trà đá', 0)])!;
    expect(heard.text, 'hai phở bò một trà đá');
    expect(heard.unsure, isFalse);
  });

  test('flags words the recogniser doubted or never settled on', () {
    expect(readSpeech([_final('hai phở bò', 0.41)])!.unsure, isTrue);
    final partial = readSpeech(const [SpeechPhrase('hai phở', confidence: 0.95, isFinal: false)])!;
    expect(partial.text, 'hai phở');
    expect(partial.unsure, isTrue);
  });

  test('ignores the score of a noise-only phrase', () {
    final heard = readSpeech([_final('latte'), _final('…', 0.1)])!;
    expect(heard.text, 'latte');
    expect(heard.unsure, isFalse);
  });
}
