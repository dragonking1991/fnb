import { describe, expect, it } from 'vitest';
import { readSpeech, type SpeechPhrase } from './speech.js';

const final = (transcript: string, confidence = 0.9): SpeechPhrase => ({
  transcript,
  confidence,
  isFinal: true,
});

describe('readSpeech', () => {
  it('treats noise without words as nothing heard', () => {
    expect(readSpeech([])).toBeNull();
    expect(readSpeech([final(' '), final('…?!', 0.2)])).toBeNull();
  });

  it('joins the phrases and trusts confident or unscored ones', () => {
    expect(readSpeech([final(' hai phở bò '), final('một  trà đá', 0)])).toEqual({
      text: 'hai phở bò một trà đá',
      unsure: false,
    });
  });

  it('flags words the recogniser doubted or never settled on', () => {
    expect(readSpeech([final('hai phở bò', 0.41)])?.unsure).toBe(true);
    expect(readSpeech([{ transcript: 'hai phở', confidence: 0.95, isFinal: false }])).toEqual({
      text: 'hai phở',
      unsure: true,
    });
  });

  it('ignores the score of a noise-only phrase', () => {
    expect(readSpeech([final('latte'), final('…', 0.1)])).toEqual({ text: 'latte', unsure: false });
  });
});
