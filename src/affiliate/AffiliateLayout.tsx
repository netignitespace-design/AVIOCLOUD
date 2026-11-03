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
  ExternalLink,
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
  breadcrumb,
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
            className={`p-1.5 rounded-lg border transition-colors ${
              isDark ? 'bg-[#14141A] border-white/10 text-[#F4F4F5]' : 'bg-white border-[#E2E8F0] text-[#18181B]'
            }`}
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm tracking-tight">AVIOCLOUD</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
              PARTNER
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <div
            className={`w-7 h-7 rounded-full text-[11px] font-mono font-bold flex items-center justify-center ${
              isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
            }`}
          >
            {user?.avatarInitials || 'AF'}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex w-full">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex flex-col w-60 border-r shrink-0 sticky top-0 h-screen select-none transition-colors ${
            isDark
              ? 'bg-gradient-to-b from-[#111116] via-[#0E0E13] to-[#0A0A0D] border-white/[0.08]'
              : 'bg-gradient-to-b from-white via-[#F9FAFB] to-[#F1F5F9] border-[#E2E8F0]'
          }`}
        >
          {/* Header */}
          <div className="p-5 border-b border-inherit flex items-center justify-between">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm tracking-tight">AVIOCLOUD</span>
                <span className="text-[9px] uppercase font-mono px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                  PARTNER
                </span>
              </div>
              <span className={`text-[11px] ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}>
                Affiliate Console
              </span>
            </div>
          </div>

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

          {/* Footer */}
          <div className="p-3 border-t border-inherit flex flex-col gap-2">
            <button
              type="button"
              onClick={() => navigate('/portal')}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] transition-colors cursor-pointer ${
                isDark ? 'text-[#71717A] hover:text-[#D4D4D8]' : 'text-[#A1A1AA] hover:text-[#52525B]'
              }`}
            >
              <span>View Client Portal</span>
              <ExternalLink className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] transition-colors cursor-pointer ${
                isDark ? 'text-[#71717A] hover:text-[#D4D4D8]' : 'text-[#A1A1AA] hover:text-[#52525B]'
              }`}
            >
              <span>Public Website</span>
              <ExternalLink className="w-3 h-3" />
            </button>

            {/* Partner Pill */}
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
                    {user?.avatarInitials || 'AF'}
                  </div>
                  <div className="flex flex-col text-left min-w-0">
                    <span className="text-xs font-semibold truncate leading-tight">
                      {user?.fullName || 'Partner'}
                    </span>
                    <span className={`text-[10px] truncate ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}>
                      {referralCode ? `Ref: ${referralCode}` : 'Partner Privileges'}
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
                    onClick={handleSignOut}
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
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
            <div
              className={`relative w-64 border-r h-full flex flex-col p-5 z-10 ${
                isDark ? 'bg-[#111116] border-white/10' : 'bg-white border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-center justify-between pb-4 border-b border-inherit">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm tracking-tight">AVIOCLOUD</span>
                  <span className="text-[9px] uppercase font-mono px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                    PARTNER
                  </span>
                </div>
                <button onClick={() => setMobileMenuOpen(false)} className="opacity-70 hover:opacity-100 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {referralCode && (
                <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
                  <div className="text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400 font-bold">Your Referral Code</div>
                  <div className="font-mono font-bold text-sm text-[#171717] dark:text-[#F5F5F5] mt-0.5">{referralCode}</div>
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
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        isActive
                          ? isDark
                            ? 'bg-white/10 text-[#FFFFFF] font-semibold'
                            : 'bg-[#F1F5F9] text-[#18181B] font-semibold'
                          : isDark
                          ? 'text-[#A1A1AA] hover:text-[#FFFFFF]'
                          : 'text-[#64748B] hover:text-[#18181B]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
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

        {/* Content Area */}
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          {/* Top Bar */}
          <header
            className={`hidden lg:flex items-center justify-between px-8 py-3.5 border-b sticky top-0 z-30 transition-colors backdrop-blur-md ${
              isDark ? 'bg-[#0E0E14]/85 border-white/[0.08]' : 'bg-white/85 border-[#E2E8F0]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs">
              <span className={`font-mono text-[11px] uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                Partner Portal
              </span>
              {breadcrumb && (
                <>
                  <span className="opacity-40">/</span>
                  <span className="font-medium">{breadcrumb}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              {referralCode && (
                <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <span className="font-semibold">Code:</span>
                  <span className="font-bold">{referralCode}</span>
                </div>
              )}
              <ThemeToggle />
            </div>
          </header>

          {/* Heading */}
          <div
            className={`px-6 sm:px-8 py-6 border-b transition-colors ${
              isDark
                ? 'bg-gradient-to-r from-[#111116] via-[#14141A] to-[#0E0E13] border-white/[0.08]'
                : 'bg-gradient-to-r from-white via-[#F8FAFC] to-[#F1F5F9] border-[#E2E8F0]'
            }`}
          >
            <div className="max-w-6xl mx-auto flex flex-col gap-1">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {pageTitle}
              </h1>
              {pageSubtitle && (
                <p className={`text-xs max-w-2xl leading-relaxed ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}>
                  {pageSubtitle}
                </p>
              )}
            </div>
          </div>

          {/* Body */}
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
