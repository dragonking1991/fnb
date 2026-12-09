import { z } from 'zod';
import { plainText, uuidSchema } from './common.js';
export const patientParamsSchema = z.strictObject({ branchId: uuidSchema, customerId: uuidSchema });
export const clinicalConsentSchema = z.strictObject({
  version: z.int().min(0),
  granted: z.boolean(),
  method: z.enum(['written', 'verbal']),
  evidence: plainText(200, 3),
});
export const clinicalNoteSchema = z.strictObject({ text: plainText(4000, 3) });
export interface ClinicalConsentView {
  readonly version: number;
  readonly granted: boolean;
}
export interface ClinicalNoteView {
  readonly id: string;
  readonly text: string;
  readonly createdAt: string;
  readonly authorId: string;
}
export interface ClinicalNotes {
  readonly consent: ClinicalConsentView;
  readonly notes: readonly ClinicalNoteView[];
  readonly nextCursor: string | null;
}
export const clinicalNotesQuerySchema = z.strictObject({
  after: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(30).default(20),
});
export const recallRequestSchema = z.strictObject({ customerId: uuidSchema, dueOn: z.iso.date() });
export const recallCompleteSchema = z.strictObject({ appointmentId: uuidSchema });
export interface RecallView {
  readonly id: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly dueOn: string;
  readonly appointmentId: string | null;
}
