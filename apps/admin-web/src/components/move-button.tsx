'use client';

import type { LucideIcon } from 'lucide-react';
import { Button } from './ui';

export type Step = -1 | 1;

/** Moved items change place in the DOM and lose focus; put it back on the same arrow. */
export function refocusMove(key: string, step: Step) {
  requestAnimationFrame(() => {
    const find = (s: Step) =>
      document.querySelector<HTMLButtonElement>(`[data-move="${CSS.escape(`${key}:${s}`)}"]`);
    const same = find(step);
    (same && !same.disabled ? same : find(step === 1 ? -1 : 1))?.focus();
  });
}

/** Arrow button of the "arrange" mode; `moveKey` identifies the item for {@link refocusMove}. */
export function MoveButton({
  moveKey,
  step,
  icon: MoveIcon,
  label,
  disabled,
  onMove,
}: {
  moveKey: string;
  step: Step;
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onMove: () => void;
}) {
  return (
    <Button
      variant="secondary"
      className="min-h-9 px-2"
      data-move={`${moveKey}:${step}`}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onMove}
    >
      <MoveIcon className="size-4" aria-hidden="true" />
    </Button>
  );
}
