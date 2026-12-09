import { createHmac, randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  AppointmentView,
  CustomerView,
  ResourceView,
  MembershipView,
  QuoteView,
  ClinicalNoteView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  api,
  asTenant,
  pool,
  provisionShop,
  randomIp,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let runtime: pg.Pool;
let shop: Shop;
let owner: ReturnType<typeof api>;
let customer: CustomerView;
const modules = [
  { key: 'customers' as const, enabled: true },
  { key: 'appointments' as const, enabled: true },
  { key: 'memberships' as const, enabled: true },
  { key: 'trainer_shifts' as const, enabled: true },
  { key: 'patient_records' as const, enabled: true },
  { key: 'recall' as const, enabled: true },
  { key: 'quotes' as const, enabled: true },
  { key: 'project_milestones' as const, enabled: true },
  { key: 'installment_billing' as const, enabled: true },
];
const date = (days: number) =>
  new Date(Date.now() + 7 * 3600_000 + days * 86400_000).toISOString().slice(0, 10);
const base = () => `/v1/branches/${shop.branchIds[0]}`;
const post = (path: string, body: unknown, key = randomUUID()) =>
  owner.send('POST', path, body, { 'idempotency-key': key });
beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  runtime = pool(inject('appUrl'));
  shop = await provisionShop(platform, { modules });
  owner = api(app, await tokenFor(app, shop.code, 'owner'));
  customer = (
    await post('/v1/customers', { name: 'Member', phone: '0912345678' })
  ).json<CustomerView>();
});
afterAll(async () => {
  await app?.close();
  await platform?.end();
  await runtime?.end();
});
const membershipBody = (kind: 'sessions' | 'time' = 'sessions') => ({
  name: 'Studio plan',
  customerId: customer.id,
  kind,
  sessions: kind === 'sessions' ? 1 : null,
  startsOn: date(0),
  endsOn: date(60),
  priceVnd: 100_000,
});
async function visit() {
  const resource = (
    await post(`${base()}/resources`, { name: randomUUID(), kind: 'person' })
  ).json<ResourceView>();
  const availability = await owner.send('PUT', `${base()}/resources/${resource.id}/availability`, {
    version: resource.version,
    windows: [{ startsAt: '2099-06-01T08:00:00+07:00', endsAt: '2099-06-01T18:00:00+07:00' }],
  });
  expect(availability.statusCode, availability.body).toBe(200);
  const response = await post(`${base()}/appointments`, {
    customerId: customer.id,
    resourceId: resource.id,
    startsAt: '2099-06-01T10:00:00+07:00',
    endsAt: '2099-06-01T11:00:00+07:00',
  });
  expect(response.statusCode, response.body).toBe(201);
  return response.json<AppointmentView>();
}
const checkIn = (appointment: AppointmentView, membershipId: string) =>
  post(`${base()}/appointments/${appointment.id}/status`, {
    version: appointment.version,
    status: 'checked_in',
    membershipId,
  });

it('replays membership sales and atomically consumes the last session across appointments', async () => {
  const key = randomUUID();
  const responses = await Promise.all([
    post(`${base()}/memberships`, membershipBody(), key),
    post(`${base()}/memberships`, membershipBody(), key),
  ]);
  expect(responses.map((r) => r.statusCode)).toEqual([201, 201]);
  const membership = responses[0].json<MembershipView>();
  expect(responses[1].json<MembershipView>().id).toBe(membership.id);
  expect(
    (await post(`${base()}/memberships`, { ...membershipBody(), priceVnd: 10 }, key)).statusCode,
  ).toBe(422);
  const appointments = await Promise.all([visit(), visit()]);
  const checked = await Promise.all(appointments.map((a) => checkIn(a, membership.id)));
  expect(checked.map((r) => r.statusCode).sort()).toEqual([201, 409]);
  const balance = await asTenant(
    runtime,
    shop.tenantId,
    'SELECT remaining FROM memberships WHERE id = $1',
    [membership.id],
  );
  expect(balance.rows[0]?.remaining).toBe(0);
  const visits = await asTenant(
    runtime,
    shop.tenantId,
    'SELECT count(*)::int AS n FROM membership_visits WHERE membership_id = $1',
    [membership.id],
  );
  expect(visits.rows[0]?.n).toBe(1);
  await expect(
    asTenant(runtime, shop.tenantId, 'UPDATE memberships SET remaining = 1 WHERE id = $1', [
      membership.id,
    ]),
  ).rejects.toMatchObject({ code: 'FN409' });
});

