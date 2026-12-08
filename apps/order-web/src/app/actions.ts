'use server';

import {
  localeSchema,
  publicLiveRequestSchema,
  publicOrderRequestSchema,
  publicQrServiceRequestSchema,
  qrTokenSchema,
  uuidSchema,
  voiceDraftRequestSchema,
  type PublicOrderAccepted,
  type PublicQrServiceRequestAccepted,
  type PublicTableLive,
  type VoiceDraftView,
} from '@fnb/contracts';
import { LOCALE_COOKIE, THEME_COOKIE, THEME_PREFERENCES } from '@fnb/web-kit';
import { isSecureOrigin, preferenceCookieOptions } from '@fnb/web-kit/server';
import { cookies } from 'next/headers';
import { ApiProblem, publicApi } from '@/lib/api';

const cookieOptions = preferenceCookieOptions(
  isSecureOrigin(process.env.APP_ORIGIN, process.env.NODE_ENV),
);
const THEMES = new Set<string>(THEME_PREFERENCES);

export async function setThemeAction(theme: string): Promise<void> {
  if (THEMES.has(theme)) (await cookies()).set(THEME_COOKIE, theme, cookieOptions);
}

export async function setLocaleAction(locale: string): Promise<void> {
  const parsed = localeSchema.safeParse(locale);
  if (parsed.success) (await cookies()).set(LOCALE_COOKIE, parsed.data, cookieOptions);
}

export type PlaceOrderFailure =
  | 'invalid_link'
  | 'unavailable'
  | 'table_not_open'
  | 'too_many'
  | 'sold_out'
  | 'options_changed'
  | 'too_many_items'
  | 'failed';

export type PlaceOrderResult =
  | { readonly ok: true; readonly order: PublicOrderAccepted }
  | {
      readonly ok: false;
      readonly reason: PlaceOrderFailure;
      readonly soldOut?: readonly string[];
      readonly maxItems?: number;
    };

/**
 * Relays a guest order to the public API. Inputs are re-validated here (they
 * come from the browser) and again by the API, which also prices every line.
 */
export async function placeOrderAction(
  token: unknown,
  request: unknown,
): Promise<PlaceOrderResult> {
  const parsedToken = qrTokenSchema.safeParse(token);
  const body = publicOrderRequestSchema.safeParse(request);
  if (!parsedToken.success || !body.success) return { ok: false, reason: 'failed' };
  try {
    const order = await publicApi<PublicOrderAccepted>(`/v1/public/qr/${parsedToken.data}/orders`, {
      method: 'POST',
      body: body.data,
    });
    return { ok: true, order };
  } catch (err) {
    return err instanceof ApiProblem ? describeFailure(err) : { ok: false, reason: 'failed' };
  }
}

export type ServiceRequestResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason:
        'invalid_link' | 'unavailable' | 'table_not_open' | 'too_many' | 'staff_offline' | 'failed';
    };

export async function serviceRequestAction(
  token: unknown,
  requestType: unknown,
): Promise<ServiceRequestResult> {
  const parsedToken = qrTokenSchema.safeParse(token);
  const body = publicQrServiceRequestSchema.safeParse({ requestType });
  if (!parsedToken.success || !body.success) return { ok: false, reason: 'failed' };
  try {
    await publicApi<PublicQrServiceRequestAccepted>(
      `/v1/public/qr/${parsedToken.data}/service-requests`,
      { method: 'POST', body: body.data },
    );
    return { ok: true };
  } catch (err) {
    if (!(err instanceof ApiProblem)) return { ok: false, reason: 'failed' };
    if (err.status === 404) return { ok: false, reason: 'invalid_link' };
    if (err.code === 'module_disabled') return { ok: false, reason: 'unavailable' };
    if (err.status === 409 && err.problem.detail === 'table_not_open') {
      return { ok: false, reason: 'table_not_open' };
    }
    if (err.status === 429) return { ok: false, reason: 'too_many' };
    if (err.code === 'realtime_unavailable') return { ok: false, reason: 'staff_offline' };
    return { ok: false, reason: 'failed' };
  }
}

