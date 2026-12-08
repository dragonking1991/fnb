import type { BookingLinkView, ModuleAdminView, PermissionKey } from '@fnb/contracts';
import { CalendarCheck, Search, Settings2 } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Button, Card, Field, PageHeader, Select } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { bookingPageUrl, orderWebOrigin } from '@/lib/order-web';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { BookingLinkPanel } from './link-panel';
import { BookingSettingsForm } from './settings-form';

const numberSetting = (settings: Record<string, unknown>, key: string, fallback: number) => {
  const value = settings[key];
  return typeof value === 'number' ? value : fallback;
};

export default async function BookingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  const can = (permission: PermissionKey) => config.permissions.includes(permission);
  if (!can('booking.manage')) notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const branch = config.branches.find((b) => b.id === params.branch) ?? config.branches[0];
  const [link, modules] = await Promise.all([
    branch ? apiFetch<BookingLinkView>(`/v1/branches/${branch.id}/booking-link`) : null,
    can('module.configure') ? apiFetch<ModuleAdminView[]>('/v1/settings/modules') : null,
  ]);
  const settings = modules?.find((m) => m.key === 'online_booking')?.settings;
  const origin = orderWebOrigin();
  const time = new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const exists = link?.rotatedAt != null;

  return (
    <>
      <PageHeader
        title={t('bookingLink.title')}
        description={t('bookingLink.hint')}
        icon={<CalendarCheck className="size-6" aria-hidden="true" />}
      />

      {config.branches.length > 1 ? (
        <Card className="mb-5">
          <form className="flex flex-wrap items-end gap-3">
            <Field label={t('common.labels.branch')} htmlFor="booking-branch">
              <Select id="booking-branch" name="branch" defaultValue={branch?.id}>
                {config.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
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
      ) : null}

      {branch && link ? (
        <Card className="mb-5">
          <BookingLinkPanel
            key={`${branch.id}:${link.version}`}
            branchId={branch.id}
            version={exists ? link.version : null}
            enabled={link.enabled}
            url={origin && link.token ? bookingPageUrl(origin, link.token) : null}
            problem={!exists ? null : !origin ? 'noOrigin' : !link.token ? 'unreadable' : null}
            rotatedAt={link.rotatedAt ? time.format(new Date(link.rotatedAt)) : null}
          />
        </Card>
      ) : null}

      {settings ? (
        <Card>
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold">
            <Settings2 className="size-5" aria-hidden="true" />
            {t('bookingLink.settings.title')}
          </h2>
          <p className="mb-3 text-sm text-fg-muted">{t('bookingLink.settings.hint')}</p>
          <BookingSettingsForm
            initial={{
              slotMinutes: numberSetting(settings, 'slotMinutes', 60),
              daysAhead: numberSetting(settings, 'daysAhead', 30),
              minNoticeMinutes: numberSetting(settings, 'minNoticeMinutes', 120),
              maxActivePerPhone: numberSetting(settings, 'maxActivePerPhone', 2),
              dailyLimit: numberSetting(settings, 'dailyLimit', 50),
            }}
          />
        </Card>
      ) : null}
    </>
  );
}
