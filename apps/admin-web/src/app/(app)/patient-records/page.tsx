import { Shield } from 'lucide-react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  uuidSchema,
  type ClinicalConsentView,
  type ClinicalNotes,
  type CustomerList,
} from '@fnb/contracts';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { Card, PageHeader, Badge } from '@/components/ui';
import { BranchFilter } from '@/components/shared-scheduling';
import { IndustryForm } from '@/components/industry-form';
export default async function PatientRecordsPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; customer?: string; q?: string; after?: string }>;
}) {
  const config = await getAppConfig();
  if (
    !config.modules.some((m) => m.key === 'patient_records') ||
    !config.permissions.includes('patient_record.view')
  )
    notFound();
  const query = await searchParams;
  const branch = config.branches.find((b) => b.id === query.branch) ?? config.branches[0];
  const { t } = await getI18n();
  if (!branch) return <p>{t('sharedScheduling.noBranch')}</p>;
  if (query.customer && !uuidSchema.safeParse(query.customer).success) notFound();
  if (query.after && !uuidSchema.safeParse(query.after).success) notFound();
  const patients = config.permissions.includes('customer.view')
    ? await apiFetch<CustomerList>(
        `/v1/customers?q=${encodeURIComponent(query.q ?? '').replace(/\./g, '%2E')}&limit=20`,
      )
    : null;
  let currentConsent: ClinicalConsentView | null = null;
  let records: ClinicalNotes | null = null;
  if (query.customer) {
    const base = `/v1/branches/${branch.id}/patients/${query.customer}`;
    if (config.permissions.includes('patient_record.consent'))
      currentConsent = await apiFetch<ClinicalConsentView>(`${base}/consent`);
    try {
      records = await apiFetch<ClinicalNotes>(
        `${base}/notes${query.after ? `?after=${query.after}` : ''}`,
      );
      currentConsent = records.consent;
    } catch (error) {
      if (!(error instanceof ApiProblem && error.status === 403)) throw error;
    }
  }
  return (
    <>
      <PageHeader
        title={t('nav.patient_records')}
        description={t('industry.clinicHint')}
        icon={<Shield className="size-6" />}
      />
      <BranchFilter branches={config.branches} branchId={branch.id} />
      <Card>
        <form className="mb-3 flex gap-2">
          <input type="hidden" name="branch" value={branch.id} />
          <input
            aria-label={t('industry.searchCustomer')}
            name="q"
            defaultValue={query.q}
            maxLength={120}
            className="min-h-11 flex-1 rounded-md border border-line bg-surface px-3"
          />
          <button type="submit">{t('sharedScheduling.search')}</button>
        </form>
        <div className="flex flex-wrap gap-3">
          {patients?.customers.map((c) => (
            <Link
              key={c.id}
              className="rounded-md border border-line p-3"
              href={`/patient-records?branch=${branch.id}&customer=${c.id}`}
            >
              {c.name} · {c.phone}
            </Link>
          ))}
        </div>
      </Card>
      {query.customer ? (
        <div className="mt-4 space-y-4">
          <Badge>
            {t(currentConsent?.granted ? 'industry.consentGranted' : 'industry.consentRequired')}
          </Badge>
          {currentConsent && config.permissions.includes('patient_record.consent') ? (
            <Card>
              <h2 className="mb-3 font-semibold">{t('industry.consent')}</h2>
              <IndustryForm
                branchId={branch.id}
                entityId={query.customer}
                operation="consent"
                key={currentConsent.version}
                fields={[
                  {
                    name: 'version',
                    label: 'industry.version',
                    value: currentConsent.version,
                    type: 'number',
                    min: currentConsent.version,
                    max: currentConsent.version,
                  },
                  {
                    name: 'granted',
                    label: 'industry.consent',
                    value: String(currentConsent.granted),
                    options: [
                      { value: 'false', label: 'industry.consentRevoked' },
                      { value: 'true', label: 'industry.consentGranted' },
                    ],
                  },
                  {
                    name: 'method',
                    label: 'industry.method',
                    options: [
                      { value: 'written', label: 'industry.written' },
                      { value: 'verbal', label: 'industry.verbal' },
                    ],
                  },
                  { name: 'evidence', label: 'industry.evidence' },
                ]}
              />
            </Card>
          ) : null}
          {records && config.permissions.includes('patient_record.edit') ? (
            <Card>
              <p className="mb-3 text-sm">{t('industry.notesHint')}</p>
              <IndustryForm
                branchId={branch.id}
                entityId={query.customer}
                operation="note"
                fields={[{ name: 'text', label: 'industry.note', type: 'textarea' }]}
              />
            </Card>
          ) : null}
          {records?.notes.map((note) => (
            <Card key={note.id}>
              <time className="text-sm text-fg-muted">{note.createdAt}</time>
              <p className="mt-3 whitespace-pre-wrap">{note.text}</p>
            </Card>
          ))}
          {records?.nextCursor ? (
            <Link
              href={`/patient-records?branch=${branch.id}&customer=${query.customer}&after=${records.nextCursor}`}
            >
              {t('industry.nextPage')}
            </Link>
          ) : null}
          {query.after ? (
            <Link href={`/patient-records?branch=${branch.id}&customer=${query.customer}`}>
              {t('industry.firstPage')}
            </Link>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
