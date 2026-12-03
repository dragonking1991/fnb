import {
  ORDER_LIMITS,
  VOICE_LIMITS,
  sanitizePlainText,
  type MenuView,
  type VoiceConfidence,
  type VoiceDraftLine,
  type VoiceDraftView,
  type VoiceProductRef,
} from '@fnb/contracts';

/**
 * Rule-based reader that turns a spoken order ("hai phở bò tái không hành,
 * một trà đá") into draft lines built from the real menu.
 *
 * - Menu names match with accents and spacing ignored ("ca cao" = "Cacao");
 *   number words keep their accents ("năm" is 5, "nấm" is not).
 * - A menu name beats a number word at the same position.
 * - Guesses (near spelling, a shortened name after a quantity) are only made
 *   where an item is expected, and are marked `low` with alternatives.
 * - Words after an item are its note until the next item starts.
 * - Noise: thinking sounds ("ờ", "ừm", "uh") are dropped wherever they are
 *   heard, and a note too long to be one (usually nearby talk picked up by
 *   the microphone) marks its line `low` so it is checked.
 * - The transcript is untrusted: work is bounded (token cap, bucketed lookups,
 *   banded edit distance) and all output is rebuilt from plain words.
 */
export interface VoiceParseLimits {
  readonly maxQuantity: number;
  readonly maxLines: number;
}

const MAX_TOKENS = 200;
const MAX_NAME_TOKENS = 12;
const HEARD_MAX = 120;
const UNMATCHED_TEXT_MAX = 80;
/** Real notes are short ("ít đường", "không hành, thêm trứng", "no ice, to go"). */
const NOTE_WORDS_USUAL = 8;

interface Token {
  /** Index of the spoken word this token came from (for quoting). */
  readonly word: number;
  /** Lower case, accents kept: number words and fillers. */
  readonly lower: string;
  /** Accent-folded: menu matching. */
  readonly key: string;
}

const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*/gu;
const APOSTROPHES = /['’]/g;
/**
 * Thinking sounds, also drawn out ("ờờ", "ừmm", "hmmm", "uhh"). They are never
 * part of a dish or a note, so they are not even tokens.
 */
const HESITATION = /^(?:ờ+m*|ừ+[am]*|ưm+|ơ+|hừm+|hm+|m{2,}|u+[hm]+|e+r+m*|e+h+m*|a+h+|o+h+)$/u;
/** Spoken/written forms that menus spell differently. */
const SYNONYMS = new Map<string, readonly string[]>([
  ['cafe', ['ca', 'phe']],
  ['caphe', ['ca', 'phe']],
]);

export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(APOSTROPHES, '');
}

function tokenize(text: string): { words: string[]; tokens: Token[] } {
  const words = (text.normalize('NFC').match(WORD) ?? []).slice(0, MAX_TOKENS);
  const tokens: Token[] = [];
  words.forEach((raw, word) => {
    const lower = raw.toLowerCase().replace(APOSTROPHES, '');
    if (HESITATION.test(lower)) return;
    const key = fold(raw);
    const parts = SYNONYMS.get(key);
    if (parts) for (const part of parts) tokens.push({ word, lower: part, key: part });
    else tokens.push({ word, lower, key });
  });
  return { words, tokens };
}

