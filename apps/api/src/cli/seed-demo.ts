// Seeds one demo business per industry preset, with live-looking activity, for local
// development and for the insight graph (/insights). Never run against production.
//
// Activity is created through the real API (in-process), so every row passes the same
// permission, RLS, idempotency and database-trigger rules as production traffic.
// Usage: pnpm --filter @fnb/api build && pnpm --filter @fnb/api db:seed:demo
// Docs: docs/vn/INSIGHTS_GRAPH.md §6.
import 'reflect-metadata';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import type { IndustryKey, ModuleKey } from '@fnb/contracts';
import { createApp } from '../bootstrap.js';
import { loadConfig } from '../config/config.js';
import { SecretBox } from '../common/security/crypto.js';
import { createPool } from '../infra/database/database.js';
import { provisionTenant, type ProvisionResult } from '../infra/database/provision.js';
import { ARGON2_OPTIONS } from '../modules/auth/argon2.js';
import { endpointSecretAad } from '../modules/payments/secrets.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data with NODE_ENV=production');
  process.exit(1);
}
const platformUrl = process.env.PLATFORM_DATABASE_URL;
if (!platformUrl) {
  console.error('PLATFORM_DATABASE_URL is required');
  process.exit(1);
}

interface Demo {
  readonly code: string;
  readonly name: string;
  readonly industryKey: IndustryKey;
  readonly branches: readonly string[];
  readonly modules?: readonly { key: ModuleKey; enabled: boolean }[];
}
const DEMOS: readonly Demo[] = [
  {
    code: 'demo-fnb',
    name: 'Cà Phê Sáng (demo)',
    industryKey: 'fnb',
    branches: ['Quận 1', 'Quận 3'],
    modules: [
      { key: 'qr_ordering', enabled: true },
      { key: 'customers', enabled: true },
      { key: 'cashbook', enabled: true },
      { key: 'momo', enabled: true },
    ],
  },
  {
    code: 'demo-spa',
    name: 'Lotus Spa (demo)',
    industryKey: 'spa',
    branches: ['Spa Quận 1', 'Spa Thảo Điền'],
  },
  {
    code: 'demo-clinic',
    name: 'Nha khoa An Tâm (demo)',
    industryKey: 'clinic',
    branches: ['Cơ sở Hai Bà Trưng', 'Cơ sở Cầu Giấy'],
  },
  {
    code: 'demo-fitness',
    name: 'Pulse Studio (demo)',
    industryKey: 'fitness',
    branches: ['Studio Phú Nhuận', 'Studio Quận 7'],
  },
  {
    code: 'demo-services',
    name: 'Nội thất Mộc (demo)',
    industryKey: 'services',
    branches: ['Văn phòng Bình Thạnh'],
  },
];
const CUSTOMERS = [
  'Nguyễn Thu Hà',
  'Trần Minh Khoa',
  'Lê Bảo Ngọc',
  'Phạm Gia Huy',
  'Võ Thanh Tâm',
  'Đặng Mai Anh',
  'Bùi Quốc Bảo',
  'Hoàng Diệu Linh',
];
const TZ = 'Asia/Ho_Chi_Minh';
const day = (offset = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(
    new Date(Date.now() + offset * 86400_000),
  );
const at = (d: string, hour: number) => `${d}T${String(hour).padStart(2, '0')}:00:00+07:00`;

const config = loadConfig();
const password = process.env.SEED_PASSWORD ?? randomBytes(9).toString('base64url');
const pool = createPool(platformUrl, 2, 'fnb-seed-demo');
const app = await createApp({ ...config, LOG_LEVEL: 'warn' });
await app.init();
await app.getHttpAdapter().getInstance().ready();

type Json = Record<string, unknown>;
const ip = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
async function call<T = Json>(
  token: string | null,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH',
  url: string,
  payload?: unknown,
): Promise<T> {
  const response = await app.inject({
    method,
    url,
    ...(payload === undefined ? {} : { payload: payload as object }),
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(method === 'POST' ? { 'idempotency-key': randomUUID() } : {}),
    },
    remoteAddress: ip(),
  });
  if (response.statusCode >= 300)
    throw new Error(`${method} ${url} → ${response.statusCode} ${response.body.slice(0, 300)}`);
  return response.json<T>();
}
async function login(code: string, username: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/auth/web-login',
    headers: { 'x-fnb-web-login': config.WEB_BFF_LOGIN_SECRET },
    payload: { tenantCode: code, username, password },
    remoteAddress: ip(),
  });
  if (response.statusCode !== 200)
    throw new Error(`login ${code}/${username} → ${response.statusCode}`);
  return response.json<{ accessToken: string }>().accessToken;
}

