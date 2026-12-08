'use client';

import type { PublicBookingAccepted, PublicBookingView } from '@fnb/contracts';
import type { ThemePreference } from '@fnb/web-kit';
import {
  CalendarCheck,
  CalendarDays,
  Clock,
  LoaderCircle,
  RotateCw,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  bookAction,
  bookingSlotsAction,
  type BookingFailure,
  type SlotsResult,
} from '@/app/actions';
import { useI18n } from '@/components/i18n-provider';
import { PreferenceBar } from '@/components/preference-bar';
import { buttonStyles, cx } from '@/components/ui';

export type GuestBooking = Omit<PublicBookingView, 'textOverrides'>;

/** Local calendar date (YYYY-MM-DD) of the branch. */
const todayIn = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const addDays = (day: string, count: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

const noon = (day: string) => new Date(`${day}T12:00:00Z`);

const chip =
  'inline-flex min-h-11 items-center justify-center rounded-xl border px-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const chipState = (selected: boolean) =>
  selected
    ? 'border-primary bg-primary text-on-primary shadow-sm'
    : 'border-line bg-surface text-fg hover:bg-surface-muted';

export function BookingApp({
  token,
  booking,
  theme,
}: {
  token: string;
  booking: GuestBooking;
  theme: ThemePreference;
}) {
  const { t, locale } = useI18n();
  const days = useMemo(() => {
    const today = todayIn(booking.timezone);
    return Array.from({ length: booking.daysAhead + 1 }, (_, i) => addDays(today, i));
  }, [booking.timezone, booking.daysAhead]);
  const [resourceId, setResourceId] = useState(booking.resources[0]?.id ?? null);
  const [day, setDay] = useState(days[0]!);
  const [slot, setSlot] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; result: SlotsResult } | null>(null);
  const [failure, setFailure] = useState<BookingFailure | null>(null);
  const [done, setDone] = useState<PublicBookingAccepted | null>(null);
  const [sending, startSending] = useTransition();

  const key = `${resourceId}:${day}:${reload}`;
  useEffect(() => {
    if (!resourceId) return;
    let cancelled = false;
    void bookingSlotsAction(token, resourceId, day).then((result) => {
      if (!cancelled) setLoaded({ key, result });
    });
    return () => {
      cancelled = true;
    };
  }, [token, resourceId, day, key]);

  const formats = useMemo(
    () => ({
      weekday: new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }),
      date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' }),
      time: new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: booking.timezone,
      }),
      full: new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: booking.timezone,
      }),
    }),
    [locale, booking.timezone],
  );

  const current = loaded?.key === key ? loaded.result : null;
  const slots = current?.ok ? current.slots.slots : [];

  const choose = (next: { resourceId?: string; day?: string }) => {
    if (next.resourceId) setResourceId(next.resourceId);
    if (next.day) setDay(next.day);
    setSlot(null);
    setFailure(null);
  };

  const submit = (form: FormData) => {
    if (!resourceId || !slot) return;
    setFailure(null);
    startSending(async () => {
      const result = await bookAction(token, {
        resourceId,
        startsAt: slot,
        name: field(form, 'name'),
        phone: field(form, 'phone'),
        consent: form.get('consent') === 'on',
      });
      if (result.ok) {
        setDone(result.booking);
        return;
      }
      setFailure(result.reason);
      if (result.reason === 'slot_unavailable') {
        setSlot(null);
        setReload((n) => n + 1);
      }
    });
  };

  const header = (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-lg items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-fg-muted">
            {booking.shopName} · {booking.branchName}
          </p>
          <h1 className="truncate text-lg font-bold">{t('booking.title')}</h1>
        </div>
        <PreferenceBar theme={theme} />
      </div>
    </header>
  );

  if (done)
    return (
      <>
        {header}
        <main className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-12 text-center">
          <div className="grid size-16 place-items-center rounded-2xl bg-primary-soft text-on-primary-soft">
            <CalendarCheck aria-hidden className="size-8" />
          </div>
          <h2 role="status" className="text-xl font-bold">
            {t('booking.done.title')}
          </h2>
          <p className="text-pretty text-fg-muted">
            {t('booking.done.description', {
              resource: done.resourceName,
              time: formats.full.format(new Date(done.startsAt)),
            })}
          </p>
          <button
            type="button"
            className={buttonStyles.soft}
            onClick={() => {
              setDone(null);
              setSlot(null);
              setReload((n) => n + 1);
            }}
          >
            <CalendarDays aria-hidden className="size-4" />
            {t('booking.done.again')}
          </button>
        </main>
      </>
    );

  if (!resourceId)
    return (
      <>
        {header}
        <main className="mx-auto max-w-lg px-4 py-12 text-center text-fg-muted">
          {t('booking.noResources')}
        </main>
      </>
    );

  return (
    <>
      {header}
      <form action={submit} className="mx-auto max-w-lg space-y-6 px-4 pt-5 pb-32">
        {booking.resources.length > 1 ? (
          <fieldset>
            <legend className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <UserRound aria-hidden className="size-4" />
              {t('booking.resource')}
            </legend>
            <div className="flex flex-wrap gap-2">
              {booking.resources.map((resource) => (
                <button
                  key={resource.id}
                  type="button"
                  aria-pressed={resource.id === resourceId}
                  onClick={() => choose({ resourceId: resource.id })}
                  className={cx(chip, chipState(resource.id === resourceId))}
                >
                  {resource.name}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        <fieldset>
          <legend className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <CalendarDays aria-hidden className="size-4" />
            {t('booking.date')}
          </legend>
          <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === day}
                onClick={() => choose({ day: d })}
                className={cx(
                  chip,
                  chipState(d === day),
                  'min-w-16 shrink-0 snap-start flex-col py-2',
                )}
              >
                <span className="text-xs font-medium opacity-80">
                  {formats.weekday.format(noon(d))}
                </span>
                <span className="tabular-nums">{formats.date.format(noon(d))}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset aria-busy={!current}>
          <legend className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Clock aria-hidden className="size-4" />
            {t('booking.time')}
          </legend>
          {!current ? (
            <p className="flex items-center gap-2 text-sm text-fg-muted" role="status">
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              {t('booking.loadingSlots')}
            </p>
          ) : !current.ok ? (
            <div className="space-y-2" role="alert">
              <p className="text-sm text-danger">
                {t(
                  current.reason === 'too_many'
                    ? 'booking.errors.too_many'
                    : 'booking.errors.slots_failed',
                )}
              </p>
              <button
                type="button"
                className={buttonStyles.soft}
                onClick={() => setReload((n) => n + 1)}
              >
                <RotateCw aria-hidden className="size-4" />
                {t('common.actions.retry')}
              </button>
            </div>
          ) : slots.length === 0 ? (
            <p className="rounded-xl bg-surface-muted p-3 text-sm text-fg-muted">
              {t('booking.noSlots')}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={s === slot}
                  onClick={() => {
                    setSlot(s);
                    setFailure(null);
                  }}
                  className={cx(chip, chipState(s === slot), 'tabular-nums')}
                >
                  {formats.time.format(new Date(s))}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-fg-muted">
            {t('booking.duration', { minutes: booking.slotMinutes })} ·{' '}
            {t('booking.timezone', { timezone: booking.timezone })}
          </p>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold">{t('booking.details')}</legend>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{t('booking.name')}</span>
            <input
              name="name"
              required
              maxLength={120}
              autoComplete="name"
              className="block min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{t('booking.phone')}</span>
            <input
              name="phone"
              type="tel"
              required
              maxLength={20}
              inputMode="tel"
              autoComplete="tel"
              aria-describedby="booking-phone-hint"
              className="block min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base tabular-nums"
            />
            <span id="booking-phone-hint" className="block text-xs text-fg-muted">
              {t('booking.phoneHint')}
            </span>
          </label>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input name="consent" type="checkbox" className="mt-0.5 size-5 accent-primary" />
            <span>{t('booking.consent')}</span>
          </label>
          <p className="flex items-start gap-2 text-xs text-fg-muted">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t('booking.privacy')}
          </p>
        </fieldset>

        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto max-w-lg space-y-2">
            {failure ? (
              <p role="alert" className="text-sm text-danger">
                {t(
                  `booking.errors.${failure === 'invalid_link' || failure === 'unavailable' ? 'failed' : failure}`,
                )}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={!slot || sending}
              className={cx(buttonStyles.primary, 'w-full')}
            >
              {sending ? (
                <LoaderCircle aria-hidden className="size-5 animate-spin" />
              ) : (
                <CalendarCheck aria-hidden className="size-5" />
              )}
              {sending
                ? t('booking.sending')
                : slot
                  ? t('booking.submit', { time: formats.full.format(new Date(slot)) })
                  : t('booking.chooseTime')}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}
