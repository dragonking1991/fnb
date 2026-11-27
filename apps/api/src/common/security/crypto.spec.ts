import { describe, expect, it } from 'vitest';
import { SecretBox, randomCode, safeEqual } from './crypto.js';

describe('SecretBox (AES-256-GCM)', () => {
  const box = new SecretBox(Buffer.alloc(32, 7).toString('base64'));

  it('round-trips and binds ciphertexts to their row', () => {
    const sealed = box.encrypt('webhook-secret', 'webhook:t1:e1');
    expect(box.decrypt(sealed, 'webhook:t1:e1')).toBe('webhook-secret');
    expect(() => box.decrypt(sealed, 'webhook:t2:e1')).toThrow();
  });

  it('detects tampering and uses a fresh IV per encryption', () => {
    const sealed = box.encrypt('webhook-secret', 'aad');
    const tampered = Buffer.from(sealed);
    tampered[tampered.length - 1]! ^= 1;
    expect(() => box.decrypt(tampered, 'aad')).toThrow();
    expect(box.encrypt('same', 'aad').equals(box.encrypt('same', 'aad'))).toBe(false);
  });

  it('refuses keys that are not 256-bit', () => {
    expect(() => new SecretBox(Buffer.alloc(16).toString('base64'))).toThrow();
  });
});

describe('helpers', () => {
  it('compares in constant time regardless of length', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('generates codes from the unambiguous alphabet', () => {
    expect(randomCode(200)).toMatch(/^[0-9A-HJKMNP-TV-Z]{200}$/);
  });
});