interface Booking {
  id: string;
  version: number;
  customer: number;
  startsAt: string;
}

/** Resources with branch-local working hours, then today's and tomorrow's bookings. */
async function schedule(
  token: string,
  branchId: string,
  customers: readonly string[],
  kinds: readonly ['person' | 'room' | 'chair' | 'equipment', string][],
): Promise<Booking[]> {
  const base = `/v1/branches/${branchId}`;
  const resources: string[] = [];
  for (const [kind, name] of kinds) {
    const created = await call<{ id: string; version: number }>(
      token,
      'POST',
      `${base}/resources`,
      {
        name,
        kind,
      },
    );
    await call(token, 'PUT', `${base}/resources/${created.id}/recurring-availability`, {
      version: created.version,
      from: day(),
      to: day(20),
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      startTime: '07:00',
      endTime: '21:00',
    });
    resources.push(created.id);
  }
  const bookings: Booking[] = [];
  const slots = [
    ...[8, 9, 10, 11, 14, 15, 16, 17, 18, 19].map((hour) => [day(), hour] as const),
    ...[9, 10, 15, 16].map((hour) => [day(1), hour] as const),
  ];
  for (const [index, [d, hour]] of slots.entries()) {
    const customer = index % customers.length;
    const created = await call<{ id: string; version: number }>(
      token,
      'POST',
      `${base}/appointments`,
      {
        customerId: customers[customer],
        resourceId: resources[index % resources.length],
        startsAt: at(d, hour),
        endsAt: at(d, hour + 1),
      },
    );
    bookings.push({ id: created.id, version: created.version, customer, startsAt: at(d, hour) });
  }
  return bookings;
}

/** Past slots of today become check-ins, completions or no-shows, like a real day. */
async function playOut(
  token: string,
  branchId: string,
  bookings: readonly Booking[],
  credit: (customer: number) => Json = () => ({}),
) {
  const base = `/v1/branches/${branchId}/appointments`;
  for (const [index, b] of bookings.entries()) {
    if (Date.parse(b.startsAt) > Date.now() || b.startsAt.slice(0, 10) !== day()) continue;
    if (index % 4 === 3) {
      await call(token, 'POST', `${base}/${b.id}/status`, {
        version: b.version,
        status: 'no_show',
      });
      continue;
    }
    const checked = await call<{ version: number }>(token, 'POST', `${base}/${b.id}/status`, {
      version: b.version,
      status: 'checked_in',
      ...credit(b.customer),
    });
    if (index % 2 === 0)
      await call(token, 'POST', `${base}/${b.id}/status`, {
        version: checked.version,
        status: 'completed',
      });
  }
}

