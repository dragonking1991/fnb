import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cacheStorageKey,
  classify,
  clearCaches,
  drain,
  outboxStorageKey,
  parseEntries,
  readCache,
  readOutbox,
  writeCache,
  writeOutbox,
} from '../src/lib/pos-outbox.ts';

const entry = (key, extra = {}) => ({
  key,
  kind: 'order.create',
  branchId: 'b1',
  payload: { items: [] },
  label: key,
  createdAt: '2026-01-01T00:00:00.000Z',
  attempts: 0,
  state: 'pending',
  ...extra,
});

function memoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

describe('web POS outbox', () => {
  it('retries when offline, busy or signed out, and stops on a real refusal', () => {
    assert.equal(classify({ ok: true }), 'done');
    assert.equal(classify({ offline: true }), 'retry');
    for (const code of [
      'internal_error',
      'rate_limited',
      'idempotency_conflict',
      'unauthenticated',
    ])
      assert.equal(classify({ ok: false, code }), 'retry', code);
    for (const code of ['forbidden', 'validation_failed', 'shift_required', 'module_disabled'])
      assert.equal(classify({ ok: false, code }), 'failed', code);
  });

  it('sends in order and stops at the first entry that has to wait', async () => {
    const calls = [];
    const result = await drain([entry('a'), entry('b'), entry('c')], async (e) => {
      calls.push(e.key);
      return e.key === 'b' ? { offline: true } : { ok: true };
    });
    assert.deepEqual(calls, ['a', 'b']);
    assert.deepEqual(
      result.sent.map((e) => e.key),
      ['a'],
    );
    assert.equal(result.blocked, true);
    assert.deepEqual(
      result.entries.map((e) => [e.key, e.attempts, e.state]),
      [
        ['b', 1, 'pending'],
        ['c', 0, 'pending'],
      ],
    );
  });

  it('keeps refused entries for review, skips them later and treats a throw as offline', async () => {
    const first = await drain([entry('a'), entry('b')], async (e) =>
      e.key === 'a' ? { ok: false, code: 'forbidden' } : { ok: true },
    );
    assert.deepEqual(
      first.entries.map((e) => [e.key, e.state, e.error]),
      [['a', 'failed', 'forbidden']],
    );
    assert.equal(first.blocked, false);

    const calls = [];
    const second = await drain([...first.entries, entry('c')], async (e) => {
      calls.push(e.key);
      throw new Error('network');
    });
    assert.deepEqual(calls, ['c']);
    assert.equal(second.blocked, true);
    assert.equal(second.entries.length, 2);
  });

  it('drops malformed or unknown entries read from storage', () => {
    assert.deepEqual(parseEntries(null), []);
    assert.deepEqual(parseEntries('{not json'), []);
    assert.deepEqual(parseEntries('{"key":"a"}'), []);
    const raw = JSON.stringify([
      entry('ok'),
      entry('bad-kind', { kind: 'payment.create' }),
      entry('bad-state', { state: 'sent' }),
      entry('bad-attempts', { attempts: '1' }),
      null,
      'x',
    ]);
    assert.deepEqual(
      parseEntries(raw).map((e) => e.key),
      ['ok'],
    );
  });

  it('keeps the outbox per user and clears only caches on sign-out', () => {
    const storage = memoryStorage();
    writeOutbox(storage, 'u1', [entry('a')]);
    writeCache(storage, cacheStorageKey('u1', 'b1', 'snapshot'), { tables: [] });
    assert.deepEqual(readOutbox(storage, 'u2'), []);
    assert.equal(
      readCache(storage, cacheStorageKey('u1', 'b1', 'snapshot'))?.data.tables.length,
      0,
    );

    clearCaches(storage);
    assert.equal(readCache(storage, cacheStorageKey('u1', 'b1', 'snapshot')), null);
    assert.deepEqual(
      readOutbox(storage, 'u1').map((e) => e.key),
      ['a'],
    );
    assert.ok(storage.getItem(outboxStorageKey('u1')));
  });
});
