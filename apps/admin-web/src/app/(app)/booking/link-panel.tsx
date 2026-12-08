'use client';

import { CircleCheck, CirclePause, Copy, ExternalLink, Link2, RefreshCw } from 'lucide-react';
import { useState, useTransition } from 'react';
import { rotateBookingLinkAction, setBookingLinkEnabledAction } from '@/app/actions/booking';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Input, Switch, buttonClasses } from '@/components/ui';

export function BookingLinkPanel({
  branchId,
  version,
  enabled,
  url,
  problem,
  rotatedAt,
}: {
  branchId: string;
  /** Null until the branch has a link. */
  version: number | null;
  enabled: boolean;
  url: string | null;
  problem: 'noOrigin' | 'unreadable' | null;
  rotatedAt: string | null;
}) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const report = (result: { ok: boolean; code?: string }) => {
    if (result.ok) return;
    setError(
      result.code === 'conflict'
        ? t('bookingLink.errors.stale_version')
        : t(`errors.${result.code}`),
    );
  };
  const rotate = () => {
    setError(null);
    startTransition(async () => {
      report(await rotateBookingLinkAction(branchId, version));
      setConfirming(false);
    });
  };
  const toggle = (next: boolean) => {
    setError(null);
    startTransition(async () => report(await setBookingLinkEnabledAction(branchId, next, version)));
  };
  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (version === null)
    return (
      <div className="space-y-3">
        <p className="text-sm text-fg-muted">{t('bookingLink.none')}</p>
        <p className="text-xs text-fg-muted">{t('bookingLink.needsResources')}</p>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button busy={busy} onClick={rotate}>
          <Link2 className="size-4" aria-hidden="true" />
          {t('bookingLink.create')}
        </Button>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Link2 className="size-5" aria-hidden="true" />
          {t('bookingLink.link')}
          <Badge
            tone={enabled ? 'success' : 'warning'}
            icon={
              enabled ? (
                <CircleCheck className="size-3.5" aria-hidden="true" />
              ) : (
                <CirclePause className="size-3.5" aria-hidden="true" />
              )
            }
          >
            {t(enabled ? 'bookingLink.enabled' : 'bookingLink.disabled')}
          </Badge>
        </h2>
        <label className="flex items-center gap-2 text-sm font-medium">
          <Switch
            checked={enabled}
            disabled={busy}
            onChange={toggle}
            label={t('bookingLink.enable')}
          />
          <span aria-hidden="true">{t('bookingLink.enable')}</span>
        </label>
      </div>

      {url ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            readOnly
            value={url}
            aria-label={t('bookingLink.link')}
            className="font-mono text-sm"
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={copy}>
              <Copy className="size-4" aria-hidden="true" />
              {t('bookingLink.copy')}
            </Button>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses('secondary')}
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              {t('bookingLink.open')}
            </a>
          </div>
        </div>
      ) : problem ? (
        <Notice tone="danger">{t(`bookingLink.${problem}`)}</Notice>
      ) : null}
      {copied ? (
        <p role="status" className="text-sm text-success">
          {t('bookingLink.copied')}
        </p>
      ) : null}
      <p className="text-xs text-fg-muted">
        {rotatedAt ? `${t('bookingLink.rotatedAt', { time: rotatedAt })} · ` : ''}
        {t('bookingLink.needsResources')}
      </p>

      {error ? <Notice tone="danger">{error}</Notice> : null}
      {confirming ? (
        <div className="space-y-2 rounded-md border border-line p-3">
          <p className="text-sm">{t('bookingLink.rotateConfirm')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" busy={busy} onClick={rotate}>
              <RefreshCw className="size-4" aria-hidden="true" />
              {t('common.actions.confirm')}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
              {t('common.actions.cancel')}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {t('bookingLink.rotate')}
        </Button>
      )}
    </div>
  );
}