async function cashbook(owner: string, manager: string, branchId: string) {
  const income = await call<{ id: string }>(owner, 'POST', '/v1/cashbook/categories', {
    kind: 'in',
    name: 'Thu khác',
  });
  const expense = await call<{ id: string }>(owner, 'POST', '/v1/cashbook/categories', {
    kind: 'out',
    name: 'Vật tư tiêu hao',
  });
  const entries = [
    [income.id, 'in', 1_500_000, 'Khách trả trước dịch vụ (dữ liệu demo)'],
    [expense.id, 'out', 420_000, 'Mua vật tư tuần này (dữ liệu demo)'],
    [expense.id, 'out', 180_000, 'Sửa máy lọc nước (dữ liệu demo)'],
  ] as const;
  const created: string[] = [];
  for (const [categoryId, kind, amountVnd, reason] of entries) {
    const entry = await call<{ id: string }>(
      owner,
      'POST',
      `/v1/branches/${branchId}/cashbook/entries`,
      {
        kind,
        categoryId,
        amountVnd,
        method: 'cash',
        occurredOn: day(),
        reason,
      },
    );
    created.push(entry.id);
  }
  // Another person approves one voucher; the rest stay pending for the graph to flag.
  await call(manager, 'POST', `/v1/branches/${branchId}/cashbook/entries/${created[0]}/decision`, {
    status: 'approved',
  });
}

