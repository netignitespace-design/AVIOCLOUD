import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Loader2, AlertCircle, CheckCircle2, Shield, Info } from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput.js';
import { isClientSupabaseConfigured } from '../lib/supabase';
import { getSafePortalDestination } from '../lib/portalDestination.js';

export function LoginPage() {
  const { user, login, logout, requestPasswordReset, isLoading: authLoading } = usePortalAuth();
  const { path, navigate, getSearchParam } = useRouter();

  const returnUrl = getSearchParam('redirect');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Invitation Activation State (supports both ?invite_token= and /portal/accept-invite?token=)
  const inviteToken =
    getSearchParam('invite_token') ||
    (path === '/portal/accept-invite' ? getSearchParam('token') : null);
  const [invitationInfo, setInvitationInfo] = useState<{
    email: string;
    businessName: string;
    contactName: string;
  } | null>(null);
  const [isCheckingInvite, setIsCheckingInvite] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [activationSuccess, setActivationSuccess] = useState(false);
  const [activationRequiresLogin, setActivationRequiresLogin] = useState(false);

  // Forgot password modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Check invitation if invite_token exists
  useEffect(() => {
    if (!inviteToken) return;
    const token = inviteToken;

    async function verifyInvite() {
      try {
        setIsCheckingInvite(true);
        setInviteError(null);
        const res = await fetch(`/api/portal/auth/invitation/${encodeURIComponent(token)}`);
        const data = await res.json();

        if (res.ok && data.success) {
          setInvitationInfo({
            email: data.email,
            businessName: data.businessName,
            contactName: data.contactName,
          });
          setEmail(data.email);
        } else {
          setInviteError(data.error || 'This invitation link is invalid or has expired.');
        }
      } catch {
        setInviteError('Failed to verify invitation link. Please contact AVIO CLOUD support.');
      } finally {
        setIsCheckingInvite(false);
      }
    }

    verifyInvite();
  }, [inviteToken]);

  // Existing sessions must never interrupt invitation activation. The invitation
  // is a separate, token-authorized flow and may be opened in an admin's browser.
  const getSafeDestination = (
    role: 'client' | 'admin' | 'pending' | 'affiliate' | 'none',
    availableRoles?: Array<'admin' | 'client' | 'affiliate'>
  ) => getSafePortalDestination(role, availableRoles, returnUrl);

  // Only redirect an existing session during ordinary sign-in, never while
  // validating or activating a client invitation.
  useEffect(() => {
    if (inviteToken) return;
    if (user && !authLoading) {
      navigate(getSafeDestination(user.role, user.availableRoles));
    }
  }, [user, authLoading, navigate, inviteToken, returnUrl]);

  const handleActivateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const invitedEmail = invitationInfo?.email;
    if (!invitedEmail) {
      setErrorMessage('Invitation details are not available. Please reload the invitation link.');
      return;
    }
    if (!password || password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please ensure both fields are identical.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const res = await fetch('/api/portal/auth/accept-invitation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: inviteToken,
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to activate account.');
      }

      // Establish the browser's own Supabase session. Account creation and
      // session creation are separate operations; never persist a placeholder.
      const signInResult = await login(invitedEmail, password);
      setActivationSuccess(true);

      if (signInResult.success) {
        setActivationRequiresLogin(false);
        setTimeout(() => {
          navigate('/portal');
        }, 1500);
      } else {
        setActivationRequiresLogin(true);
        setEmail(invitedEmail);
        setPassword('');
        setTimeout(() => {
          navigate('/login');
        }, 3500);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error activating account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();

    if (!cleanEmail) {
      setErrorMessage('Please enter your email address.');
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

    // Proceed with login

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const res = await login(cleanEmail, password);

      if (res.success) {
        const isClient = res.role === 'client' || Boolean(res.availableRoles?.includes('client'));
        if (!isClient) {
          await logout();
          setErrorMessage('Invalid email address or password.');
        } else {
          const dest = getSafeDestination(res.role || 'client', res.availableRoles);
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
    const cleanResetEmail = resetEmail.trim();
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

  return (
    <>
      <SEOHead
        title="Sign In"
        description="Sign in to your AVIO CLOUD management client portal."
        path="/login"
      />

      <section className="auth-page pt-32 pb-12 sm:pb-16 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] flex-grow flex items-center justify-center px-4 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="w-full max-w-md mx-auto relative z-10">
          {/* Main Card Container */}
          <div className="auth-card p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 glass-rich elevation-3 border border-[#E2E2E2] dark:border-[#526984]/40 shadow-2xl dark:shadow-[#0C1421]/80 relative">
            
            {/* INVITATION MODE */}
            {inviteToken ? (
              <div>
                {isCheckingInvite ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#171717] dark:text-[#F1F4F8]" />
                    <span className="text-xs font-mono uppercase tracking-wider text-[#666666] dark:text-[#7F91A8]">
                      Verifying Invitation Token...
                    </span>
                  </div>
                ) : inviteError ? (
                  <div className="py-6 flex flex-col items-center text-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-xl font-bold text-[#171717] dark:text-[#F1F4F8]">Invitation Invalid</h2>
                      <p className="text-xs text-[#666666] dark:text-[#AAB7C7] leading-relaxed max-w-xs mx-auto">
                        {inviteError}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/login')}
                      className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-2.5 mt-2"
                    >
                      Return to Standard Sign In
                    </button>
                  </div>
                ) : activationSuccess ? (
                  <div className="py-8 flex flex-col items-center text-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-xl font-bold text-[#171717] dark:text-[#F1F4F8]">Account Activated</h2>
                      <p className="text-xs text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
                        {activationRequiresLogin
                          ? 'Your account is activated. Sign in with your new password to access the client portal.'
                          : 'Welcome to AVIO CLOUD! Redirecting you into your client portal...'}
                      </p>
                    </div>
                    <Loader2 className="w-4 h-4 animate-spin opacity-50 mt-2" />
                  </div>
                ) : invitationInfo ? (
                  <div>
                    {/* Header: Activation */}
                    <div className="flex flex-col gap-1.5 mb-6 text-center">
                      <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#666666] dark:text-[#7F91A8]">
                        CLIENT PORTAL ONBOARDING
                      </span>
                      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                        Activate account
                      </h1>
                      <p className="text-xs text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
                        Welcome, <strong>{invitationInfo.contactName}</strong>. Choose a secure password for <strong>{invitationInfo.businessName}</strong> to activate your client portal access.
                      </p>
                    </div>

                    {errorMessage && (
                      <div className="mb-5 p-3 rounded-xl text-xs flex items-start gap-2 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    {user && user.email?.trim().toLowerCase() !== invitationInfo.email.trim().toLowerCase() && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="mb-4 p-3 rounded-xl text-xs leading-relaxed flex items-start gap-2 bg-[#35577D]/10 border border-[#35577D]/20 text-[#35577D] dark:text-[#AAB7C7]"
                      >
                        <Info className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          This browser is currently signed in to a different AVIO CLOUD account. Completing this invitation will switch this browser to the invited client account. Your existing account will remain unchanged. Use a separate private window to keep that session open.
                        </span>
                      </div>
                    )}
                    <form onSubmit={handleActivateAccount} className="flex flex-col gap-4">
                      {/* Email (Readonly) */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F1F4F8]">
                          Email address
                        </label>
                        <input
                          type="email"
                          disabled
                          value={invitationInfo.email}
                          className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#F1F1F1] dark:bg-[#0C1421] text-sm text-[#858585] dark:text-[#7F91A8] cursor-not-allowed"
                        />
                      </div>

                      {/* New Password */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F1F4F8]">
                          Create password
                        </label>
                        <PasswordInput
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          minLength={8}
                          placeholder="At least 8 characters"
                          className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D]"
                        />
                      </div>

                      {/* Confirm Password */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F1F4F8]">
                          Confirm password
                        </label>
                        <PasswordInput
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          required
                          minLength={8}
                          placeholder="Re-enter password"
                          className="w-full px-4 py-3 min-h-[44px] rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D]"
                        />
                        {password.length > 0 && (
                          <span
                            className={`text-[11px] font-mono ${
                              password.length < 8
                                ? 'text-[#666666] dark:text-[#7F91A8]'
                                : confirmPassword && password !== confirmPassword
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {password.length < 8
                              ? 'Minimum 8 characters required'
                              : confirmPassword && password !== confirmPassword
                                ? 'Passwords do not match'
                                : confirmPassword
                                  ? 'Passwords match and meet length requirement'
                                  : 'Length requirement met'}
                          </span>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="btn-mirage-primary min-h-[46px] text-xs uppercase tracking-wider py-3.5 px-4 w-full mt-2 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Activating Account...</span>
                          </>
                        ) : (
                          <span>Activate Account & Enter Portal</span>
                        )}
                      </button>
                    </form>
                  </div>
                ) : null}
              </div>
            ) : (
              <div>
                {/* Standard Login Header */}
                <div className="flex flex-col gap-1.5 mb-5 text-center">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                    Welcome back
                  </h1>
                  <p className="text-xs sm:text-sm text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
                    Sign in to access your AVIO CLOUD client portal.
                  </p>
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

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
                  {/* Field 1: Email Address */}
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="login-email"
                      className="text-[11px] font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F1F4F8]"
                    >
                      Email address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      disabled={isSubmitting}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      required
                      placeholder="name@company.co.za"
                      className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D] transition-colors disabled:opacity-60"
                    />
                  </div>

                  {/* Field 2: Password with Show/Hide Control */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="login-password"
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
                    <PasswordInput
                      id="login-password"
                      autoComplete="current-password"
                      disabled={isSubmitting}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      required
                      placeholder="••••••••••••"
                      className="w-full pl-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D] transition-colors disabled:opacity-60"
                    />
                  </div>

                  {/* Primary Sign In Button */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-mirage-primary min-h-[46px] text-xs uppercase tracking-wider py-3.5 px-4 w-full mt-2 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSubmitting ? 'Authenticating...' : 'Sign in'}</span>
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[#E2E2E2] dark:border-[#526984]/30 text-center space-y-1.5">
                  <p className="text-[11px] text-[#666666] dark:text-[#AAB7C7]">
                    Client portal access is activated by invitation after onboarding.
                  </p>
                  <p className="text-[11px] text-[#858585] dark:text-[#7F91A8]">
                    Need access assistance? Contact{' '}
                    <a
                      href="mailto:hello@aviocloud.space"
                      className="font-mono text-[#171717] dark:text-[#F1F4F8] hover:text-[#FF5A1F] transition-colors"
                    >
                      hello@aviocloud.space
                    </a>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Forgot Password Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0C1421]/80 backdrop-blur-md"
            onClick={() => setResetModalOpen(false)}
          />
          <div className="auth-card relative w-full max-w-md p-6 sm:p-8 rounded-3xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#172438] glass-deep elevation-4 text-[#171717] dark:text-[#F1F4F8] z-10 flex flex-col gap-4 shadow-2xl">
            <h3 className="text-base sm:text-lg font-bold text-[#171717] dark:text-[#F1F4F8]">Password assistance</h3>
            <p className="text-xs text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
              Enter the email address associated with your AVIO CLOUD account. If an account is registered with this address, you will receive password reset instructions.
            </p>

            {resetSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  If an account exists for {resetEmail}, instructions have been sent. Please check your inbox and spam folder.
                </span>
              </div>
            )}

            {resetError && (
              <div className="p-3.5 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{resetError}</span>
              </div>
            )}

            {!resetSuccess ? (
              <form onSubmit={handleResetSubmit} className="flex flex-col gap-3 pt-1">
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@company.co.za"
                  required
                  className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D]"
                />

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setResetModalOpen(false)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetSubmitting}
                    className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider px-6 py-2.5 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {resetSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{resetSubmitting ? 'Sending...' : 'Send reset instructions'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-2 cursor-pointer"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