const VI_DIGITS = new Map([
  ['một', 1],
  ['hai', 2],
  ['ba', 3],
  ['bốn', 4],
  ['năm', 5],
  ['sáu', 6],
  ['bảy', 7],
  ['bẩy', 7],
  ['tám', 8],
  ['chín', 9],
]);
/** Units as spoken after a tens word: "hai mươi mốt", "mười lăm". */
const VI_UNITS_AFTER_TENS = new Map([...VI_DIGITS, ['mốt', 1], ['tư', 4], ['lăm', 5], ['nhăm', 5]]);
/** Short tens form: "hai mốt" = 21, "ba lăm" = 35. */
const VI_SPOKEN_TENS_UNITS = new Set(['mốt', 'tư', 'lăm', 'nhăm']);
const EN_NUMBERS = new Map([
  ['a', 1],
  ['an', 1],
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['six', 6],
  ['seven', 7],
  ['eight', 8],
  ['nine', 9],
  ['ten', 10],
  ['eleven', 11],
  ['twelve', 12],
  ['thirteen', 13],
  ['fourteen', 14],
  ['fifteen', 15],
  ['sixteen', 16],
  ['seventeen', 17],
  ['eighteen', 18],
  ['nineteen', 19],
]);
const EN_TENS = new Map([
  ['twenty', 20],
  ['thirty', 30],
  ['forty', 40],
  ['fifty', 50],
  ['sixty', 60],
  ['seventy', 70],
  ['eighty', 80],
  ['ninety', 90],
]);
/** Counting words between a number and the item: "2 ly trà đá", "two cups of tea". */
const CLASSIFIERS = new Set([
  'ly',
  'cốc',
  'tách',
  'chai',
  'lon',
  'tô',
  'bát',
  'chén',
  'đĩa',
  'dĩa',
  'phần',
  'suất',
  'xuất',
  'cái',
  'miếng',
  'ổ',
  'gói',
  'hộp',
  'xiên',
  'que',
  'cây',
  'trái',
  'quả',
  'con',
  'ấm',
  'bình',
  'ca',
  'chiếc',
  'cục',
  'viên',
  'lát',
  'khay',
  'nồi',
  'cuốn',
  'cup',
  'cups',
  'glass',
  'glasses',
  'bottle',
  'bottles',
  'bowl',
  'bowls',
  'plate',
  'plates',
  'piece',
  'pieces',
  'serving',
  'servings',
  'portion',
  'portions',
  'can',
  'cans',
  'mug',
  'mugs',
  'slice',
  'slices',
  'order',
  'orders',
]);
/** The word after these belongs to the note: "không đá" must not start "Đá me". */
const MODIFIERS = new Set([
  'không',
  'ko',
  'hông',
  'khỏi',
  'ít',
  'nhiều',
  'bớt',
  'bỏ',
  'đừng',
  'no',
  'without',
  'less',
  'more',
  'extra',
  'light',
  'hold',
]);
/** Trimmed from both ends of a note. */
const NOTE_EDGE = new Set([
  'và',
  'cho',
  'lấy',
  'gọi',
  'nữa',
  'nhé',
  'nhá',
  'nha',
  'nhen',
  'nghen',
  'ạ',
  'à',
  'ha',
  'hen',
  'luôn',
  'thôi',
  'vậy',
  'hết',
  'rồi',
  'đi',
  'em',
  'anh',
  'chị',
  'ơi',
  'and',
  'also',
  'please',
  'thanks',
  'thank',
  'you',
  'then',
  'ok',
  'okay',
  'thats',
  'all',
]);
/** Also trimmed from the end only: "phở bò thêm trứng" keeps "thêm trứng". */
const NOTE_TAIL = new Set([...NOTE_EDGE, 'thêm', 'với', 'with', 'plus']);
/** Small talk that is neither an item nor worth reporting as unmatched. */
const FILLERS = new Set([
  ...NOTE_TAIL,
  'dạ',
  'vâng',
  'cô',
  'chú',
  'bác',
  'mình',
  'tôi',
  'tui',
  'tớ',
  'con',
  'bạn',
  'order',
  'oder',
  'muốn',
  'là',
  'xin',
  'vui',
  'lòng',
  'làm',
  'ơn',
  'giúp',
  'cũng',
  'đó',
  'này',
  'i',
  'id',
  'ill',
  'we',
  'would',
  'like',
  'to',
  'have',
  'get',
  'can',
  'could',
  'may',
  'me',
  'us',
  'some',
  'the',
  'lets',
  'want',
  'need',
  'give',
  'take',
  'just',
  'hi',
  'hello',
  'hey',
  'it',
  'for',
  'that',
  'will',
]);

interface Entry {
  readonly ref: VoiceProductRef;
  readonly available: boolean;
  /** Menu position: ties go to the item listed first. */
  readonly order: number;
  readonly tokens: readonly string[];
  readonly compact: string;
}

