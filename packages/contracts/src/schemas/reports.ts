import { z } from 'zod';
import type { PaymentMethod } from './payments.js';

export interface DashboardView {
  readonly day: string;
  readonly timezone: string;
  readonly generatedAt: string;
  readonly netReceiptsVnd: number;
  readonly paidOrders: number;
  readonly openTables: number;
}

export const salesReportQuerySchema = z
  .strictObject({
    from: z.iso.date(),
    to: z.iso.date(),
  })
  .refine(
    ({ from, to }) => {
      const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
      return days >= 0 && days <= 92;
    },
    { message: 'report_range_must_be_1_to_93_days' },
  );

export interface SalesReportView {
  readonly from: string;
  readonly to: string;
  readonly collections: readonly {
    readonly day: string;
    readonly method: PaymentMethod;
    readonly amountVnd: number;
    readonly transactions: number;
  }[];
  readonly shifts: readonly {
    readonly shiftId: string;
    readonly amountVnd: number;
  }[];
  readonly topProducts: readonly {
    readonly name: string;
    readonly quantity: number;
  }[];
}
