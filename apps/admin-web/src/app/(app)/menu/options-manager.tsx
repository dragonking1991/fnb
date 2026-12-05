'use client';

import {
  MENU_LIMITS,
  type MenuAdminOptionGroupView,
  type MenuAdminOptionView,
  type MenuAdminView,
  type ReorderMenuRequest,
} from '@fnb/contracts';
import { formatVnd, pluralKey } from '@fnb/web-kit';
import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  Info,
  Pencil,
  Plus,
  SlidersHorizontal,
  UtensilsCrossed,
} from 'lucide-react';
import { useState } from 'react';
import { reorderMenuAction } from '@/app/actions/menu';
import { Dialog } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { MoveButton, refocusMove, type Step } from '@/components/move-button';
import { Badge, Button, cx } from '@/components/ui';
import { useServerValue } from '@/components/use-server-value';
import { sameOrder, swapWithNeighbour } from '@/lib/reorder';
import { MenuHeader } from './menu-header';
import { ArrangeBar, EmptyList, MenuNotices, MenuToolbar, Note } from './menu-parts';
import { nameMatcher, ruleText, type MenuTab } from './menu-utils';
import { GroupForm, OptionForm } from './option-forms';
import type { MenuDone } from './product-forms';

type Group = MenuAdminOptionGroupView;
type Option = MenuAdminOptionView;

type Open =
  | { readonly kind: 'group-create' }
  | { readonly kind: 'group-edit' | 'option-create'; readonly group: Group }
  | { readonly kind: 'option-edit'; readonly group: Group; readonly option: Option }
  | null;

const { optionGroupsPerTenant, optionsPerGroup } = MENU_LIMITS;

/**
 * Requests that save a new order. The API takes one group's options per
 * request, so the groups' own order rides along with the first of them.
 */
function orderRequests(before: readonly Group[], after: readonly Group[]): ReorderMenuRequest[] {
  const optionsBefore = new Map(before.map((g) => [g.id, g.options]));
  const optionGroupIds = sameOrder(before, after) ? null : after.map((g) => g.id);
  const moved = after.filter((g) => !sameOrder(optionsBefore.get(g.id) ?? [], g.options));
  if (moved.length === 0) return optionGroupIds ? [{ optionGroupIds }] : [];
  return moved.map((g, i) => ({
    ...(i === 0 && optionGroupIds ? { optionGroupIds } : {}),
    optionIds: g.options.map((o) => o.id),
  }));
}