const SCENARIOS: Record<IndustryKey, (ctx: Context) => Promise<void>> = {
  async fnb({ owner, tenant }) {
    const branch = tenant.branchIds[0]!;
    for (const table of ['B1', 'B2', 'S1'])
      await call(owner, 'POST', `/v1/branches/${branch}/orders`, {
        tableId: tenant.tableIds[table],
        items: [
          { productId: tenant.productIds['Cà phê sữa đá'], quantity: 2 },
          { productId: tenant.productIds['Croissant bơ'], quantity: 1 },
        ],
      });
  },
  async spa({ owner, tenant, customers }) {
    const branch = tenant.branchIds[0]!;
    const packages = new Map<number, string>();
    for (const customer of [0, 1, 2, 3]) {
      const sold = await call<{ id: string }>(
        owner,
        'POST',
        `/v1/branches/${branch}/treatment-packages`,
        {
          customerId: customers[customer],
          name: customer % 2 ? 'Chăm sóc da 10 buổi' : 'Massage thảo dược 5 buổi',
          sessions: customer % 2 ? 10 : 5,
          priceVnd: customer % 2 ? 4_500_000 : 2_000_000,
          expiresOn: day(180),
        },
      );
      packages.set(customer, sold.id);
    }
    const bookings = await schedule(owner, branch, customers, [
      ['room', 'Phòng Sen'],
      ['room', 'Phòng Cúc'],
      ['person', 'KTV Thảo'],
    ]);
    await playOut(owner, branch, bookings, (c) =>
      packages.has(c) ? { treatmentPackageId: packages.get(c) } : {},
    );
    await schedule(owner, tenant.branchIds[1]!, customers.slice(4), [['chair', 'Ghế gội 1']]);
  },
  async clinic({ owner, tenant, customers }) {
    const branch = tenant.branchIds[0]!;
    const base = `/v1/branches/${branch}`;
    for (const customer of [0, 1, 2, 3]) {
      await call(owner, 'POST', `${base}/patients/${customers[customer]}/consent`, {
        version: 0,
        granted: true,
        method: customer % 2 ? 'verbal' : 'written',
        evidence: 'Phiếu đồng ý mẫu (dữ liệu demo)',
      });
    }
    for (const customer of [0, 1, 2])
      await call(owner, 'POST', `${base}/patients/${customers[customer]}/notes`, {
        text: 'Ghi chú lâm sàng giả lập để kiểm thử, không phải dữ liệu thật.',
      });
    const bookings = await schedule(owner, branch, customers, [
      ['chair', 'Ghế nha 1'],
      ['chair', 'Ghế nha 2'],
      ['person', 'BS. Minh'],
    ]);
    await playOut(owner, branch, bookings);
    for (const [customer, offset] of [
      [1, -3],
      [2, 7],
      [3, 30],
    ] as const)
      await call(owner, 'POST', `${base}/recalls`, {
        customerId: customers[customer],
        dueOn: day(offset),
      });
    const tomorrow = bookings.find((b) => b.startsAt.startsWith(day(1)) && b.customer <= 3);
    if (tomorrow) {
      const recall = await call<{ id: string }>(owner, 'POST', `${base}/recalls`, {
        customerId: customers[tomorrow.customer],
        dueOn: day(1),
      });
      await call(owner, 'POST', `${base}/recalls/${recall.id}/appointment`, {
        appointmentId: tomorrow.id,
      });
    }
  },
  async fitness({ owner, tenant, customers }) {
    const branch = tenant.branchIds[0]!;
    const base = `/v1/branches/${branch}`;
    const memberships = new Map<number, { id: string; version: number }>();
    for (const customer of [0, 1, 2, 3, 4]) {
      const sessions = customer % 2 === 0;
      const sold = await call<{ id: string; version: number }>(
        owner,
        'POST',
        `${base}/memberships`,
        {
          customerId: customers[customer],
          name: sessions ? 'PT 12 buổi' : 'Yoga không giới hạn 3 tháng',
          kind: sessions ? 'sessions' : 'time',
          sessions: sessions ? 12 : null,
          startsOn: day(),
          endsOn: day(sessions ? 60 : 90),
          priceVnd: sessions ? 3_600_000 : 2_400_000,
        },
      );
      memberships.set(customer, sold);
    }
    const bookings = await schedule(owner, branch, customers, [
      ['person', 'HLV Tuấn'],
      ['person', 'HLV Vy'],
      ['room', 'Phòng Yoga'],
    ]);
    // Freeze one member who is not booked today, so check-ins stay valid.
    const frozen = memberships.get(4);
    await playOut(owner, branch, bookings, (c) =>
      memberships.has(c) && c !== 4 ? { membershipId: memberships.get(c)!.id } : {},
    );
    if (frozen)
      await call(owner, 'POST', `${base}/memberships/${frozen.id}/freezes`, {
        version: frozen.version,
        startsOn: day(2),
        endsOn: day(9),
        reason: 'Đi công tác (dữ liệu demo)',
      });
    await schedule(owner, tenant.branchIds[1]!, customers.slice(5), [['person', 'HLV Long']]);
  },
  async services({ owner, tenant, customers }) {
    const base = `/v1/branches/${tenant.branchIds[0]}`;
    const quote = async (customer: number, title: string, items: Json[]) =>
      call<{ id: string; version: number }>(owner, 'POST', `${base}/quotes`, {
        customerId: customers[customer],
        title,
        items,
      });
    const kitchen = await quote(0, 'Thi công tủ bếp gỗ sồi', [
      { name: 'Tủ bếp trên', quantity: 3, unitPriceVnd: 6_500_000 },
      { name: 'Tủ bếp dưới', quantity: 3, unitPriceVnd: 7_200_000 },
      { name: 'Lắp đặt', quantity: 1, unitPriceVnd: 3_000_000 },
    ]);
    const link = await call<{ token: string }>(owner, 'POST', `${base}/quotes/${kitchen.id}/link`, {
      version: kitchen.version,
      validDays: 14,
    });
    await call(null, 'POST', `/v1/public/quotes/${link.token}/accept`, {
      version: kitchen.version,
      accepted: true,
    });
    const project = `${base}/quotes/${kitchen.id}`;
    const milestones: string[] = [];
    for (const [name, offset] of [
      ['Khảo sát & đo đạc', -5],
      ['Sản xuất tại xưởng', 10],
      ['Lắp đặt & bàn giao', 25],
    ] as const) {
      const m = await call<{ id: string }>(owner, 'POST', `${project}/milestones`, {
        name,
        dueOn: day(offset),
      });
      milestones.push(m.id);
    }
    await call(owner, 'POST', `${project}/milestones/${milestones[0]}/complete`, { version: 1 });
    const total = 3 * 6_500_000 + 3 * 7_200_000 + 3_000_000;
    const deposit = Math.round((total * 3) / 10);
    const second = Math.round(total / 2);
    await call(owner, 'POST', `${project}/installments`, {
      installments: [
        { name: 'Đặt cọc 30%', amountVnd: deposit, dueOn: day(-5) },
        { name: 'Đợt 2 — 50%', amountVnd: second, dueOn: day(10) },
        { name: 'Quyết toán 20%', amountVnd: total - deposit - second, dueOn: day(25) },
      ],
    });
    const bathroom = await quote(1, 'Sửa chữa phòng tắm', [
      { name: 'Ốp lát gạch', quantity: 12, unitPriceVnd: 450_000 },
      { name: 'Thiết bị vệ sinh', quantity: 1, unitPriceVnd: 8_900_000 },
    ]);
    await call(owner, 'POST', `${base}/quotes/${bathroom.id}/link`, {
      version: bathroom.version,
      validDays: 7,
    });
    await quote(2, 'Thiết kế phòng khách', [
      { name: 'Bản vẽ 3D', quantity: 1, unitPriceVnd: 5_000_000 },
    ]);
  },
};

