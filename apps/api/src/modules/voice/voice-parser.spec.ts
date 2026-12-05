import type { MenuView } from '@fnb/contracts';
import { describe, expect, it } from 'vitest';
import { parseVoiceOrder, type VoiceParseLimits } from './voice-parser.js';

const STAFF: VoiceParseLimits = { maxQuantity: 99, maxLines: 50 };

type Item = string | { readonly name: string; readonly available: false };

function menuOf(...items: Item[]): MenuView {
  return {
    categories: [
      {
        id: '00000000-0000-4000-8000-000000000000',
        name: 'Menu',
        products: items.map((item, n) => ({
          id: `00000000-0000-4000-8000-${String(n + 1).padStart(12, '0')}`,
          name: typeof item === 'string' ? item : item.name,
          priceVnd: 10_000,
          available: typeof item === 'string',
          soldOut: typeof item !== 'string',
          optionGroupIds: [],
        })),
      },
    ],
    optionGroups: [],
  };
}

const MENU = menuOf(
  'Phở bò',
  'Phở bò tái',
  'Phở bò chín',
  'Phở gà',
  'Trà đá',
  'Trà đào cam sả',
  'Bánh mì',
  'Cà phê sữa',
  'Cà phê sữa đá',
  'Bạc xỉu',
  'Cacao',
  'Sinh tố bơ',
  'Trứng ốp la',
  'Latte',
  'Espresso',
  'Cappuccino',
  'Americano',
);

const parse = (text: string, menu = MENU, limits = STAFF) => parseVoiceOrder(text, menu, limits);
const lines = (text: string, menu = MENU) =>
  parse(text, menu).lines.map((l) => [l.name, l.quantity, l.note]);

