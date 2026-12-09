'use client';

import type { ReactNode } from 'react';
import { logoutAction } from '@/app/actions/session';
import { clearCaches } from '@/lib/pos-outbox';

/**
 * Sign-out drops the web POS read caches (menu, floor, tickets) from this
 * browser. Unsent writes stay: they belong to the user and are sent at the
 * next sign-in.
 */
export function LogoutForm({ children }: { children: ReactNode }) {
  return (
    <form
      action={logoutAction}
      className="shrink-0"
      onSubmit={() => {
        try {
          clearCaches(localStorage);
        } catch {
          // Storage may be blocked; sign-out must still go through.
        }
      }}
    >
      {children}
    </form>
  );
}
