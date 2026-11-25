import React, { useState, useEffect, useRef, ReactNode } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  PortalFrame,
  PortalTopBar,
  PortalSidebar,
  PortalNavItem,
  PortalSidebarSectionLabel,
  PortalAvatar,
  PortalMobileDrawer,
  Badge,
  cn,
} from '../components/portal-ui';
import {
  LayoutDashboard,
  Users,
  Coins,
  CreditCard,
  Building2,
  Settings,
  LogOut,
  Menu,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface AffiliateLayoutProps {
  children: ReactNode;
  activeTab: 'overview' | 'referrals' | 'commissions' | 'payouts' | 'banking' | 'settings';
  pageTitle: string;
  pageSubtitle?: string;
  breadcrumb?: string;
  referralCode?: string;
}

export function AffiliateLayout({
  children,
  activeTab,
  pageTitle,
  pageSubtitle,
  referralCode,
}: AffiliateLayoutProps) {
  const { user, logout } = usePortalAuth();
  const { navigate } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('avio-portal-sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('avio-portal-sidebar-collapsed', String(sidebarCollapsed));
    } catch {
      // Sidebar preference is optional when browser storage is unavailable.
    }
  }, [sidebarCollapsed]);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  const workspaceNavItems = [
    { id: 'overview', label: 'Overview', path: '/affiliate/dashboard', icon: LayoutDashboard },
    { id: 'referrals', label: 'Attributed Leads', path: '/affiliate/referrals', icon: Users },
    { id: 'commissions', label: 'Commissions', path: '/affiliate/commissions', icon: Coins },
  ] as const;

  const settlementNavItems = [
    { id: 'payouts', label: 'Payout History', path: '/affiliate/payouts', icon: CreditCard },
    { id: 'banking', label: 'EFT Banking', path: '/affiliate/banking', icon: Building2 },
  ] as const;

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const renderNavSections = (onItemClick?: () => void, collapsed = sidebarCollapsed) => (
    <nav className="flex flex-col gap-5" aria-label="Affiliate partner navigation">
      <div className="flex flex-col gap-1">
        <PortalSidebarSectionLabel collapsed={collapsed}>Partner Workspace</PortalSidebarSectionLabel>
        {workspaceNavItems.map((item) => (
          <PortalNavItem
            key={item.id}
            icon={item.icon}
            label={item.label}
            collapsed={collapsed}
            active={activeTab === item.id}
            onClick={() => {
              onItemClick?.();
              navigate(item.path);
            }}
          />
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <PortalSidebarSectionLabel collapsed={collapsed}>Account</PortalSidebarSectionLabel>
        <PortalNavItem icon={Settings} label="Settings" collapsed={collapsed}
          active={activeTab === 'settings'} onClick={() => { onItemClick?.(); navigate('/affiliate/settings'); }} />
      </div>

      <div className="flex flex-col gap-1">
        <PortalSidebarSectionLabel collapsed={collapsed}>Settlements</PortalSidebarSectionLabel>
        {settlementNavItems.map((item) => (
          <PortalNavItem
            key={item.id}
            icon={item.icon}
            label={item.label}
            collapsed={collapsed}
            active={activeTab === item.id}
            onClick={() => {
              onItemClick?.();
              navigate(item.path);
            }}
          />
        ))}
      </div>
    </nav>
  );

  return (
    <PortalFrame>
      {/* Unified Compact Top Navigation Bar (h-14 across desktop & mobile) */}
      <PortalTopBar>
        <div className="h-16 flex items-center justify-between">
          {/* Mobile Left: Drawer Trigger + Wordmark */}
          <div className="flex lg:hidden items-center gap-2.5 px-4 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] hover:border-[var(--portal-border-strong)] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)]"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-sm tracking-tight text-[var(--portal-text)] whitespace-nowrap">
                AVIOCLOUD
              </span>
              <Badge tone="accent" size="sm">
                Partner
              </Badge>
            </div>
            <div className="flex lg:hidden flex-col justify-center gap-0.5 min-w-0 flex-1 pr-2">
              <h1 className="text-xs font-semibold leading-tight text-[var(--portal-text)] truncate">{pageTitle}</h1>
              {pageSubtitle && (
                <p className="text-[10px] leading-tight text-[var(--portal-text-secondary)] truncate">{pageSubtitle}</p>
              )}
            </div>
          </div>

          {/* Desktop brand lockup and hover-revealed sidebar control */}
          <div className={cn(
            'group relative hidden lg:flex shrink-0 h-full items-center border-r border-[var(--portal-border)] bg-[var(--portal-sidebar)]/60 transition-[width] duration-200 ease-out',
            sidebarCollapsed ? 'w-[4.5rem] justify-center px-0' : 'w-60 px-5'
          )}>
            <span className={cn(
              'font-bold tracking-tight text-[var(--portal-text)] whitespace-nowrap transition-[font-size] duration-200',
              sidebarCollapsed ? 'text-lg' : 'text-sm'
            )} aria-label={sidebarCollapsed ? 'AVIO CLOUD' : undefined}>
              {sidebarCollapsed ? 'A' : 'AVIOCLOUD'}
            </span>
            {!sidebarCollapsed && <Badge tone="accent" size="sm">Partner</Badge>}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((current) => !current)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 inline-flex items-center justify-center rounded-md text-[var(--portal-text-muted)] opacity-0 transition-all duration-150 hover:bg-[var(--portal-surface-hover)] hover:text-[var(--portal-text)] group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--portal-accent)]"
            >
              {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />}
            </button>
          </div>

          {/* Desktop page context + right controls */}
          <div className="flex-1 flex items-center justify-between px-4 lg:px-8 min-w-0">
            <div className="hidden lg:flex flex-col justify-center gap-0.5 min-w-0 flex-1 pr-4">
              <h1 className="text-sm font-semibold leading-tight text-[var(--portal-text)] truncate">{pageTitle}</h1>
              {pageSubtitle && (
                <p className="text-[11px] leading-tight text-[var(--portal-text-secondary)] truncate">{pageSubtitle}</p>
              )}
            </div>

            <div className="flex items-center gap-2.5 ml-auto shrink-0">
              {referralCode && (
                <Badge tone="neutral" size="md" className="hidden sm:inline-flex font-mono">
                  <span className="text-[var(--portal-text-muted)] font-normal">Code:</span>
                  <span className="font-semibold text-[var(--portal-text)]">{referralCode}</span>
                </Badge>
              )}
              <ThemeToggle variant="portal" />
              <div className="lg:hidden">
                <PortalAvatar initials={user?.avatarInitials || 'AF'} />
              </div>
            </div>
          </div>
        </div>
      </PortalTopBar>

      {/* Main Body */}
      <div className="flex-1 flex w-full">
        {/* Desktop Sticky Sidebar */}
        <PortalSidebar collapsed={sidebarCollapsed}>
          <div className="flex-1 px-3 py-5 overflow-y-auto">
{renderNavSections()}</div>

          {/* Sidebar Account Footer */}
          <div className="p-3 border-t border-[var(--portal-border)]">
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-expanded={userMenuOpen}
                className={cn(
                  'w-full flex items-center gap-2 p-2 rounded-lg border transition-colors cursor-pointer text-left',
                  sidebarCollapsed ? 'justify-center' : 'justify-between',
                  'bg-[var(--portal-surface)] border-[var(--portal-border)] hover:border-[var(--portal-border-strong)]',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)]'
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PortalAvatar initials={user?.avatarInitials || 'AF'} />
                  <div className={cn('flex flex-col min-w-0', sidebarCollapsed && 'hidden')}>
                    <span className="text-xs font-semibold truncate text-[var(--portal-text)] leading-tight">
                      {user?.fullName || 'Partner'}
                    </span>
                    <span className="text-[11px] truncate text-[var(--portal-text-muted)] font-mono">
                      {referralCode ? `Ref: ${referralCode}` : 'Partner Account'}
                    </span>
                  </div>
                </div>
                {!sidebarCollapsed && <ChevronDown
                  className={cn(
                    'w-3.5 h-3.5 shrink-0 text-[var(--portal-text-muted)] transition-transform duration-150',
                    userMenuOpen && 'rotate-180'
                  )}
                  aria-hidden="true"
                />}
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className={cn('absolute bottom-full mb-2 left-0 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] shadow-lg p-1 z-50 flex flex-col gap-0.5', sidebarCollapsed ? 'w-52' : 'w-full')}
                >
                  <button type="button" role="menuitem"
                    onClick={() => { setUserMenuOpen(false); navigate('/affiliate/settings'); }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] hover:bg-[var(--portal-surface-subtle)] transition-colors cursor-pointer">
                    <Settings className="w-3.5 h-3.5" aria-hidden="true" /><span>Account Settings</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/affiliate/banking');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] hover:bg-[var(--portal-surface-subtle)] transition-colors cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>EFT Banking</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      handleSignOut();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </PortalSidebar>

        {/* Mobile Drawer */}
        <PortalMobileDrawer
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          ariaLabel="Affiliate navigation menu"
          header={
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight text-[var(--portal-text)]">
                  AVIOCLOUD
                </span>
                <Badge tone="accent" size="sm">
                  Partner
                </Badge>
              </div>
            </div>
          }
          footer={
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5 px-1 py-1">
                <PortalAvatar initials={user?.avatarInitials || 'AF'} />
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold truncate text-[var(--portal-text)]">
                    {user?.fullName || 'Partner'}
                  </span>
                  <span className="text-[11px] truncate text-[var(--portal-text-muted)] font-mono">
                    {referralCode ? `Ref: ${referralCode}` : 'Partner Account'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleSignOut();
                }}
                className="w-full min-h-[40px] flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/8 border border-rose-500/20 hover:bg-rose-500/15 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          }
        >
          {referralCode && (
            <div className="mb-4 p-3 rounded-lg bg-[var(--portal-surface-subtle)] border border-[var(--portal-border)] text-xs">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)] font-semibold">
                Your Referral Code
              </div>
              <div className="font-mono font-semibold text-sm text-[var(--portal-text)] mt-0.5 tabular-nums">
                {referralCode}
              </div>
            </div>
          )}
          {renderNavSections(() => setMobileMenuOpen(false), false)}
        </PortalMobileDrawer>

        {/* Main Viewport */}
        <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 sm:gap-7">
            {children}
          </div>
        </main>
      </div>
    </PortalFrame>
  );
}
