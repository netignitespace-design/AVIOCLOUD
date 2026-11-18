import React from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { SEOHead } from '../components/SEOHead';
import { ShieldAlert, LogOut, ArrowLeft, Mail, ArrowRight } from 'lucide-react';

export function AccessDeniedPage() {
  const { user, logout } = usePortalAuth();
  const { navigate } = useRouter();

  // Role data is used only to select a safe destination. It is never rendered.
  const activeRoles: Array<'admin' | 'client' | 'affiliate'> = user?.availableRoles !== undefined
    ? user.availableRoles
    : user?.role && user.role !== 'none' && user.role !== 'pending'
      ? [user.role]
      : [];

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const handleContinue = () => {
    if (activeRoles.length > 1) {
      navigate('/select-portal');
    } else if (activeRoles.includes('admin')) {
      navigate('/admin/dashboard');
    } else if (activeRoles.includes('client')) {
      navigate('/portal');
    } else if (activeRoles.includes('affiliate')) {
      navigate('/affiliate/dashboard');
    }
  };

  return (
    <>
      <SEOHead
        title="Access Restricted | AVIO CLOUD"
        description="AVIO CLOUD portal access assistance."
        path="/access-denied"
      />

      <section className="auth-page min-h-[80vh] py-16 sm:py-24 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] flex items-center justify-center px-4 transition-colors duration-200 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-red-500/10 rounded-full blur-[100px] pointer-events-none -z-0" />

        <div className="w-full max-w-lg mx-auto relative z-10">
          <div className="auth-card auth-card-danger p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 backdrop-blur-xl border border-red-500/20 dark:border-red-500/30 shadow-2xl dark:shadow-[#0C1421]/80 flex flex-col gap-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-7 h-7" />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-3 py-1 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30 self-center">
                ACCESS RESTRICTED
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                We Couldn't Open This Page
              </h1>
              <p className="text-sm text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
                Access to this page is unavailable. Please sign in with the account you use for AVIO CLOUD, or contact support for assistance.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              {activeRoles.length > 0 && (
                <button
                  type="button"
                  onClick={handleContinue}
                  className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-3 w-full sm:w-auto flex items-center justify-center gap-2 cursor-pointer font-bold"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {user && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="btn-mirage-secondary text-xs uppercase tracking-wider px-6 py-3 w-full sm:w-auto flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              )}

              <a
                href="mailto:hello@aviocloud.space?subject=AVIO%20CLOUD%20Portal%20Access%20Assistance"
                className="btn-mirage-secondary text-xs uppercase tracking-wider px-6 py-3 w-full sm:w-auto flex items-center justify-center gap-2"
              >
                <Mail className="w-4 h-4" />
                <span>Contact Support</span>
              </a>

              <button
                type="button"
                onClick={() => navigate('/')}
                className="w-full sm:w-auto px-4 py-3 text-xs text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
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
