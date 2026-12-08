'use client';

import type { NavItemDto } from '@fnb/contracts';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Dialog, DialogBody } from '@/components/dialog';
import { Icon } from '@/components/icons';
import { useI18n } from '@/components/i18n-provider';

function searchText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();
}

/** Uses the same permission-filtered navigation as the sidebar. */
export function CommandPalette({ nav }: { nav: readonly NavItemDto[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const searchId = useId();
  const matches = nav.filter((item) => searchText(t(item.labelKey)).includes(searchText(query)));

  useEffect(() => {
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'k' ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.repeat ||
        event.isComposing ||
        document.querySelector('dialog[open]')
      ) {
        return;
      }
      event.preventDefault();
      setQuery('');
      setOpen(true);
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  function moveFocus(event: KeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      return;
    }
    const links = [...(resultsRef.current?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [])];
    if (links.length === 0) return;
    if (event.key === 'Enter' && event.target === inputRef.current) {
      event.preventDefault();
      links[0]?.click();
      return;
    }
    const current = links.findIndex((link) => link === document.activeElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = (current + 1) % links.length;
        break;
      case 'ArrowUp':
        if (current === 0) {
          event.preventDefault();
          inputRef.current?.focus();
          return;
        }
        next = current < 0 ? links.length - 1 : current - 1;
        break;
      case 'Home':
      case 'End':
        if (current < 0) return;
        next = event.key === 'Home' ? 0 : links.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    links[next]?.focus();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
        aria-label={t('commandPalette.open')}
        title={t('commandPalette.open')}
        aria-keyshortcuts="Control+k Meta+k"
        className="inline-flex h-11 max-w-full min-w-11 shrink-0 items-center justify-center gap-2 rounded-md border border-line px-3 text-sm whitespace-nowrap text-fg-muted hover:bg-surface-muted hover:text-fg"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="hidden min-w-0 truncate md:block">{t('common.actions.search')}</span>
        <kbd className="hidden shrink-0 text-xs xl:inline">Ctrl / ⌘ K</kbd>
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('commandPalette.title')}
        description={t('commandPalette.hint')}
        icon={<Search className="size-5" />}
      >
        <DialogBody>
          <label htmlFor={searchId} className="sr-only">
            {t('commandPalette.search')}
          </label>
          <input
            ref={inputRef}
            id={searchId}
            data-autofocus
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={moveFocus}
            placeholder={t('commandPalette.search')}
            className="min-h-12 w-full rounded-md border border-line bg-surface px-3 text-fg outline-none focus:border-primary"
          />
          <nav ref={resultsRef} aria-label={t('commandPalette.results')}>
            {matches.map((item) => (
              <Link
                key={item.route}
                href={item.route}
                onClick={() => setOpen(false)}
                onKeyDown={moveFocus}
                className="flex min-h-12 items-center gap-3 rounded-md px-3 text-sm hover:bg-surface-muted focus:bg-primary-soft focus:text-on-primary-soft focus:outline-none"
              >
                <Icon name={item.icon} />
                {t(item.labelKey)}
              </Link>
            ))}
            {matches.length === 0 ? (
              <p role="status" className="px-3 py-4 text-sm text-fg-muted">
                {t('commandPalette.empty')}
              </p>
            ) : null}
          </nav>
        </DialogBody>
      </Dialog>
    </>
  );
}
