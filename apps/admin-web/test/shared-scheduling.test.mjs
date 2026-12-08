import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  appointmentTransitions,
  branchTime,
  explicitInstant,
  schedulingApiQuery,
} from '../src/lib/shared-scheduling.ts';

describe('scheduling UI time and lifecycle rules', () => {
  it('encodes literal searches for the strict BFF without changing spaces or punctuation', () => {
    for (const q of ['Đặng Ánh', 'dang smoke', '..//*?+&', '+84912345678']) {
      const encoded = schedulingApiQuery(new URLSearchParams({ q, limit: '25' }));
      assert.match(encoded, /^[\w\-./?=&%~]*$/);
      assert.equal(encoded.includes('..'), false);
      assert.equal(encoded.includes('//'), false);
      assert.equal(new URLSearchParams(encoded).get('q'), q);
    }
  });
  it('does not interpret offset-free user input in the device timezone', () => {
    assert.equal(explicitInstant('2027-01-15T09:00:00'), null);
    assert.equal(explicitInstant('2027-01-15'), null);
    assert.equal(explicitInstant('not a date'), null);
    assert.equal(explicitInstant('2027-01-15T09:00:00+07:00'), '2027-01-15T09:00:00+07:00');
    assert.equal(explicitInstant('2027-01-15T02:00:00Z'), '2027-01-15T02:00:00Z');
  });

  it('shows the same instant in the branch timezone, including DST changes', () => {
    assert.match(branchTime('2027-01-15T02:00:00Z', 'Asia/Ho_Chi_Minh', 'en-GB'), /09:00/);
    assert.match(branchTime('2027-03-14T06:30:00Z', 'America/New_York', 'en-GB'), /01:30/);
    assert.match(branchTime('2027-03-14T07:30:00Z', 'America/New_York', 'en-GB'), /03:30/);
  });

  it('offers only valid lifecycle actions and never reopens terminal appointments', () => {
    assert.deepEqual(appointmentTransitions('booked'), ['checked_in', 'cancelled', 'no_show']);
    assert.deepEqual(appointmentTransitions('checked_in'), ['completed', 'cancelled']);
    for (const status of ['completed', 'cancelled', 'no_show'])
      assert.deepEqual(appointmentTransitions(status), []);
  });
});