function describeFailure(err: ApiProblem): PlaceOrderResult {
  if (err.status === 404) return { ok: false, reason: 'invalid_link' };
  if (err.code === 'module_disabled') return { ok: false, reason: 'unavailable' };
  if (err.status === 409 && err.problem.detail === 'table_not_open') {
    return { ok: false, reason: 'table_not_open' };
  }
  if (err.status === 429) return { ok: false, reason: 'too_many' };
  if (err.status === 422) {
    const messages = (err.problem.errors ?? []).map((e) => e.message);
    const soldOut = messages
      .filter((m) => m.startsWith('product_unavailable:'))
      .map((m) => m.slice('product_unavailable:'.length))
      .filter((id) => uuidSchema.safeParse(id).success);
    if (soldOut.length > 0) return { ok: false, reason: 'sold_out', soldOut };
    // option_unavailable / option_required / option_too_many: the menu changed meanwhile.
    if (messages.some((m) => m.startsWith('option_')))
      return { ok: false, reason: 'options_changed' };
    const limit = Number(
      messages.find((m) => m.startsWith('max_items:'))?.slice('max_items:'.length),
    );
    if (Number.isInteger(limit) && limit > 0) {
      return { ok: false, reason: 'too_many_items', maxItems: limit };
    }
  }
  return { ok: false, reason: 'failed' };
}

export type VoiceDraftResult =
  | { readonly ok: true; readonly draft: VoiceDraftView }
  | {
      readonly ok: false;
      readonly reason: Extract<
        PlaceOrderFailure,
        'invalid_link' | 'unavailable' | 'too_many' | 'failed'
      >;
    };

/**
 * Dictated (or typed) order → draft against the live menu. Only the text
 * leaves the browser; the API stores nothing and nothing is ordered until the
 * guest reviews the lines and sends the cart.
 */
export async function voiceDraftAction(
  token: unknown,
  transcript: unknown,
): Promise<VoiceDraftResult> {
  const parsedToken = qrTokenSchema.safeParse(token);
  const body = voiceDraftRequestSchema.safeParse({ transcript });
  if (!parsedToken.success || !body.success) return { ok: false, reason: 'failed' };
  try {
    const draft = await publicApi<VoiceDraftView>(
      `/v1/public/qr/${parsedToken.data}/voice-drafts`,
      { method: 'POST', body: body.data },
    );
    return { ok: true, draft };
  } catch (err) {
    if (!(err instanceof ApiProblem)) return { ok: false, reason: 'failed' };
    if (err.status === 404) return { ok: false, reason: 'invalid_link' };
    if (err.code === 'module_disabled') return { ok: false, reason: 'unavailable' };
    if (err.status === 429) return { ok: false, reason: 'too_many' };
    return { ok: false, reason: 'failed' };
  }
}

export type LiveStatusResult =
  | { readonly ok: true; readonly live: PublicTableLive }
  | {
      readonly ok: false;
      readonly reason: Extract<
        PlaceOrderFailure,
        'invalid_link' | 'unavailable' | 'too_many' | 'failed'
      >;
    };

/** Menu stamp + progress of the orders this browser placed (polled by the table page). */
export async function liveStatusAction(
  token: unknown,
  tickets: unknown,
): Promise<LiveStatusResult> {
  const parsedToken = qrTokenSchema.safeParse(token);
  const body = publicLiveRequestSchema.safeParse({ tickets });
  if (!parsedToken.success || !body.success) return { ok: false, reason: 'failed' };
  try {
    const live = await publicApi<PublicTableLive>(`/v1/public/qr/${parsedToken.data}/live`, {
      method: 'POST',
      body: body.data,
    });
    return { ok: true, live };
  } catch (err) {
    if (!(err instanceof ApiProblem)) return { ok: false, reason: 'failed' };
    if (err.status === 404) return { ok: false, reason: 'invalid_link' };
    if (err.code === 'module_disabled') return { ok: false, reason: 'unavailable' };
    if (err.status === 429) return { ok: false, reason: 'too_many' };
    return { ok: false, reason: 'failed' };
  }
}
