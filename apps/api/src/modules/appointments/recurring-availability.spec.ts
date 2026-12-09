import { expect, it } from 'vitest';
import { expandRecurringAvailability } from './recurring-availability.js';

it('keeps local hours while the UTC offset changes across DST', () => {
  const windows = expandRecurringAvailability(
    {
      from: '2027-03-07',
      to: '2027-03-14',
      weekdays: [0],
      startTime: '09:00',
      endTime: '10:00',
    },
    'America/New_York',
  );
  expect(windows.map((row) => row.startsAt)).toEqual([
    '2027-03-07T14:00:00.000Z',
    '2027-03-14T13:00:00.000Z',
  ]);
});
it('rejects skipped and repeated local times, including half-hour DST', () => {
  for (const [from, startTime, endTime, zone] of [
    ['2027-03-14', '02:15', '03:15', 'America/New_York'],
    ['2027-11-07', '01:15', '02:15', 'America/New_York'],
    ['2027-04-04', '01:45', '02:45', 'Australia/Lord_Howe'],
  ]) {
    expect(() =>
      expandRecurringAvailability(
        {
          from: from!,
          to: from!,
          weekdays: [0],
          startTime: startTime!,
          endTime: endTime!,
        },
        zone!,
      ),
    ).toThrow('ambiguous_or_missing_local_time');
  }
});