export function OptionsManager({
  tabs,
  menu: serverMenu,
}: {
  tabs: readonly MenuTab[];
  menu: MenuAdminView;
}) {
  const { t, locale } = useI18n();
  const [menu, setMenu] = useServerValue(serverMenu);
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  /** Unsaved display order of the groups, and of the options in each, while rearranging. */
  const [draft, setDraft] = useState<readonly Group[] | null>(null);
  const [saving, setSaving] = useState(false);

  const canEdit = menu.canManageCatalog;
  const arranging = draft !== null;
  const groups = draft ?? menu.optionGroups;
  const matches = nameMatcher(query);
  const searching = query.trim() !== '';
  const shownGroup = (g: Group) => showHidden || g.isActive;
  const shownOption = (o: Option) => showHidden || o.isActive;
  const activeGroups = menu.optionGroups.filter((g) => g.isActive).length;
  const hiddenCount = menu.optionGroups.reduce(
    (sum, g) => sum + (g.isActive ? 0 : 1) + g.options.filter((o) => !o.isActive).length,
    0,
  );
  const groupsFull = menu.optionGroups.length >= optionGroupsPerTenant;
  const canArrange =
    canEdit &&
    (menu.optionGroups.length > 1 || menu.optionGroups.some((g) => g.options.length > 1));

  const show = (next: Open) => {
    setNotice(null);
    setError(null);
    setOpen(next);
  };
  const close = () => setOpen(null);
  const applied: MenuDone = (next, text) => {
    setMenu(next);
    setOpen(null);
    setNotice(text);
  };

  const startArranging = () => {
    setNotice(null);
    setError(null);
    setQuery('');
    setDraft(menu.optionGroups);
  };
  const moveGroup = (group: Group, step: Step) => {
    if (!draft) return;
    const next = swapWithNeighbour(draft, group.id, step, shownGroup);
    if (!next) return;
    setDraft(next);
    refocusMove(`group-${group.id}`, step);
  };
  const moveOption = (group: Group, option: Option, step: Step) => {
    if (!draft) return;
    const options = swapWithNeighbour(group.options, option.id, step, shownOption);
    if (!options) return;
    setDraft(draft.map((g) => (g.id === group.id ? { ...g, options } : g)));
    refocusMove(`option-${option.id}`, step);
  };
  const saveOrder = async () => {
    if (!draft) return;
    const requests = orderRequests(menu.optionGroups, draft);
    if (requests.length === 0) {
      setDraft(null);
      return;
    }
    setSaving(true);
    setError(null);
    for (const request of requests) {
      const result = await reorderMenuAction(request);
      if (!result.ok) {
        // The draft stays; what was saved already drops out of the next try.
        setSaving(false);
        setError(t(`errors.${result.code}`));
        return;
      }
      setMenu(result.data);
    }
    setSaving(false);
    setDraft(null);
    setNotice(t('menu.arrange.saved'));
  };

  const shownGroups = groups.filter(shownGroup);
  const cards = shownGroups.flatMap((group, index) => {
    const options = group.options.filter(shownOption);
    if (!searching || matches(group.name)) return [{ group, index, options }];
    const found = options.filter((o) => matches(o.name));
    return found.length > 0 ? [{ group, index, options: found }] : [];
  });

  return (
    <>
      <MenuHeader
        tabs={tabs}
        current="options"
        actions={
          canEdit && !arranging ? (
            <Button onClick={() => show({ kind: 'group-create' })} disabled={groupsFull}>
              <Plus className="size-4" aria-hidden="true" />
              {t('menu.addGroup')}
            </Button>
          ) : undefined
        }
      />

      {!canEdit ? <Note tone="info">{t('menu.readOnly')}</Note> : null}

      {menu.optionGroups.length > 0 ? (
        <MenuToolbar
          query={query}
          onQuery={setQuery}
          placeholder={t('menu.groups.searchPlaceholder')}
          stats={[t(pluralKey(locale, 'menu.stats.groups', activeGroups), { count: activeGroups })]}
          hiddenCount={hiddenCount}
          showHidden={showHidden}
          onShowHidden={setShowHidden}
          arranging={arranging}
          canArrange={canArrange}
          onArrange={startArranging}
        />
      ) : null}

      {arranging ? (
        <ArrangeBar
          saving={saving}
          onCancel={() => {
            setDraft(null);
            setError(null);
          }}
          onSave={saveOrder}
        />
      ) : null}

      <MenuNotices notice={notice} error={error} />
      {canEdit && !arranging && groupsFull ? (
        <Note tone="warning">{t('menu.groupForm.limit', { limit: optionGroupsPerTenant })}</Note>
      ) : null}

      {menu.optionGroups.length === 0 ? (
        <section className="flex flex-col items-center rounded-lg border border-dashed border-line-strong/50 bg-surface px-6 py-12 text-center">
          <span className="mb-4 inline-flex rounded-full bg-primary-soft p-4 text-on-primary-soft">
            <SlidersHorizontal className="size-8" aria-hidden="true" />
          </span>
          <h2 className="text-lg font-bold text-fg">{t('menu.groups.empty.title')}</h2>
          <p className="mt-1 max-w-lg text-sm text-fg-muted">
            {t(canEdit ? 'menu.groups.empty.description' : 'menu.groups.empty.readOnly')}
          </p>
          {canEdit ? (
            <Button className="mt-6" onClick={() => show({ kind: 'group-create' })}>
              <Plus className="size-4" aria-hidden="true" />
              {t('menu.addGroup')}
            </Button>
          ) : null}
        </section>
      ) : cards.length === 0 ? (
        <EmptyList>
          {searching ? t('menu.noResults', { query: query.trim() }) : t('menu.allHidden')}
        </EmptyList>
      ) : (
        <div className="space-y-4">
          {cards.map(({ group, index, options }) => (
            <GroupCard
              key={group.id}
              group={group}
              options={options}
              first={index === 0}
              last={index === shownGroups.length - 1}
              arranging={arranging}
              canEdit={canEdit}
              onEdit={() => show({ kind: 'group-edit', group })}
              onAddOption={() => show({ kind: 'option-create', group })}
              onEditOption={(option) => show({ kind: 'option-edit', group, option })}
              onMoveGroup={(step) => moveGroup(group, step)}
              onMoveOption={(option, step) => moveOption(group, option, step)}
            />
          ))}
        </div>
      )}

      <Dialog
        open={open?.kind === 'group-create' || open?.kind === 'group-edit'}
        onClose={close}
        size={open?.kind === 'group-create' ? 'lg' : 'md'}
        icon={
          open?.kind === 'group-edit' ? (
            <Pencil className="size-5" aria-hidden="true" />
          ) : (
            <SlidersHorizontal className="size-5" aria-hidden="true" />
          )
        }
        title={
          open?.kind === 'group-edit'
            ? t('menu.groupForm.editTitle', { name: open.group.name })
            : t('menu.groupForm.createTitle')
        }
      >
        {open?.kind === 'group-create' || open?.kind === 'group-edit' ? (
          <GroupForm
            group={open.kind === 'group-edit' ? open.group : null}
            onCancel={close}
            onDone={applied}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={open?.kind === 'option-create' || open?.kind === 'option-edit'}
        onClose={close}
        size="sm"
        icon={
          open?.kind === 'option-edit' ? (
            <Pencil className="size-5" aria-hidden="true" />
          ) : (
            <Plus className="size-5" aria-hidden="true" />
          )
        }
        title={
          open?.kind === 'option-edit'
            ? t('menu.optionForm.editTitle', { name: open.option.name })
            : open?.kind === 'option-create'
              ? t('menu.optionForm.createTitle', { group: open.group.name })
              : ''
        }
      >
        {open?.kind === 'option-create' || open?.kind === 'option-edit' ? (
          <OptionForm
            group={open.group}
            option={open.kind === 'option-edit' ? open.option : null}
            onCancel={close}
            onDone={applied}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function GroupCard({
  group,
  options,
  first,
  last,
  arranging,
  canEdit,
  onEdit,
  onAddOption,
  onEditOption,
  onMoveGroup,
  onMoveOption,
}: {
  group: Group;
  /** Its options as listed (search and the "show hidden" switch applied). */
  options: readonly Option[];
  /** At either end of the listed groups. */
  first: boolean;
  last: boolean;
  arranging: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onAddOption: () => void;
  onEditOption: (option: Option) => void;
  onMoveGroup: (step: Step) => void;
  onMoveOption: (option: Option, step: Step) => void;
}) {
  const { t, locale } = useI18n();
  const headingId = `group-${group.id}`;
  const full = group.options.length >= optionsPerGroup;
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-lg border border-line bg-surface shadow-sm"
    >
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
            <h2
              id={headingId}
              className={cx(
                'min-w-0 font-semibold wrap-break-word',
                group.isActive ? 'text-fg' : 'text-fg-muted',
              )}
            >
              {group.name}
            </h2>
            <Badge tone={group.minSelect > 0 ? 'primary' : 'neutral'}>{ruleText(t, group)}</Badge>
            {!group.isActive ? (
              <Badge tone="neutral" icon={<EyeOff className="size-3" aria-hidden="true" />}>
                {t('menu.hidden')}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-muted">
            <UtensilsCrossed className="size-3.5 shrink-0" aria-hidden="true" />
            {group.productCount > 0
              ? t(pluralKey(locale, 'menu.groups.usedBy', group.productCount), {
                  count: group.productCount,
                })
              : t('menu.groups.unused')}
          </p>
        </div>
        {arranging ? (
          <div className="flex gap-1">
            <MoveButton
              moveKey={`group-${group.id}`}
              step={-1}
              icon={ChevronUp}
              label={t('menu.groups.moveUp', { name: group.name })}
              disabled={first}
              onMove={() => onMoveGroup(-1)}
            />
            <MoveButton
              moveKey={`group-${group.id}`}
              step={1}
              icon={ChevronDown}
              label={t('menu.groups.moveDown', { name: group.name })}
              disabled={last}
              onMove={() => onMoveGroup(1)}
            />
          </div>
        ) : canEdit ? (
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="ghost"
              className="min-h-9 px-3"
              disabled={full}
              aria-label={t('menu.groups.addOptionTo', { name: group.name })}
              onClick={onAddOption}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t('menu.groups.addOption')}
            </Button>
            <Button
              variant="ghost"
              className="min-h-9 px-2.5"
              aria-label={t('menu.groups.edit', { name: group.name })}
              title={t('menu.groups.edit', { name: group.name })}
              onClick={onEdit}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </header>
      {options.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-fg-muted">{t('menu.groups.noOptions')}</p>
      ) : (
        <ul className="divide-y divide-line">
          {options.map((option, position) => (
            <li key={option.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <p className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  className={cx(
                    'text-sm wrap-break-word',
                    option.isActive ? 'font-medium text-fg' : 'text-fg-muted',
                  )}
                >
                  {option.name}
                </span>
                {!option.isActive ? (
                  <Badge tone="neutral" icon={<EyeOff className="size-3" aria-hidden="true" />}>
                    {t('menu.hidden')}
                  </Badge>
                ) : null}
              </p>
              <div className="flex shrink-0 items-center gap-3">
                <span className="text-sm text-fg-muted tabular-nums">
                  {option.priceVnd > 0
                    ? t('menu.groups.extra', { price: formatVnd(locale, option.priceVnd) })
                    : t('menu.groups.free')}
                </span>
                {arranging ? (
                  <div className="flex gap-1">
                    <MoveButton
                      moveKey={`option-${option.id}`}
                      step={-1}
                      icon={ChevronUp}
                      label={t('menu.groups.moveUp', { name: option.name })}
                      disabled={position === 0}
                      onMove={() => onMoveOption(option, -1)}
                    />
                    <MoveButton
                      moveKey={`option-${option.id}`}
                      step={1}
                      icon={ChevronDown}
                      label={t('menu.groups.moveDown', { name: option.name })}
                      disabled={position === options.length - 1}
                      onMove={() => onMoveOption(option, 1)}
                    />
                  </div>
                ) : canEdit ? (
                  <Button
                    variant="ghost"
                    className="min-h-9 px-2.5"
                    aria-label={t('menu.groups.editOption', { name: option.name })}
                    title={t('menu.groups.editOption', { name: option.name })}
                    onClick={() => onEditOption(option)}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canEdit && !arranging && full ? (
        <p className="flex items-center gap-1.5 border-t border-line px-4 py-2 text-xs text-fg-muted">
          <Info className="size-3.5 shrink-0" aria-hidden="true" />
          {t('menu.optionForm.limit', { limit: optionsPerGroup })}
        </p>
      ) : null}
    </section>
  );
}
