/**
 * VietQR (NAPAS 247, EMVCo merchant-presented QR) payload builder.
 * The QR is always generated server-side from a payment intent — the amount
 * and transfer note can never be supplied or overridden by a client/tenant text.
 */

function tlv(id: string, value: string): string {
  if (value.length > 99) throw new Error(`VietQR field ${id} too long`);
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) as 4 uppercase hex chars. */
export function crc16ccitt(input: string): string {
  let crc = 0xffff;
  for (const byte of Buffer.from(input, 'utf8')) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface VietQrInput {
  /** 6-digit NAPAS acquirer BIN of the receiving bank (e.g. 970436 Vietcombank). */
  readonly bankBin: string;
  readonly accountNumber: string;
  readonly amountVnd: number;
  /** Transfer note carrying the payment intent code. */
  readonly purpose: string;
}

export function buildVietQrPayload(input: VietQrInput): string {
  if (!/^\d{6}$/.test(input.bankBin)) throw new Error('invalid bank BIN');
  if (!/^[0-9A-Za-z]{4,19}$/.test(input.accountNumber)) throw new Error('invalid account number');
  if (
    !Number.isSafeInteger(input.amountVnd) ||
    input.amountVnd < 1 ||
    input.amountVnd > 1_000_000_000
  ) {
    throw new Error('invalid amount');
  }
  if (!/^[A-Z0-9 ]{1,25}$/.test(input.purpose)) throw new Error('invalid purpose');

  const beneficiary = tlv('00', input.bankBin) + tlv('01', input.accountNumber);
  const merchantAccount = tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA');
  const body =
    tlv('00', '01') + // payload format indicator
    tlv('01', '12') + // dynamic QR (single use)
    tlv('38', merchantAccount) +
    tlv('53', '704') + // VND
    tlv('54', String(input.amountVnd)) +
    tlv('58', 'VN') +
    tlv('62', tlv('08', input.purpose)) +
    '6304';
  return body + crc16ccitt(body);
}
