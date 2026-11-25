import React from 'react';
import { cn } from './cn';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  size?: BadgeSize;
  dot?: boolean;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    'bg-[var(--portal-surface-subtle)] text-[var(--portal-text-secondary)] border-[var(--portal-border)]',
  success:
    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
  warning:
    'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
  danger:
    'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
  info:
    'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25',
  accent:
    'bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)] border-[var(--portal-accent-border)]',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--portal-text-muted)]',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
  info: 'bg-sky-500',
  accent: 'bg-[var(--portal-accent)]',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[11px] gap-1.5',
  md: 'px-2.5 py-1 text-xs gap-1.5',
};

/**
 * Restrained rectangular status/category badge (rounded-md, 1px hairline border).
 * Avoids rounded-full pill clutter and decorative pulsing animations.
 */
export function Badge({
  tone = 'neutral',
  size = 'sm',
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center font-medium leading-none border rounded-md whitespace-nowrap tabular-nums',
        TONE_CLASSES[tone],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn('w-1.5 h-1.5 rounded-xs shrink-0', DOT_CLASSES[tone])}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
