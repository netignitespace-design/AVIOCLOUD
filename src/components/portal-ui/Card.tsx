import React from 'react';
import { cn } from './cn';

export type CardPadding = 'none' | 'sm' | 'md' | 'lg';
export type CardSurface = 'default' | 'subtle';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: CardPadding;
  surface?: CardSurface;
  interactive?: boolean;
}

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({
  padding = 'md',
  surface = 'default',
  interactive = false,
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[var(--portal-border)] transition-all duration-200',
        surface === 'subtle'
          ? 'bg-[var(--portal-surface-subtle)]'
          : 'bg-[var(--portal-surface)] portal-glass-panel',
        interactive &&
          'hover:border-[var(--portal-border-strong)] hover:bg-[var(--portal-surface-hover)]/40',
        PADDING_CLASSES[padding],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-[var(--portal-border)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn(
        'text-sm sm:text-base font-semibold tracking-tight text-[var(--portal-text)]',
        className
      )}
      {...props}
    >
      {children}
    </h2>
  );
}

export function CardDescription({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-xs text-[var(--portal-text-secondary)] leading-relaxed', className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex flex-col gap-3', className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 pt-4 mt-4 border-t border-[var(--portal-border)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export type MetricTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

export interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: MetricTone;
  onClick?: () => void;
  className?: string;
}

const VALUE_TONE_CLASSES: Record<MetricTone, string> = {
  neutral: 'text-[var(--portal-text)]',
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  danger: 'text-rose-600 dark:text-rose-400',
  info: 'text-sky-600 dark:text-sky-400',
  accent: 'text-[var(--portal-accent-text)]',
};

export function MetricCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
  onClick,
  className,
}: MetricCardProps) {
  const inner = (
    <div className="flex flex-col gap-2 text-left">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
          {label}
        </span>
        {icon && (
          <span className="text-[var(--portal-text-muted)] shrink-0" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div
        className={cn(
          'text-xl sm:text-2xl font-bold tracking-tight tabular-nums leading-tight',
          VALUE_TONE_CLASSES[tone]
        )}
      >
        {value}
      </div>
      {hint && (
        <div className="text-xs text-[var(--portal-text-secondary)] leading-snug">{hint}</div>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'w-full p-4 sm:p-5 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] portal-glass-panel text-left transition-all duration-200 cursor-pointer',
          'hover:border-[var(--portal-border-strong)] hover:bg-[var(--portal-surface-hover)]/40',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)]',
          className
        )}
      >
        {inner}
      </button>
    );
  }

  return (
    <Card padding="md" className={className}>
      {inner}
    </Card>
  );
}
