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

      <section className="min-h-[85vh] py-16 sm:py-24 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] flex items-center justify-center px-4 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-[#35577D]/15 rounded-full blur-[120px] pointer-events-none -z-0" />

        <div className="w-full max-w-2xl mx-auto relative z-10 flex flex-col gap-8">
          {/* Header */}
          <div className="text-center space-y-2">
            <span className="text-[10px] font-mono uppercase tracking-widest font-bold px-3 py-1 rounded-full bg-[#35577D]/15 text-[#35577D] dark:text-[#7F91A8] border border-[#35577D]/30 inline-block">
              MULTI-ROLE ACCOUNT
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
              Select Your Portal
            </h1>
            <p className="text-sm text-[#666666] dark:text-[#AAB7C7] max-w-md mx-auto leading-relaxed">
              Welcome back, <strong className="text-[#171717] dark:text-[#F1F4F8]">{user.fullName}</strong>. Your account is authorized across multiple environments. Choose which portal to open:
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
                className="group p-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 backdrop-blur-xl border border-[#E2E2E2] dark:border-[#526984]/40 hover:border-[#171717] dark:hover:border-[#7F91A8] shadow-lg hover:shadow-2xl transition-all cursor-pointer flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#171717] dark:text-[#F1F4F8] flex items-center justify-between">
                      <span>Admin Portal</span>
                      <ArrowRight className="w-4 h-4 text-[#858585] dark:text-[#7F91A8] group-hover:translate-x-1 transition-transform" />
                    </h2>
                    <p className="text-xs text-[#666666] dark:text-[#AAB7C7] mt-1.5 leading-relaxed">
                      Operations console: manage clients, CRM deals, active services, invoicing, support tickets, and system governance.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E2E2E2] dark:border-[#526984]/30 flex items-center justify-between text-[11px] font-mono text-[#858585] dark:text-[#7F91A8]">
                  <span>Authorized Role: {user.adminRole || 'Administrator'}</span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold group-hover:underline">Enter &rarr;</span>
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
                className="group p-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 backdrop-blur-xl border border-[#E2E2E2] dark:border-[#526984]/40 hover:border-[#171717] dark:hover:border-[#7F91A8] shadow-lg hover:shadow-2xl transition-all cursor-pointer flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <LayoutDashboard className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#171717] dark:text-[#F1F4F8] flex items-center justify-between">
                      <span>Client Portal</span>
                      <ArrowRight className="w-4 h-4 text-[#858585] dark:text-[#7F91A8] group-hover:translate-x-1 transition-transform" />
                    </h2>
                    <p className="text-xs text-[#666666] dark:text-[#AAB7C7] mt-1.5 leading-relaxed">
                      Management client workspace: track sprint deliverables, review staging sites, submit support tickets, and view tax invoices.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E2E2E2] dark:border-[#526984]/30 flex items-center justify-between text-[11px] font-mono text-[#858585] dark:text-[#7F91A8]">
                  <span>Workspace: {user.businessName || 'Management Client'}</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold group-hover:underline">Enter &rarr;</span>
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
                className="group p-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 backdrop-blur-xl border border-[#E2E2E2] dark:border-[#526984]/40 hover:border-[#171717] dark:hover:border-[#7F91A8] shadow-lg hover:shadow-2xl transition-all cursor-pointer flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                    <Share2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#171717] dark:text-[#F1F4F8] flex items-center justify-between">
                      <span>Affiliate Portal</span>
                      <ArrowRight className="w-4 h-4 text-[#858585] dark:text-[#7F91A8] group-hover:translate-x-1 transition-transform" />
                    </h2>
                    <p className="text-xs text-[#666666] dark:text-[#AAB7C7] mt-1.5 leading-relaxed">
                      Partner console: inspect referral conversions, 20% net recurring commissions, EFT payout history, and promotional tools.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E2E2E2] dark:border-[#526984]/30 flex items-center justify-between text-[11px] font-mono text-[#858585] dark:text-[#7F91A8]">
                  <span>Code: {user.affiliateCode || 'ACTIVE'}</span>
                  <span className="text-cyan-600 dark:text-cyan-400 font-bold group-hover:underline">Enter &rarr;</span>
                </div>
              </div>
            )}
          </div>

          {/* Footer action */}
          <div className="flex items-center justify-center pt-4">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 text-xs text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer"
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
