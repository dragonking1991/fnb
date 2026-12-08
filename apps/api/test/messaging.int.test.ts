import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  AppointmentView,
  CustomerView,
  MessageList,
  MessageView,
  ResourceView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { MessageDispatcher } from '../src/modules/messaging/message-dispatcher.js';
import type {
  MessageProvider,
  OutgoingMessage,
} from '../src/modules/messaging/message-provider.js';
import {
  api,
  asTenant,
  inTenant,
  pool,
  provisionShop,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let runtime: pg.Pool;
let ownerDb: pg.Pool;
let shop: Shop;
let owner: ReturnType<typeof api>;
let cashier: ReturnType<typeof api>;
let dispatcher: MessageDispatcher;
let resource: ResourceView;
let consenting: CustomerView;
let silent: CustomerView;
const day = '2027-07-01';
const at = (hour: number) => `${day}T${String(hour).padStart(2, '0')}:00:00+07:00`;
const base = () => `/v1/branches/${shop.branchIds[0]}`;

class FakeProvider implements MessageProvider {
  readonly name = 'fake';
  readonly sent: OutgoingMessage[] = [];
  failNext = 0;
  send(message: OutgoingMessage) {
    if (this.failNext > 0) {
      this.failNext--;
      return Promise.reject(Object.assign(new Error('down'), { code: 'provider_down' }));
    }
    this.sent.push(message);
    return Promise.resolve({ ref: `fake:${message.id}` });
  }
}

const settings = (values: Record<string, number>) =>
  owner.send('PATCH', '/v1/settings/modules/reminders', { settings: values });

const outbox = (appointmentId: string) =>
  asTenant<{ id: string; template: string; status: string; dedupe_key: string; send_after: Date }>(
    runtime,
    shop.tenantId,
    'SELECT id, template, status, dedupe_key, send_after FROM message_outbox WHERE appointment_id = $1 ORDER BY created_at, template',
    [appointmentId],
  ).then((r) => r.rows);

async function book(customer: CustomerView, start: number): Promise<AppointmentView> {
  const created = await owner.send('POST', `${base()}/appointments`, {
    customerId: customer.id,
    resourceId: resource.id,
    startsAt: at(start),
    endsAt: at(start + 1),
  });
  expect(created.statusCode, created.body).toBe(201);
  return created.json<AppointmentView>();
}

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  runtime = pool(inject('appUrl'));
  ownerDb = pool(inject('ownerUrl'));
  shop = await provisionShop(platform, {
    modules: [
      { key: 'customers', enabled: true },
      { key: 'appointments', enabled: true },
      { key: 'reminders', enabled: true },
    ],
  });
  owner = api(app, await tokenFor(app, shop.code, 'owner'));
  cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
  dispatcher = app.get(MessageDispatcher);
  // No quiet hours unless a test opts in, so results do not depend on the wall clock.
  expect((await settings({ quietStartHour: 0, quietEndHour: 0 })).statusCode).toBe(200);
  consenting = (
    await owner.send('POST', '/v1/customers', {
      name: 'Lê Thu',
      phone: '0912 000 111',
      messagingConsent: true,
    })
  ).json<CustomerView>();
  silent = (
    await owner.send('POST', '/v1/customers', { name: 'No Consent', phone: '0912 000 222' })
  ).json<CustomerView>();
  const created = await owner.send('POST', `${base()}/resources`, { name: 'Room', kind: 'room' });
  const row = created.json<ResourceView>();
  const schedule = await owner.send('PUT', `${base()}/resources/${row.id}/availability`, {
    version: row.version,
    windows: [{ startsAt: at(6), endsAt: at(22) }],
  });
  expect(schedule.statusCode, schedule.body).toBe(200);
  resource = schedule.json<{ resource: ResourceView }>().resource;
});

afterAll(async () => {
  await app?.close();
  await platform?.end();
  await runtime?.end();
  await ownerDb?.end();
});

