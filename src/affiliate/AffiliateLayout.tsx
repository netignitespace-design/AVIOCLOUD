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
  ShieldCheck,
  ChevronDown,
  Sparkles,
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
      {/* Mobile Header */}
      <header
        className={`lg:hidden sticky top-0 z-40 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b transition-colors ${
          isDark ? 'bg-[#0E0E14]/90 border-white/[0.08]' : 'bg-white/90 border-[#E2E8F0]'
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

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            className={`relative max-w-xs w-full h-full p-6 flex flex-col justify-between shadow-2xl z-10 transition-colors ${
              isDark ? 'bg-[#0E0E14] border-r border-white/10 text-[#F4F4F5]' : 'bg-white border-r border-[#E2E8F0] text-[#18181B]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between pb-6 border-b border-inherit">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-base tracking-tight">AVIOCLOUD</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold">
                    PARTNER
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 rounded-md text-[#858585]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {referralCode && (
                <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
                  <div className="text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400 font-bold">Your Referral Code</div>
                  <div className="font-mono font-bold text-sm text-[#171717] dark:text-[#F5F5F5] mt-0.5">{referralCode}</div>
                </div>
              )}

              <nav className="mt-6 flex flex-col gap-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        navigate(item.path);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all text-left ${
                        isActive
                          ? isDark
                            ? 'bg-[#1E1E24] text-white border border-white/10'
                            : 'bg-[#18181B] text-white'
                          : 'text-[#858585] hover:text-current hover:bg-neutral-500/10'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-6 border-t border-inherit">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-500/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Main Grid */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 gap-8">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col justify-between w-60 shrink-0 sticky top-6 h-[calc(100vh-3rem)]">
          <div>
            {/* Brand Card */}
            <div
              className={`p-4 rounded-2xl border transition-colors ${
                isDark ? 'bg-[#121218] border-white/[0.08]' : 'bg-white border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm tracking-tight">AVIOCLOUD</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                  PARTNER
                </span>
              </div>
              <p className="text-[11px] text-[#858585] dark:text-[#737373] mt-1 leading-snug">
                Partner Affiliate Network · 20% Net Commission
              </p>

              {referralCode && (
                <div className="mt-3 pt-3 border-t border-inherit">
                  <div className="text-[10px] font-mono uppercase text-[#858585] dark:text-[#737373]">Referral Code</div>
                  <div className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">{referralCode}</div>
                </div>
              )}
            </div>

            {/* Navigation Links */}
            <nav className="mt-4 flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left cursor-pointer ${
                      isActive
                        ? isDark
                          ? 'bg-[#1C1C24] text-white border border-white/10 shadow-xs'
                          : 'bg-[#18181B] text-white shadow-xs'
                        : 'text-[#858585] hover:text-current hover:bg-neutral-500/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* User Profile Card & Sign Out */}
          <div
            className={`p-3 rounded-2xl border transition-colors flex items-center justify-between ${
              isDark ? 'bg-[#121218] border-white/[0.08]' : 'bg-white border-[#E2E8F0]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-7 h-7 rounded-xl text-[11px] font-mono font-bold flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-white text-black' : 'bg-black text-white'
                }`}
              >
                {user?.avatarInitials || 'AF'}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{user?.fullName || 'Partner'}</div>
                <div className="text-[10px] font-mono text-[#858585] dark:text-[#737373] truncate">
                  {user?.email}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <ThemeToggle />
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign Out"
                className="p-1.5 rounded-lg text-[#858585] hover:text-red-500 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Pane */}
        <main className="flex-1 min-w-0 flex flex-col">
          {/* Header Title Section */}
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              {breadcrumb && (
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373] mb-1">
                  Partner Portal → {breadcrumb}
                </div>
              )}
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{pageTitle}</h1>
              {pageSubtitle && (
                <p className="text-xs sm:text-sm text-[#858585] dark:text-[#737373] mt-1 max-w-2xl leading-relaxed">
                  {pageSubtitle}
                </p>
              )}
            </div>
          </div>

          {/* Render Active View */}
          <div className="flex-1">{children}</div>
        </main>
      </div>
    </div>
  );
}
