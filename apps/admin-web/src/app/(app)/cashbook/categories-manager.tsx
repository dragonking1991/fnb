'use client';

import type { CashbookCategoryView, CashbookKind } from '@fnb/contracts';
import { Eye, EyeOff, Plus } from 'lucide-react';
import { useState, useTransition } from 'react';
import { createCashbookCategoryAction, updateCashbookCategoryAction } from '@/app/actions/cashbook';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Field, Input, Select } from '@/components/ui';

export function CategoriesManager({ categories }: { categories: readonly CashbookCategoryView[] }) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const report = (result: { ok: boolean; code?: string; reason?: string }) => {
    if (result.ok) return setError(null);
    setError(result.reason ? t(`cashbook.errors.${result.reason}`) : t(`errors.${result.code}`));
  };

  const add = (form: HTMLFormElement) => {
    const data = new FormData(form);
    startTransition(async () => {
      const result = await createCashbookCategoryAction({
        kind: data.get('kind') as CashbookKind,
        name: data.get('name'),
      });
      report(result);
      if (result.ok) form.reset();
    });
  };

  const toggle = (category: CashbookCategoryView) =>
    startTransition(async () => {
      report(
        await updateCashbookCategoryAction(category.id, {
          isActive: !category.isActive,
          version: category.version,
        }),
      );
    });

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          add(event.currentTarget);
        }}
      >
        <Field label={t('cashbook.kind')} htmlFor="category-kind">
          <Select id="category-kind" name="kind" defaultValue="out">
            <option value="out">{t('cashbook.out')}</option>
            <option value="in">{t('cashbook.in')}</option>
          </Select>
        </Field>
        <div className="min-w-56 grow">
          <Field label={t('cashbook.categoryName')} htmlFor="category-name">
            <Input id="category-name" name="name" maxLength={60} required />
          </Field>
        </div>
        <Button type="submit" busy={busy}>
          <Plus className="size-4" aria-hidden="true" />
          {t('cashbook.add')}
        </Button>
      </form>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {categories.length ? (
        <ul className="divide-y divide-line">
          {categories.map((category) => (
            <li key={category.id} className="flex min-h-12 items-center gap-3 py-2">
              <Badge tone={category.kind === 'in' ? 'success' : 'warning'}>
                {t(`cashbook.${category.kind}`)}
              </Badge>
              <span className={category.isActive ? 'grow' : 'grow text-fg-muted line-through'}>
                {category.name}
              </span>
              {!category.isActive ? (
                <span className="text-xs text-fg-muted">{t('cashbook.hidden')}</span>
              ) : null}
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => toggle(category)}
                aria-label={`${t(category.isActive ? 'cashbook.hide' : 'cashbook.show')}: ${category.name}`}
              >
                {category.isActive ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
                {t(category.isActive ? 'cashbook.hide' : 'cashbook.show')}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">{t('cashbook.noCategories')}</p>
      )}
    </div>
  );
}
