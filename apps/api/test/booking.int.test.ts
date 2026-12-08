import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  BookingLinkView,
  CustomerView,
  PublicBookingAccepted,
  PublicBookingView,
  PublicSlots,
  ResourceView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { api, asTenant, pool, provisionShop, startApp, tokenFor, type Shop } from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let runtime: pg.Pool;
let shop: Shop;
let owner: ReturnType<typeof api>;
let cashier: ReturnType<typeof api>;
let guest: ReturnType<typeof api>;
let resource: ResourceView;
let link: BookingLinkView;

// A local day a few days ahead, so minimum notice and the booking horizon both pass.
const day = new Date(Date.now() + 3 * 86_400_000 + 7 * 3_600_000).toISOString().slice(0, 10);
const at = (hour: number, minute = 0) =>
  `${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+07:00`;
const iso = (hour: number) => new Date(at(hour)).toISOString();
const base = () => `/v1/branches/${shop.branchIds[0]}`;
const pub = (path = '') => `/v1/public/booking/${link.token}${path}`;

const configure = (values: Record<string, number>) =>
  owner.send('PATCH', '/v1/settings/modules/online_booking', {
    settings: {
      slotMinutes: 60,
      daysAhead: 30,
      minNoticeMinutes: 0,
      maxActivePerPhone: 2,
      dailyLimit: 50,
      ...values,
    },
  });

const slots = async () => {
  const res = await guest.get(pub(`/slots?resourceId=${resource.id}&date=${day}`));
  expect(res.statusCode, res.body).toBe(200);
  return res.json<PublicSlots>().slots;
};

const book = (hour: number, phone: string, extra: Record<string, unknown> = {}) =>
  guest.send('POST', pub('/appointments'), {
    resourceId: resource.id,
    startsAt: at(hour),
    name: 'Khách Online',
    phone,
    consent: true,
    ...extra,
  });

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  runtime = pool(inject('appUrl'));
  shop = await provisionShop(platform, {
    modules: [
      { key: 'customers', enabled: true },
      { key: 'appointments', enabled: true },
      { key: 'reminders', enabled: true },
      { key: 'online_booking', enabled: true },
    ],
  });
  owner = api(app, await tokenFor(app, shop.code, 'owner'));
  cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
  guest = api(app);
  expect((await configure({})).statusCode).toBe(200);
  const created = await owner.send('POST', `${base()}/resources`, {
    name: 'Phòng 1',
    kind: 'room',
  });
  const row = created.json<ResourceView>();
  const schedule = await owner.send('PUT', `${base()}/resources/${row.id}/availability`, {
    version: row.version,
    windows: [{ startsAt: at(8), endsAt: at(12) }],
  });
  expect(schedule.statusCode, schedule.body).toBe(200);
  resource = schedule.json<{ resource: ResourceView }>().resource;
});

afterAll(async () => {
  await app?.close();
  await platform?.end();
  await runtime?.end();
});

describe('booking link', () => {
  it('is issued, rotated and switched off by managers only', async () => {
    expect((await cashier.get(`${base()}/booking-link`)).statusCode).toBe(403);
    const empty = await owner.get(`${base()}/booking-link`);
    expect(empty.json<BookingLinkView>()).toMatchObject({ token: null, version: 0 });

    const first = await owner.send('POST', `${base()}/booking-link/rotate`, { version: null });
    expect(first.statusCode, first.body).toBe(200);
    link = first.json<BookingLinkView>();
    expect(link).toMatchObject({ enabled: true, version: 1 });
    expect(link.token).toMatch(/^[\w-]{20,}$/);
    expect((await owner.get(`${base()}/booking-link`)).json<BookingLinkView>().token).toBe(
      link.token,
    );
    const stale = await owner.send('POST', `${base()}/booking-link/rotate`, { version: null });
    expect(stale.statusCode).toBe(409);

    const info = await guest.get(pub());
    expect(info.statusCode, info.body).toBe(200);
    expect(info.json<PublicBookingView>()).toMatchObject({
      slotMinutes: 60,
      resources: [{ id: resource.id, name: 'Phòng 1' }],
    });

    const old = link.token;
    link = (
      await owner.send('POST', `${base()}/booking-link/rotate`, { version: 1 })
    ).json<BookingLinkView>();
    expect(link.token).not.toBe(old);
    expect((await guest.get(`/v1/public/booking/${old}`)).statusCode).toBe(404);
    expect((await guest.get(pub())).statusCode).toBe(200);

    const off = await owner.send('PATCH', `${base()}/booking-link`, {
      enabled: false,
      version: link.version,
    });
    expect(off.statusCode, off.body).toBe(200);
    expect((await guest.get(pub())).statusCode).toBe(404);
    link = (
      await owner.send('PATCH', `${base()}/booking-link`, {
        enabled: true,
        version: off.json<BookingLinkView>().version,
      })
    ).json<BookingLinkView>();
    expect((await guest.get(pub())).statusCode).toBe(200);
  });
});

