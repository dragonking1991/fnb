'use client';

import { Download } from 'lucide-react';
import { useState, useTransition } from 'react';
import { exportSalesReportAction } from '@/app/actions/reports';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui';

export function ExportButton({
  branchId,
  from,
  to,
}: {
  branchId: string;
  from: string;
  to: string;
}) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Button
        disabled={busy}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await exportSalesReportAction(branchId, { from, to });
            if (!result.ok) {
              setError(t('reports.exportFailed'));
              return;
            }
            const url = URL.createObjectURL(
              new Blob(['\uFEFF', result.data.csv], { type: 'text/csv;charset=utf-8' }),
            );
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `sales-${from}-${to}.csv`;
            document.body.append(anchor);
            anchor.click();
            anchor.remove();
            URL.revokeObjectURL(url);
          });
        }}
      >
        <Download className="size-4" aria-hidden="true" />
        {t('reports.export')}
      </Button>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}