describe('message outbox', () => {
  it('queues confirmation and reminder, requeues on move and notifies cancellation', async () => {
    const appointment = await book(consenting, 8);
    let rows = await outbox(appointment.id);
    expect(rows.map((r) => [r.template, r.status])).toEqual([
      ['appointment_confirmed', 'queued'],
      ['appointment_reminder', 'queued'],
    ]);
    const reminder = rows.find((r) => r.template === 'appointment_reminder')!;
    expect(reminder.send_after.getTime()).toBe(new Date(at(8)).getTime() - 24 * 3600_000);

    const moved = await owner.send('PATCH', `${base()}/appointments/${appointment.id}`, {
      version: appointment.version,
      customerId: consenting.id,
      resourceId: resource.id,
      startsAt: at(10),
      endsAt: at(11),
    });
    expect(moved.statusCode, moved.body).toBe(200);
    rows = await outbox(appointment.id);
    expect(rows.filter((r) => r.status === 'queued').map((r) => r.template)).toEqual([
      'appointment_confirmed',
      'appointment_reminder',
    ]);
    expect(rows.filter((r) => r.status === 'cancelled')).toHaveLength(2);

    const cancelled = await owner.send('POST', `${base()}/appointments/${appointment.id}/status`, {
      version: moved.json<AppointmentView>().version,
      status: 'cancelled',
    });
    expect(cancelled.statusCode, cancelled.body).toBe(201);
    rows = await outbox(appointment.id);
    expect(rows.filter((r) => r.status === 'queued').map((r) => r.template)).toEqual([
      'appointment_cancelled',
    ]);
  });

  it('queues nothing without consent', async () => {
    const appointment = await book(silent, 12);
    expect(await outbox(appointment.id)).toEqual([]);
  });

  it('delivers due messages with backoff, quiet hours, quota and expiry', async () => {
    const provider = new FakeProvider();
    await dispatcher.runOnce(provider); // flush notices left by earlier tests
    const appointment = await book(consenting, 14);
    const before = provider.sent.length;

    const hour = (new Date().getUTCHours() + 7) % 24; // branch timezone is Asia/Ho_Chi_Minh
    await settings({ quietStartHour: hour, quietEndHour: (hour + 1) % 24 });
    await dispatcher.runOnce(provider);
    expect(provider.sent.length).toBe(before);
    await settings({ quietStartHour: 0, quietEndHour: 0 });

    provider.failNext = 1;
    await dispatcher.runOnce(provider);
    let confirmation = (await outbox(appointment.id)).find(
      (r) => r.template === 'appointment_confirmed',
    )!;
    expect(confirmation.status).toBe('queued');
    expect(confirmation.send_after.getTime()).toBeGreaterThan(Date.now());

    await asTenant(
      runtime,
      shop.tenantId,
      "UPDATE message_outbox SET send_after = now() - interval '1 second' WHERE id = $1",
      [confirmation.id],
    );
    await dispatcher.runOnce(provider);
    confirmation = (await outbox(appointment.id)).find(
      (r) => r.template === 'appointment_confirmed',
    )!;
    expect(confirmation.status).toBe('sent');
    const delivered = provider.sent.find((m) => m.id === confirmation.id)!;
    expect(delivered.to).toBe(consenting.phone);
    expect(delivered.text).toContain('Lê Thu');
    expect(delivered.text).toContain('14:00');

    // Quota: one message per hour is already used up by the confirmation.
    expect((await settings({ hourlyLimit: 1 })).statusCode).toBe(200);
    const second = await book(consenting, 16);
    await dispatcher.runOnce(provider);
    const [pending] = (await outbox(second.id)).filter(
      (r) => r.template === 'appointment_confirmed',
    );
    expect(pending!.status).toBe('queued');

    await asTenant(
      ownerDb,
      shop.tenantId,
      "UPDATE message_outbox SET expires_at = now() - interval '1 second' WHERE id = $1",
      [pending!.id],
    );
    await dispatcher.runOnce(provider);
    expect((await outbox(second.id)).find((r) => r.id === pending!.id)!.status).toBe('skipped');
    await settings({ hourlyLimit: 60 });
  });

  it('lists with masked phones, cancels queued only and protects final rows', async () => {
    const appointment = await book(consenting, 18);
    const list = await owner.get(`${base()}/messages?status=queued`);
    expect(list.statusCode, list.body).toBe(200);
    const body = list.json<MessageList>();
    const message = body.messages.find(
      (m) => m.appointmentId === appointment.id && m.template === 'appointment_confirmed',
    )!;
    expect(message.phoneMasked).toBe('•••111');
    expect(list.body).not.toContain(consenting.phone);
    expect((await cashier.get(`${base()}/messages`)).statusCode).toBe(403);

    const url = `${base()}/messages/${message.id}/cancel`;
    expect((await cashier.send('POST', url, {})).statusCode).toBe(403);
    const cancelled = await owner.send('POST', url, {});
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(cancelled.json<MessageView>().status).toBe('cancelled');
    expect((await owner.send('POST', url, {})).statusCode).toBe(200);

    const sent = (await owner.get(`${base()}/messages?status=sent`)).json<MessageList>()
      .messages[0]!;
    expect((await owner.send('POST', `${base()}/messages/${sent.id}/cancel`, {})).statusCode).toBe(
      409,
    );
    await expect(
      asTenant(
        runtime,
        shop.tenantId,
        "UPDATE message_outbox SET status = 'queued' WHERE id = $1",
        [sent.id],
      ),
    ).rejects.toThrow(/FN409|final/);
    await expect(
      inTenant(runtime, shop.tenantId, (c) =>
        c.query('DELETE FROM message_outbox WHERE id = $1', [sent.id]),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('is forbidden when the module is off', async () => {
    expect(
      (await owner.send('PATCH', '/v1/settings/modules/reminders', { enabled: false })).statusCode,
    ).toBe(200);
    expect((await owner.get(`${base()}/messages`)).statusCode).toBe(403);
    expect(
      (await owner.send('PATCH', '/v1/settings/modules/reminders', { enabled: true })).statusCode,
    ).toBe(200);
  });
});
