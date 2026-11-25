import React from 'react';
import { cn } from './cn';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string> {
  items: Array<TabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  variant?: 'underline' | 'segmented';
  ariaLabel?: string;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  variant = 'underline',
  ariaLabel = 'Section navigation',
  className,
}: TabsProps<T>) {
  if (variant === 'segmented') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={cn(
          'inline-flex flex-wrap items-center gap-1 p-1 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] max-w-full overflow-x-auto',
          className
        )}
      >
        {items.map((item) => {
          const isActive = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={item.disabled}
              onClick={() => onChange(item.id)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer',
                'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--portal-accent)]',
                'disabled:opacity-45 disabled:cursor-not-allowed',
                isActive
                  ? 'bg-[var(--portal-surface)] text-[var(--portal-text)] font-semibold border border-[var(--portal-border)]'
                  : 'text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] border border-transparent'
              )}
            >
              {item.icon && <span className="shrink-0 inline-flex">{item.icon}</span>}
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={cn(
                    'text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-sm',
                    isActive
                      ? 'bg-[var(--portal-surface-subtle)] text-[var(--portal-text)]'
                      : 'text-[var(--portal-text-muted)]'
                  )}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-1 border-b border-[var(--portal-border)] overflow-x-auto',
        className
      )}
    >
      {items.map((item) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 -mb-px transition-colors duration-150 cursor-pointer',
              'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--portal-accent)]',
              'disabled:opacity-45 disabled:cursor-not-allowed',
              isActive
                ? 'border-[var(--portal-accent)] text-[var(--portal-text)] font-semibold'
                : 'border-transparent text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] hover:border-[var(--portal-border-strong)]'
            )}
          >
            {item.icon && <span className="shrink-0 inline-flex">{item.icon}</span>}
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={cn(
                  'text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md border',
                  isActive
                    ? 'bg-[var(--portal-surface-subtle)] border-[var(--portal-border)] text-[var(--portal-text)]'
                    : 'border-transparent text-[var(--portal-text-muted)]'
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
