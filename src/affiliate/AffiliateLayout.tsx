import React, { useState, ReactNode } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { ThemeToggle } from '../components/ThemeToggle';
import {
  LayoutDashboard,
  Users,
  Coins,
  CreditCard,
  Building2,
  LogOut,
  Menu,
  X,
  ChevronDown,
} from 'lucide-react';

interface AffiliateLayoutProps {
  children: ReactNode;
  activeTab: 'overview' | 'referrals' | 'commissions' | 'payouts' | 'banking';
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
  const { isDark } = useTheme();
  const { navigate } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const navItems = [
    { id: 'overview', label: 'Overview', path: '/affiliate/dashboard', icon: LayoutDashboard },
    { id: 'referrals', label: 'Attributed Leads', path: '/affiliate/referrals', icon: Users },
    { id: 'commissions', label: 'Commissions', path: '/affiliate/commissions', icon: Coins },
    { id: 'payouts', label: 'Payout History', path: '/affiliate/payouts', icon: CreditCard },
    { id: 'banking', label: 'EFT Banking', path: '/affiliate/banking', icon: Building2 },
  ];

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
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
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
              PARTNER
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
            {user?.avatarInitials || 'AF'}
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
        {/* Left Brand Header Box */}
        <div className="w-60 shrink-0 px-5 flex items-center justify-between border-r border-inherit">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-tight text-light-text dark:text-[#F1F4F8]">AVIOCLOUD</span>
              <span className="text-[9px] uppercase font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                PARTNER
              </span>
            </div>
            <span className={`text-[11px] ${isDark ? 'text-[#7F91A8]' : 'text-[#64748B]'}`}>
              Affiliate Console
            </span>
          </div>
        </div>

        {/* Right Header Section: Page Title starting right at sidebar edge */}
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
            {referralCode && (
              <div className="hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-mono bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                <span className="font-semibold">Code:</span>
                <span className="font-bold">{referralCode}</span>
              </div>
            )}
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
          <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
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
          </nav>

          {/* Footer */}
          <div className="p-3 border-t border-inherit flex flex-col gap-2">
            {/* Partner Pill */}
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
                    {user?.avatarInitials || 'AF'}
                  </div>
                  <div className="flex flex-col text-left min-w-0">
                    <span className="text-xs font-semibold truncate leading-tight text-light-text dark:text-[#F1F4F8]">
                      {user?.fullName || 'Partner'}
                    </span>
                    <span className={`text-[10px] truncate ${isDark ? 'text-[#7F91A8]' : 'text-[#64748B]'}`}>
                      {referralCode ? `Ref: ${referralCode}` : 'Partner Privileges'}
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
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm tracking-tight text-light-text dark:text-[#F1F4F8]">AVIOCLOUD</span>
                  <span className="text-[9px] uppercase font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                    PARTNER
                  </span>
                </div>
                <button onClick={() => setMobileMenuOpen(false)} className="opacity-70 hover:opacity-100 cursor-pointer">
                  <X className="w-5 h-5 text-light-text dark:text-[#F1F4F8]" />
                </button>
              </div>

              {referralCode && (
                <div className="mt-4 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
                  <div className="text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400 font-bold">Your Referral Code</div>
                  <div className="font-mono font-bold text-sm text-[#171717] dark:text-[#F1F4F8] mt-0.5">{referralCode}</div>
                </div>
              )}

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
              </nav>

              <div className="pt-3 border-t border-inherit flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-500 bg-red-500/10 cursor-pointer"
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