describe('public booking', () => {
  it('offers only free aligned slots and books one', async () => {
    const customer = (
      await owner.send('POST', '/v1/customers', { name: 'Walk In', phone: '0913 000 001' })
    ).json<CustomerView>();
    const staff = await owner.send('POST', `${base()}/appointments`, {
      customerId: customer.id,
      resourceId: resource.id,
      startsAt: at(9),
      endsAt: at(10),
    });
    expect(staff.statusCode, staff.body).toBe(201);
    expect(await slots()).toEqual([iso(8), iso(10), iso(11)]);

    const misaligned = await book(10, '0913 000 002', { startsAt: at(10, 30) });
    expect(misaligned.statusCode).toBe(409);
    expect((await book(9, '0913 000 002')).statusCode).toBe(409);

    const ok = await book(10, '0913 000 002');
    expect(ok.statusCode, ok.body).toBe(201);
    expect(ok.json<PublicBookingAccepted>()).toEqual({
      startsAt: iso(10),
      endsAt: iso(11),
      resourceName: 'Phòng 1',
    });
    expect(await slots()).toEqual([iso(8), iso(11)]);

    const { rows } = await asTenant<{ source: string; created_by: string | null; name: string }>(
      runtime,
      shop.tenantId,
      `SELECT a.source, a.created_by, c.name, c.messaging_consent,
              (SELECT count(*)::int FROM message_outbox o WHERE o.appointment_id = a.id
                 AND o.template = 'appointment_confirmed') AS confirmations
         FROM appointments a JOIN customers c ON c.id = a.customer_id
        WHERE a.starts_at = $1`,
      [at(10)],
    );
    expect(rows[0]).toMatchObject({
      source: 'online',
      created_by: null,
      name: 'Khách Online',
      messaging_consent: true,
      confirmations: 1,
    });
    const audit = await asTenant(
      runtime,
      shop.tenantId,
      `SELECT actor_type FROM audit_log WHERE action = 'appointment.booked_online'`,
    );
    expect(audit.rows).toEqual([{ actor_type: 'guest' }]);
  });

  it('never rewrites an existing customer and caps bookings per phone and per day', async () => {
    await owner.send('POST', '/v1/customers', { name: 'Chủ Thật', phone: '0913 000 003' });
    expect((await configure({ maxActivePerPhone: 1 })).statusCode).toBe(200);
    const first = await book(8, '0913 000 003', { name: 'Kẻ Mạo Danh', consent: true });
    expect(first.statusCode, first.body).toBe(201);
    const { rows } = await asTenant(
      runtime,
      shop.tenantId,
      `SELECT name, messaging_consent FROM customers WHERE phone = '+84913000003'`,
    );
    expect(rows).toEqual([{ name: 'Chủ Thật', messaging_consent: false }]);

    const capped = await book(11, '0913 000 003');
    expect(capped.statusCode).toBe(409);
    expect(capped.json<{ detail: string }>().detail).toBe('booking_limit_reached');

    expect((await configure({ dailyLimit: 2 })).statusCode).toBe(200);
    const daily = await book(11, '0913 000 004');
    expect(daily.statusCode).toBe(429);
  });

  it('rejects bookings outside the horizon and when the module is off', async () => {
    expect((await configure({ daysAhead: 1 })).statusCode).toBe(200);
    expect(await slots()).toEqual([]);

    expect(
      (await owner.send('PATCH', '/v1/settings/modules/online_booking', { enabled: false }))
        .statusCode,
    ).toBe(200);
    expect((await guest.get(pub())).statusCode).toBe(403);
    expect((await owner.get(`${base()}/booking-link`)).statusCode).toBe(403);
  });
});
