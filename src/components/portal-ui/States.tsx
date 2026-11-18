import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, Loader2, RefreshCw, X } from 'lucide-react';
import { cn } from './cn';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'py-12 px-6 text-center flex flex-col items-center justify-center gap-2.5',
        className
      )}
    >
      {icon && (
        <div className="w-10 h-10 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text-muted)] flex items-center justify-center mb-1">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-[var(--portal-text)]">{title}</h3>
      {description && (
        <p className="text-xs text-[var(--portal-text-secondary)] max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export interface ErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorBanner({
  title,
  message,
  onRetry,
  retryLabel = 'Retry',
  className,
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        'p-4 rounded-xl border border-rose-500/25 bg-rose-500/8 text-rose-700 dark:text-rose-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs',
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5">
          {title && <div className="font-semibold">{title}</div>}
          <p className="leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          className="shrink-0 self-start sm:self-auto"
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

export interface NoticeBannerProps {
  tone?: NoticeTone;
  title?: string;
  message: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const NOTICE_STYLES: Record<NoticeTone, string> = {
  info: 'border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text-secondary)]',
  success: 'border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300',
  warning: 'border-amber-500/25 bg-amber-500/8 text-amber-800 dark:text-amber-300',
  danger: 'border-rose-500/25 bg-rose-500/8 text-rose-700 dark:text-rose-300',
};

const NOTICE_ICONS: Record<NoticeTone, React.ReactNode> = {
  info: <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
  success: <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
  warning: <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
  danger: <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
};

export function NoticeBanner({
  tone = 'info',
  title,
  message,
  action,
  onDismiss,
  className,
}: NoticeBannerProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'p-3.5 sm:p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs',
        NOTICE_STYLES[tone],
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        {NOTICE_ICONS[tone]}
        <div className="space-y-0.5 leading-relaxed">
          {title && <div className="font-semibold text-[var(--portal-text)]">{title}</div>}
          <div>{message}</div>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
        {action}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notice"
            className="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rounded-md bg-zinc-200/75 dark:bg-white/[0.06] animate-pulse',
        className
      )}
    />
  );
}

export function SkeletonCard({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'p-5 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] space-y-3',
        className
      )}
    >
      <Skeleton className="h-3.5 w-28" />
      <Skeleton className="h-7 w-40" />
      {Array.from({ length: Math.max(0, rows - 2) }).map((_, i) => (
        <Skeleton key={i} className="h-3 w-full" />
      ))}
    </div>
  );
}

export function SkeletonTable({
  rows = 5,
  columns = 5,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] overflow-hidden',
        className
      )}
    >
      <div className="px-4 py-3 border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] flex gap-4">
        {Array.from({ length: columns }).map((_, c) => (
          <Skeleton key={c} className="h-3 flex-1" />
        ))}
      </div>
      <div className="divide-y divide-[var(--portal-border)]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-4 py-3.5 flex items-center gap-4">
            {Array.from({ length: columns }).map((_, c) => (
              <Skeleton key={c} className="h-3.5 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PortalLoadingScreen({
  label = 'Loading workspace...',
  fullScreen = true,
}: {
  label?: string;
  fullScreen?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-4',
        fullScreen ? 'portal-root min-h-screen' : 'min-h-[55vh] bg-transparent'
      )}
    >
      <Loader2 className="w-5 h-5 animate-spin text-[var(--portal-text-secondary)]" aria-hidden="true" />
      <span className="text-xs font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
        {label}
      </span>
    </div>
  );
}
