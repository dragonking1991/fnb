import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:fnb_mobile/core/speech/speaker.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('flutter_tts');
  late List<MethodCall> calls;
  late Set<String> voices;

  setUp(() {
    calls = [];
    voices = {'vi-VN'};
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      channel,
      (call) async {
        calls.add(call);
        return switch (call.method) {
          'isLanguageAvailable' => voices.contains(call.arguments),
          _ => 1,
        };
      },
    );
  });

  tearDown(
    () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null),
  );

  test('cuts off the current reading and speaks in the requested voice', () async {
    final tts = FlutterTts();
    final speaker = DeviceSpeaker(tts);

    expect(await speaker.speak('Bàn 5. 2 phở bò', locale: 'vi-VN'), isTrue);
    expect(calls.map((call) => call.method), [
      'stop',
      'isLanguageAvailable',
      'setLanguage',
      'speak',
    ]);
    expect(calls.last.arguments, 'Bàn 5. 2 phở bò');
    expect(speaker.speaking.value, isTrue);

    await tts.platformCallHandler(const MethodCall('speak.onComplete'));
    expect(speaker.speaking.value, isFalse);
  });

  test('says so when the device has no voice for the language', () async {
    final speaker = DeviceSpeaker(FlutterTts());

    expect(await speaker.speak('Table 5', locale: 'en-US'), isFalse);
    expect(calls.map((call) => call.method), isNot(contains('speak')));
    expect(speaker.speaking.value, isFalse);
  });

  test('a stop wins over a speak still preparing', () async {
    final speaker = DeviceSpeaker(FlutterTts());

    final speaking = speaker.speak('Bàn 5', locale: 'vi-VN');
    await speaker.stop();
    await speaking;
    expect(calls.map((call) => call.method), isNot(contains('speak')));
    expect(speaker.speaking.value, isFalse);
  });
}
