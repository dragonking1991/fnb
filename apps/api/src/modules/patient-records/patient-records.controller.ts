import { Body, Controller, Get, Headers, Inject, Logger, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { sql } from 'kysely';
import {
  patientParamsSchema,
  clinicalConsentSchema,
  clinicalNoteSchema,
  clinicalNotesQuerySchema,
  branchParamsSchema,
  recallRequestSchema,
  recallCompleteSchema,
  idempotencyKeySchema,
  type ClinicalNotes,
  type ClinicalNoteView,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { SecretBox } from '../../common/security/crypto.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';

const noteAad = (tenant: string, branch: string, customer: string, id: string) =>
  `clinical-note:v1:${tenant}:${branch}:${customer}:${id}`;
type Patient = z.infer<typeof patientParamsSchema>;
async function consent(trx: Tx, params: Patient) {
  const row = await trx
    .selectFrom('clinical_consents')
    .selectAll()
    .where('branch_id', '=', params.branchId)
    .where('customer_id', '=', params.customerId)
    .forUpdate()
    .executeTakeFirst();
  if (!row?.granted) throw ApiError.forbidden();
  return row;
}

@Controller('v1/branches/:branchId/patients/:customerId')
@RequireModule('patient_records')
export class PatientRecordsController {
  private readonly box: SecretBox;
  private readonly logger = new Logger(PatientRecordsController.name);
  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {
    this.box = new SecretBox(config.SECRETS_ENCRYPTION_KEY);
  }
  @Get('consent')
  @RequirePermissions('patient_record.consent')
  getConsent(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: patientParamsSchema }) params: Patient,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      if (
        !(await trx
          .selectFrom('customers')
          .select('id')
          .where('id', '=', params.customerId)
          .executeTakeFirst())
      )
        throw ApiError.notFound();
      return (
        (await trx
          .selectFrom('clinical_consents')
          .select(['version', 'granted'])
          .where('branch_id', '=', params.branchId)
          .where('customer_id', '=', params.customerId)
          .executeTakeFirst()) ?? { version: 0, granted: false }
      );
    });
  }
  @Post('consent')
  @RequirePermissions('patient_record.consent')
  saveConsent(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: patientParamsSchema }) params: Patient,
    @Body({ schema: clinicalConsentSchema }) input: z.infer<typeof clinicalConsentSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      if (
        !(await trx
          .selectFrom('customers')
          .select('id')
          .where('id', '=', params.customerId)
          .executeTakeFirst())
      )
        throw ApiError.notFound();
      if (input.version === 0) {
        const inserted = await trx
          .insertInto('clinical_consents')
          .values({
            tenant_id: principal.tenantId,
            branch_id: params.branchId,
            customer_id: params.customerId,
            version: 1,
            granted: input.granted,
          })
          .onConflict((oc) => oc.doNothing())
          .returning('version')
          .executeTakeFirst();
        if (!inserted) throw ApiError.conflict('conflict', 'stale_version');
      } else {
        const updated = await trx
          .updateTable('clinical_consents')
          .set({ version: input.version + 1, granted: input.granted })
          .where('branch_id', '=', params.branchId)
          .where('customer_id', '=', params.customerId)
          .where('version', '=', input.version)
          .returning('version')
          .executeTakeFirst();
        if (!updated) throw ApiError.conflict('conflict', 'stale_version');
      }
      await trx
        .insertInto('clinical_consent_events')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          customer_id: params.customerId,
          version: input.version + 1,
          granted: input.granted,
          method: input.method,
          evidence: input.evidence,
          actor_id: principal.userId,
        })
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'patient_record.consent_changed',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'customer',
        entityId: params.customerId,
        data: { granted: input.granted, version: input.version + 1 },
      });
      return { granted: input.granted, version: input.version + 1 };
    });
  }
  @Get('notes')
  @RequirePermissions('patient_record.view')
  notes(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: patientParamsSchema }) params: Patient,
    @Query({ schema: clinicalNotesQuerySchema }) query: z.infer<typeof clinicalNotesQuerySchema>,
  ): Promise<ClinicalNotes> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const currentConsent = await consent(trx, params);
      let select = trx
        .selectFrom('clinical_notes')
        .selectAll()
        .where('branch_id', '=', params.branchId)
        .where('customer_id', '=', params.customerId)
        .orderBy('id', 'desc')
        .limit(query.limit + 1);
      if (query.after) select = select.where('id', '<', query.after);
      const rows = await select.execute();
      const notes = rows.slice(0, query.limit).map((row) => {
        let text: string;
        try {
          text = this.box.decrypt(
            row.ciphertext,
            noteAad(principal.tenantId, params.branchId, params.customerId, row.id),
          );
        } catch {
          this.logger.error({ recordId: row.id }, 'Clinical note decryption failed');
          throw new ApiError(503, 'internal_error');
        }
        return {
          id: row.id,
          text,
          createdAt: row.created_at.toISOString(),
          authorId: row.author_id,
        };
      });
      await this.audit.record(trx, principal.tenantId, {
        action: 'patient_record.read',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'customer',
        entityId: params.customerId,
        data: { recordIds: notes.map((note) => note.id) },
      });
      return {
        consent: { version: currentConsent.version, granted: true },
        notes,
        nextCursor: rows.length > query.limit ? notes.at(-1)!.id : null,
      };
    });
  }
  @Post('notes')
  @RequirePermissions('patient_record.edit')
  write(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: patientParamsSchema }) params: Patient,
    @Body({ schema: clinicalNoteSchema }) body: z.infer<typeof clinicalNoteSchema>,
    @Headers('idempotency-key') keyHeader: string | undefined,
  ): Promise<ClinicalNoteView> {
    const key = idempotencyKeySchema.safeParse(keyHeader);
    if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      await consent(trx, params);
      const scope = `note:${requestHash([params.branchId, params.customerId, principal.userId]).toString('hex')}`;
      const claim = await claimIdempotencyKey<{ id: string }>(
        trx,
        principal.tenantId,
        scope,
        key.data,
        requestHash(body),
      );
      let id: string;
      if (claim.replay) id = claim.response.id;
      else {
        id = (await sql<{ id: string }>`SELECT uuidv7() AS id`.execute(trx)).rows[0]!.id;
        await trx
          .insertInto('clinical_notes')
          .values({
            id,
            tenant_id: principal.tenantId,
            branch_id: params.branchId,
            customer_id: params.customerId,
            ciphertext: this.box.encrypt(
              body.text,
              noteAad(principal.tenantId, params.branchId, params.customerId, id),
            ),
            author_id: principal.userId,
          })
          .execute();
        await storeIdempotentResponse(trx, scope, key.data, { id });
        await this.audit.record(trx, principal.tenantId, {
          action: 'patient_record.written',
          actorType: 'user',
          actorId: principal.userId,
          branchId: params.branchId,
          entityType: 'clinical_note',
          entityId: id,
        });
      }
      const row = await trx
        .selectFrom('clinical_notes')
        .select(['created_at', 'author_id'])
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
      return {
        id,
        text: body.text,
        createdAt: row.created_at.toISOString(),
        authorId: row.author_id,
      };
    });
  }
}

