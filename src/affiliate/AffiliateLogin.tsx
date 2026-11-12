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
        const hasAffiliateRole = res.role === 'affiliate' || Boolean(res.availableRoles?.includes('affiliate'));
        
        if (!hasAffiliateRole) {
          await logout();
          setErrorMessage('Invalid email address or password.');
        } else {
          const dest =
            returnUrl && returnUrl.startsWith('/affiliate') && returnUrl !== '/affiliate/login'
              ? returnUrl
              : '/affiliate/dashboard';
          navigate(dest);
        }
      } else {
        setErrorMessage('Invalid email address or password.');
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
        <div className="min-h-screen bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] flex flex-col items-center pt-28 pb-12 px-4 sm:px-6 transition-colors duration-200 relative overflow-hidden">
          {/* Subtle radial ambient glow */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
          <div className="max-w-md w-full p-8 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 glass-rich elevation-3 border border-[#E2E2E2] dark:border-[#526984]/40 shadow-2xl dark:shadow-[#0C1421]/80 text-center flex flex-col items-center gap-4 relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>

            <div>
              <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-amber-500 block mb-1">
                ACCESS RESTRICTED
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                {title}
              </h1>
              <p className="text-xs sm:text-sm text-[#666666] dark:text-[#AAB7C7] mt-2 leading-relaxed">
                {description}
              </p>
            </div>

            <div className="pt-2 w-full flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleSignOutAndRetry}
                className="btn-mirage-primary text-xs uppercase tracking-wider py-3 px-4 w-full cursor-pointer flex items-center justify-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign In With A Different Account</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/affiliates#apply')}
                className="btn-mirage-secondary text-xs uppercase tracking-wider py-2.5 px-4 w-full cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Apply to Partner Programme</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              {user.role === 'client' && (
                <button
                  type="button"
                  onClick={() => navigate('/portal')}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs font-medium text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer"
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

      <div className="min-h-screen bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] flex flex-col items-center pt-28 pb-12 px-4 sm:px-6 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="w-full max-w-md mx-auto relative z-10">
          {/* Card Container */}
          <div className="p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 glass-rich elevation-3 border border-[#E2E2E2] dark:border-[#526984]/40 shadow-2xl dark:shadow-[#0C1421]/80 relative">
            
            {/* Header */}
            <div className="flex flex-col gap-2 mb-8 text-center">
              <div>
                <span className="text-xs font-bold tracking-tight text-[#171717] dark:text-[#F1F4F8] uppercase">
                  AVIOCLOUD
                </span>
              </div>

              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                  Partner Sign In
                </h1>
                <p className="text-xs sm:text-sm text-[#666666] dark:text-[#AAB7C7] mt-1 leading-relaxed">
                  Enter your credentials to access your referral dashboard and commission accounting.
                </p>
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div
                className="mb-4 p-3 rounded-xl text-xs flex items-start gap-2 bg-[#FEF2F2] dark:bg-red-500/10 border border-[#FECACA] dark:border-red-500/30 text-[#DC2626] dark:text-red-400"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-current" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              {/* Field 1: Email Address */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="affiliate-email"
                  className="text-[11px] font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F1F4F8]"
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
                  className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D] transition-colors disabled:opacity-60"
                />
              </div>

              {/* Field 2: Password with Show/Hide Control */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="affiliate-password"
                    className="text-[11px] font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F1F4F8]"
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
                    className="text-xs text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer"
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
                    className="w-full pl-4 pr-10 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D] transition-colors disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors focus:outline-none cursor-pointer"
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
                className="btn-mirage-primary text-xs uppercase tracking-wider py-3.5 px-4 w-full mt-2 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmitting ? 'Authenticating...' : 'Sign In to Partner Portal'}</span>
              </button>
            </form>

            {/* Footer Navigation */}
            <div className="mt-6 pt-5 border-t border-[#E2E2E2] dark:border-[#526984]/30 flex flex-col gap-2 text-center text-xs text-[#666666] dark:text-[#AAB7C7]">
              <div>
                Not an affiliate partner yet?{' '}
                <button
                  type="button"
                  onClick={() => navigate('/affiliates#apply')}
                  className="font-semibold text-[#171717] dark:text-[#F1F4F8] hover:underline cursor-pointer"
                >
                  Apply now
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Forgot Password Modal */}
        {resetModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0C1421]/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className="w-full max-w-sm rounded-3xl bg-[#FFFFFF] dark:bg-[#172438] glass-deep elevation-4 border border-[#E2E2E2] dark:border-[#526984]/40 p-6 sm:p-7 shadow-2xl relative text-[#171717] dark:text-[#F1F4F8]">
              <h2 className="text-lg font-bold text-[#171717] dark:text-[#F1F4F8] mb-1">
                Reset Password
              </h2>
              <p className="text-xs text-[#666666] dark:text-[#AAB7C7] mb-4 leading-relaxed">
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
                    className="btn-mirage-primary text-xs uppercase tracking-wider py-2.5 px-6 w-full mt-2 cursor-pointer"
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
                    className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D]"
                  />

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setResetModalOpen(false)}
                      className="flex-1 py-2.5 rounded-full border border-[#E2E2E2] dark:border-[#526984]/40 text-xs font-semibold text-[#666666] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={resetSubmitting}
                      className="btn-mirage-primary flex-1 py-2.5 text-xs uppercase tracking-wider disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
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

