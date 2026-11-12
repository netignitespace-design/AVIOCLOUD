import React from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { SEOHead } from '../components/SEOHead';
import { ShieldAlert, LogOut, ArrowLeft, Mail } from 'lucide-react';

export function AccessDeniedPage() {
  const { user, logout } = usePortalAuth();
  const { navigate } = useRouter();

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const reason =
    user?.accessDeniedReason ||
    'Your authenticated account does not currently possess authorized access to any AVIO CLOUD portal. Access is strictly granted to provisioned clients, active administrators, and approved affiliate partners.';

  return (
    <>
      <SEOHead
        title="Access Denied | AVIO CLOUD"
        description="Your account is not authorized for portal access."
        path="/access-denied"
      />

      <section className="min-h-[80vh] py-16 sm:py-24 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] flex items-center justify-center px-4 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-red-500/10 rounded-full blur-[100px] pointer-events-none -z-0" />

        <div className="w-full max-w-lg mx-auto relative z-10">
          <div className="p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 backdrop-blur-xl border border-red-500/20 dark:border-red-500/30 shadow-2xl dark:shadow-[#0C1421]/80 flex flex-col gap-6 text-center sm:text-left">
            
            {/* Status Icon */}
            <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mx-auto sm:mx-0">
              <ShieldAlert className="w-7 h-7" />
            </div>

            {/* Header */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 justify-center sm:justify-start">
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-3 py-1 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30">
                  ACCESS RESTRICTED
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                Portal Authorization Required
              </h1>
              <p className="text-sm text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
                {reason}
              </p>
            </div>

            {/* Detail Box */}
            <div className="p-5 rounded-2xl bg-[#FAFAFA] dark:bg-[#0C1421] border border-[#E2E2E2] dark:border-[#526984]/40 text-xs text-[#666666] dark:text-[#AAB7C7] flex flex-col gap-2.5 leading-relaxed text-left">
              <div className="flex items-center gap-2 font-semibold text-[#171717] dark:text-[#F1F4F8]">
                <span>Session Details:</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[#666666] dark:text-[#AAB7C7]">
                <li>
                  Authenticated User ID: <span className="font-mono text-[11px] text-[#171717] dark:text-[#F1F4F8]">{user?.id || 'Unauthenticated'}</span>
                </li>
                <li>
                  Email Address: <span className="font-mono text-[11px] text-[#171717] dark:text-[#F1F4F8]">{user?.email || 'N/A'}</span>
                </li>
                <li>
                  Status: <span className="font-semibold text-red-600 dark:text-red-400">No active portal roles provisioned</span>
                </li>
              </ul>
              <div className="mt-1 pt-2 border-t border-[#E2E2E2] dark:border-[#526984]/30 text-[11px] text-[#858585] dark:text-[#7F91A8]">
                If you are an onboarding client or registered partner, contact our operations desk to verify account credentials.
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSignOut}
                className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-3 w-full sm:w-auto flex items-center justify-center gap-2 cursor-pointer font-bold"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out & Try Other Account</span>
              </button>

              <a
                href="mailto:enquiries@aviocloud.co.za?subject=AVIO%20CLOUD%20Portal%20Access%20Assistance"
                className="btn-mirage-secondary text-xs uppercase tracking-wider px-6 py-3 w-full sm:w-auto flex items-center justify-center gap-2"
              >
                <Mail className="w-4 h-4" />
                <span>Contact Operations</span>
              </a>

              <button
                type="button"
                onClick={() => navigate('/')}
                className="w-full sm:w-auto sm:ml-auto px-4 py-3 text-xs text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
            </div>

          </div>
        </div>
      </section>
    </>
  );
}