it('allows unlimited time-plan visits, extends dated freezes once and rejects frozen check-in', async () => {
  const response = await post(`${base()}/memberships`, membershipBody('time'));
  expect(response.statusCode, response.body).toBe(201);
  const membership = response.json<MembershipView>();
  for (const appointment of await Promise.all([visit(), visit()]))
    expect((await checkIn(appointment, membership.id)).statusCode).toBe(201);
  const current = (await owner.get(`${base()}/memberships?customerId=${customer.id}`))
    .json<{ memberships: MembershipView[] }>()
    .memberships.find((m) => m.id === membership.id)!;
  expect(current.remaining).toBeNull();
  const freeze = {
    version: current.version,
    startsOn: date(0),
    endsOn: date(1),
    reason: 'Member requested',
  };
  const outcomes = await Promise.all([
    post(`${base()}/memberships/${membership.id}/freezes`, freeze),
    post(`${base()}/memberships/${membership.id}/freezes`, freeze),
  ]);
  expect(outcomes.map((r) => r.statusCode).sort()).toEqual([201, 409]);
  const frozen = (await owner.get(`${base()}/memberships`))
    .json<{ memberships: MembershipView[] }>()
    .memberships.find((m) => m.id === membership.id)!;
  expect(frozen.endsOn).toBe(date(62));
  expect(frozen.status).toBe('frozen');
  expect((await checkIn(await visit(), membership.id)).statusCode).toBe(409);
  expect(
    (
      await post(`${base()}/memberships/${membership.id}/freezes`, {
        ...freeze,
        version: frozen.version,
        endsOn: date(3),
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (
      await post(`${base()}/memberships/${membership.id}/freezes`, {
        ...freeze,
        version: frozen.version,
        startsOn: date(-1),
      })
    ).statusCode,
  ).toBe(409);
});

it('requires explicit clinical consent, encrypts notes, audits reads and revokes retry access', async () => {
  const patientBase = `${base()}/patients/${customer.id}`;
  const key = randomUUID();
  const note = { text: 'Confidential clinical observation' };
  expect((await post(`${patientBase}/notes`, note, key)).statusCode).toBe(403);
  expect(
    (
      await post(`${patientBase}/consent`, {
        version: 0,
        granted: true,
        method: 'written',
        evidence: 'Signed form on file',
      })
    ).statusCode,
  ).toBe(201);
  const written = await post(`${patientBase}/notes`, note, key);
  expect(written.statusCode, written.body).toBe(201);
  expect((await post(`${patientBase}/notes`, note, key)).json<ClinicalNoteView>().id).toBe(
    written.json<ClinicalNoteView>().id,
  );
  const row = await asTenant(
    runtime,
    shop.tenantId,
    'SELECT ciphertext FROM clinical_notes WHERE id = $1',
    [written.json<ClinicalNoteView>().id],
  );
  expect(row.rows[0]!.ciphertext.toString('utf8')).not.toContain(note.text);
  const notes = await owner.get(`${patientBase}/notes`);
  expect(notes.statusCode).toBe(200);
  expect(notes.json().notes[0].text).toBe(note.text);
  const audit = await asTenant<{ action: string; data: unknown }>(
    platform,
    shop.tenantId,
    'SELECT action, data FROM audit_log WHERE entity_id = ANY($1::text[])',
    [[customer.id, written.json<ClinicalNoteView>().id]],
  );
  expect(audit.rows.map((r) => r.action)).toContain('patient_record.read');
  expect(JSON.stringify(audit.rows)).not.toContain(note.text);
  const retry = await asTenant(
    runtime,
    shop.tenantId,
    'SELECT response FROM idempotency_keys WHERE key = $1',
    [key],
  );
  expect(JSON.stringify(retry.rows)).not.toContain(note.text);
  expect(
    (
      await post(`${patientBase}/consent`, {
        version: 1,
        granted: false,
        method: 'written',
        evidence: 'Consent withdrawn',
      })
    ).statusCode,
  ).toBe(201);
  expect((await owner.get(`${patientBase}/notes`)).statusCode).toBe(403);
  expect((await post(`${patientBase}/notes`, note, key)).statusCode).toBe(403);
  const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
  expect((await cashier.get(`${patientBase}/notes`)).statusCode).toBe(403);
});

it('links a recall only to the same patient and branch without clinical text in messaging', async () => {
  const person = (
    await post('/v1/customers', { name: 'Recall patient', phone: '0912345679' })
  ).json<CustomerView>();
  const patientBase = `${base()}/patients/${person.id}`;
  await post(`${patientBase}/consent`, {
    version: 0,
    granted: true,
    method: 'verbal',
    evidence: 'Explicit informed consent',
  });
  const recall = await post(`${base()}/recalls`, { customerId: person.id, dueOn: date(7) });
  expect(recall.statusCode, recall.body).toBe(201);
  const wrong = await post(`${base()}/recalls/${recall.json().id}/appointment`, {
    appointmentId: (await visit()).id,
  });
  expect(wrong.statusCode).toBe(422);
  const data = await owner.get(`${base()}/recalls`);
  expect(data.json().recalls.some((r: { id: string }) => r.id === recall.json().id)).toBe(true);
});

const quoteBody = () => ({
  customerId: customer.id,
  title: 'Service project',
  items: [{ name: 'Work', quantity: 1, unitPriceVnd: 100_000 }],
});
async function acceptedQuote() {
  const response = await post(`${base()}/quotes`, quoteBody());
  expect(response.statusCode, response.body).toBe(201);
  const quote = response.json<QuoteView>();
  const link = await post(`${base()}/quotes/${quote.id}/link`, {
    version: quote.version,
    validDays: 7,
  });
  expect(link.statusCode, link.body).toBe(201);
  const token = link.json<{ token: string }>().token;
  const accepted = await api(app).send('POST', `/v1/public/quotes/${token}/accept`, {
    version: quote.version,
    accepted: true,
  });
  expect(accepted.statusCode, accepted.body).toBe(201);
  return { quote, token };
}
it('invalidates old quote links on revision and accepts exactly one immutable version', async () => {
  const key = randomUUID();
  const created = await post(`${base()}/quotes`, quoteBody(), key);
  const quote = created.json<QuoteView>();
  expect((await post(`${base()}/quotes`, quoteBody(), key)).json<QuoteView>().id).toBe(quote.id);
  const link = (
    await post(`${base()}/quotes/${quote.id}/link`, { version: 1, validDays: 7 })
  ).json<{ token: string }>();
  const publicView = await api(app).get(`/v1/public/quotes/${link.token}`);
  expect(publicView.statusCode).toBe(200);
  expect(publicView.json()).not.toHaveProperty('customerId');
  expect(publicView.json()).not.toHaveProperty('customerName');
  expect(
    (await post(`${base()}/quotes/${quote.id}/milestones`, { name: 'Start', dueOn: date(3) }))
      .statusCode,
  ).toBe(409);
  expect(
    (await owner.send('PATCH', `${base()}/quotes/${quote.id}`, { ...quoteBody(), version: 1 }))
      .statusCode,
  ).toBe(200);
  expect((await api(app).get(`/v1/public/quotes/${link.token}`)).statusCode).toBe(404);
  const next = (
    await post(`${base()}/quotes/${quote.id}/link`, { version: 2, validDays: 7 })
  ).json<{ token: string }>();
  expect(
    (
      await api(app).send('POST', `/v1/public/quotes/${next.token}/accept`, {
        version: 1,
        accepted: true,
      })
    ).statusCode,
  ).toBe(409);
  const responses = await Promise.all(
    [1, 2].map(() =>
      api(app).send('POST', `/v1/public/quotes/${next.token}/accept`, {
        version: 2,
        accepted: true,
      }),
    ),
  );
  expect(responses.map((r) => r.statusCode)).toEqual([201, 201]);
  expect(
    (await owner.send('PATCH', `${base()}/quotes/${quote.id}`, { ...quoteBody(), version: 2 }))
      .statusCode,
  ).toBe(409);
  const audit = await asTenant(
    platform,
    shop.tenantId,
    "SELECT count(*)::int AS n FROM audit_log WHERE entity_id = $1 AND action = 'quote.accepted'",
    [quote.id],
  );
  expect(audit.rows[0]?.n).toBe(1);
});

async function bankTransfer(amount: number) {
  const body = JSON.stringify({
    id: Math.floor(Math.random() * 1e9),
    gateway: 'Vietcombank',
    transactionDate: '2026-12-08 10:00:00',
    accountNumber: shop.accountNumber,
    content: randomUUID(),
    transferType: 'in',
    transferAmount: amount,
  });
  const ts = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', shop.webhookSecret).update(`${ts}.${body}`).digest('hex');
  const response = await app.inject({
    method: 'POST',
    url: `/v1/webhooks/sepay/${shop.webhookEndpointId}`,
    headers: {
      'content-type': 'application/json',
      'x-sepay-signature': `sha256=${signature}`,
      'x-sepay-timestamp': String(ts),
    },
    payload: body,
    remoteAddress: randomIp(),
  });
  expect(response.statusCode, response.body).toBe(200);
  const rows = (await owner.get('/v1/payments/review')).json<{ id: string; amountVnd: number }[]>();
  return rows.find((r) => r.amountVnd === amount)!.id;
}
it('tracks milestones and derives installment payment only from verified unallocated bank receipts', async () => {
  const { quote } = await acceptedQuote();
  const path = `${base()}/quotes/${quote.id}`;
  const milestoneResponse = await post(`${path}/milestones`, { name: 'Delivery', dueOn: date(7) });
  expect(milestoneResponse.statusCode, milestoneResponse.body).toBe(201);
  const milestone = milestoneResponse.json<{ id: string }>();
  expect(
    (await post(`${path}/milestones/${milestone.id}/complete`, { version: 1 })).statusCode,
  ).toBe(201);
  expect(
    (
      await post(`${path}/installments`, {
        installments: [{ name: 'Deposit', dueOn: date(0), amountVnd: 90_000 }],
      })
    ).statusCode,
  ).toBe(422);
  const plan = await post(`${path}/installments`, {
    installments: [
      { name: 'Deposit', dueOn: date(0), amountVnd: 50_000 },
      { name: 'Final', dueOn: date(7), amountVnd: 50_000 },
    ],
  });
  expect(plan.statusCode, plan.body).toBe(201);
  const [first, second] = plan.json<{ ids: string[] }>().ids;
  expect(
    (await owner.get(`${path}/installments`))
      .json()
      .installments.map((i: { paidVnd: number }) => i.paidVnd),
  ).toEqual([0, 0]);
  const bankTransactionId = await bankTransfer(50_000);
  const body = { bankTransactionId, reason: 'Customer transfer verified' };
  const responses = await Promise.all(
    [1, 2].map(() => post(`${path}/installments/${first}/receipts`, body)),
  );
  expect(responses.map((r) => r.statusCode)).toEqual([201, 201]);
  expect(responses[1]!.json().id).toBe(responses[0]!.json().id);
  expect((await post(`${path}/installments/${second}/receipts`, body)).statusCode).toBe(409);
  expect(
    (
      await post(`${path}/installments/${second}/receipts`, {
        ...body,
        bankTransactionId: randomUUID(),
      })
    ).statusCode,
  ).toBe(404);
  expect(
    (
      await post(`${path}/installments/${second}/receipts`, {
        ...body,
        bankTransactionId: await bankTransfer(60_000),
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (await owner.get(`${path}/installments`))
      .json()
      .installments.map((i: { paidVnd: number }) => i.paidVnd)
      .sort(),
  ).toEqual([0, 50_000]);
  const ledger = await asTenant(
    runtime,
    shop.tenantId,
    'SELECT count(*)::int AS n FROM installment_receipts WHERE bank_transaction_id = $1',
    [bankTransactionId],
  );
  expect(ledger.rows[0]?.n).toBe(1);
});

it('blocks disabled vertical modules, cross-tenant objects and out-of-scope branches', async () => {
  const otherShop = await provisionShop(platform, { modules });
  const other = api(app, await tokenFor(app, otherShop.code, 'owner'));
  expect(
    (
      await other.send(
        'POST',
        `/v1/branches/${otherShop.branchIds[0]}/memberships`,
        membershipBody(),
        { 'idempotency-key': randomUUID() },
      )
    ).statusCode,
  ).toBe(404);
  const manager = api(app, await tokenFor(app, shop.code, 'manager'));
  for (const route of ['memberships', 'quotes', 'recalls'])
    expect((await manager.get(`/v1/branches/${shop.branchIds[1]}/${route}`)).statusCode).toBe(403);
  const disabledShop = await provisionShop(platform);
  const disabled = api(app, await tokenFor(app, disabledShop.code, 'owner'));
  for (const route of ['memberships', 'quotes', 'recalls'])
    expect(
      (await disabled.get(`/v1/branches/${disabledShop.branchIds[0]}/${route}`)).statusCode,
    ).toBe(403);
});
