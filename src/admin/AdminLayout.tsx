import React, { useState, ReactNode } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  LayoutDashboard,
  Users,
  FolderGit2,
  LifeBuoy,
  Globe,
  Receipt,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ChevronDown,
  UserCheck,
  Share2,
  Clock
} from 'lucide-react';

interface AdminLayoutProps {
  children: ReactNode;
  activeTab: 'overview' | 'pipeline' | 'clients' | 'followups' | 'projects' | 'services' | 'websites' | 'finance' | 'billing' | 'support' | 'affiliates' | 'settings';
  pageTitle: string;
  pageSubtitle?: string;
  breadcrumb?: string;
}

export function AdminLayout({
  children,
  activeTab,
  pageTitle,
  pageSubtitle,
}: AdminLayoutProps) {
  const { user, logout } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const navSections = [
    {
      title: 'WORKSPACE',
      items: [
        { id: 'overview', label: 'Overview', path: '/admin/dashboard', icon: LayoutDashboard },
        { id: 'pipeline', label: 'Pipeline', path: '/admin/crm', icon: LayoutDashboard },
        { id: 'clients', label: 'Clients', path: '/admin/clients', icon: Users },
        { id: 'followups', label: 'Follow-ups', path: '/admin/followups', icon: Clock },
        { id: 'projects', label: 'Projects', path: '/admin/projects', icon: FolderGit2 },
        { id: 'services', label: 'Services & Subscriptions', path: '/admin/services', icon: Globe, aliases: ['websites'] },
        { id: 'finance', label: 'Finance', path: '/admin/finance', icon: Receipt, aliases: ['billing'] },
        { id: 'support', label: 'Support Desk', path: '/admin/support', icon: LifeBuoy },
        { id: 'affiliates', label: 'Affiliates', path: '/admin/affiliates', icon: Share2 },
      ],
    },
    {
      title: 'ADMINISTRATION',
      items: [
        { id: 'settings', label: 'Settings', path: '/admin/settings', icon: Settings },
      ],
    },
  ];

  const handleSignOut = async () => {
    await logout();
    navigate('/admin');
  };

  return (
    <div
      className={`min-h-screen flex flex-col antialiased transition-colors duration-200 ${
        isDark
          ? 'bg-[#101827] text-[#F1F4F8]'
          : 'bg-gradient-to-br from-[#FFFFFF] via-[#F8FAFC] to-[#F1F5F9] text-[#18181B]'
      }`}
    >
      {/* Top Mobile Bar */}
      <header
        className={`lg:hidden sticky top-0 z-40 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b transition-colors ${
          isDark
            ? 'bg-[#101827]/90 border-[#526984]/30'
            : 'bg-white/90 border-[#E2E8F0]'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isDark ? 'bg-[#172438] border-[#526984]/40 text-[#F1F4F8]' : 'bg-white border-[#E2E8F0] text-[#18181B]'
            }`}
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm tracking-tight text-light-text dark:text-[#F1F4F8]">AVIOCLOUD</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-red-500/15 text-red-600 dark:text-red-400 font-semibold">
              ADMIN
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <div
            className={`w-7 h-7 rounded-full text-[11px] font-mono font-bold flex items-center justify-center ${
              isDark ? 'bg-[#1B2A40] text-[#F1F4F8] border border-[#526984]/40' : 'bg-[#18181B] text-[#FFFFFF]'
            }`}
          >
            {user?.avatarInitials || 'AD'}
          </div>
        </div>
      </header>

      {/* Desktop Sticky Unified Header Row */}
      <div
        className={`hidden lg:flex h-14 sticky top-0 z-30 transition-colors backdrop-blur-md glass-rich elevation-2 border-b items-center ${
          isDark
            ? 'bg-[#101827]/90 border-[#526984]/30'
            : 'bg-white/90 border-[#E2E8F0]'
        }`}
      >
        <div className="w-60 shrink-0 px-5 flex items-center justify-between border-r border-inherit">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-tight text-light-text dark:text-[#F1F4F8]">AVIOCLOUD</span>
              <span className="text-[9px] uppercase font-mono px-1.5 py-0.2 rounded bg-red-500/15 text-red-600 dark:text-red-400 font-bold">
                ADMIN
              </span>
            </div>
            <span className={`text-[11px] ${isDark ? 'text-[#7F91A8]' : 'text-[#64748B]'}`}>
              Operations Console
            </span>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-between px-8">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-sm sm:text-base font-bold tracking-tight truncate text-light-text dark:text-[#F1F4F8]">
              {pageTitle}
            </h1>
            {pageSubtitle && (
              <span className={`hidden xl:inline text-xs truncate ${isDark ? 'text-[#AAB7C7]' : 'text-[#64748B]'}`}>
                — {pageSubtitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle />
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex-1 flex w-full">
        {/* Desktop Sticky Sidebar */}
        <aside
          className={`hidden lg:flex flex-col w-60 border-r shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto select-none transition-colors ${
            isDark
              ? 'bg-gradient-to-b from-[#0C1421] via-[#101827] to-[#0C1421] border-[#526984]/30'
              : 'bg-gradient-to-b from-white via-[#F9FAFB] to-[#F1F5F9] border-[#E2E8F0]'
          }`}
        >
          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
            {navSections.map((sec) => (
              <div key={sec.title} className="space-y-1">
                <span className={`px-3 text-[10px] font-mono font-bold tracking-wider uppercase ${isDark ? 'text-[#7F91A8]' : 'text-[#94A3B8]'}`}>
                  {sec.title}
                </span>
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id || (item.aliases && item.aliases.includes(activeTab));
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.path)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                        isActive
                          ? isDark
                            ? 'bg-[#1B2A40] text-[#F1F4F8] font-semibold shadow-xs border border-[#526984]/50'
                            : 'bg-white text-zinc-900 font-semibold shadow-xs border border-[#E2E8F0]'
                          : isDark
                          ? 'text-[#AAB7C7] hover:text-[#F1F4F8] hover:bg-[#172438]'
                          : 'text-[#64748B] hover:text-[#0F172A] hover:bg-white/60'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Footer */}
          <div className="p-3 border-t border-inherit flex flex-col gap-2">
            {/* Admin Pill */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className={`w-full flex items-center justify-between p-2 rounded-xl border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#172438] border-[#526984]/30 hover:border-[#526984]/60'
                    : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] shadow-2xs'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-full font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-[#1B2A40] text-[#F1F4F8] border border-[#526984]/40' : 'bg-[#18181B] text-[#FFFFFF]'
                    }`}
                  >
                    {user?.avatarInitials || 'AW'}
                  </div>
                  <div className="flex flex-col text-left min-w-0">
                    <span className="text-xs font-semibold truncate leading-tight text-light-text dark:text-[#F1F4F8]">
                      {user?.fullName || 'Administrator'}
                    </span>
                    <span className={`text-[10px] truncate ${isDark ? 'text-[#7F91A8]' : 'text-[#64748B]'}`}>
                      Admin Privileges
                    </span>
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-60 text-light-text dark:text-[#AAB7C7]" />
              </button>

              {userMenuOpen && (
                <div
                  className={`absolute bottom-full mb-2 left-0 w-full rounded-xl border p-1 shadow-xl z-50 glass-deep elevation-4 flex flex-col gap-0.5 ${
                    isDark ? 'bg-[#172438] border-[#526984]/40' : 'bg-white border-[#E2E8F0]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-500 hover:bg-red-500/10 transition-colors text-left cursor-pointer"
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
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
            <div
              className={`relative w-64 border-r h-full flex flex-col p-5 z-10 ${
                isDark ? 'bg-[#101827] border-[#526984]/30 text-[#F1F4F8]' : 'bg-white border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-center justify-between pb-4 border-b border-inherit">
                <span className="font-extrabold text-sm tracking-tight text-light-text dark:text-[#F1F4F8]">AVIO ADMIN</span>
                <button onClick={() => setMobileMenuOpen(false)} className="opacity-70 hover:opacity-100 cursor-pointer">
                  <X className="w-5 h-5 text-light-text dark:text-[#F1F4F8]" />
                </button>
              </div>


              <nav className="flex-1 py-4 space-y-4 overflow-y-auto">
                {navSections.map((sec) => (
                  <div key={sec.title} className="space-y-1">
                    <span className={`px-3 text-[10px] font-mono font-bold tracking-wider uppercase ${isDark ? 'text-[#7F91A8]' : 'text-[#94A3B8]'}`}>
                      {sec.title}
                    </span>
                    {sec.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id || (item.aliases && item.aliases.includes(activeTab));
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            navigate(item.path);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                            isActive
                              ? isDark
                                ? 'bg-[#1B2A40] text-[#F1F4F8] font-semibold border border-[#526984]/50'
                                : 'bg-[#F1F5F9] text-[#18181B] font-semibold'
                              : isDark
                              ? 'text-[#AAB7C7] hover:text-[#F1F4F8] hover:bg-[#172438]'
                              : 'text-[#64748B] hover:text-[#18181B]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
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

        {/* Content Area (Clean body without redundant title banner) */}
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