interface MenuIndex {
  readonly byFirstChar: ReadonlyMap<string, readonly Entry[]>;
  readonly byFirstToken: ReadonlyMap<string, readonly Entry[]>;
}

function push<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function indexMenu(menu: MenuView): MenuIndex {
  const byFirstChar = new Map<string, Entry[]>();
  const byFirstToken = new Map<string, Entry[]>();
  let order = 0;
  for (const category of menu.categories) {
    for (const product of category.products) {
      const tokens = tokenize(product.name).tokens.map((t) => t.key);
      const compact = tokens.join('');
      if (!compact) continue;
      const entry: Entry = {
        ref: { productId: product.id, name: product.name },
        available: product.available,
        order: order++,
        tokens,
        compact,
      };
      push(byFirstChar, compact[0]!, entry);
      push(byFirstToken, tokens[0]!, entry);
    }
  }
  return { byFirstChar, byFirstToken };
}

interface Candidate {
  readonly entry: Entry;
  /** Token index just after the matched words. */
  readonly end: number;
  readonly distance: number;
}

interface Hit {
  readonly entry: Entry;
  readonly end: number;
  readonly confidence: VoiceConfidence;
  readonly alternatives: readonly Entry[];
}

/** "lattes" also tries "latte"; "sandwiches" also tries "sandwich". */
function spellings(key: string): string[] {
  const out = [key];
  if (key.length > 3 && key.endsWith('s') && !key.endsWith('ss')) out.push(key.slice(0, -1));
  if (key.length > 4 && key.endsWith('es')) out.push(key.slice(0, -2));
  return out;
}

/** Menu names spelled out exactly (accents and spacing ignored) from token `i`. */
function exactAt(index: MenuIndex, tokens: readonly Token[], i: number): Candidate[] {
  const first = tokens[i];
  if (!first) return [];
  const out: Candidate[] = [];
  for (const entry of index.byFirstChar.get(first.key[0]!) ?? []) {
    let acc = '';
    for (let k = i; k < tokens.length && k < i + MAX_NAME_TOKENS; k++) {
      const key = tokens[k]!.key;
      if (spellings(key).some((s) => acc + s === entry.compact)) {
        out.push({ entry, end: k + 1, distance: 0 });
        break;
      }
      acc += key;
      if (!entry.compact.startsWith(acc)) break;
    }
  }
  return out;
}

const allowedDistance = (length: number): number => (length >= 12 ? 2 : length >= 6 ? 1 : 0);

/**
 * Edit distance from `p` to each prefix of `s`, banded to `max` (cells further
 * than `max` from |p| are meaningless). Null as soon as no prefix can be within
 * `max`. Two reused rows keep the cost at |p| × (2·max + 1).
 */
