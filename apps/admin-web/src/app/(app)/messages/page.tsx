import {
  MESSAGE_STATUSES,
  type MessageList,
  type MessageStatus,
  type ModuleAdminView,
  type PermissionKey,
} from '@fnb/contracts';
import { BellRing, Search, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Button, Card, Field, PageHeader, Select } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { CancelMessage } from './cancel-message';
import { ReminderSettingsForm } from './settings-form';

const text = (value: string | string[] | undefined) => (typeof value === 'string' ? value : '');
const TONES: Record<MessageStatus, 'neutral' | 'success' | 'warning' | 'danger'> = {
  queued: 'neutral',
  sending: 'warning',
  sent: 'success',
  failed: 'danger',
  cancelled: 'neutral',
  skipped: 'warning',
};
const REASONS = new Set(['no_consent', 'appointment_changed', 'expired', 'provider_error']);
const numberSetting = (settings: Record<string, unknown>, key: string, fallback: number) => {
  const value = settings[key];
  return typeof value === 'number' ? value : fallback;
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  const can = (permission: PermissionKey) => config.permissions.includes(permission);
  if (!can('message.view')) notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const status = MESSAGE_STATUSES.find((s) => s === params.status);
  const after = text(params.after);
  const branch = config.branches.find((b) => b.id === params.branch) ?? config.branches[0];
  const query = new URLSearchParams({
    ...(status ? { status } : {}),
    ...(after ? { after } : {}),
  }).toString();
  const [list, modules] = await Promise.all([
    branch
      ? apiFetch<MessageList>(`/v1/branches/${branch.id}/messages${query ? `?${query}` : ''}`)
      : null,
    can('module.configure') ? apiFetch<ModuleAdminView[]>('/v1/settings/modules') : null,
  ]);
  const settings = modules?.find((m) => m.key === 'reminders')?.settings;
  const time = new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const pageHref = (extra: Record<string, string>) =>
    `/messages?${new URLSearchParams({
      ...(branch ? { branch: branch.id } : {}),
      ...(status ? { status } : {}),
      ...extra,
    }).toString()}`;

  return (
    <>
      <PageHeader
        title={t('messages.title')}
        description={t('messages.hint')}
        icon={<BellRing className="size-6" aria-hidden="true" />}
      />

      {settings ? (
        <Card className="mb-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold">
            <Settings2 className="size-5" aria-hidden="true" />
            {t('messages.settings.title')}
          </h2>
          <p className="mb-3 text-sm text-fg-muted">{t('messages.settings.hint')}</p>
          <ReminderSettingsForm
            initial={{
              leadMinutes: numberSetting(settings, 'leadMinutes', 1440),
              quietStartHour: numberSetting(settings, 'quietStartHour', 21),
              quietEndHour: numberSetting(settings, 'quietEndHour', 8),
              hourlyLimit: numberSetting(settings, 'hourlyLimit', 60),
            }}
          />
        </Card>
      ) : null}

      <Card className="mb-5">
        <form className="flex flex-wrap items-end gap-3">
          <Field label={t('common.labels.branch')} htmlFor="messages-branch">
            <Select id="messages-branch" name="branch" defaultValue={branch?.id}>
              {config.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('messages.statusFilter')} htmlFor="messages-status">
            <Select id="messages-status" name="status" defaultValue={status ?? ''}>
              <option value="">{t('messages.all')}</option>
              {MESSAGE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`messages.statuses.${s}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="secondary">
            <Search className="size-4" aria-hidden="true" />
            {t('sharedScheduling.apply')}
          </Button>
        </form>
      </Card>

      {!list?.messages.length ? (
        <Card>{t('common.states.empty')}</Card>
      ) : (
        <ul className="space-y-3">
          {list.messages.map((message) => (
            <li key={message.id}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-semibold">
                      <Badge tone={TONES[message.status]}>
                        {t(`messages.statuses.${message.status}`)}
                      </Badge>{' '}
                      {t(`messages.templates.${message.template}`)} · {message.customerName}{' '}
                      <span className="font-normal text-fg-muted">{message.phoneMasked}</span>
                    </p>
                    <p className="text-sm text-fg-muted">
                      {message.sentAt
                        ? `${t('messages.sentAt')}: ${time.format(new Date(message.sentAt))}`
                        : `${t('messages.sendAfter')}: ${time.format(new Date(message.sendAfter))}`}
                      {message.attempts ? ` · ${t('messages.attempts')}: ${message.attempts}` : ''}
                      {message.lastError && REASONS.has(message.lastError)
                        ? ` · ${t(`messages.reasons.${message.lastError}`)}`
                        : ''}
                    </p>
                  </div>
                  {message.status === 'queued' && can('message.manage') ? (
                    <CancelMessage branchId={message.branchId} messageId={message.id} />
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex gap-2">
        {after ? (
          <Link className="inline-flex min-h-11 items-center px-3" href={pageHref({})}>
            {t('sharedScheduling.firstPage')}
          </Link>
        ) : null}
        {list?.nextCursor ? (
          <Link
            className="inline-flex min-h-11 items-center px-3"
            href={pageHref({ after: list.nextCursor })}
          >
            {t('sharedScheduling.nextPage')}
          </Link>
        ) : null}
      </div>
    </>
  );
}
