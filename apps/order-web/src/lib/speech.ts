import { readSpeech, type SpeechPhrase } from '@fnb/web-kit';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/** The parts of the Web Speech API used here (still `webkit`-prefixed in Chrome and Safari). */
interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognizerClass = new () => Recognizer;

/** Browsers only allow speech in a secure context; plain-http LAN tests get the typed fallback. */
function recognizerClass(): RecognizerClass | null {
  if (typeof window === 'undefined' || !window.isSecureContext) return null;
  const speechWindow = window as Window & {
    SpeechRecognition?: RecognizerClass;
    webkitSpeechRecognition?: RecognizerClass;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

export type SpeechProblem = 'blocked' | 'no_speech' | 'unavailable';

function problemFor(error: SpeechRecognitionErrorCode): SpeechProblem | null {
  switch (error) {
    case 'aborted':
      return null;
    case 'not-allowed':
    case 'service-not-allowed':
      return 'blocked';
    case 'no-speech':
    case 'audio-capture':
      return 'no_speech';
    default:
      return 'unavailable';
  }
}

const subscribe = () => () => {};

/** In steady noise the recogniser may never hear the sentence end: stop anyway. */
const MAX_LISTEN_MS = 20_000;

/**
 * One utterance per tap: recognition stops by itself after a pause (steadier
 * than continuous mode on Android) or after `MAX_LISTEN_MS`, and the final
 * text goes to `onFinal`. The microphone audio is left as the browser captures
 * it: recognisers are tuned for raw audio, so noise is dealt with on the
 * result (see `readSpeech`).
 */
export function useSpeechRecognition(onFinal: (text: string, unsure: boolean) => void) {
  const supported = useSyncExternalStore(
    subscribe,
    () => recognizerClass() !== null,
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  const active = useRef<Recognizer | null>(null);
  const deadline = useRef<number | undefined>(undefined);
  const onFinalRef = useRef(onFinal);
  useEffect(() => {
    onFinalRef.current = onFinal;
  });

  const start = useCallback((lang: string) => {
    const Recognition = recognizerClass();
    if (!Recognition || active.current) return;
    const recognizer = new Recognition();
    recognizer.lang = lang;
    recognizer.continuous = false;
    recognizer.interimResults = true;
    recognizer.maxAlternatives = 1;
    let phrases: SpeechPhrase[] = [];
    let failed = false;
    recognizer.onresult = (event) => {
      if (active.current !== recognizer) return;
      phrases = Array.from(event.results, (result) => ({
        transcript: result[0]?.transcript ?? '',
        confidence: result[0]?.confidence ?? 0,
        isFinal: result.isFinal,
      }));
      setInterim(readSpeech(phrases)?.text ?? '');
    };
    recognizer.onerror = (event) => {
      const next = active.current === recognizer ? problemFor(event.error) : null;
      if (!next) return;
      failed = true;
      setProblem(next);
    };
    recognizer.onend = () => {
      // Cancelled utterances (sheet closed) deliver nothing.
      if (active.current !== recognizer) return;
      active.current = null;
      window.clearTimeout(deadline.current);
      setListening(false);
      setInterim('');
      const heard = readSpeech(phrases);
      if (heard) onFinalRef.current(heard.text, heard.unsure);
      else if (!failed) setProblem('no_speech');
    };
    setProblem(null);
    setInterim('');
    active.current = recognizer;
    try {
      recognizer.start();
      setListening(true);
      deadline.current = window.setTimeout(() => {
        if (active.current === recognizer) recognizer.stop();
      }, MAX_LISTEN_MS);
    } catch {
      active.current = null;
      setProblem('unavailable');
    }
  }, []);

  /** Ends listening; what was heard so far is still delivered. */
  const stop = useCallback(() => active.current?.stop(), []);

  /** Clears the last problem, e.g. when the guest types instead. */
  const dismiss = useCallback(() => setProblem(null), []);

  const cancel = useCallback(() => {
    const recognizer = active.current;
    active.current = null;
    window.clearTimeout(deadline.current);
    recognizer?.abort();
    setListening(false);
    setInterim('');
    setProblem(null);
  }, []);

  useEffect(() => cancel, [cancel]);

  return { supported, listening, interim, problem, start, stop, dismiss, cancel };
}