describe('parseVoiceOrder', () => {
  it('reads Vietnamese quantities, items and notes', () => {
    const draft = parse('hai phở bò tái không hành, một trà đá');
    expect(draft.lines.map((l) => [l.name, l.quantity, l.note, l.confidence])).toEqual([
      ['Phở bò tái', 2, 'không hành', 'high'],
      ['Trà đá', 1, null, 'high'],
    ]);
    expect(draft.lines[0]!.heard).toBe('hai phở bò tái');
    expect(draft).toMatchObject({ unmatched: [], unavailable: [], truncated: false });
  });

  it('prefers the longest menu name and keeps extra words as the note', () => {
    expect(lines('phở bò chín')).toEqual([['Phở bò chín', 1, null]]);
    expect(lines('phở bò chín', menuOf('Phở bò', 'Trà đá'))).toEqual([['Phở bò', 1, 'chín']]);
    expect(lines('phở bò thêm trứng')).toEqual([['Phở bò', 1, 'thêm trứng']]);
  });

  it('drops polite words and fillers around items and notes', () => {
    const draft = parse('cho anh 2 cà phê sữa đá với 1 bạc xỉu ít ngọt nhé');
    expect(draft.lines.map((l) => [l.name, l.quantity, l.note])).toEqual([
      ['Cà phê sữa đá', 2, null],
      ['Bạc xỉu', 1, 'ít ngọt'],
    ]);
    expect(draft.unmatched).toEqual([]);
    expect(parse("I'd like a latte please")).toMatchObject({ unmatched: [] });
    expect(lines("I'd like a latte please")).toEqual([['Latte', 1, null]]);
  });

  it('reads English plurals and articles', () => {
    expect(lines('two lattes and an espresso')).toEqual([
      ['Latte', 2, null],
      ['Espresso', 1, null],
    ]);
  });

  it('drops thinking sounds wherever they are heard', () => {
    const draft = parse('ờ hai phở bò ừm không ờờ hành, ừ một cà phê ờ sữa đá hmmm');
    expect(draft.lines.map((l) => [l.name, l.quantity, l.note, l.confidence])).toEqual([
      ['Phở bò', 2, 'không hành', 'high'],
      ['Cà phê sữa đá', 1, null, 'high'],
    ]);
    expect(draft.lines[1]!.heard).toBe('một cà phê sữa đá');
    expect(draft.unmatched).toEqual([]);
    expect(lines('um two lattes uhh no sugar erm')).toEqual([['Latte', 2, 'no sugar']]);
    expect(parse('ờ ừm hmm uh')).toMatchObject({ lines: [], unmatched: [] });
  });

  it('marks a line to check when nearby talk ran into its note', () => {
    const [line] = parse('một bạc xỉu ít ngọt mai tụi mình đi đà lạt chơi mấy ngày').lines;
    expect(line).toMatchObject({ name: 'Bạc xỉu', confidence: 'low' });
    expect(line!.note).toBe('ít ngọt mai tụi mình đi đà lạt chơi mấy ngày');
    expect(parse('một phở bò không hành không ngò ít cay thêm trứng').lines).toMatchObject([
      { name: 'Phở bò', note: 'không hành không ngò ít cay thêm trứng', confidence: 'high' },
    ]);
  });

  it('accepts quantities after the item and counting words before it', () => {
    expect(lines('phở bò 2 tô')).toEqual([['Phở bò', 2, null]]);
    expect(lines('latte x2')).toEqual([['Latte', 2, null]]);
    expect(lines('2 ly trà đá')).toEqual([['Trà đá', 2, null]]);
    expect(lines('3 bánh mì')).toEqual([['Bánh mì', 3, null]]);
  });

  it('ignores accents, spacing and common spellings of menu names', () => {
    expect(lines('pho bo')).toEqual([['Phở bò', 1, null]]);
    expect(lines('ca cao')).toEqual([['Cacao', 1, null]]);
    expect(lines('2 ca cao')).toEqual([['Cacao', 2, null]]);
    expect(lines('2 cafe sữa')).toEqual([['Cà phê sữa', 2, null]]);
  });

  it('keeps a modifier and its word in the note', () => {
    expect(lines('1 cà phê đen không đường', menuOf('Cà phê đen', 'Đường'))).toEqual([
      ['Cà phê đen', 1, 'không đường'],
    ]);
  });

  it('marks near spellings as low confidence', () => {
    expect(parse('expresso').lines).toMatchObject([{ name: 'Espresso', confidence: 'low' }]);
    expect(parse('capuccino').lines).toMatchObject([{ name: 'Cappuccino', confidence: 'low' }]);
  });

  it('guesses a shortened name after a quantity and offers alternatives', () => {
    const [line] = parse('2 phở').lines;
    expect(line).toMatchObject({ name: 'Phở bò', quantity: 2, confidence: 'low' });
    expect(line!.alternatives.map((a) => a.name)).toEqual(['Phở gà', 'Phở bò tái', 'Phở bò chín']);
  });

  it('reports items that are not on the menu instead of guessing a different one', () => {
    expect(parse('3 ly sinh tố xoài')).toMatchObject({
      lines: [],
      unmatched: ['3 ly sinh tố xoài'],
    });
    expect(parse('1 latte, 3 sinh tố xoài')).toMatchObject({
      lines: [{ name: 'Latte', quantity: 1, note: null }],
      unmatched: ['3 sinh tố xoài'],
    });
  });

  it.each([
    ['mười lăm latte', 15],
    ['hai mươi mốt latte', 21],
    ['hai mốt latte', 21],
    ['ba lăm latte', 35],
    ['hai chục latte', 20],
    ['năm latte', 5],
    ['twenty one lattes', 21],
  ])('reads the number in "%s"', (text, quantity) => {
    expect(lines(text)).toEqual([['Latte', quantity, null]]);
  });

  it('needs the accents of number words', () => {
    expect(parse('nấm latte')).toMatchObject({
      lines: [{ name: 'Latte', quantity: 1 }],
      unmatched: ['nấm'],
    });
  });

  it('lists sold-out items separately with their words', () => {
    const menu = menuOf('Latte', { name: 'Trà đá', available: false });
    expect(parse('1 trà đá không đường, 2 latte', menu)).toMatchObject({
      lines: [{ name: 'Latte', quantity: 2, note: null }],
      unmatched: [],
      unavailable: [{ name: 'Trà đá' }],
    });
  });

  it('caps quantities and lines', () => {
    expect(parse('25 latte', MENU, { maxQuantity: 20, maxLines: 30 }).lines).toMatchObject([
      { quantity: 20, confidence: 'low' },
    ]);
    const draft = parse('1 latte 1 espresso 1 americano', MENU, { maxQuantity: 99, maxLines: 2 });
    expect(draft.lines.map((l) => l.name)).toEqual(['Latte', 'Espresso']);
    expect(draft.truncated).toBe(true);
  });

  it('returns only plain words', () => {
    const draft = parse('latte\u0000\u202E <b>không</b> đá; espresso <img src=x onerror=alert(1)>');
    // JSON escapes control characters, so any backslash would reveal one.
    expect(JSON.stringify(draft)).not.toMatch(/[<>=;\\\u202E]/);
    expect(draft.lines.map((l) => l.name)).toEqual(['Latte', 'Espresso']);
  });

  it('stays fast on a long transcript against a large menu', () => {
    const big = menuOf(
      ...Array.from({ length: 300 }, (_, n) => `Cà phê đặc biệt pha máy số ${n + 1}`),
    );
    const transcripts = [
      'cà phê đặc biệt pha máy '.repeat(25),
      '2 cà phê đặc biệt pha '.repeat(25),
      'caphedacbietphamayso '.repeat(25),
      'c '.repeat(250),
    ].map((t) => t.slice(0, 500));
    const started = performance.now();
    for (const t of transcripts) parse(t, big);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
