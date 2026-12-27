import React, { useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { AdminErrorBoundary } from './components/AdminErrorBoundary';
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
  Kanban,
  Users,
  FolderGit2,
  LifeBuoy,
  Globe,
  Receipt,
  Settings,
  LogOut,
  Menu,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Share2,
  Clock,
  Bell,
  Tags,
  FileText,
  WandSparkles,
  Inbox,
} from 'lucide-react';

interface AdminLayoutProps {
  children: ReactNode;
  activeTab:
    | 'overview'
    | 'pipeline'
    | 'clients'
    | 'followups'
    | 'projects'
    | 'website-studio'
    | 'website-inquiries'
    | 'domains'
    | 'services'
    | 'pricing'
    | 'websites'
    | 'finance'
    | 'billing'
    | 'support'
    | 'affiliates'
    | 'resources'
    | 'settings';
  pageTitle: string;
  pageSubtitle?: string;
  breadcrumb?: string;
  immersive?: boolean;
}

interface AdminNavItem {
  id: string;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  aliases?: string[];
}

export function AdminLayout({
  children,
  activeTab,
  pageTitle,
  pageSubtitle,
  immersive = false,
}: AdminLayoutProps) {
  const { user, token, logout } = usePortalAuth();
  const { path, navigate } = useRouter();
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
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);

  const notificationsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (immersive || !token) return;
    try {
      const res = await fetch('/api/portal/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && Array.isArray(json.notifications)) {
        setNotifications(json.notifications);
      }
    } catch {
      // ignore passive notification polling failures
    }
  }, [immersive, token]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!immersive || typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevOverscroll = body.style.overscrollBehavior;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevOverscroll;
    };
  }, [immersive]);

  // Dismiss popovers on outside click or Escape key
  useEffect(() => {
    if (!notificationsOpen && !userMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        notificationsOpen &&
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      ) {
        setNotificationsOpen(false);
      }
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotificationsOpen(false);
        setUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [notificationsOpen, userMenuOpen]);

  const unreadCount = notifications.filter((n) => !n.is_read && !n.read).length;

  const handleNotificationClick = async (notif: any) => {
    setNotificationsOpen(false);
    if (token && notif?.id && !notif.is_read && !notif.read) {
      try {
        const response = await fetch(`/api/portal/notifications/${notif.id}/read`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.success) {
          throw new Error(data?.error || 'Notification could not be marked as read.');
        }
        setNotifications((prev) =>
          prev.map((item) => (item.id === notif.id ? { ...item, is_read: true, read: true } : item))
        );
      } catch (error) {
        console.warn('Unable to mark admin notification as read:', error);
        void loadNotifications();
      }
    }
    if (notif?.link) navigate(notif.link);
  };

  const navSections: Array<{ title: string; items: AdminNavItem[] }> = [
    {
      title: 'Workspace',
      items: [
        { id: 'overview', label: 'Overview', path: '/admin/dashboard', icon: LayoutDashboard },
        { id: 'pipeline', label: 'Pipeline', path: '/admin/crm', icon: Kanban },
        { id: 'clients', label: 'Clients', path: '/admin/clients', icon: Users },
        { id: 'followups', label: 'Follow-ups', path: '/admin/followups', icon: Clock },
        { id: 'projects', label: 'Projects', path: '/admin/projects', icon: FolderGit2 },
        { id: 'website-studio', label: 'Website Studio', path: '/admin/website-studio', icon: WandSparkles },
        { id: 'website-inquiries', label: 'Website enquiries', path: '/admin/website-inquiries', icon: Inbox },
        { id: 'domains', label: 'Domains & DNS', path: '/admin/domains', icon: Globe },
        { id: 'resources', label: 'Resources & SEO', path: '/admin/resources', icon: FileText },
      ],
    },
    {
      title: 'Operations & Finance',
      items: [
        {
          id: 'services',
          label: 'Services & Subscriptions',
          path: '/admin/services',
          icon: Globe,
          aliases: ['websites'],
        },
        { id: 'pricing', label: 'Service Pricing', path: '/admin/pricing', icon: Tags },
        {
          id: 'finance',
          label: 'Finance',
          path: '/admin/finance',
          icon: Receipt,
          aliases: ['billing'],
        },
        { id: 'support', label: 'Support Desk', path: '/admin/support', icon: LifeBuoy },
        { id: 'affiliates', label: 'Affiliates', path: '/admin/affiliates', icon: Share2 },
      ],
    },
  ];

  const handleSignOut = async () => {
    await logout();
    navigate('/admin');
  };

  const toggleNotifications = () => {
    const next = !notificationsOpen;
    setNotificationsOpen(next);
    if (next) loadNotifications();
  };

  const renderNavSections = (onItemClick?: () => void, collapsed = sidebarCollapsed) => (
    <nav className="flex flex-col gap-5" aria-label="Admin portal navigation">
      {navSections.map((sec) => (
        <div key={sec.title} className="flex flex-col gap-1">
          <PortalSidebarSectionLabel collapsed={collapsed}>{sec.title}</PortalSidebarSectionLabel>
          {sec.items.map((item) => {
            const isActive =
              activeTab === item.id || Boolean(item.aliases && item.aliases.includes(activeTab));
            return (
              <PortalNavItem
                key={item.id}
                icon={item.icon}
                label={item.label}
                collapsed={collapsed}
                active={isActive}
                onClick={() => {
                  onItemClick?.();
                  navigate(item.path);
                }}
              />
            );
          })}
        </div>
      ))}
    </nav>
  );

  if (immersive) {
    return (
      <PortalFrame className="avio-immersive-portal h-[100dvh] min-h-[100dvh] w-full overflow-hidden">
        <main className="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden">
          <AdminErrorBoundary
            resetKey={path}
            onNavigatePipeline={() => navigate('/admin/crm')}
          >
            {children}
          </AdminErrorBoundary>
        </main>
      </PortalFrame>
    );
  }

  return (
    <PortalFrame>
      {/* Unified Compact Top Navigation Bar (h-14 across desktop & mobile) */}
      <PortalTopBar>
        <div className="h-16 flex items-center justify-between">
          {/* Mobile Left: Drawer Trigger + Brand Lockup */}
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
                Admin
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
            {!sidebarCollapsed && <Badge tone="accent" size="sm">Admin</Badge>}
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

            <div className="flex items-center gap-2 ml-auto shrink-0">
              <ThemeToggle variant="portal" />

              {/* Notifications Trigger + Popover */}
              <div className="relative" ref={notificationsRef}>
                <button
                  type="button"
                  onClick={toggleNotifications}
                  aria-label="Open notifications"
                  aria-expanded={notificationsOpen}
                  className={cn(
                    'relative h-9 w-9 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer',
                    'bg-[var(--portal-surface)] border-[var(--portal-border)] text-[var(--portal-text-secondary)]',
                    'hover:text-[var(--portal-text)] hover:border-[var(--portal-border-strong)] hover:bg-[var(--portal-surface-hover)]',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)]'
                  )}
                >
                  <Bell className="w-4 h-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-md bg-[var(--portal-accent)] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div
                    role="dialog"
                    aria-label="Admin notifications"
                    className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] shadow-xl p-3 z-50 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[var(--portal-border)]">
                      <span className="text-xs font-semibold text-[var(--portal-text)]">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <Badge tone="accent" size="sm">
                          {unreadCount} unread
                        </Badge>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-[var(--portal-border)]">
                      {notifications.length === 0 ? (
                        <div className="py-8 text-center text-xs text-[var(--portal-text-muted)]">
                          No notifications recorded.
                        </div>
                      ) : (
                        notifications.slice(0, 12).map((notif) => {
                          const isRead = Boolean(notif.is_read || notif.read);
                          return (
                            <button
                              key={notif.id}
                              type="button"
                              onClick={() => handleNotificationClick(notif)}
                              className={cn(
                                'w-full text-left py-2.5 px-2 rounded-lg text-xs transition-colors cursor-pointer flex flex-col gap-0.5',
                                isRead
                                  ? 'opacity-65 hover:bg-[var(--portal-surface-subtle)]'
                                  : 'hover:bg-[var(--portal-surface-subtle)]'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[var(--portal-text)] truncate">
                                  {notif.title}
                                </span>
                                {!isRead && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-xs bg-[var(--portal-accent)] shrink-0"
                                    aria-label="Unread"
                                  />
                                )}
                              </div>
                              <span className="text-[11px] text-[var(--portal-text-secondary)] leading-snug line-clamp-2">
                                {notif.message}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:hidden">
                <PortalAvatar initials={user?.avatarInitials || 'AD'} />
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
                  <PortalAvatar initials={user?.avatarInitials || 'AD'} />
                  <div className={cn('flex flex-col min-w-0', sidebarCollapsed && 'hidden')}>
                    <span className="text-xs font-semibold truncate text-[var(--portal-text)] leading-tight">
                      {user?.fullName || 'Administrator'}
                    </span>
                    <span className="text-[11px] truncate text-[var(--portal-text-muted)]">
                      {user?.email || 'Admin Privileges'}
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
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/admin/settings');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] hover:bg-[var(--portal-surface-subtle)] transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Settings Hub</span>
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
          ariaLabel="Admin navigation menu"
          header={
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight text-[var(--portal-text)]">
                  AVIOCLOUD
                </span>
                <Badge tone="accent" size="sm">
                  Admin
                </Badge>
              </div>
            </div>
          }
          footer={
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5 px-1 py-1">
                <PortalAvatar initials={user?.avatarInitials || 'AD'} />
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold truncate text-[var(--portal-text)]">
                    {user?.fullName || 'Administrator'}
                  </span>
                  <span className="text-[11px] truncate text-[var(--portal-text-muted)]">
                    {user?.email || 'Admin Privileges'}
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
          {renderNavSections(() => setMobileMenuOpen(false), false)}
        </PortalMobileDrawer>

        {/* Main Viewport */}
        <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 sm:gap-7">
            <AdminErrorBoundary
              resetKey={path}
              onNavigatePipeline={() => navigate('/admin/crm')}
            >
              {children}
            </AdminErrorBoundary>
          </div>
        </main>
      </div>
    </PortalFrame>
  );
}
