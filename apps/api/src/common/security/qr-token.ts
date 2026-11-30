import { randomToken, sha256, type SecretBox } from './crypto.js';

/** Associated data binding a QR token ciphertext to its table (see SecretBox). */
export const qrTokenAad = (tenantId: string, tableId: string): string =>
  `qr-token:${tenantId}:${tableId}`;

export interface IssuedQrToken {
  /** Goes into the printed URL only; never stored or logged in clear. */
  readonly token: string;
  /** What the public order page looks up. */
  readonly hash: Buffer;
  /** Lets managers reprint the code without rotating it. */
  readonly ciphertext: Buffer;
}

/** A new 192-bit capability token for a table's guest order page. */
export function issueQrToken(box: SecretBox, tenantId: string, tableId: string): IssuedQrToken {
  const token = randomToken(24);
  return {
    token,
    hash: sha256(token),
    ciphertext: box.encrypt(token, qrTokenAad(tenantId, tableId)),
  };
}
