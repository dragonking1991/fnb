import { describe, expect, it } from 'vitest';
import {
  appointmentMoveSchema,
  appointmentRequestSchema,
  availabilityRequestSchema,
  customerRequestSchema,
  customerSearchKey,
} from './shared-scheduling.js';

describe('shared scheduling input', () => {
  it('normalizes Vietnamese phones, rejects invalid forms and deduplicates accented tags', () => {
    const customer = customerRequestSchema.parse({ name: 'Đặng Ánh', phone: '0912 345 678' });
    expect(customer.phone).toBe('+84912345678');
    expect(customer.messagingConsent).toBe(false);
    expect(customerSearchKey(customer.name)).toBe('dang anh');
    expect(customerRequestSchema.parse({ name: 'A', phone: '+84 (912) 345-678' }).phone).toBe(
      customer.phone,
    );
    expect(customerRequestSchema.safeParse({ name: 'A', phone: 'abc0912345678' }).success).toBe(
      false,
    );
    expect(
      customerRequestSchema.safeParse({ name: 'A', phone: customer.phone, tags: ['Đẹp', 'dep'] })
        .success,
    ).toBe(false);
  });

  it('requires explicit timezone offsets and validates the duration on moves too', () => {
    const input = {
      customerId: '00000000-0000-4000-8000-000000000001',
      resourceId: '00000000-0000-4000-8000-000000000002',
      startsAt: '2027-01-01T10:00:00+07:00',
      endsAt: '2027-01-01T11:00:00+07:00',
    };
    expect(appointmentMoveSchema.safeParse({ ...input, version: 1 }).success).toBe(true);
    expect(
      appointmentRequestSchema.safeParse({ ...input, startsAt: '2027-01-01T10:00:00' }).success,
    ).toBe(false);
    expect(
      appointmentMoveSchema.safeParse({ ...input, version: 1, endsAt: input.startsAt }).success,
    ).toBe(false);
    expect(
      appointmentRequestSchema.safeParse({ ...input, endsAt: '2027-01-03T11:00:00+07:00' }).success,
    ).toBe(false);
  });

  it('allows adjacent working windows but rejects overlapping ones', () => {
    const first = { startsAt: '2027-01-01T03:00:00Z', endsAt: '2027-01-01T04:00:00Z' };
    expect(
      availabilityRequestSchema.safeParse({
        version: 1,
        windows: [first, { startsAt: first.endsAt, endsAt: '2027-01-01T05:00:00Z' }],
      }).success,
    ).toBe(true);
    expect(
      availabilityRequestSchema.safeParse({ version: 1, windows: [first, first] }).success,
    ).toBe(false);
  });
});
