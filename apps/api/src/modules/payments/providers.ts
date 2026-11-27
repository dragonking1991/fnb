import { sepayWebhookSchema, type BankTransaction } from '@fnb/contracts';
import { z } from 'zod';

const cassoV2Schema = z.object({
  error: z.number(),
  data: z.object({
    id: z.number().int(),
    reference: z.string().max(100).nullish(),
    description: z.string().max(1000),
    amount: z.number().int(),
    transactionDateTime: z.string().max(40).nullish(),
    accountNumber: z.string().max(40),
    virtualAccountNumber: z.string().max(40).nullish(),
  }),
});

/** Bank timestamps arrive as local time "YYYY-MM-DD HH:mm:ss" (Asia/Ho_Chi_Minh, UTC+7). */
export function parseVietnamTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(value.trim());
  if (!m) return null;
  const date = new Date(`${m[1]}T${m[2]}+07:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export type ParseResult =
  | { readonly ok: true; readonly transactions: BankTransaction[] }
  | { readonly ok: false; readonly reason: string };

export function parseSepay(body: unknown): ParseResult {
  const parsed = sepayWebhookSchema.safeParse(body);
  if (!parsed.success) return { ok: false, reason: 'invalid_payload' };
  const b = parsed.data;
  return {
    ok: true,
    transactions: [
      {
        provider: 'sepay',
        providerTxnId: String(b.id),
        // Matched against the payout account; virtual-account (VA) routing is on the roadmap.
        accountNumber: b.accountNumber,
        direction: b.transferType,
        amountVnd: b.transferAmount,
        content: [b.code, b.content].filter(Boolean).join(' ').slice(0, 1000),
        occurredAt: parseVietnamTime(b.transactionDate),
      },
    ],
  };
}

export function parseCassoV2(body: unknown): ParseResult {
  const parsed = cassoV2Schema.safeParse(body);
  if (!parsed.success || parsed.data.error !== 0) return { ok: false, reason: 'invalid_payload' };
  const d = parsed.data.data;
  return {
    ok: true,
    transactions: [
      {
        provider: 'casso',
        providerTxnId: String(d.id),
        accountNumber: d.accountNumber,
        direction: d.amount >= 0 ? 'in' : 'out',
        amountVnd: Math.abs(d.amount),
        content: d.description,
        occurredAt: parseVietnamTime(d.transactionDateTime),
      },
    ],
  };
}

const INTENT_CODE = /FNB[0-9A-HJKMNP-TV-Z]{10}/;

/** Extracts our payment-intent code; banks may upper-case, add spaces or prefixes. */
export function extractIntentCode(content: string): string | null {
  const normalised = content.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return INTENT_CODE.exec(normalised)?.[0] ?? null;
}
