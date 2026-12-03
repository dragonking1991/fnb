/**
 * Reading what a speech recogniser returned. Recognisers are built for raw
 * microphone audio (filtering noise out first lowers their accuracy), so noise
 * is handled on the result instead: nothing usable counts as not heard, and
 * words the recogniser doubted or never settled on are flagged for checking.
 */

/** The best alternative of one `SpeechRecognitionResult`. */
export interface SpeechPhrase {
  readonly transcript: string;
  /** 0..1, or 0 when the browser does not score its results. */
  readonly confidence: number;
  readonly isFinal: boolean;
}

export interface HeardSpeech {
  readonly text: string;
  /** Noise, distance or mumbling: what was made of these words needs a look. */
  readonly unsure: boolean;
}

/** Below this the recogniser itself was guessing. */
export const SPEECH_UNSURE_BELOW = 0.6;

const USABLE = /[\p{L}\p{N}]/u;

/** One utterance from its phrases, or null when only noise came back. */
export function readSpeech(phrases: readonly SpeechPhrase[]): HeardSpeech | null {
  const spoken = phrases.filter((phrase) => USABLE.test(phrase.transcript));
  if (spoken.length === 0) return null;
  return {
    text: spoken
      .map((phrase) => phrase.transcript)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
    unsure: spoken.some(
      ({ isFinal, confidence }) => !isFinal || (confidence > 0 && confidence < SPEECH_UNSURE_BELOW),
    ),
  };
}
