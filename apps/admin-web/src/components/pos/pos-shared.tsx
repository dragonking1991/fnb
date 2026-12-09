'use client';

import type { TableStatus } from '@fnb/contracts';
import {
  CalendarCheck,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock3,
  Info,
  UtensilsCrossed,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Badge, cx, type Tone } from '@/components/ui';

export type FlashTone = 'success' | 'info' | 'danger';
export interface FlashMessage {
  readonly tone: FlashTone;
  readonly text: string;
}

/** Short-lived status line under the toolbar (role=status, so it is announced). */
export function useFlash(timeoutMs = 6_000) {
  const [message, setMessage] = useState<FlashMessage | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const flash = useCallback(
    (tone: FlashTone, text: string) => {
      window.clearTimeout(timerRef.current);
      setMessage({ tone, text });
      timerRef.current = window.setTimeout(() => setMessage(null), timeoutMs);
    },
    [timeoutMs],
  );
  useEffect(() => () => window.clearTimeout(timerRef.current), []);
  return { message, flash };
}

const FLASH_LOOK: Record<FlashTone, { className: string; icon: ReactNode }> = {
  success: {
    className: 'bg-success-soft text-on-success-soft',
    icon: <CircleCheck className="size-4 shrink-0" aria-hidden="true" />,
  },
  info: {
    className: 'bg-info-soft text-on-info-soft',
    icon: <Info className="size-4 shrink-0" aria-hidden="true" />,
  },
  danger: {
    className: 'bg-danger-soft text-on-danger-soft',
    icon: <CircleAlert className="size-4 shrink-0" aria-hidden="true" />,
  },
};

export function Flash({ message }: { message: FlashMessage | null }) {
  return (
    <div role="status" aria-live="polite" className="min-h-0">
      {message ? (
        <p
          className={cx(
            'flex items-start gap-2 rounded-md px-3 py-2 text-sm font-medium',
            FLASH_LOOK[message.tone].className,
          )}
        >
          {FLASH_LOOK[message.tone].icon}
          {message.text}
        </p>
      ) : null}
    </div>
  );
}

/** Digits only ("150.000 đ" → 150000); empty → 0. */
export function parseVnd(value: string): number {
  const digits = value.replace(/\D/g, '');
  return digits ? Math.min(Number(digits), 1_000_000_000) : 0;
}

const TABLE_LOOK: Record<TableStatus, { tone: Tone; icon: ReactNode }> = {
  available: { tone: 'success', icon: <CircleDashed className="size-3" aria-hidden="true" /> },
  occupied: { tone: 'info', icon: <UtensilsCrossed className="size-3" aria-hidden="true" /> },
  awaiting_payment: { tone: 'warning', icon: <Clock3 className="size-3" aria-hidden="true" /> },
  reserved: { tone: 'reserved', icon: <CalendarCheck className="size-3" aria-hidden="true" /> },
};

export function TableStatusBadge({ status }: { status: TableStatus }) {
  const { t } = useI18n();
  return (
    <Badge tone={TABLE_LOOK[status].tone} icon={TABLE_LOOK[status].icon}>
      {t(`tables.status.${status}`)}
    </Badge>
  );
}

export function newKey(): string {
  return crypto.randomUUID();
}

/**
 * Runs `task` soon after mount (unless `immediate` is false) and then every
 * `ms`. Any change of `trigger` (e.g. a sync delivery) runs it again at once.
 */
export function usePolling(
  task: () => void,
  ms: number,
  {
    enabled = true,
    immediate = true,
    trigger = 0,
  }: { enabled?: boolean; immediate?: boolean; trigger?: number } = {},
) {
  useEffect(() => {
    if (!enabled) return;
    const first = immediate || trigger ? window.setTimeout(task, 0) : undefined;
    const timer = window.setInterval(task, ms);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [enabled, immediate, ms, task, trigger]);
}
