import type { RecurringAvailability } from '@fnb/contracts';

function localStamp(at: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const part = (name: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === name)!.value);
  return Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
}

/** Reject nonexistent and repeated wall times instead of silently shifting an appointment. */
function uniqueInstant(local: number, timezone: string): string {
  const offsets = new Set<number>();
  for (const hours of [-48, -24, 0, 24, 48]) {
    const at = new Date(local + hours * 3600_000);
    offsets.add(localStamp(at, timezone) - at.getTime());
  }
  const candidates = [...offsets]
    .map((offset) => new Date(local - offset))
    .filter((at) => localStamp(at, timezone) === local);
  if (candidates.length !== 1) throw new Error('ambiguous_or_missing_local_time');
  return candidates[0]!.toISOString();
}

export function expandRecurringAvailability(
  input: Omit<RecurringAvailability, 'version'>,
  timezone: string,
) {
  const windows: { startsAt: string; endsAt: string }[] = [];
  for (let day = Date.parse(input.from); day <= Date.parse(input.to); day += 86400_000) {
    if (!input.weekdays.includes(new Date(day).getUTCDay())) continue;
    const date = new Date(day).toISOString().slice(0, 10);
    windows.push({
      startsAt: uniqueInstant(Date.parse(`${date}T${input.startTime}:00Z`), timezone),
      endsAt: uniqueInstant(Date.parse(`${date}T${input.endTime}:00Z`), timezone),
    });
  }
  return windows;
}
