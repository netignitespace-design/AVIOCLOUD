import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Eye, EyeOff, Loader2, AlertCircle, ShieldAlert, CheckCircle2, ArrowRight, LogOut, ExternalLink } from 'lucide-react';

export function AffiliateLogin() {
  const { user, login, logout, requestPasswordReset, isLoading: authLoading } = usePortalAuth();
  const { navigate, getSearchParam } = useRouter();

  const returnUrl = getSearchParam('redirect');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Forgot password modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Determine if the current authenticated user has an approved affiliate status
  const isApprovedAffiliate = Boolean(
    user &&
      (user.role === 'admin' ||
        (user.role === 'affiliate' && (user.affiliateStatus === 'Approved' || !user.affiliateStatus)) ||
        (user.isAffiliate && user.affiliateStatus === 'Approved'))
  );

  // Redirect if already authenticated as an approved affiliate
  useEffect(() => {
    if (user && !authLoading) {
      if (isApprovedAffiliate) {
        const dest =
          returnUrl && returnUrl.startsWith('/affiliate') && returnUrl !== '/affiliate/login'
            ? returnUrl
            : '/affiliate/dashboard';
        navigate(dest);
      }
    }
  }, [user, authLoading, isApprovedAffiliate, returnUrl, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setErrorMessage('Please enter your partner email address.');
      return;
    }

    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const res = await login(cleanEmail, password);

      if (res.success) {
        const dest =
          returnUrl && returnUrl.startsWith('/affiliate') && returnUrl !== '/affiliate/login'
            ? returnUrl
            : '/affiliate/dashboard';
        navigate(dest);
      } else {
        setErrorMessage(res.error || 'Invalid email address or password. Please verify your partner credentials.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication request failed. Please check your network and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanResetEmail = resetEmail.trim().toLowerCase();
    if (!cleanResetEmail) return;

    try {
      setResetSubmitting(true);
      setResetError(null);
      const res = await requestPasswordReset(cleanResetEmail);
      if (res.success) {
        setResetSuccess(true);
      } else {
        setResetError(res.error || 'Failed to dispatch password recovery request.');
      }
    } catch (err: any) {
      setResetError(err.message || 'Error requesting password reset.');
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleSignOutAndRetry = async () => {
    await logout();
    setEmail('');
    setPassword('');
    setErrorMessage(null);
  };

  // If already authenticated but NOT an approved affiliate, show role restriction feedback
  if (user && !isApprovedAffiliate) {
    const status = user.affiliateStatus;
    let title = 'Partner Access Restricted';
    let description = (
      <>
        Your authenticated account (<span className="font-mono text-[#171717] dark:text-[#F5F5F5]">{user.email}</span>) does not have active affiliate partner privileges.
      </>
    );

    if (status === 'Pending') {
      title = 'Partner Application Under Review';
      description = (
        <>
          Your partner application for <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">{user.email}</span> is currently <strong>Pending review</strong> by AVIO CLOUD operations. You will be notified via email once approved.
        </>
      );
    } else if (status === 'Suspended') {
      title = 'Partner Account Suspended';
      description = (
        <>
          The partner account for <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">{user.email}</span> is currently <strong>Suspended</strong>. Please contact AVIO CLOUD support.
        </>
      );
    } else if (status === 'Rejected') {
      title = 'Partner Application Not Approved';
      description = (
        <>
          The partner application for <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">{user.email}</span> was not approved. If you believe this is in error, please contact support.
        </>
      );
    } else if (status === 'Archived') {
      title = 'Partner Account Archived';
      description = (
        <>
          The affiliate partner account for <span className="font-mono text-[#171717] dark:text-[#F5F5F5]">{user.email}</span> has been <strong>Archived</strong>. Please contact operations to request restoration.
        </>
      );
    }

    return (
      <>
        <SEOHead
          title="Access Restricted | AVIO CLOUD Partner Network"
          description="Approved affiliate partner status required."
          path="/affiliate/login"
        />
        <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] flex flex-col items-center justify-center p-4 sm:p-6 transition-colors duration-200">
          <div className="max-w-md w-full p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.4)] text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>

            <div>
              <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-amber-600 dark:text-amber-400 block mb-1">
                ACCESS RESTRICTED
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                {title}
              </h1>
              <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-2 leading-relaxed">
                {description}
              </p>
            </div>

            <div className="pt-2 w-full flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleSignOutAndRetry}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign In With A Different Account</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/affiliates#apply')}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
              >
                <span>Apply to Partner Programme</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              {user.role === 'client' && (
                <button
                  type="button"
                  onClick={() => navigate('/portal')}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs font-medium text-[#858585] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
                >
                  <span>Return to Client Portal</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <SEOHead
        title="Partner Sign In | AVIO CLOUD Affiliate Network"
        description="Sign in to your AVIO CLOUD affiliate partner portal."
        path="/affiliate/login"
      />

      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] flex flex-col items-center justify-center p-4 sm:p-6 transition-colors duration-200">
        <div className="w-full max-w-md mx-auto">
          {/* Card Container */}
          <div className="p-7 sm:p-9 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.4)] relative">
            
            {/* Header */}
            <div className="flex flex-col gap-2 mb-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                  AVIOCLOUD
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  PARTNER
                </span>
              </div>

              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                  Partner Sign In
                </h1>
                <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-1 leading-relaxed">
                  Enter your credentials to access your referral dashboard and commission accounting.
                </p>
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div
                className="mb-4 p-3 rounded-xl text-xs flex items-start gap-2 bg-[#FEF2F2] dark:bg-[#2A1416] border border-[#FECACA] dark:border-[#5C2328] text-[#DC2626] dark:text-[#F87171]"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626] dark:text-[#F87171]" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              {/* Field 1: Email Address */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="affiliate-email"
                  className="text-[11px] font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]"
                >
                  Email address
                </label>
                <input
                  id="affiliate-email"
                  type="email"
                  autoComplete="email"
                  disabled={isSubmitting}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  required
                  placeholder="partner@domain.co.za"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5] transition-colors disabled:opacity-60"
                />
              </div>

              {/* Field 2: Password with Show/Hide Control */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="affiliate-password"
                    className="text-[11px] font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetSuccess(false);
                      setResetError(null);
                      setResetEmail(email.trim());
                      setResetModalOpen(true);
                    }}
                    className="text-xs text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="affiliate-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    disabled={isSubmitting}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    required
                    placeholder="••••••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5] transition-colors disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors focus:outline-none cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Primary Sign In Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-2 py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#202020] dark:hover:bg-[#FFFFFF] text-[#FFFFFF] dark:text-[#171717] transition-all duration-200 flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFFFFF] dark:text-[#171717]" />}
                <span>{isSubmitting ? 'Authenticating...' : 'Sign In to Partner Portal'}</span>
              </button>
            </form>

            {/* Footer Navigation */}
            <div className="mt-6 pt-5 border-t border-[#E2E2E2] dark:border-[#303030] flex flex-col gap-2 text-center text-xs text-[#666666] dark:text-[#A3A3A3]">
              <div>
                Not an affiliate partner yet?{' '}
                <button
                  type="button"
                  onClick={() => navigate('/affiliates#apply')}
                  className="font-semibold text-[#171717] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                >
                  Apply now
                </button>
              </div>
              <div>
                Looking for client management?{' '}
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="font-semibold text-[#171717] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                >
                  Client Sign In
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Forgot Password Modal */}
        {resetModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] p-6 shadow-xl relative">
              <h2 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mb-1">
                Reset Password
              </h2>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3] mb-4 leading-relaxed">
                Enter your partner account email address. We will dispatch a secure password recovery link to your inbox.
              </p>

              {resetSuccess ? (
                <div className="flex flex-col gap-3 py-2">
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Recovery instructions sent. Please check your email inbox.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResetModalOpen(false)}
                    className="w-full py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-white dark:text-black mt-2 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetSubmit} className="flex flex-col gap-3">
                  {resetError && (
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{resetError}</span>
                    </div>
                  )}

                  <input
                    type="email"
                    required
                    placeholder="partner@domain.co.za"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
                  />

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setResetModalOpen(false)}
                      className="flex-1 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={resetSubmitting}
                      className="flex-1 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-white dark:text-black disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {resetSubmitting && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>{resetSubmitting ? 'Sending...' : 'Send Link'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
