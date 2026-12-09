import { afterEach, expect, it, vi } from 'vitest';
import { TwilioMessageProvider } from './message-provider.js';
const provider = new TwilioMessageProvider(`AC${'a'.repeat(32)}`, 'test-token', '+12025550123');
const message = { id: 'outbox-id', to: '+84912345678', text: 'Appointment confirmation' };
afterEach(() => vi.unstubAllGlobals());
it('submits SMS over the fixed HTTPS API and returns a validated provider reference', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify({ sid: `SM${'b'.repeat(32)}` }), { status: 201 }),
    );
  vi.stubGlobal('fetch', fetchMock);
  expect(await provider.send(message)).toEqual({ ref: `SM${'b'.repeat(32)}` });
  expect(fetchMock).toHaveBeenCalledWith(
    `https://api.twilio.com/2010-04-01/Accounts/AC${'a'.repeat(32)}/Messages.json`,
    expect.objectContaining({
      redirect: 'error',
      body: new URLSearchParams({ To: message.to, From: '+12025550123', Body: message.text }),
    }),
  );
});
it('never exposes provider response text, recipient or credentials in failures', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(`${message.to}: test-token`, { status: 429 })),
  );
  await expect(provider.send(message)).rejects.toMatchObject({
    message: 'Message provider rejected request',
    code: 'provider_http_429',
  });
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error(`${message.to}: test-token`)));
  await expect(provider.send(message)).rejects.toMatchObject({
    message: 'Message provider connection failed',
    code: 'provider_connection',
  });
});
it('rejects success-shaped responses without a valid SMS SID', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'failed' }), { status: 201 })),
  );
  await expect(provider.send(message)).rejects.toMatchObject({ code: 'provider_response' });
});