function prefixDistances(p: string, s: string, max: number): Int32Array | null {
  const over = max + 1;
  let prev = new Int32Array(s.length + 1).fill(over);
  let cur = new Int32Array(s.length + 1).fill(over);
  for (let b = 0; b <= Math.min(s.length, max); b++) prev[b] = b;
  for (let a = 1; a <= p.length; a++) {
    const lo = Math.max(1, a - max);
    const hi = Math.min(s.length, a + max);
    let rowMin = over;
    if (lo === 1) {
      cur[0] = Math.min(a, over);
      rowMin = cur[0];
    } else {
      cur[lo - 1] = over;
    }
    for (let b = lo; b <= hi; b++) {
      const cost = p.charCodeAt(a - 1) === s.charCodeAt(b - 1) ? 0 : 1;
      const value = Math.min(prev[b - 1]! + cost, prev[b]! + 1, cur[b - 1]! + 1, over);
      cur[b] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return null;
    const done = prev;
    prev = cur;
    cur = done;
  }
  return prev;
}

/** Near spellings ("expresso", "capuccino") of longer names, ending on a word boundary. */
function nearAt(index: MenuIndex, tokens: readonly Token[], i: number): Candidate[] {
  const first = tokens[i];
  if (!first || first.key.length < 2 || FILLERS.has(first.lower)) return [];
  const out: Candidate[] = [];
  for (const entry of index.byFirstChar.get(first.key[0]!) ?? []) {
    const max = allowedDistance(entry.compact.length);
    if (max === 0) continue;
    const limit = entry.compact.length + max;
    let stream = '';
    const bounds: (readonly [length: number, end: number])[] = [];
    for (let k = i; k < tokens.length && k < i + MAX_NAME_TOKENS && stream.length < limit; k++) {
      stream += tokens[k]!.key;
      bounds.push([stream.length, k + 1]);
    }
    const distances = prefixDistances(entry.compact, stream.slice(0, limit), max);
    if (!distances) continue;
    let best: Candidate | null = null;
    for (const [length, end] of bounds) {
      if (Math.abs(length - entry.compact.length) > max) continue;
      const distance = distances[length]!;
      if (distance <= max && (!best || distance < best.distance)) best = { entry, end, distance };
    }
    if (best) out.push(best);
  }
  return out;
}

/** Shortened names after a quantity: "2 phở" → Phở bò, "1 phở tái" → Phở bò tái. */
function partialAt(index: MenuIndex, tokens: readonly Token[], i: number): Candidate[] {
  const first = tokens[i];
  if (!first || FILLERS.has(first.lower)) return [];
  let alive = (index.byFirstToken.get(first.key) ?? []).map((entry) => ({ entry, pos: 1 }));
  let end = i + 1;
  for (let k = i + 1; k < tokens.length && k < i + MAX_NAME_TOKENS && alive.length > 0; k++) {
    const key = tokens[k]!.key;
    const next = alive.flatMap((c) => {
      const at = c.entry.tokens.indexOf(key, c.pos);
      return at < 0 ? [] : [{ entry: c.entry, pos: at + 1 }];
    });
    if (next.length === 0) break;
    alive = next;
    end = k + 1;
  }
  // "3 sinh tố xoài" must not become "Sinh tố bơ": the words after a
  // shortened name have to look like a note, a quantity or another item.
  if (alive.length === 0 || !isBoundary(index, tokens, end)) return [];
  return alive.map((c) => ({ entry: c.entry, end, distance: 1 }));
}

function isBoundary(index: MenuIndex, tokens: readonly Token[], i: number): boolean {
  const next = tokens[i];
  return (
    !next ||
    FILLERS.has(next.lower) ||
    MODIFIERS.has(next.lower) ||
    quantityAt(tokens, i) !== null ||
    exactAt(index, tokens, i).length > 0
  );
}

/** exact: only full names; near: also near spellings; guess: also shortened names. */
type MatchMode = 'exact' | 'near' | 'guess';

function findProduct(
  index: MenuIndex,
  tokens: readonly Token[],
  i: number,
  mode: MatchMode,
): Hit | null {
  let found = exactAt(index, tokens, i);
  let confidence: VoiceConfidence = 'high';
  if (found.length === 0 && mode !== 'exact') {
    found = nearAt(index, tokens, i);
    confidence = 'low';
  }
  if (found.length === 0 && mode === 'guess') found = partialAt(index, tokens, i);
  if (found.length === 0) return null;
  found.sort(
    (x, y) =>
      x.distance - y.distance ||
      y.end - x.end ||
      Number(y.entry.available) - Number(x.entry.available) ||
      x.entry.tokens.length - y.entry.tokens.length ||
      x.entry.order - y.entry.order,
  );
  const best = found[0]!;
  const alternatives =
    confidence === 'low'
      ? found
          .slice(1)
          .filter((c) => c.entry.available)
          .map((c) => c.entry)
          .slice(0, VOICE_LIMITS.alternativesPerLine)
      : [];
  return { entry: best.entry, end: best.end, confidence, alternatives };
}

interface Quantity {
  readonly value: number;
  readonly end: number;
  /** Written as digits ("2", "x2"): may follow the item ("latte x2"). */
  readonly strong: boolean;
}

function quantityAt(tokens: readonly Token[], i: number): Quantity | null {
  const t = tokens[i];
  if (!t) return null;
  const next = tokens[i + 1];
  const digits = /^x?(\d{1,3})x?$/.exec(t.key);
  if (digits) {
    const value = Number(digits[1]);
    return value > 0 ? { value, end: i + 1, strong: true } : null;
  }
  if (t.key === 'x' && next && /^\d{1,3}$/.test(next.key) && Number(next.key) > 0) {
    return { value: Number(next.key), end: i + 2, strong: true };
  }
  const tens = EN_TENS.get(t.key);
  if (tens !== undefined) {
    const unit =
      next && next.key !== 'a' && next.key !== 'an' ? EN_NUMBERS.get(next.key) : undefined;
    return unit !== undefined && unit < 10
      ? { value: tens + unit, end: i + 2, strong: false }
      : { value: tens, end: i + 1, strong: false };
  }
  // `lower === key`: no accents, so "ạ" or "ăn" are not "a"/"an".
  const english = EN_NUMBERS.get(t.key);
  if (english !== undefined && t.lower === t.key)
    return { value: english, end: i + 1, strong: false };
  if (t.lower === 'mười') {
    const unit = next && next.lower !== 'mốt' ? VI_UNITS_AFTER_TENS.get(next.lower) : undefined;
    return unit !== undefined
      ? { value: 10 + unit, end: i + 2, strong: false }
      : { value: 10, end: i + 1, strong: false };
  }
  const digit = VI_DIGITS.get(t.lower);
  if (digit === undefined) return null;
  if (next?.lower === 'mươi') {
    const after = tokens[i + 2];
    const unit = after ? VI_UNITS_AFTER_TENS.get(after.lower) : undefined;
    return unit !== undefined
      ? { value: digit * 10 + unit, end: i + 3, strong: false }
      : { value: digit * 10, end: i + 2, strong: false };
  }
  if (next?.lower === 'chục') return { value: digit * 10, end: i + 2, strong: false };
  if (digit >= 2 && next && VI_SPOKEN_TENS_UNITS.has(next.lower)) {
    return { value: digit * 10 + VI_UNITS_AFTER_TENS.get(next.lower)!, end: i + 2, strong: false };
  }
  return { value: digit, end: i + 1, strong: false };
}

const isClassifier = (t: Token | undefined): boolean => t !== undefined && CLASSIFIERS.has(t.lower);

function productAfterQuantity(index: MenuIndex, tokens: readonly Token[], j: number): Hit | null {
  if (!isClassifier(tokens[j])) return findProduct(index, tokens, j, 'guess');
  // The classifier may itself start a name: "2 ca cao" is Cacao, not "2 ca" of "cao".
  const direct = findProduct(index, tokens, j, 'exact');
  if (direct) return direct;
  const k = tokens[j + 1]?.key === 'of' ? j + 2 : j + 1;
  return findProduct(index, tokens, k, 'guess');
}

function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const space = head.lastIndexOf(' ');
  return (space > max / 2 ? head.slice(0, space) : head).trim();
}

