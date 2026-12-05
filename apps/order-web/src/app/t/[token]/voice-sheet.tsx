'use client';

import {
  LOCALES,
  VOICE_LIMITS,
  defaultOptionIds,
  pickedOptions,
  unitPriceWithOptions,
  type Locale,
  type MenuOptionGroupView,
  type PublicMenuView,
  type VoiceDraftLine,
  type VoiceProductRef,
} from '@fnb/contracts';
import { formatVnd, pluralKey, type Translate } from '@fnb/web-kit';
import {
  AudioLines,
  CircleAlert,
  Info,
  Languages,
  ListChecks,
  ListPlus,
  LoaderCircle,
  Mic,
  Replace,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { voiceDraftAction, type VoiceDraftResult } from '@/app/actions';
import { useI18n } from '@/components/i18n-provider';
import { QuantityStepper } from '@/components/quantity-stepper';
import { buttonStyles, cx } from '@/components/ui';
import { MAX_LINES, MAX_QUANTITY, NOTE_MAX, type NewLine } from '@/lib/cart';
import { useSpeechRecognition, type SpeechProblem } from '@/lib/speech';

type Product = PublicMenuView['categories'][number]['products'][number];
type DraftFailure = Extract<VoiceDraftResult, { ok: false }>['reason'];

const SPEECH_LANG: Readonly<Record<Locale, string>> = { vi: 'vi-VN', en: 'en-US' };

const PROBLEM_TEXT: Readonly<Record<SpeechProblem, string>> = {
  blocked: 'qr.voice.blocked',
  no_speech: 'common.voice.noSpeech',
  unavailable: 'qr.voice.unsupported',
};

interface DraftLine {
  readonly key: number;
  readonly product: VoiceProductRef;
  readonly quantity: number;
  readonly note: string;
  readonly heard: string;
  /** A guess the guest should look at (shown with what was heard). */
  readonly check: boolean;
  readonly alternatives: readonly VoiceProductRef[];
}

interface Report {
  readonly found: number;
  /** The recogniser doubted the words: every line from them is marked to check. */
  readonly unclear: boolean;
  readonly unmatched: readonly string[];
  readonly unavailable: readonly string[];
  readonly truncated: boolean;
}

type LineChange = (line: DraftLine) => DraftLine;

function failureText(t: Translate, reason: DraftFailure): string {
  if (reason === 'invalid_link') return t('qr.invalidLink.title');
  if (reason === 'too_many') return t('qr.busy');
  return t('common.voice.error');
}

/**
 * Guest voice ordering: speak (or type) → the API matches the words to the
 * menu → the guest checks quantities, notes and guesses → the lines join the
 * cart, which is still reviewed and sent as usual. Nothing is ordered here.
 */
export function VoiceSheet({
  open,
  token,
  products,
  groups,
  example,
  onClose,
  onAdd,
}: {
  open: boolean;
  token: string;
  products: ReadonlyMap<string, Product>;
  groups: ReadonlyMap<string, MenuOptionGroupView>;
  example: string | null;
  onClose: () => void;
  /** Returns how many dishes went into the cart (0: it is full). */
  onAdd: (lines: readonly NewLine[]) => number;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const typedRef = useRef<HTMLTextAreaElement>(null);
  const linesHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const nextKey = useRef(0);
  // Follows the page language until the guest picks one (the sheet stays mounted).
  const [chosenSpeechLocale, setSpeechLocale] = useState<Locale | null>(null);
  const speechLocale = chosenSpeechLocale ?? locale;
  const [typed, setTyped] = useState('');
  const [heard, setHeard] = useState('');
  const [lines, setLines] = useState<readonly DraftLine[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [matching, startMatching] = useTransition();

  const onMenu = (ref: VoiceProductRef) => products.get(ref.productId)?.available === true;
  // Required options are preselected; the guest can change them in the cart.
  const withOptions = (productId: string) => {
    const product = products.get(productId);
    if (!product) return { optionIds: [], names: [], price: 0 };
    const optionIds = defaultOptionIds(product, groups) ?? [];
    return {
      optionIds,
      names: pickedOptions(product, groups, optionIds).map(({ option }) => option.name),
      price: unitPriceWithOptions(product, groups, optionIds),
    };
  };
  const hasOptions = lines.some(
    (line) => (products.get(line.product.productId)?.optionGroupIds.length ?? 0) > 0,
  );
  const toDraftLine = (line: VoiceDraftLine, unsure: boolean): DraftLine => ({
    key: nextKey.current++,
    product: { productId: line.productId, name: line.name },
    quantity: Math.min(line.quantity, MAX_QUANTITY),
    note: (line.note ?? '').slice(0, NOTE_MAX),
    heard: line.heard,
    check: unsure || line.confidence === 'low',
    alternatives: line.alternatives.filter(onMenu),
  });

  const match = (
    input: string,
    { fromTyping = false, unsure = false }: { fromTyping?: boolean; unsure?: boolean },
  ) => {
    const transcript = input.replace(/\s+/g, ' ').trim().slice(0, VOICE_LIMITS.transcriptMaxChars);
    if (!transcript) return;
    setFailure(null);
    setReport(null);
    startMatching(async () => {
      const result = await voiceDraftAction(token, transcript);
      if (!result.ok) {
        setFailure(failureText(t, result.reason));
        // Voice or QR ordering was switched off, or the QR code was replaced.
        if (result.reason === 'invalid_link' || result.reason === 'unavailable') router.refresh();
        return;
      }
      const { draft } = result;
      const found = draft.lines.filter(onMenu).map((line) => toDraftLine(line, unsure));
      setLines((current) => [...current, ...found]);
      setReport({
        found: found.reduce((sum, line) => sum + line.quantity, 0),
        unclear: unsure && found.length > 0,
        unmatched: draft.unmatched,
        unavailable: [...draft.unavailable, ...draft.lines.filter((line) => !onMenu(line))].map(
          (product) => product.name,
        ),
        truncated: draft.truncated,
      });
      if (fromTyping) setTyped('');
    });
  };

  const speech = useSpeechRecognition((text, unsure) => {
    setHeard(text);
    match(text, { unsure });
  });

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  // On a phone the results start below the inputs: bring each match into view.
  useEffect(() => {
    if (!report) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    resultsRef.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, [report]);

  const close = () => {
    speech.cancel();
    // Feedback belongs to the last attempt; the draft lines stay.
    setReport(null);
    setFailure(null);
    setHeard('');
    onClose();
  };

  const toggleMic = () => {
    if (matching) return;
    if (speech.listening) {
      speech.stop();
      return;
    }
    setFailure(null);
    setReport(null);
    setHeard('');
    speech.start(SPEECH_LANG[speechLocale]);
  };

  const change = (key: number, apply: LineChange) =>
    setLines((current) => current.map((line) => (line.key === key ? apply(line) : line)));

  const remove = (key: number) => {
    const remaining = lines.filter((line) => line.key !== key);
    setLines(remaining);
    // The removed row held focus; keep it in the sheet.
    (remaining.length > 0 ? linesHeadingRef : typedRef).current?.focus();
  };

  const add = () => {
    const added = onAdd(
      lines.map(({ product, quantity, note }) => ({
        productId: product.productId,
        optionIds: withOptions(product.productId).optionIds,
        quantity,
        note,
      })),
    );
    if (added === 0) {
      setFailure(t('qr.failure.tooManyItems', { count: MAX_LINES }));
      return;
    }
    setLines([]);
    setReport(null);
    setFailure(null);
    setHeard('');
  };

  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const reportNotes = report
    ? [
        report.unclear ? t('common.voice.unclear') : null,
        report.found === 0 && report.unavailable.length === 0 ? t('common.voice.noMatch') : null,
        report.unmatched.length > 0
          ? t('common.voice.unmatched', { items: report.unmatched.join(', ') })
          : null,
        report.unavailable.length > 0
          ? t('common.voice.unavailable', { items: report.unavailable.join(', ') })
          : null,
        report.truncated ? t('common.voice.truncated') : null,
      ].filter((note) => note !== null)
    : [];
  // Fixed per match, so editing quantities does not repeat it.
  const announcement = report
    ? [
        report.found > 0
          ? t(pluralKey(locale, 'qr.cart.items', report.found), { count: report.found })
          : null,
        ...reportNotes,
      ]
        .filter((note) => note !== null)
        .join('. ')
    : '';
  const micLabel = speech.listening
    ? t('common.voice.stop')
    : speech.problem || report?.found === 0
      ? t('common.voice.speakAgain')
      : t('common.voice.start');
  const status = speech.listening ? (
    t('common.voice.listening')
  ) : matching ? (
    <span className="inline-flex items-center gap-1.5">
      <LoaderCircle aria-hidden className="size-4 animate-spin" />
      {t('common.voice.matching')}
    </span>
  ) : heard ? (
    t('common.voice.heard', { text: heard })
  ) : null;

  return (
    <dialog
      ref={dialogRef}
      onClose={close}
      aria-labelledby={`${id}-title`}
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-2xl rounded-t-2xl border border-line bg-surface p-0 text-fg shadow-2xl sm:mb-auto sm:rounded-2xl"
    >
      <div className="flex max-h-[88dvh] flex-col">
        <div className="flex items-center justify-between border-b border-line py-2 pr-2 pl-5">
          <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-bold">
            <Mic aria-hidden className="size-5 text-primary" />
            {t('common.voice.title')}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label={t('common.actions.close')}
            className="grid size-11 place-items-center rounded-lg text-fg-muted transition hover:bg-surface-muted hover:text-fg"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
          <div className="space-y-1 text-sm text-pretty">
            <p className="text-fg-muted">{t('common.voice.hint')}</p>
            {example ? (
              <p className="font-medium">{t('common.voice.example', { example })}</p>
            ) : null}
          </div>

          {speech.supported ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  id={`${id}-lang`}
                  className="flex items-center gap-1.5 text-sm font-medium text-fg-muted"
                >
                  <Languages aria-hidden className="size-4" />
                  {t('common.voice.language')}
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby={`${id}-lang`}
                  className="inline-flex rounded-lg border border-line bg-surface p-0.5"
                >
                  {LOCALES.map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      lang={value}
                      aria-checked={speechLocale === value}
                      disabled={speech.listening}
                      onClick={() => setSpeechLocale(value)}
                      className={cx(
                        'inline-flex min-h-9 items-center rounded-md px-3 text-xs font-semibold transition disabled:opacity-60',
                        speechLocale === value
                          ? 'bg-primary-soft text-on-primary-soft'
                          : 'text-fg-muted hover:text-fg',
                      )}
                    >
                      {t(`common.language.${value}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 rounded-xl border border-line bg-canvas px-4 py-5 text-center">
                {/* aria-disabled, not disabled: the pressed button keeps focus while matching. */}
                <button
                  type="button"
                  onClick={toggleMic}
                  aria-disabled={matching}
                  aria-label={micLabel}
                  className={cx(
                    'relative grid size-16 place-items-center rounded-full shadow-md transition aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
                    speech.listening
                      ? 'bg-danger text-on-danger'
                      : 'bg-primary text-on-primary hover:brightness-110',
                  )}
                >
                  {speech.listening ? (
                    <>
                      <span
                        aria-hidden
                        className="absolute inset-0 rounded-full bg-danger opacity-40 motion-safe:animate-ping"
                      />
                      <Square aria-hidden className="relative size-6" fill="currentColor" />
                    </>
                  ) : (
                    <Mic aria-hidden className="size-7" />
                  )}
                </button>
                <p aria-hidden className="text-sm font-semibold">
                  {micLabel}
                </p>
                <p role="status" className="min-h-5 text-sm text-pretty text-fg-muted">
                  {status}
                </p>
                {speech.listening ? (
                  speech.interim ? (
                    <p className="text-base font-medium text-pretty">“{speech.interim}”</p>
                  ) : (
                    <p className="flex items-start gap-1.5 text-left text-xs text-pretty text-fg-muted">
                      <AudioLines aria-hidden className="mt-px size-3.5 shrink-0" />
                      {t('common.voice.noisyTip')}
                    </p>
                  )
                ) : null}
              </div>
              {speech.problem ? (
                <Notice tone="warning" alert>
                  {t(PROBLEM_TEXT[speech.problem])}
                </Notice>
              ) : null}
            </>
          ) : (
            <Notice tone="info">{t('qr.voice.unsupported')}</Notice>
          )}

          {failure ? (
            <Notice tone="danger" alert>
              {failure}
            </Notice>
          ) : null}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              // Enter calls requestSubmit(), which ignores the button's state.
              if (matching || !typed.trim()) return;
              speech.dismiss();
              match(typed, { fromTyping: true });
            }}
            className="space-y-1.5"
          >
            <label htmlFor={`${id}-typed`} className="block text-sm font-medium">
              {t('common.voice.placeholder')}
            </label>
            <div className="flex items-stretch gap-2">
              <textarea
                ref={typedRef}
                id={`${id}-typed`}
                rows={2}
                value={typed}
                maxLength={VOICE_LIMITS.transcriptMaxChars}
                placeholder={example ?? undefined}
                autoComplete="off"
                enterKeyHint="search"
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) {
                    return;
                  }
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }}
                className="min-h-12 min-w-0 flex-1 resize-none rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm placeholder:text-fg-muted/80 focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
              />
              <button
                type="submit"
                aria-disabled={matching || !typed.trim()}
                className={cx(
                  buttonStyles.soft,
                  'shrink-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-60',
                )}
              >
                <Search aria-hidden className="size-4" />
                {t('common.voice.match')}
              </button>
            </div>
          </form>

          <p role="status" className="sr-only">
            {announcement}
          </p>
          {reportNotes.length > 0 || lines.length > 0 ? (
            <div ref={resultsRef} className="scroll-my-4 space-y-4">
              {reportNotes.map((note) => (
                <Notice key={note} tone="warning">
                  {note}
                </Notice>
              ))}

              {lines.length > 0 ? (
                <section aria-labelledby={`${id}-lines`}>
                  <h3
                    ref={linesHeadingRef}
                    id={`${id}-lines`}
                    tabIndex={-1}
                    className="flex items-center gap-1.5 rounded px-1 text-xs font-semibold tracking-wide text-fg-muted uppercase"
                  >
                    <ListChecks aria-hidden className="size-3.5" />
                    {t(pluralKey(locale, 'qr.cart.items', count), { count })}
                  </h3>
                  <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface px-4">
                    {lines.map((line) => {
                      const { names, price } = withOptions(line.product.productId);
                      return (
                        <DraftRow
                          key={line.key}
                          line={line}
                          price={price}
                          options={names}
                          onChange={(apply) => change(line.key, apply)}
                          onRemove={() => remove(line.key)}
                        />
                      );
                    })}
                  </ul>
                  {hasOptions ? (
                    <p className="mt-2 flex gap-1.5 px-1 text-xs text-pretty text-fg-muted">
                      <SlidersHorizontal aria-hidden className="mt-px size-3.5 shrink-0" />
                      {t('qr.voice.optionsHint')}
                    </p>
                  ) : null}
                </section>
              ) : null}
            </div>
          ) : null}

          <p className="flex gap-2 text-xs text-pretty text-fg-muted">
            <ShieldCheck aria-hidden className="mt-px size-3.5 shrink-0" />
            {t('qr.voice.privacy')}
          </p>
        </div>

        <div className="border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={add}
            disabled={lines.length === 0 || matching}
            className={cx(buttonStyles.primary, 'w-full')}
          >
            <ListPlus aria-hidden className="size-5" />
            {t('qr.voice.addToCart')}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function DraftRow({
  line,
  price,
  options,
  onChange,
  onRemove,
}: {
  line: DraftLine;
  /** Unit price with the preselected options. */
  price: number;
  /** Names of the preselected options. */
  options: readonly string[];
  onChange: (apply: LineChange) => void;
  onRemove: () => void;
}) {
  const { t, locale } = useI18n();
  const { name } = line.product;
  return (
    <li className="py-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-pretty">{name}</p>
          <p className="text-sm text-fg-muted tabular-nums">
            {formatVnd(locale, price * line.quantity)}
          </p>
          {options.length > 0 ? (
            <p className="flex items-center gap-1 text-xs text-fg-muted">
              <SlidersHorizontal aria-hidden className="size-3.5 shrink-0" />
              <span className="sr-only">{t('qr.options.label')}: </span>
              <span className="truncate">{options.join(', ')}</span>
            </p>
          ) : null}
        </div>
        <QuantityStepper
          name={name}
          quantity={line.quantity}
          onChange={(quantity) =>
            quantity > 0
              ? onChange((current) => ({ ...current, quantity: Math.min(quantity, MAX_QUANTITY) }))
              : onRemove()
          }
        />
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('common.voice.removeLine', { name })}
          title={t('common.voice.removeLine', { name })}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-fg-muted transition hover:bg-danger-soft hover:text-on-danger-soft"
        >
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
      {line.check ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-warning-soft px-2.5 py-1.5 text-xs text-pretty text-on-warning-soft">
          <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          <span>
            <span className="font-semibold">{t('common.voice.check')}</span> ·{' '}
            {t('common.voice.heard', { text: line.heard })}
          </span>
        </p>
      ) : null}
      {line.alternatives.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs text-fg-muted">
            <Replace aria-hidden className="size-3.5" />
            {t('common.voice.alternatives')}
          </span>
          {line.alternatives.map((alternative, index) => (
            <button
              // The swapped-out dish takes this chip's place, so focus stays put
              // and pressing again swaps back.
              key={index}
              type="button"
              onClick={() =>
                onChange((current) => ({
                  ...current,
                  product: alternative,
                  check: false,
                  alternatives: current.alternatives.map((other) =>
                    other.productId === alternative.productId ? current.product : other,
                  ),
                }))
              }
              className="inline-flex min-h-9 items-center rounded-full border border-line px-3 text-xs font-medium transition hover:border-primary hover:text-primary"
            >
              {alternative.name}
            </button>
          ))}
        </div>
      ) : null}
      <input
        type="text"
        value={line.note}
        maxLength={NOTE_MAX}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => {
          const note = event.target.value.slice(0, NOTE_MAX);
          onChange((current) => ({ ...current, note }));
        }}
        placeholder={t('qr.cart.notePlaceholder')}
        aria-label={t('qr.noteLabel', { name })}
        className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm placeholder:text-fg-muted/80 focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
      />
    </li>
  );
}

const NOTICE_TONES = {
  info: { className: 'bg-info-soft text-on-info-soft', Icon: Info },
  warning: { className: 'bg-warning-soft text-on-warning-soft', Icon: TriangleAlert },
  danger: { className: 'bg-danger-soft text-on-danger-soft', Icon: CircleAlert },
} as const;

function Notice({
  tone,
  alert = false,
  children,
}: {
  tone: keyof typeof NOTICE_TONES;
  alert?: boolean;
  children: ReactNode;
}) {
  const { className, Icon } = NOTICE_TONES[tone];
  return (
    <p
      role={alert ? 'alert' : undefined}
      className={cx('flex gap-2 rounded-lg px-3 py-2.5 text-sm text-pretty', className)}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
