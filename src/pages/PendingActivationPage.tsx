import React from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Clock, ShieldAlert, LogOut, ArrowLeft, Mail } from 'lucide-react';

export function PendingActivationPage() {
  const { user, logout } = usePortalAuth();
  const { navigate } = useRouter();

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      <SEOHead
        title="Account Awaiting Activation | AVIO CLOUD"
        description="Your AVIO CLOUD account has been authenticated and is awaiting onboarding approval or service activation."
        path="/pending-activation"
      />

      <section className="py-12 sm:py-16 lg:py-24 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] min-h-[80vh] flex items-center justify-center px-4 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="w-full max-w-lg mx-auto relative z-10">
          <div className="p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 backdrop-blur-xl border border-[#E2E2E2] dark:border-[#526984]/40 shadow-2xl dark:shadow-[#0C1421]/80 flex flex-col gap-6 text-center sm:text-left">
            
            {/* Status Icon */}
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center mx-auto sm:mx-0">
              <Clock className="w-7 h-7" />
            </div>

            {/* Header */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 justify-center sm:justify-start">
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-3 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                  AWAITING SERVICE ACTIVATION
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                Account Under Review
              </h1>
              <p className="text-sm text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
                Welcome to AVIO CLOUD{user?.fullName ? `, ${user.fullName}` : ''}. Your login credentials have been verified successfully.
              </p>
            </div>

            {/* Detail Box */}
            <div className="p-5 rounded-2xl bg-[#FAFAFA] dark:bg-[#0C1421] border border-[#E2E2E2] dark:border-[#526984]/40 text-xs text-[#666666] dark:text-[#AAB7C7] flex flex-col gap-2.5 leading-relaxed text-left">
              <div className="flex items-center gap-2 font-semibold text-[#171717] dark:text-[#F1F4F8]">
                <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Next steps for activation:</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[#666666] dark:text-[#AAB7C7]">
                <li>
                  Client portal environments are provisioned following the approval of your management service agreement and onboarding schedule.
                </li>
                <li>
                  If you have already submitted your onboarding information, engineering is preparing your private dashboard.
                </li>
                <li>
                  If you require immediate assistance or are awaiting an onboarding invitation, contact our operations desk.
                </li>
              </ul>
              <div className="mt-1 pt-2 border-t border-[#E2E2E2] dark:border-[#526984]/30 text-[11px] font-mono text-[#858585] dark:text-[#7F91A8]">
                Authenticated Email: {user?.email || 'N/A'}
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSignOut}
                className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-3 w-full sm:w-auto flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>

              <a
                href="mailto:enquiries@aviocloud.co.za?subject=AVIO%20CLOUD%20Portal%20Activation%20Inquiry"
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
                <span>Return to Home</span>
              </button>
            </div>

          </div>
        </div>
      </section>
    </>
  );
}
