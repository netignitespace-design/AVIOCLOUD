import React, { useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { SEOHead } from '../components/SEOHead';
import { Shield, LayoutDashboard, Share2, LogOut, ArrowRight, CheckCircle2 } from 'lucide-react';

export function SelectPortalPage() {
  const { user, isLoading, logout, switchRole } = usePortalAuth();
  const { navigate } = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        navigate('/login');
      } else if (user.role === 'none') {
        navigate('/access-denied');
      } else if (!user.availableRoles || user.availableRoles.length <= 1) {
        // If user has only one role, navigate directly
        if (user.role === 'admin') {
          navigate('/admin/dashboard');
        } else if (user.role === 'affiliate') {
          navigate('/affiliate/dashboard');
        } else {
          navigate('/portal');
        }
      }
    }
  }, [user, isLoading, navigate]);

  const handleSelect = (selectedRole: 'admin' | 'client' | 'affiliate') => {
    switchRole(selectedRole);
    if (selectedRole === 'admin') {
      navigate('/admin/dashboard');
    } else if (selectedRole === 'affiliate') {
      navigate('/affiliate/dashboard');
    } else {
      navigate('/portal');
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  if (isLoading || !user) {
    return null;
  }

  const roles = user.availableRoles || [user.role as any];

  return (
    <>
      <SEOHead
        title="Select Portal | AVIO CLOUD"
        description="Choose which portal environment to open."
        path="/select-portal"
      />

      <section className="portal-root min-h-[85vh] py-16 sm:py-24 bg-[var(--portal-bg)] text-[var(--portal-text)] flex items-center justify-center px-4 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-[var(--portal-accent-soft)] rounded-full blur-[120px] pointer-events-none -z-0" />

        <div className="w-full max-w-2xl mx-auto relative z-10 flex flex-col gap-8">
          {/* Header */}
          <div className="text-center space-y-2">
            <span className="text-[11px] font-mono uppercase tracking-widest font-semibold text-[var(--portal-text-muted)] block">
              MULTI-ROLE ACCOUNT
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--portal-text)]">
              Select Your Portal
            </h1>
            <p className="text-sm text-[var(--portal-text-secondary)] max-w-md mx-auto leading-relaxed">
              Welcome back, <strong className="text-[var(--portal-text)]">{user.fullName}</strong>. Your account is authorized across multiple environments. Choose which portal to open:
            </p>
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Admin Portal Card */}
            {roles.includes('admin') && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => handleSelect('admin')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleSelect('admin');
                  }
                }}
                className="group p-6 rounded-2xl bg-[var(--portal-surface)] portal-glass-panel border border-[var(--portal-border)] hover:border-[var(--portal-accent-border)] shadow-sm hover:shadow-xl transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)] flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--portal-accent-soft)] border border-[var(--portal-accent-border)] text-[var(--portal-accent-text)] flex items-center justify-center">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[var(--portal-text)] flex items-center justify-between">
                      <span>Admin Portal</span>
                      <ArrowRight className="w-4 h-4 text-[var(--portal-text-muted)] group-hover:translate-x-1 transition-transform" />
                    </h2>
                    <p className="text-xs text-[var(--portal-text-secondary)] mt-1.5 leading-relaxed">
                      Operations console: manage clients, CRM deals, active services, invoicing, support tickets, and system governance.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--portal-border)] flex items-center justify-between text-[11px] font-mono text-[var(--portal-text-muted)]">
                  <span>Authorized Role: {user.adminRole || 'Administrator'}</span>
                  <span className="text-[var(--portal-accent-text)] font-bold group-hover:underline">Enter &rarr;</span>
                </div>
              </div>
            )}

            {/* Client Portal Card */}
            {roles.includes('client') && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => handleSelect('client')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleSelect('client');
                  }
                }}
                className="group p-6 rounded-2xl bg-[var(--portal-surface)] portal-glass-panel border border-[var(--portal-border)] hover:border-[var(--portal-accent-border)] shadow-sm hover:shadow-xl transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)] flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--portal-accent-soft)] border border-[var(--portal-accent-border)] text-[var(--portal-accent-text)] flex items-center justify-center">
                    <LayoutDashboard className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[var(--portal-text)] flex items-center justify-between">
                      <span>Client Portal</span>
                      <ArrowRight className="w-4 h-4 text-[var(--portal-text-muted)] group-hover:translate-x-1 transition-transform" />
                    </h2>
                    <p className="text-xs text-[var(--portal-text-secondary)] mt-1.5 leading-relaxed">
                      Management client workspace: track sprint deliverables, review staging sites, submit support tickets, and view tax invoices.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--portal-border)] flex items-center justify-between text-[11px] font-mono text-[var(--portal-text-muted)]">
                  <span>Workspace: {user.businessName || 'Management Client'}</span>
                  <span className="text-[var(--portal-accent-text)] font-bold group-hover:underline">Enter &rarr;</span>
                </div>
              </div>
            )}

            {/* Affiliate Portal Card */}
            {roles.includes('affiliate') && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => handleSelect('affiliate')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleSelect('affiliate');
                  }
                }}
                className="group p-6 rounded-2xl bg-[var(--portal-surface)] portal-glass-panel border border-[var(--portal-border)] hover:border-[var(--portal-accent-border)] shadow-sm hover:shadow-xl transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)] flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--portal-accent-soft)] border border-[var(--portal-accent-border)] text-[var(--portal-accent-text)] flex items-center justify-center">
                    <Share2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[var(--portal-text)] flex items-center justify-between">
                      <span>Affiliate Portal</span>
                      <ArrowRight className="w-4 h-4 text-[var(--portal-text-muted)] group-hover:translate-x-1 transition-transform" />
                    </h2>
                    <p className="text-xs text-[var(--portal-text-secondary)] mt-1.5 leading-relaxed">
                      Partner console: inspect referral conversions, 20% net recurring commissions, EFT payout history, and promotional tools.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--portal-border)] flex items-center justify-between text-[11px] font-mono text-[var(--portal-text-muted)]">
                  <span>Code: {user.affiliateCode || 'ACTIVE'}</span>
                  <span className="text-[var(--portal-accent-text)] font-bold group-hover:underline">Enter &rarr;</span>
                </div>
              </div>
            )}
          </div>

          {/* Footer action */}
          <div className="flex items-center justify-center pt-4">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 text-xs text-[var(--portal-text-muted)] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
