'use client';

import { CloudOff, ListRestart, RefreshCw, Trash2, Wifi } from 'lucide-react';
import { useState } from 'react';
import { Dialog, DialogBody, DialogFooter } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button } from '@/components/ui';
import type { PosSync } from './use-pos-sync';

/** Connection state and the device's outbox; status is always icon + text. */
export function SyncStatus({ sync }: { sync: PosSync }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const pending = sync.entries.filter((e) => e.state === 'pending').length;
  const failed = sync.entries.length - pending;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 flex-wrap items-center gap-2 rounded-md px-2 hover:bg-surface-muted"
        aria-haspopup="dialog"
      >
        {sync.online ? (
          <Badge tone="success" icon={<Wifi className="size-3" aria-hidden="true" />}>
            {sync.syncing ? t('webPos.sync.syncing') : t('webPos.sync.online')}
          </Badge>
        ) : (
          <Badge tone="warning" icon={<CloudOff className="size-3" aria-hidden="true" />}>
            {t('webPos.sync.offline')}
          </Badge>
        )}
        {pending > 0 ? (
          <Badge tone="info" icon={<ListRestart className="size-3" aria-hidden="true" />}>
            {t('webPos.sync.pending', { count: pending })}
          </Badge>
        ) : null}
        {failed > 0 ? (
          <Badge tone="danger" icon={<Trash2 className="size-3" aria-hidden="true" />}>
            {t('webPos.sync.failed', { count: failed })}
          </Badge>
        ) : null}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('webPos.sync.title')}
        description={t('webPos.sync.hint')}
        icon={<ListRestart className="size-5" />}
      >
        <DialogBody>
          {sync.entries.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('webPos.sync.empty')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {sync.entries.map((entry) => (
                <li key={entry.key} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {t(`webPos.sync.kind.${entry.kind.replace('.', '_')}`)} · {entry.label}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {new Date(entry.createdAt).toLocaleTimeString(locale)} ·{' '}
                      {t('webPos.sync.attempts', { count: entry.attempts })}
                    </p>
                    {entry.state === 'failed' ? (
                      <p className="text-sm text-danger">
                        {t('webPos.sync.refused', { reason: t(`errors.${entry.error}`) })}
                      </p>
                    ) : null}
                  </div>
                  {entry.state === 'failed' ? (
                    <Button
                      variant="secondary"
                      onClick={() => sync.discard(entry.key)}
                      aria-label={t('webPos.sync.discard')}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      {t('webPos.sync.discard')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            {t('common.actions.close')}
          </Button>
          <Button busy={sync.syncing} onClick={() => void sync.flush()} disabled={pending === 0}>
            <RefreshCw className="size-4" aria-hidden="true" />
            {t('webPos.sync.sendNow')}
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}