interface Context {
  readonly owner: string;
  readonly tenant: ProvisionResult;
  readonly customers: readonly string[];
}

const created: string[] = [];
try {
  for (const [index, demo] of DEMOS.entries()) {
    const exists = await pool.query('SELECT 1 FROM tenants WHERE code = $1', [demo.code]);
    if (exists.rowCount) {
      console.log(`- ${demo.code}: already exists, skipped`);
      continue;
    }
    const fnb = demo.industryKey === 'fnb';
    const tenant = await provisionTenant(
      pool,
      {
        code: demo.code,
        name: demo.name,
        plan: 'pro',
        industryKey: demo.industryKey,
        branches: demo.branches,
        users: [
          { username: 'owner', displayName: 'Chủ (demo)', password, role: 'owner' },
          {
            username: 'manager',
            displayName: 'Quản lý (demo)',
            password,
            role: 'manager',
            branches: [0],
          },
          {
            username: 'staff',
            displayName: 'Nhân viên (demo)',
            password,
            role: 'cashier',
            branches: [0],
          },
        ],
        ...(demo.modules ? { modules: demo.modules } : {}),
        ...(fnb
          ? {
              menu: [
                {
                  category: 'Cà phê',
                  products: [
                    { name: 'Cà phê sữa đá', priceVnd: 29_000 },
                    { name: 'Bạc xỉu', priceVnd: 32_000 },
                  ],
                },
                { category: 'Bánh', products: [{ name: 'Croissant bơ', priceVnd: 35_000 }] },
              ],
              tables: [
                { branch: 0, area: 'Tầng 1', names: ['B1', 'B2', 'B3', 'B4'] },
                { branch: 0, area: 'Sân vườn', names: ['S1', 'S2'] },
                { branch: 1, area: 'Tầng trệt', names: ['Q3-1', 'Q3-2'] },
              ],
            }
          : {}),
      },
      {
        hashPassword: (p) => hash(p, ARGON2_OPTIONS),
        secretBox: new SecretBox(config.SECRETS_ENCRYPTION_KEY),
        secretAad: endpointSecretAad,
      },
    );
    const owner = await login(demo.code, 'owner');
    const manager = await login(demo.code, 'manager');
    const customers: string[] = [];
    for (const [i, name] of CUSTOMERS.entries()) {
      const customer = await call<{ id: string }>(owner, 'POST', '/v1/customers', {
        name,
        phone: `0${[9, 3, 7, 8, 5][index]}${String(12_345_00 + i).padStart(8, '0')}`,
        tags: i % 3 === 0 ? ['VIP'] : [],
        messagingConsent: i % 2 === 0,
      });
      customers.push(customer.id);
    }
    await cashbook(owner, manager, tenant.branchIds[0]!);
    await SCENARIOS[demo.industryKey]({ owner, tenant, customers });
    created.push(demo.code);
    console.log(`- ${demo.code}: created (${demo.industryKey})`);
  }
  if (created.length)
    console.log(`
Demo businesses created for local development only.
  Store codes : ${created.join(', ')}
  Users       : owner (all branches), manager (first branch), staff (cashier, first branch)
  Password    : ${password}   (set SEED_PASSWORD to choose one)
  Open the business map at http://localhost:3000/insights after signing in as owner.
`);
} finally {
  await app.close();
  await pool.end();
}
