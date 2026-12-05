'use client';

import {
  MENU_LIMITS,
  nameKey,
  type MenuAdminOptionGroupView,
  type MenuAdminOptionView,
} from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import { Eye, Plus, Save, Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import {
  createOptionAction,
  createOptionGroupAction,
  updateOptionAction,
  updateOptionGroupAction,
} from '@/app/actions/menu';
import { DialogBody, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input } from '@/components/ui';
import { FormFooter, PriceInput, SwitchField } from './form-parts';
import { amountText, fieldError, parseVnd, ruleText } from './menu-utils';
import type { MenuDone } from './product-forms';

const SAVE_ICON = <Save className="size-4" aria-hidden="true" />;
const ADD_ICON = <Plus className="size-4" aria-hidden="true" />;
const { selectMax: SELECT_MAX, optionPriceMax: OPTION_PRICE_MAX, optionsPerGroup } = MENU_LIMITS;

/** "Pick at least / at most" as typed; null unless 0 ≤ min ≤ max, 1 ≤ max ≤ the cap. */
function parseRange(min: string, max: string): { minSelect: number; maxSelect: number } | null {
  if (!/^\d{1,2}$/u.test(min.trim()) || !/^\d{1,2}$/u.test(max.trim())) return null;
  const minSelect = Number(min);
  const maxSelect = Number(max);
  return maxSelect >= 1 && maxSelect <= SELECT_MAX && minSelect <= maxSelect
    ? { minSelect, maxSelect }
    : null;
}

/** An option's extra price as typed: empty means no extra charge. */
const parseExtra = (text: string): number | null =>
  text.trim() === '' ? 0 : parseVnd(text, OPTION_PRICE_MAX);

type GroupErrors = { name?: string; range?: string; options?: string; form?: string };
type Row = { readonly key: number; readonly name: string; readonly price: string };

const rowId = (key: number) => `group-option-${key}`;
const focusRow = (key: number | undefined) =>
  requestAnimationFrame(() => {
    if (key !== undefined) document.getElementById(rowId(key))?.focus();
  });

export function GroupForm({
  group,
  onCancel,
  onDone,
}: {
  /** null: new group, created together with its options. */
  group: MenuAdminOptionGroupView | null;
  onCancel: () => void;
  onDone: MenuDone;
}) {
  const { t, locale } = useI18n();
  const [name, setName] = useState(group?.name ?? '');
  const [min, setMin] = useState(String(group?.minSelect ?? 0));
  const [max, setMax] = useState(String(group?.maxSelect ?? 1));
  const [isActive, setIsActive] = useState(group?.isActive ?? true);
  const [rows, setRows] = useState<readonly Row[]>([
    { key: 0, name: '', price: '' },
    { key: 1, name: '', price: '' },
  ]);
  const nextKeyRef = useRef(rows.length);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<GroupErrors>({});
  const [busy, setBusy] = useState(false);
  const range = parseRange(min, max);
  const activeOptions = group?.options.filter((o) => o.isActive).length ?? 0;
  const priceMax = formatVnd(locale, OPTION_PRICE_MAX);

  const editRow = (key: number, change: Partial<Omit<Row, 'key'>>) =>
    setRows((list) => list.map((row) => (row.key === key ? { ...row, ...change } : row)));
  const addRow = () => {
    const key = nextKeyRef.current++;
    setRows((list) => [...list, { key, name: '', price: '' }]);
    focusRow(key);
  };
  const removeRow = (index: number) => {
    const next = rows.filter((_, i) => i !== index);
    setRows(next);
    focusRow(next[Math.min(index, next.length - 1)]?.key);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const nextName = name.trim();
    const problems: GroupErrors = nextName ? {} : { name: t('menu.groupForm.nameRequired') };
    if (!range) problems.range = t('menu.groupForm.rangeInvalid', { max: SELECT_MAX });

    // New groups: rows left completely blank are skipped.
    const filled = group ? [] : rows.filter((r) => r.name.trim() !== '' || r.price.trim() !== '');
    const badRows: Record<number, string> = {};
    const seen = new Set<string>();
    const options = filled.map((row) => {
      const rowName = row.name.trim();
      const priceVnd = parseExtra(row.price);
      if (!rowName) badRows[row.key] = t('menu.groupForm.rowNameRequired');
      else if (seen.has(nameKey(rowName))) badRows[row.key] = t('menu.groupForm.duplicateNames');
      else if (priceVnd === null)
        badRows[row.key] = t('menu.groupForm.rowPriceInvalid', { max: priceMax });
      seen.add(nameKey(rowName));
      return { name: rowName, priceVnd: priceVnd ?? 0 };
    });
    if (!group && filled.length === 0) problems.options = t('menu.groupForm.optionsRequired');

    // Like the server: a group never asks for more options than it has in use.
    const available = group ? activeOptions : options.length;
    const raised = group ? (range?.minSelect ?? 0) > group.minSelect : true;
    if (range && raised && range.minSelect > available && (group || options.length > 0)) {
      problems.range = t('menu.groupForm.minAboveOptions', {
        count: available,
        min: range.minSelect,
      });
    }
    setRowErrors(badRows);
    if (Object.keys(problems).length > 0 || Object.keys(badRows).length > 0 || !range) {
      setErrors(problems);
      return;
    }

    let changes: Record<string, unknown> | null = null;
    if (group) {
      changes = {
        ...(nextName !== group.name ? { name: nextName } : {}),
        ...(range.minSelect !== group.minSelect ? { minSelect: range.minSelect } : {}),
        ...(range.maxSelect !== group.maxSelect ? { maxSelect: range.maxSelect } : {}),
        ...(isActive !== group.isActive ? { isActive } : {}),
      };
      if (Object.keys(changes).length === 0) {
        onCancel();
        return;
      }
    }
    setBusy(true);
    setErrors({});
    const result = group
      ? await updateOptionGroupAction(group.id, changes)
      : await createOptionGroupAction({ name: nextName, ...range, options });
    setBusy(false);
    if (result.ok) {
      onDone(
        result.data,
        t(group ? 'menu.groupForm.saved' : 'menu.groupForm.created', { name: nextName }),
      );
      return;
    }
    const minProblem = fieldError(result, 'minSelect');
    if (result.code === 'option_group_name_taken') {
      setErrors({ name: t('errors.option_group_name_taken') });
    } else if (result.code === 'limit_reached') {
      setErrors({
        form: t('menu.groupForm.limit', {
          limit: result.detail?.limit ?? MENU_LIMITS.optionGroupsPerTenant,
        }),
      });
    } else if (minProblem === 'min_above_options') {
      setErrors({
        range: t('menu.groupForm.minAboveOptions', { count: available, min: range.minSelect }),
      });
    } else if (minProblem === 'too_many_required') {
      setErrors({ range: t('menu.groupForm.tooManyRequired') });
    } else if (minProblem === 'min_above_max') {
      setErrors({ range: t('menu.groupForm.rangeInvalid', { max: SELECT_MAX }) });
    } else if (fieldError(result, 'options') === 'duplicate_names') {
      setErrors({ options: t('menu.groupForm.duplicateNames') });
    } else {
      setErrors({ form: t(`errors.${result.code}`) });
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        <Field
          label={t('menu.groupForm.name')}
          htmlFor="group-name"
          hint={t('menu.groupForm.nameHint')}
          error={errors.name}
        >
          <Input
            id="group-name"
            data-autofocus
            required
            maxLength={60}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-4">
            <Field
              label={t('menu.groupForm.min')}
              htmlFor="group-min"
              hint={t('menu.groupForm.minHint')}
            >
              <Input
                id="group-min"
                type="number"
                inputMode="numeric"
                min={0}
                max={SELECT_MAX}
                step={1}
                required
                aria-invalid={errors.range ? true : undefined}
                aria-describedby="group-range-status"
                value={min}
                onChange={(event) => setMin(event.target.value)}
              />
            </Field>
            <Field label={t('menu.groupForm.max')} htmlFor="group-max">
              <Input
                id="group-max"
                type="number"
                inputMode="numeric"
                min={1}
                max={SELECT_MAX}
                step={1}
                required
                aria-invalid={errors.range ? true : undefined}
                aria-describedby="group-range-status"
                value={max}
                onChange={(event) => setMax(event.target.value)}
              />
            </Field>
          </div>
          <div id="group-range-status">
            {errors.range ? (
              <p role="alert" className="text-sm text-danger">
                {errors.range}
              </p>
            ) : range ? (
              <p
                aria-live="polite"
                className="flex items-center gap-2 rounded-md bg-surface-muted px-3 py-2 text-sm text-fg"
              >
                <Eye className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                {t('menu.groupForm.summary', { rule: ruleText(t, range) })}
              </p>
            ) : null}
          </div>
        </div>

        {group ? (
          <SwitchField
            label={t('menu.groupForm.active')}
            hint={t('menu.groupForm.activeHint')}
            checked={isActive}
            onChange={setIsActive}
          />
        ) : (
          <fieldset aria-describedby="group-options-hint">
            <legend className="flex w-full items-center justify-between gap-2 text-sm font-medium text-fg">
              {t('menu.groupForm.options')}
              <span className="text-xs font-normal text-fg-muted tabular-nums">
                {rows.length}/{optionsPerGroup}
              </span>
            </legend>
            <p id="group-options-hint" className="mt-0.5 text-xs text-fg-muted">
              {t('menu.groupForm.optionsHint')}
            </p>
            <ol className="mt-3 space-y-2">
              {rows.map((row, index) => {
                const position = index + 1;
                const error = rowErrors[row.key];
                const errorId = `${rowId(row.key)}-error`;
                return (
                  <li key={row.key}>
                    <div className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-3 w-5 shrink-0 text-right text-xs font-semibold text-fg-muted tabular-nums"
                      >
                        {position}
                      </span>
                      <Input
                        id={rowId(row.key)}
                        maxLength={60}
                        autoComplete="off"
                        aria-label={t('menu.groupForm.optionName', { index: position })}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? errorId : undefined}
                        placeholder={t('menu.groupForm.optionPlaceholder')}
                        value={row.name}
                        onChange={(event) => editRow(row.key, { name: event.target.value })}
                        className="min-w-0 flex-1"
                      />
                      <div className="w-32 shrink-0 sm:w-36">
                        <PriceInput
                          max={OPTION_PRICE_MAX}
                          placeholder="0"
                          aria-label={t('menu.groupForm.optionPrice', { index: position })}
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? errorId : undefined}
                          value={row.price}
                          onChange={(price) => editRow(row.key, { price })}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        className="shrink-0 px-3"
                        disabled={rows.length === 1}
                        aria-label={t('menu.groupForm.removeRow', { index: position })}
                        title={t('menu.groupForm.removeRow', { index: position })}
                        onClick={() => removeRow(index)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                    {error ? (
                      <p id={errorId} role="alert" className="mt-1 pl-7 text-sm text-danger">
                        {error}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ol>
            <div className="mt-3 flex flex-wrap items-center gap-3 pl-7">
              <Button
                type="button"
                variant="secondary"
                className="min-h-9 px-3"
                disabled={rows.length >= optionsPerGroup}
                onClick={addRow}
              >
                <Plus className="size-4" aria-hidden="true" />
                {t('menu.groupForm.addRow')}
              </Button>
              {rows.length >= optionsPerGroup ? (
                <span className="text-xs text-fg-muted">
                  {t('menu.groupForm.rowsLimit', { limit: optionsPerGroup })}
                </span>
              ) : null}
            </div>
            {errors.options ? (
              <p role="alert" className="mt-2 text-sm text-danger">
                {errors.options}
              </p>
            ) : null}
          </fieldset>
        )}
      </DialogBody>
      <FormFooter
        busy={busy}
        onCancel={onCancel}
        submitIcon={group ? SAVE_ICON : ADD_ICON}
        submitLabel={t(group ? 'common.actions.save' : 'menu.groupForm.create')}
      />
    </form>
  );
}

type OptionErrors = { name?: string; price?: string; active?: string; form?: string };

export function OptionForm({
  group,
  option,
  onCancel,
  onDone,
}: {
  group: MenuAdminOptionGroupView;
  /** null: new option at the end of the group. */
  option: MenuAdminOptionView | null;
  onCancel: () => void;
  onDone: MenuDone;
}) {
  const { t, locale } = useI18n();
  const [name, setName] = useState(option?.name ?? '');
  const [price, setPrice] = useState(() => (option ? amountText(locale, option.priceVnd) : ''));
  const [isActive, setIsActive] = useState(option?.isActive ?? true);
  const [errors, setErrors] = useState<OptionErrors>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const nextName = name.trim();
    const priceVnd = parseExtra(price);
    const left = group.options.filter((o) => o.isActive && o.id !== option?.id).length;
    const problems: OptionErrors = {
      ...(nextName ? {} : { name: t('menu.optionForm.nameRequired') }),
      ...(priceVnd === null
        ? { price: t('menu.optionForm.priceInvalid', { max: formatVnd(locale, OPTION_PRICE_MAX) }) }
        : {}),
      // Hiding it must leave the group enough options for its minimum.
      ...(option?.isActive && !isActive && left < group.minSelect
        ? { active: t('menu.optionForm.lastActive') }
        : {}),
    };
    if (Object.keys(problems).length > 0 || priceVnd === null) {
      setErrors(problems);
      return;
    }
    let changes: Record<string, unknown> | null = null;
    if (option) {
      changes = {
        ...(nextName !== option.name ? { name: nextName } : {}),
        ...(priceVnd !== option.priceVnd ? { priceVnd } : {}),
        ...(isActive !== option.isActive ? { isActive } : {}),
      };
      if (Object.keys(changes).length === 0) {
        onCancel();
        return;
      }
    }
    setBusy(true);
    setErrors({});
    const result = option
      ? await updateOptionAction(group.id, option.id, changes)
      : await createOptionAction(group.id, { name: nextName, priceVnd });
    setBusy(false);
    if (result.ok) {
      onDone(
        result.data,
        t(option ? 'menu.optionForm.saved' : 'menu.optionForm.created', { name: nextName }),
      );
    } else if (result.code === 'option_name_taken') {
      setErrors({ name: t('errors.option_name_taken') });
    } else if (result.code === 'limit_reached') {
      setErrors({
        form: t('menu.optionForm.limit', { limit: result.detail?.limit ?? optionsPerGroup }),
      });
    } else if (fieldError(result, 'isActive') === 'min_above_options') {
      setErrors({ active: t('menu.optionForm.lastActive') });
    } else {
      setErrors({ form: t(`errors.${result.code}`) });
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        <Field
          label={t('menu.optionForm.name')}
          htmlFor="option-name"
          hint={t('menu.optionForm.nameHint')}
          error={errors.name}
        >
          <Input
            id="option-name"
            data-autofocus
            required
            maxLength={60}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field
          label={t('menu.optionForm.price')}
          htmlFor="option-price"
          hint={t('menu.optionForm.priceHint')}
          error={errors.price}
        >
          <PriceInput
            id="option-price"
            max={OPTION_PRICE_MAX}
            placeholder="0"
            aria-invalid={errors.price ? true : undefined}
            value={price}
            onChange={setPrice}
          />
        </Field>
        {option ? (
          <div className="space-y-2">
            <SwitchField
              label={t('menu.optionForm.active')}
              hint={t('menu.optionForm.activeHint')}
              checked={isActive}
              onChange={setIsActive}
            />
            {errors.active ? (
              <p role="alert" className="text-sm text-danger">
                {errors.active}
              </p>
            ) : null}
          </div>
        ) : null}
      </DialogBody>
      <FormFooter
        busy={busy}
        onCancel={onCancel}
        submitIcon={option ? SAVE_ICON : ADD_ICON}
        submitLabel={t(option ? 'common.actions.save' : 'menu.optionForm.create')}
      />
    </form>
  );
}