/** The original words covered by `tokens`, as clean single-line text. */
/** The spoken words behind `tokens`, minus the thinking sounds between them. */
function quote(words: readonly string[], tokens: readonly Token[], max: number): string {
  const picked: string[] = [];
  let last = -1;
  for (const token of tokens) {
    // Spelling synonyms split one word into several tokens.
    if (token.word === last) continue;
    last = token.word;
    picked.push(words[token.word]!);
  }
  return cut(sanitizePlainText(picked.join(' ')), max);
}

function wordCount(tokens: readonly Token[]): number {
  return new Set(tokens.map((token) => token.word)).size;
}

function trim(
  tokens: readonly Token[],
  head: ReadonlySet<string>,
  tail: ReadonlySet<string>,
): Token[] {
  let from = 0;
  let to = tokens.length;
  while (from < to && head.has(tokens[from]!.lower)) from++;
  while (to > from && tail.has(tokens[to - 1]!.lower)) to--;
  return tokens.slice(from, to);
}

interface LineState {
  /** Null for a sold-out item: the line only swallows its own words. */
  readonly hit: Hit | null;
  quantity: number;
  explicit: boolean;
  readonly start: number;
  end: number;
  readonly note: Token[];
}

export function parseVoiceOrder(
  transcript: string,
  menu: MenuView,
  limits: VoiceParseLimits,
): VoiceDraftView {
  const { words, tokens } = tokenize(transcript);
  const index = indexMenu(menu);
  const lines: VoiceDraftLine[] = [];
  const unmatched: string[] = [];
  const unavailable = new Map<string, VoiceProductRef>();
  let truncated = false;
  let current: LineState | null = null;
  let orphan: Token[] = [];

  const closeLine = (): void => {
    const line = current;
    current = null;
    if (!line?.hit) return;
    const quantity = Math.min(line.quantity, limits.maxQuantity);
    const noteTokens = trim(line.note, NOTE_EDGE, NOTE_TAIL);
    const note = quote(words, noteTokens, ORDER_LIMITS.noteMax);
    const unsure =
      line.hit.confidence === 'low' ||
      quantity !== line.quantity ||
      wordCount(noteTokens) > NOTE_WORDS_USUAL;
    lines.push({
      productId: line.hit.entry.ref.productId,
      name: line.hit.entry.ref.name,
      quantity,
      note: note || null,
      heard: quote(words, tokens.slice(line.start, line.end), HEARD_MAX),
      confidence: unsure ? 'low' : 'high',
      alternatives: line.hit.alternatives.map((e) => e.ref),
    });
  };

  const flushOrphan = (): void => {
    const kept = trim(orphan, FILLERS, FILLERS);
    orphan = [];
    if (kept.length > 0 && unmatched.length < VOICE_LIMITS.unmatchedMax) {
      unmatched.push(quote(words, kept, UNMATCHED_TEXT_MAX));
    }
  };

  const startLine = (hit: Hit, quantity: number | null, start: number): boolean => {
    closeLine();
    flushOrphan();
    const base = {
      quantity: quantity ?? 1,
      explicit: quantity !== null,
      start,
      end: hit.end,
      note: [],
    };
    if (!hit.entry.available) {
      unavailable.set(hit.entry.ref.productId, hit.entry.ref);
      current = { ...base, hit: null };
      return true;
    }
    if (lines.length >= limits.maxLines) {
      truncated = true;
      return false;
    }
    current = { ...base, hit };
    return true;
  };

  let i = 0;
  while (i < tokens.length) {
    // `current` is reassigned inside the helpers above.
    const line = current as LineState | null;
    const lastNoteWord = line?.note[line.note.length - 1];
    if (!lastNoteWord || !MODIFIERS.has(lastNoteWord.lower)) {
      const hit = findProduct(index, tokens, i, line ? 'exact' : 'near');
      if (hit) {
        if (!startLine(hit, null, i)) break;
        i = hit.end;
        continue;
      }
    }
    const qty = quantityAt(tokens, i);
    if (qty) {
      const hit = productAfterQuantity(index, tokens, qty.end);
      if (hit) {
        if (!startLine(hit, qty.value, i)) break;
        i = hit.end;
        continue;
      }
      const classifier = isClassifier(tokens[qty.end]);
      const next = qty.end + (classifier ? 1 : 0);
      if (line && line.note.length === 0 && !line.explicit && (qty.strong || classifier)) {
        // "phở bò 2 tô", "latte x2"
        line.quantity = qty.value;
        line.explicit = true;
        line.end = next;
        i = next;
        continue;
      }
      if (!line || classifier || (qty.strong && line.note.length === 0)) {
        // A counted thing that is not on the menu: report it, don't make it a note.
        closeLine();
        flushOrphan();
        orphan.push(...tokens.slice(i, next));
        i = next;
        continue;
      }
    }
    (line ? line.note : orphan).push(tokens[i]!);
    i++;
  }
  closeLine();
  flushOrphan();
  return { lines, unmatched, unavailable: [...unavailable.values()], truncated };
}
