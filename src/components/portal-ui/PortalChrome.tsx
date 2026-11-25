import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from './cn';

/**
 * Composable chrome building blocks for separate Client, Admin, and Affiliate portal layouts.
 * Each portal keeps its own navigation items, header badges, notifications, and sidebar footer
 * while sharing identical monochrome spacing, borders, and dark/light surface behavior.
 */

export function PortalFrame({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'portal-root min-h-screen flex flex-col antialiased transition-colors duration-150',
        className
      )}
    >
      {children}
    </div>
  );
}

export function PortalTopBar({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b border-[var(--portal-border)] backdrop-blur-md transition-colors',
        'bg-[var(--portal-header)] portal-glass-header',
        className
      )}
    >
      {children}
    </header>
  );
}

export function PortalSidebar({
  className,
  children,
  collapsed = false,
}: {
  className?: string;
  children: React.ReactNode;
  collapsed?: boolean;
}) {
  return (
    <aside
      className={cn(
        'hidden lg:flex flex-col shrink-0 border-r border-[var(--portal-border)] bg-[var(--portal-sidebar)] portal-glass-sidebar sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto select-none transition-[width] duration-200 ease-out',
        collapsed ? 'w-[4.5rem]' : 'w-60',
        className
      )}
    >
      {children}
    </aside>
  );
}

export interface PortalNavItemProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active?: boolean;
  onClick: () => void;
  badge?: React.ReactNode;
  className?: string;
  collapsed?: boolean;
}

export function PortalNavItem({
  icon: Icon,
  label,
  active = false,
  onClick,
  badge,
  className,
  collapsed = false,
}: PortalNavItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        'relative w-full flex items-center gap-2.5 py-2 rounded-lg text-xs transition-colors duration-150 cursor-pointer text-left',
        collapsed ? 'justify-center px-2' : 'justify-between px-3',
        'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--portal-accent)]',
        active
          ? 'bg-[var(--portal-accent-soft)] text-[var(--portal-accent-text)] font-semibold border border-[var(--portal-accent-border)] shadow-sm'
          : 'text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] hover:bg-[var(--portal-surface)]/60 border border-transparent font-medium',
        className
      )}
    >
      {active && (
        <span
          className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[var(--portal-accent)]"
          aria-hidden="true"
        />
      )}
      <span className={cn('flex items-center min-w-0', collapsed ? 'justify-center' : 'gap-2.5')}>
        <Icon
          className={cn(
            'w-4 h-4 shrink-0',
            active ? 'text-[var(--portal-accent-text)]' : 'text-[var(--portal-text-muted)]'
          )}
        />
        <span className={cn('truncate', collapsed && 'sr-only')}>{label}</span>
      </span>
      {!collapsed && badge && <span className="shrink-0">{badge}</span>}
    </button>
  );
}

export function PortalSidebarSectionLabel({
  children,
  className,
  collapsed = false,
}: {
  children: React.ReactNode;
  className?: string;
  collapsed?: boolean;
}) {
  if (collapsed) return null;
  return (
    <div
      className={cn(
        'px-3 pb-1 text-[10px] font-mono font-semibold tracking-wider uppercase text-[var(--portal-text-muted)]',
        className
      )}
    >
      {children}
    </div>
  );
}

export function PortalAvatar({
  initials,
  className,
}: {
  initials: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'w-7 h-7 rounded-md font-mono text-[11px] font-semibold flex items-center justify-center shrink-0',
        'bg-[var(--portal-surface-subtle)] text-[var(--portal-text)] border border-[var(--portal-border)]',
        className
      )}
    >
      {initials}
    </div>
  );
}

export interface PortalMobileDrawerProps {
  open: boolean;
  onClose: () => void;
  header: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  ariaLabel?: string;
}

export function PortalMobileDrawer({
  open,
  onClose,
  header,
  footer,
  children,
  ariaLabel = 'Portal navigation',
}: PortalMobileDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-[264px] max-w-[82vw] border-r border-[var(--portal-border)] bg-[var(--portal-sidebar)] portal-glass-sidebar text-[var(--portal-text)] h-full flex flex-col p-4 z-10">
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[var(--portal-border)]">
          <div className="min-w-0 flex items-center gap-2">{header}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg text-[var(--portal-text-muted)] hover:text-[var(--portal-text)] hover:bg-[var(--portal-surface-hover)] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 py-3 overflow-y-auto">{children}</div>

        {footer && (
          <div className="pt-3 border-t border-[var(--portal-border)] flex flex-col gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
