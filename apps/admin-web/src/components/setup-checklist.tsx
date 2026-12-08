import type {
  AppConfig,
  DeviceView,
  FloorView,
  MenuAdminView,
  PayoutAccountView,
  StaffMemberView,
} from '@fnb/contracts';
import { ArrowRight, CircleCheck, CircleDashed, ListChecks, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { Card } from '@/components/ui';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/server-context';

type Step = { route: string; label: string; hint: string; done: boolean | null };

export async function SetupChecklist({ config }: { config: AppConfig }) {
  const { t } = await getI18n();
  const canOpen = (route: string) => config.nav.some((entry) => entry.route === route);
  async function check(
    route: string,
    label: string,
    hint: string,
    test: () => boolean | Promise<boolean>,
  ): Promise<Step | null> {
    if (!canOpen(route)) return null;
    try {
      return { route, label, hint, done: await test() };
    } catch (error) {
      if (!(error instanceof ApiProblem)) throw error;
      return { route, label, hint, done: null };
    }
  }
  const steps = (
    await Promise.all([
      check('/branches', 'setup.branches', 'setup.branchesHint', () => config.branches.length > 0),
      config.permissions.includes('menu.manage')
        ? check('/menu', 'setup.menu', 'setup.menuHint', async () => {
            const menu = await apiFetch<MenuAdminView>('/v1/menu');
            return menu.categories.some(
              (category) =>
                category.isActive &&
                menu.products.some(
                  (product) => product.categoryId === category.id && product.isActive,
                ),
            );
          })
        : null,
      check('/tables', 'setup.tables', 'setup.tablesHint', async () => {
        if (config.branches.length === 0) return false;
        const floors = await Promise.all(
          config.branches.map((branch) => apiFetch<FloorView>(`/v1/branches/${branch.id}/floor`)),
        );
        const qr = config.modules.some((module) => module.key === 'qr_ordering');
        return floors.every(
          (floor) =>
            floor.tables.some((table) => table.isActive) &&
            (!qr ||
              floor.tables.filter((table) => table.isActive).every((table) => table.qrPrintable)),
        );
      }),
      check('/staff', 'setup.staff', 'setup.staffHint', async () => {
        const staff = await apiFetch<StaffMemberView[]>('/v1/staff');
        return staff.some((member) => member.id !== config.user.id && member.status === 'active');
      }),
      config.modules.some((module) => module.key === 'vietqr')
        ? check('/settings/bank-accounts', 'setup.payments', 'setup.paymentsHint', async () => {
            const accounts = await apiFetch<PayoutAccountView[]>('/v1/payout-accounts');
            return accounts.some((account) => account.state === 'live' && account.inUse);
          })
        : check('/devices', 'setup.register', 'setup.registerHint', async () => {
            const devices = await apiFetch<DeviceView[]>('/v1/devices');
            return devices.some((device) => device.status === 'active' && device.kind === 'pos');
          }),
    ])
  ).filter((step): step is Step => step !== null);
  if (steps.length === 0) return null;
  const completed = steps.filter((step) => step.done === true).length;
  const percent = Math.round((completed / steps.length) * 100);
  return (
    <Card className="mb-6">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <ListChecks className="size-5 text-primary" aria-hidden="true" />
        {t('setup.title')}
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        {t('setup.progress', { completed, total: steps.length, percent })}
      </p>
      <progress
        aria-label={t('setup.title')}
        value={completed}
        max={steps.length}
        className="my-3 h-2 w-full accent-primary"
      />
      <p className="mb-3 text-xs text-fg-muted">{t('setup.scope')}</p>
      <ol className="grid gap-2 sm:grid-cols-2">
        {steps.map((step) => (
          <li key={step.route}>
            <Link
              href={step.route}
              className="flex min-h-12 items-center gap-3 rounded-md border border-line p-3 hover:bg-surface-muted"
            >
              {step.done === null ? (
                <TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden="true" />
              ) : step.done ? (
                <CircleCheck className="size-5 shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <CircleDashed className="size-5 shrink-0 text-fg-muted" aria-hidden="true" />
              )}
              <span className="flex-1">
                <span className="block text-sm font-medium">
                  {t(step.label)}{' '}
                  <span className="sr-only">
                    {t(
                      step.done === null
                        ? 'setup.unavailable'
                        : step.done
                          ? 'setup.done'
                          : 'setup.pending',
                    )}
                  </span>
                </span>
                <span className="block text-xs text-fg-muted">
                  {t(step.done === null ? 'setup.unavailable' : step.hint)}
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}
