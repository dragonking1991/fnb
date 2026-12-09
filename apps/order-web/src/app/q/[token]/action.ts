'use server';
import { quoteTokenSchema, quoteAcceptSchema } from '@fnb/contracts';
import { ApiProblem, publicApi } from '@/lib/api';
export async function acceptQuote(
  token: string,
  version: number,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'busy' | 'unavailable' }> {
  const link = quoteTokenSchema.safeParse(token);
  const body = quoteAcceptSchema.safeParse({ version, accepted: true });
  if (!link.success || !body.success) return { ok: false, code: 'invalid' };
  try {
    await publicApi(`/v1/public/quotes/${link.data}/accept`, { method: 'POST', body: body.data });
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiProblem && [404, 409, 422].includes(error.status))
      return { ok: false, code: 'invalid' };
    if (error instanceof ApiProblem && error.status === 429) return { ok: false, code: 'busy' };
    return { ok: false, code: 'unavailable' };
  }
}
