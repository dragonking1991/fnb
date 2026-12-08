'use client';

import { QUICK_NOTE_LIMITS } from '@fnb/contracts';
import { CircleAlert, CircleCheck, MessageSquareText, Plus, Save, X } from 'lucide-react';
import { useId, useState, useTransition, type FormEvent } from 'react';
import { setQuickNotesAction } from '@/app/actions/settings';
import { useI18n } from '@/components/i18n-provider';
import { Button, Input } from '@/components/ui';

const asNotes = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** Edits the orders module's quick note chips staff tap when taking an order. */
export function QuickNotesEditor({ value, disabled }: { value: unknown; disabled: boolean }) {
  const { t } = useI18n();
  const inputId = useId();
  const [saved, setSaved] = useState(() => asNotes(value));
  const [notes, setNotes] = useState(saved);
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const full = notes.length >= QUICK_NOTE_LIMITS.countMax;
  const dirty = notes.join('\n') !== saved.join('\n');

  const add = (event: FormEvent) => {
    event.preventDefault();
    const note = draft.trim();
    if (!note) return;
    if (notes.some((n) => n.toLocaleLowerCase() === note.toLocaleLowerCase())) {
      setMessage({ ok: false, text: t('modules.orders.quickNotes.duplicate') });
      return;
    }
    if (full) return;
    setNotes([...notes, note]);
    setDraft('');
    setMessage(null);
  };

  const save = () => {
    setMessage(null);
    startTransition(async () => {
      const result = await setQuickNotesAction(notes);
      if (result.ok) {
        setSaved(notes);
        setMessage({ ok: true, text: t('modules.orders.quickNotes.saved') });
      } else {
        setMessage({ ok: false, text: t(`errors.${result.code}`) });
      }
    });
  };

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="mt-4 space-y-3 border-t border-line pt-4"
    >
      <h4
        id={`${inputId}-title`}
        className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-fg-muted uppercase"
      >
        <MessageSquareText className="size-3.5" aria-hidden="true" />
        {t('modules.orders.quickNotes.title')}
      </h4>
      <p className="text-xs text-fg-muted">
        {t('modules.orders.quickNotes.hint', {
          count: QUICK_NOTE_LIMITS.countMax,
          length: QUICK_NOTE_LIMITS.lengthMax,
        })}
      </p>
      {notes.length === 0 ? (
        <p className="text-sm text-fg-muted italic">
          {t('modules.orders.quickNotes.usingDefaults')}
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {notes.map((note) => (
            <li
              key={note}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-muted py-1 pr-1 pl-3 text-sm text-fg"
            >
              {note}
              <button
                type="button"
                disabled={disabled || pending}
                onClick={() => setNotes(notes.filter((n) => n !== note))}
                aria-label={t('modules.orders.quickNotes.remove', { note })}
                className="rounded-full p-1 text-fg-muted hover:bg-surface hover:text-danger disabled:opacity-50"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          {t('modules.orders.quickNotes.title')}
        </label>
        <Input
          id={inputId}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={QUICK_NOTE_LIMITS.lengthMax}
          placeholder={t('modules.orders.quickNotes.placeholder')}
          disabled={disabled || pending || full}
          autoComplete="off"
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={disabled || pending || full || !draft.trim()}
        >
          <Plus className="size-4" aria-hidden="true" />
          {t('modules.orders.quickNotes.add')}
        </Button>
      </form>
      {full ? (
        <p className="text-xs text-fg-muted">
          {t('modules.orders.quickNotes.full', { count: QUICK_NOTE_LIMITS.countMax })}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={disabled || !dirty} busy={pending}>
          <Save className="size-4" aria-hidden="true" />
          {t('modules.orders.quickNotes.save')}
        </Button>
        <p
          role={message?.ok === false ? 'alert' : 'status'}
          className={`flex items-center gap-1.5 text-sm ${message?.ok ? 'text-success' : 'text-danger'}`}
        >
          {message ? (
            <>
              {message.ok ? (
                <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
              ) : (
                <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              )}
              {message.text}
            </>
          ) : null}
        </p>
      </div>
    </section>
  );
}
