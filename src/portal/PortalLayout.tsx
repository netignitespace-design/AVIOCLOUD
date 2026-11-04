import React, { useState, useEffect, ReactNode } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { ClientNotification } from './types';
import {
  LayoutDashboard,
  FolderGit2,
  LifeBuoy,
  Globe,
  Receipt,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  ChevronDown,
  CheckCircle2,
  Clock,
  AlertCircle
} from 'lucide-react';

interface PortalLayoutProps {
  children: ReactNode;
  activeTab: 'overview' | 'projects' | 'support' | 'website' | 'billing' | 'settings';
  pageTitle: string;
  pageSubtitle?: string;
  breadcrumb?: string;
}

export function PortalLayout({
  children,
  activeTab,
  pageTitle,
  pageSubtitle,
}: PortalLayoutProps) {
  const { user, token, logout } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<ClientNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Fetch unread notifications
  useEffect(() => {
    if (!token) return;

    async function loadNotifications() {
      try {
        const res = await fetch('/api/portal/notifications', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.notifications)) {
            setNotifications(data.notifications);
            setUnreadCount(data.notifications.filter((n: ClientNotification) => !n.read).length);
          }
        }
      } catch {
        // silent fail
      }
    }

    loadNotifications();
  }, [token, activeTab]);

  const handleMarkRead = async (id: string, link?: string) => {
    if (token) {
      try {
        await fetch(`/api/portal/notifications/${id}/read`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // ignore
      }
    }
    if (link) {
      setNotificationsOpen(false);
      navigate(link);
    }
  };

  const navItems = [
    {
      id: 'overview',
      label: 'Overview',
      path: '/portal',
      icon: LayoutDashboard,
    },
    {
      id: 'projects',
      label: 'My Projects',
      path: '/portal/projects',
      icon: FolderGit2,
    },
    {
      id: 'support',
      label: 'Support',
      path: '/portal/support',
      icon: LifeBuoy,
    },
    {
      id: 'website',
      label: 'My Website',
      path: '/portal/website',
      icon: Globe,
    },
    {
      id: 'billing',
      label: 'Billing & Documents',
      path: '/portal/billing',
      icon: Receipt,
    },
    {
      id: 'settings',
      label: 'Account Settings',
      path: '/portal/settings',
      icon: Settings,
    },
  ];

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div
      className={`min-h-screen flex flex-col antialiased transition-colors duration-200 ${
        isDark
          ? 'bg-gradient-to-br from-[#09090B] via-[#0E0E14] to-[#08080A] text-[#F4F4F5]'
          : 'bg-gradient-to-br from-[#FFFFFF] via-[#F8FAFC] to-[#F1F5F9] text-[#18181B]'
      }`}
    >
      {/* Top Mobile Bar */}
      <header
        className={`lg:hidden sticky top-0 z-40 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b transition-colors ${
          isDark
            ? 'bg-[#0E0E14]/90 border-white/[0.08]'
            : 'bg-white/90 border-[#E2E8F0]'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isDark
                ? 'bg-[#14141A] border-white/10 text-[#F4F4F5]'
                : 'bg-white border-[#E2E8F0] text-[#18181B]'
            }`}
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm tracking-tight">AVIOCLOUD</span>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                isDark ? 'bg-[#27272A] text-[#A1A1AA]' : 'bg-[#F4F4F5] text-[#71717A]'
              }`}
            >
              Client
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          {/* Notifications Button */}
          <button
            type="button"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className={`relative p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isDark
                ? 'bg-[#18181B] border-[#27272A] text-[#A1A1AA]'
                : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#71717A]'
            }`}
            aria-label="View notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span
                className={`absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full text-[9px] font-bold flex items-center justify-center ${
                  isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                }`}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {/* User Avatar */}
          <div
            className={`w-7 h-7 rounded-full text-[11px] font-mono font-bold flex items-center justify-center ${
              isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
            }`}
          >
            {user?.avatarInitials || 'CL'}
          </div>
        </div>
      </header>

      {/* Desktop Sticky Unified Header Row (Edge-to-Edge Continuous with Page Title aligned at Sidebar Edge) */}
      <div
        className={`hidden lg:flex h-14 sticky top-0 z-30 transition-colors backdrop-blur-md border-b items-center ${
          isDark
            ? 'bg-[#0E0E14]/90 border-white/[0.08]'
            : 'bg-white/90 border-[#E2E8F0]'
        }`}
      >
        {/* Left Brand Header Box (exact width w-60 with right border aligning with sidebar) */}
        <div className="w-60 shrink-0 px-5 flex items-center justify-between border-r border-inherit">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-tight">AVIOCLOUD</span>
              <span
                className={`text-[9px] uppercase font-mono px-1.5 py-0.5 rounded font-medium ${
                  isDark ? 'bg-white/10 text-[#D4D4D8]' : 'bg-[#E2E8F0] text-[#475569]'
                }`}
              >
                Portal
              </span>
            </div>
            <span className={`text-[11px] truncate max-w-[170px] ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}>
              {user?.businessName || 'Client Workspace'}
            </span>
          </div>
        </div>

        {/* Right Header Section: Page Title starting right at sidebar edge, continuing right */}
        <div className="flex-1 flex items-center justify-between px-8">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-sm sm:text-base font-bold tracking-tight truncate">
              {pageTitle}
            </h1>
            {pageSubtitle && (
              <span className={`hidden xl:inline text-xs truncate ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}>
                — {pageSubtitle}
              </span>
            )}
          </div>

          {/* Right Tools: Theme Toggle & Notifications */}
          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle />

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className={`relative p-2 rounded-lg border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#14141A] border-white/[0.08] text-[#A1A1AA] hover:text-[#FFFFFF]'
                    : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] shadow-2xs'
                }`}
                aria-label="View notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full text-[9px] font-bold flex items-center justify-center ${
                      isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                    }`}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Notifications Dropdown */}
              {notificationsOpen && (
                <div
                  className={`absolute right-0 mt-2 w-80 rounded-xl border shadow-xl p-3 z-50 flex flex-col gap-2 ${
                    isDark ? 'bg-[#14141A] border-white/10' : 'bg-white border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-inherit">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-inherit opacity-70">
                        {unreadCount} unread
                      </span>
                    )}
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-1.5">
                    {notifications.length === 0 ? (
                      <div className="py-6 text-center text-xs opacity-60">
                        No notifications.
                      </div>
                    ) : (
                      notifications.map((notif) => (
                        <div
                          key={notif.id}
                          onClick={() => handleMarkRead(notif.id, notif.link)}
                          className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            notif.read
                              ? 'opacity-60 border-transparent'
                              : isDark
                              ? 'bg-[#1A1A22] border-white/10'
                              : 'bg-[#F8FAFC] border-[#E2E8F0]'
                          }`}
                        >
                          <span className="font-semibold block">{notif.title}</span>
                          <span className="text-[11px] opacity-75">{notif.message}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Body Container */}
      <div className="flex-1 flex w-full">
        {/* Desktop Sticky Sidebar */}
        <aside
          className={`hidden lg:flex flex-col w-60 border-r shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto select-none transition-colors ${
            isDark
              ? 'bg-gradient-to-b from-[#111116] via-[#0E0E13] to-[#0A0A0D] border-white/[0.08]'
              : 'bg-gradient-to-b from-white via-[#F9FAFB] to-[#F1F5F9] border-[#E2E8F0]'
          }`}
        >
          {/* Nav Items */}
          <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    isActive
                      ? isDark
                        ? 'bg-white/10 text-[#FFFFFF] font-semibold shadow-xs border border-white/10'
                        : 'bg-white text-zinc-900 font-semibold shadow-xs border border-[#E2E8F0]'
                      : isDark
                      ? 'text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/[0.05]'
                      : 'text-[#64748B] hover:text-[#0F172A] hover:bg-white/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer */}
          <div className="p-3 border-t border-inherit flex flex-col gap-2">
            {/* User Pill */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className={`w-full flex items-center justify-between p-2 rounded-xl border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#14141A] border-white/[0.08] hover:border-white/20'
                    : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] shadow-2xs'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-full font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                    }`}
                  >
                    {user?.avatarInitials || 'CL'}
                  </div>
                  <div className="flex flex-col text-left min-w-0">
                    <span className="text-xs font-semibold truncate leading-tight">
                      {user?.fullName || 'Client User'}
                    </span>
                    <span className={`text-[10px] truncate ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}>
                      {user?.email}
                    </span>
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-60" />
              </button>

              {userMenuOpen && (
                <div
                  className={`absolute bottom-full mb-2 left-0 w-full rounded-xl border p-1 shadow-xl z-50 flex flex-col gap-0.5 ${
                    isDark ? 'bg-[#14141A] border-white/10' : 'bg-white border-[#E2E8F0]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/portal/settings');
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                      isDark ? 'text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10' : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      handleSignOut();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors text-left cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div
              className={`relative w-64 border-r h-full flex flex-col p-5 z-10 ${
                isDark ? 'bg-[#161619] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <div className="flex items-center justify-between pb-4 border-b border-inherit">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm tracking-tight">AVIOCLOUD</span>
                  <span
                    className={`text-[9px] uppercase font-mono px-1.5 py-0.2 rounded ${
                      isDark ? 'bg-[#27272A] text-[#A1A1AA]' : 'bg-[#F4F4F5] text-[#71717A]'
                    }`}
                  >
                    Portal
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        navigate(item.path);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        isActive
                          ? isDark
                            ? 'bg-[#27272A] text-[#FFFFFF] font-semibold'
                            : 'bg-[#F4F4F5] text-[#18181B] font-semibold'
                          : isDark
                          ? 'text-[#A1A1AA] hover:text-[#FFFFFF]'
                          : 'text-[#71717A] hover:text-[#18181B]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-inherit flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#EF4444] bg-[#EF4444]/10 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area (Clean body without redundant title banner) */}
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          <div className="flex-1 px-6 sm:px-8 py-6 sm:py-8">
            <div className="max-w-6xl mx-auto">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