const recallParams = branchParamsSchema.extend({ recallId: z.uuid() });
@Controller('v1/branches/:branchId/recalls')
@RequireModule('recall')
@RequirePermissions('recall.manage')
export class RecallsController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}
  @Get()
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: clinicalNotesQuerySchema }) query: z.infer<typeof clinicalNotesQuerySchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      let select = trx
        .selectFrom('clinical_recalls as r')
        .innerJoin('customers as c', (join) =>
          join.onRef('c.id', '=', 'r.customer_id').onRef('c.tenant_id', '=', 'r.tenant_id'),
        )
        .select([
          'r.id',
          'r.customer_id as customerId',
          'c.name as customerName',
          'r.appointment_id as appointmentId',
          sql<string>`to_char(r.due_on, 'YYYY-MM-DD')`.as('dueOn'),
        ])
        .where('r.branch_id', '=', params.branchId)
        .orderBy('r.id', 'desc')
        .limit(query.limit + 1);
      if (query.after) select = select.where('r.id', '<', query.after);
      const rows = await select.execute();
      const recalls = rows.slice(0, query.limit);
      await this.audit.record(trx, principal.tenantId, {
        action: 'recall.read',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'branch',
        entityId: params.branchId,
      });
      return { recalls, nextCursor: rows.length > query.limit ? recalls.at(-1)!.id : null };
    });
  }
  @Post()
  create(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: recallRequestSchema }) body: z.infer<typeof recallRequestSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      await consent(trx, { ...params, customerId: body.customerId });
      const row = await trx
        .insertInto('clinical_recalls')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          customer_id: body.customerId,
          due_on: body.dueOn,
          created_by: principal.userId,
        })
        .onConflict((oc) => oc.doNothing())
        .returning('id')
        .executeTakeFirst();
      if (!row) throw ApiError.conflict('conflict', 'duplicate_recall');
      await this.audit.record(trx, principal.tenantId, {
        action: 'recall.created',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'recall',
        entityId: row.id,
      });
      return row;
    });
  }
  @Post(':recallId/appointment')
  complete(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: recallParams }) params: z.infer<typeof recallParams>,
    @Body({ schema: recallCompleteSchema }) body: z.infer<typeof recallCompleteSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const recall = await trx
        .selectFrom('clinical_recalls')
        .selectAll()
        .where('branch_id', '=', params.branchId)
        .where('id', '=', params.recallId)
        .forUpdate()
        .executeTakeFirst();
      if (!recall) throw ApiError.notFound();
      await consent(trx, { branchId: params.branchId, customerId: recall.customer_id });
      if (recall.appointment_id && recall.appointment_id !== body.appointmentId)
        throw ApiError.conflict('conflict', 'recall_already_scheduled');
      const appointment = await trx
        .selectFrom('appointments')
        .select('id')
        .where('id', '=', body.appointmentId)
        .where('customer_id', '=', recall.customer_id)
        .where('branch_id', '=', params.branchId)
        .where('status', '=', 'booked')
        .executeTakeFirst();
      if (!appointment)
        throw ApiError.validation([
          { path: 'appointmentId', message: 'active_matching_appointment_required' },
        ]);
      await trx
        .updateTable('clinical_recalls')
        .set({ appointment_id: body.appointmentId })
        .where('id', '=', recall.id)
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'recall.scheduled',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'recall',
        entityId: recall.id,
        data: { appointmentId: body.appointmentId },
      });
      return { id: recall.id, appointmentId: body.appointmentId };
    });
  }
}
