// Seeds a demo tenant for local development. Never run against production.
import { randomBytes } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { SecretBox, randomToken } from '../common/security/crypto.js';
import { createPool } from '../infra/database/database.js';
import { provisionTenant } from '../infra/database/provision.js';
import { ARGON2_OPTIONS } from '../modules/auth/argon2.js';
import { endpointSecretAad } from '../modules/payments/secrets.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data with NODE_ENV=production');
  process.exit(1);
}
const url = process.env.PLATFORM_DATABASE_URL;
const key = process.env.SECRETS_ENCRYPTION_KEY;
if (!url || !key) {
  console.error('PLATFORM_DATABASE_URL and SECRETS_ENCRYPTION_KEY are required');
  process.exit(1);
}

const pool = createPool(url, 2, 'fnb-seed');
try {
  const exists = await pool.query("SELECT 1 FROM tenants WHERE code = 'demo'");
  if (exists.rowCount) {
    console.log('Tenant "demo" already exists — nothing to do.');
  } else {
    const password = process.env.SEED_PASSWORD ?? randomBytes(9).toString('base64url');
    const webhookSecret = randomToken(32);
    const staff = (
      username: string,
      displayName: string,
      role: 'owner' | 'manager' | 'cashier' | 'waiter' | 'kitchen',
      branches?: number[],
    ) => ({
      username,
      displayName,
      password,
      role,
      ...(branches ? { branches } : {}),
    });
    const result = await provisionTenant(
      pool,
      {
        code: 'demo',
        name: 'Cà Phê Demo',
        plan: 'pro',
        branches: ['Chi nhánh Quận 1', 'Chi nhánh Quận 3'],
        users: [
          staff('owner', 'Chủ quán Demo', 'owner'),
          staff('manager', 'Quản lý Q1', 'manager', [0]),
          staff('cashier', 'Thu ngân Q1', 'cashier', [0]),
          staff('waiter', 'Phục vụ Q1', 'waiter', [0]),
          staff('kitchen', 'Bếp Q1', 'kitchen', [0]),
        ],
        modules: [
          { key: 'qr_ordering', enabled: true },
          { key: 'inventory', enabled: false },
          { key: 'einvoice', enabled: false },
        ],
        menu: [
          {
            category: 'Cà phê',
            products: [
              { name: 'Cà phê sữa đá', priceVnd: 29_000 },
              { name: 'Bạc xỉu', priceVnd: 32_000 },
              { name: 'Cà phê đen', priceVnd: 25_000 },
            ],
          },
          {
            category: 'Trà',
            products: [
              { name: 'Trà đào cam sả', priceVnd: 45_000 },
              { name: 'Trà sen vàng', priceVnd: 49_000 },
            ],
          },
          { category: 'Bánh', products: [{ name: 'Croissant bơ', priceVnd: 35_000 }] },
        ],
        optionGroups: [
          {
            name: 'Size',
            minSelect: 1,
            maxSelect: 1,
            options: [{ name: 'M' }, { name: 'L', priceVnd: 6_000 }],
            products: ['Cà phê sữa đá', 'Bạc xỉu', 'Trà đào cam sả', 'Trà sen vàng'],
          },
          {
            name: 'Mức đường',
            options: [{ name: 'Ít đường' }, { name: 'Không đường' }],
            products: ['Cà phê sữa đá', 'Bạc xỉu', 'Cà phê đen', 'Trà đào cam sả', 'Trà sen vàng'],
          },
          {
            name: 'Mức đá',
            options: [{ name: 'Ít đá' }, { name: 'Không đá' }, { name: 'Đá riêng' }],
            products: ['Cà phê sữa đá', 'Bạc xỉu', 'Cà phê đen', 'Trà đào cam sả', 'Trà sen vàng'],
          },
          {
            name: 'Topping',
            maxSelect: 3,
            options: [
              { name: 'Trân châu trắng', priceVnd: 8_000 },
              { name: 'Thạch đào', priceVnd: 8_000 },
              { name: 'Kem cheese', priceVnd: 10_000 },
            ],
            products: ['Trà đào cam sả', 'Trà sen vàng'],
          },
        ],
        tables: [
          { branch: 0, area: 'Tầng 1', names: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'] },
          { branch: 0, area: 'Sân vườn', names: ['S1', 'S2', 'S3', 'S4'] },
          { branch: 1, area: 'Tầng trệt', names: ['Q3-1', 'Q3-2'] },
        ],
        bankAccount: {
          bankBin: '970436',
          accountNumber: '0123456789',
          accountName: 'CONG TY CA PHE DEMO',
        },
        webhook: { provider: 'sepay', authScheme: 'sepay_hmac', secret: webhookSecret },
      },
      {
        hashPassword: (p) => hash(p, ARGON2_OPTIONS),
        secretBox: new SecretBox(key),
        secretAad: endpointSecretAad,
      },
    );
    console.log(`
Demo tenant created (local development only).
  Store code : demo
  Users      : owner, manager, cashier, waiter, kitchen
  Password   : ${password}   (set SEED_PASSWORD to choose one)
  QR table B1: http://localhost:3001/t/${result.qrTokens.B1}
  SePay webhook URL   : http://localhost:4000/v1/webhooks/sepay/${result.webhookEndpointId}
  SePay HMAC secret   : ${webhookSecret}
`);
  }
} finally {
  await pool.end();
}
