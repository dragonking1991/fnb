import { z } from 'zod';
import { plainText } from './common.js';

/**
 * Voice ordering. Speech is recognised on the phone/browser; only the text
 * transcript reaches the API, which turns it into a *draft* against the real
 * menu (no side effects, nothing stored). The person reviews the draft and
 * sends it through the normal order endpoints.
 */
export const VOICE_LIMITS = {
  transcriptMaxChars: 500,
  alternativesPerLine: 3,
  unmatchedMax: 10,
} as const;

export const voiceDraftRequestSchema = z.strictObject({
  transcript: plainText(VOICE_LIMITS.transcriptMaxChars),
});
export type VoiceDraftRequest = z.infer<typeof voiceDraftRequestSchema>;

export type VoiceConfidence = 'high' | 'low';

export interface VoiceProductRef {
  readonly productId: string;
  readonly name: string;
}

export interface VoiceDraftLine extends VoiceProductRef {
  readonly quantity: number;
  readonly note: string | null;
  /** The words this line was built from (shown to the reviewer). */
  readonly heard: string;
  /** `low`: a guess (partial or near match, capped quantity) the reviewer must check. */
  readonly confidence: VoiceConfidence;
  /** Other menu items the words could mean, best first. */
  readonly alternatives: readonly VoiceProductRef[];
}

export interface VoiceDraftView {
  readonly lines: readonly VoiceDraftLine[];
  /** Phrases that looked like an item but match nothing on the menu. */
  readonly unmatched: readonly string[];
  /** Recognised items that are sold out. */
  readonly unavailable: readonly VoiceProductRef[];
  /** More lines were heard than one order allows; the rest were dropped. */
  readonly truncated: boolean;
}
