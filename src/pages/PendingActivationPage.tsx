import React, { useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { CheckCircle2, ShieldAlert, LogOut, ArrowRight, Mail } from 'lucide-react';

export function PendingActivationPage() {
  const { user, logout, isLoading } = usePortalAuth();
  const { navigate } = useRouter();

  // Instant redirection: No manual review or waiting barrier for clients or admins
  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        navigate('/login');
      } else if (user.role === 'admin') {
        navigate('/admin/dashboard');
      } else if (user.role === 'affiliate') {
        navigate('/affiliate/dashboard');
      } else {
        // Direct instant access for clients
        navigate('/portal');
      }
    }
  }, [user, isLoading, navigate]);

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const handleProceed = () => {
    if (user?.role === 'admin') {
      navigate('/admin/dashboard');
    } else if (user?.role === 'affiliate') {
      navigate('/affiliate/dashboard');
    } else {
      navigate('/portal');
    }
  };

  return (
    <>
      <SEOHead
        title="Account Ready | AVIO CLOUD"
        description="Your AVIO CLOUD account has been authenticated with immediate portal access."
        path="/pending-activation"
      />

      <section className="py-12 sm:py-16 lg:py-24 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] min-h-[80vh] flex items-center justify-center px-4 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="w-full max-w-lg mx-auto relative z-10">
          <div className="p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 backdrop-blur-xl border border-[#E2E2E2] dark:border-[#526984]/40 shadow-2xl dark:shadow-[#0C1421]/80 flex flex-col gap-6 text-center sm:text-left">
            
            {/* Status Icon */}
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto sm:mx-0">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            {/* Header */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 justify-center sm:justify-start">
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  INSTANT SERVICE ACTIVATION
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                Account Activated
              </h1>
              <p className="text-sm text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
                Welcome to AVIO CLOUD{user?.fullName ? `, ${user.fullName}` : ''}. Your account is fully active and ready.
              </p>
            </div>

            {/* Detail Box */}
            <div className="p-5 rounded-2xl bg-[#FAFAFA] dark:bg-[#0C1421] border border-[#E2E2E2] dark:border-[#526984]/40 text-xs text-[#666666] dark:text-[#AAB7C7] flex flex-col gap-2.5 leading-relaxed text-left">
              <div className="flex items-center gap-2 font-semibold text-[#171717] dark:text-[#F1F4F8]">
                <span>Immediate Portal Access Granted:</span>
              </div>
              <p className="text-[#666666] dark:text-[#AAB7C7]">
                Your environment is live. No administrative approval or waiting period is required. You can manage your projects, hosting services, and billing directly.
              </p>
              <div className="mt-1 pt-2 border-t border-[#E2E2E2] dark:border-[#526984]/30 text-[11px] font-mono text-[#858585] dark:text-[#7F91A8]">
                Authenticated Email: {user?.email || 'N/A'}
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleProceed}
                className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-3 w-full sm:w-auto flex items-center justify-center gap-2 cursor-pointer font-bold"
              >
                <span>Enter {user?.role === 'admin' ? 'Admin Portal' : 'Client Portal'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="btn-mirage-secondary text-xs uppercase tracking-wider px-6 py-3 w-full sm:w-auto flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
