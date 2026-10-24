import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, Shield } from 'lucide-react';

interface LoginPageProps {
  isAdminMode?: boolean;
}

export function LoginPage({ isAdminMode = false }: LoginPageProps) {
  const { user, login, updateUser, requestPasswordReset, isLoading: authLoading } = usePortalAuth();
  const { path, navigate, getSearchParam } = useRouter();

  const isInitialAdmin = isAdminMode || path === '/admin/login';
  const returnUrl = getSearchParam('redirect');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Invitation Activation State
  const inviteToken = getSearchParam('invite_token');
  const [invitationInfo, setInvitationInfo] = useState<{
    email: string;
    businessName: string;
    contactName: string;
  } | null>(null);
  const [isCheckingInvite, setIsCheckingInvite] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [activationSuccess, setActivationSuccess] = useState(false);

  // Forgot password modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Check invitation if invite_token exists
  useEffect(() => {
    if (!inviteToken) return;

    async function verifyInvite() {
      try {
        setIsCheckingInvite(true);
        setInviteError(null);
        const res = await fetch(`/api/portal/auth/invitation/${inviteToken}`);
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

  // Helper to determine safe, role-verified redirect destination
  const getSafeDestination = (role: 'client' | 'admin' | 'pending') => {
    if (role === 'admin') {
      if (returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')) {
        return returnUrl;
      }
      return '/admin';
    } else if (role === 'client') {
      if (returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//') && !returnUrl.startsWith('/admin')) {
        return returnUrl;
      }
      return '/portal';
    } else {
      return '/pending-activation';
    }
  };

  // If already logged in, redirect to the matching destination
  useEffect(() => {
    if (user && !authLoading) {
      navigate(getSafeDestination(user.role));
    }
  }, [user, authLoading, navigate]);

  const handleActivateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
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

      setActivationSuccess(true);
      updateUser(data.user);
      localStorage.setItem('avio_portal_token', data.token);

      setTimeout(() => {
        navigate('/portal');
      }, 1500);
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

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const res = await login(cleanEmail, password);

      if (res.success) {
        const dest = getSafeDestination(res.role || 'client');
        navigate(dest);
      } else {
        setErrorMessage(res.error || 'Invalid email address or password.');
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
        title={isInitialAdmin ? 'Admin Sign In | AVIO CLOUD' : 'Sign In | AVIO CLOUD'}
        description="Sign in to your AVIO CLOUD management client portal or administrative console."
        path={isInitialAdmin ? '/admin/login' : '/login'}
      />

      <section className="py-6 sm:py-8 md:py-10 bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] flex-grow flex items-center justify-center px-4 transition-colors duration-200">
        <div className="w-full max-w-md mx-auto">
          {/* Main Card Container */}
          <div className="p-6 sm:p-7 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.4)] relative">
            
            {/* INVITATION MODE */}
            {inviteToken ? (
              <div>
                {isCheckingInvite ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#171717] dark:text-[#F5F5F5]" />
                    <span className="text-xs font-mono uppercase tracking-wider text-[#666666] dark:text-[#A3A3A3]">
                      Verifying Invitation Token...
                    </span>
                  </div>
                ) : inviteError ? (
                  <div className="py-6 flex flex-col items-center text-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">Invitation Invalid</h2>
                      <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-xs mx-auto">
                        {inviteError}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/login')}
                      className="mt-2 px-6 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-white dark:text-black cursor-pointer hover:opacity-90 transition-opacity"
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
                      <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">Account Activated</h2>
                      <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                        Welcome to AVIO CLOUD! Redirecting you into your client portal...
                      </p>
                    </div>
                    <Loader2 className="w-4 h-4 animate-spin opacity-50 mt-2" />
                  </div>
                ) : invitationInfo ? (
                  <div>
                    {/* Header: Activation */}
                    <div className="flex flex-col gap-1.5 mb-6 text-center sm:text-left">
                      <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#666666] dark:text-[#A3A3A3]">
                        CLIENT PORTAL ONBOARDING
                      </span>
                      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                        Activate account
                      </h1>
                      <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                        Welcome, <strong>{invitationInfo.contactName}</strong>. Choose a secure password for <strong>{invitationInfo.businessName}</strong> to activate your client portal access.
                      </p>
                    </div>

                    {errorMessage && (
                      <div className="mb-5 p-3 rounded-xl text-xs flex items-start gap-2 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    <form onSubmit={handleActivateAccount} className="flex flex-col gap-4">
                      {/* Email (Readonly) */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                          Email address
                        </label>
                        <input
                          type="email"
                          disabled
                          value={invitationInfo.email}
                          className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#F1F1F1] dark:bg-[#1A1A1A] text-sm text-[#858585] dark:text-[#737373] cursor-not-allowed"
                        />
                      </div>

                      {/* New Password */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                          Create password
                        </label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          placeholder="At least 8 characters"
                          className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
                        />
                      </div>

                      {/* Confirm Password */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]">
                          Confirm password
                        </label>
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          required
                          placeholder="Re-enter password"
                          className="w-full px-4 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full mt-2 py-3.5 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] font-bold text-xs uppercase tracking-wider transition-colors shadow-sm disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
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
                <div className="flex flex-col gap-1.5 mb-5 text-center sm:text-left">
                  {isInitialAdmin && (
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1">
                        <Shield className="w-3 h-3" />
                        <span>Operations Console</span>
                      </span>
                    </div>
                  )}
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                    {isInitialAdmin ? 'Admin sign in' : 'Welcome back'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                    {isInitialAdmin
                      ? 'Authenticate with your administrator credentials.'
                      : 'Sign in to access your AVIO CLOUD client portal.'}
                  </p>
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

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                  {/* Field 1: Email Address */}
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="login-email"
                      className="text-[11px] font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]"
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5] transition-colors disabled:opacity-60"
                    />
                  </div>

                  {/* Field 2: Password with Show/Hide Control */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="login-password"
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
                        id="login-password"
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
                    className="w-full mt-1.5 py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#202020] dark:hover:bg-[#FFFFFF] text-[#FFFFFF] dark:text-[#171717] transition-all duration-200 flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFFFFF] dark:text-[#171717]" />}
                    <span>{isSubmitting ? 'Authenticating...' : 'Sign in'}</span>
                  </button>
                </form>

                {/* Footer notes */}
                <div className="mt-4 pt-3.5 border-t border-[#E2E2E2] dark:border-[#252525] text-center">
                  <p className="text-[11px] text-[#858585] dark:text-[#737373] leading-relaxed">
                    {isInitialAdmin ? (
                      <span>
                        Client portal user?{' '}
                        <button
                          type="button"
                          onClick={() => navigate('/login')}
                          className="font-semibold text-[#171717] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                        >
                          Sign in to Client Portal
                        </button>
                      </span>
                    ) : (
                      <span>
                        AVIO Staff member?{' '}
                        <button
                          type="button"
                          onClick={() => navigate('/admin/login')}
                          className="font-semibold text-[#171717] dark:text-[#F5F5F5] hover:underline cursor-pointer"
                        >
                          Sign in to Admin Console
                        </button>
                      </span>
                    )}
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
            className="fixed inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-xs"
            onClick={() => setResetModalOpen(false)}
          />
          <div className="relative w-full max-w-md p-5 sm:p-6 rounded-2xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#141414] text-[#171717] dark:text-[#F5F5F5] z-10 flex flex-col gap-3 shadow-2xl">
            <h3 className="text-base sm:text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">Password assistance</h3>
            <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
              Enter the email address associated with your AVIO CLOUD account. If an account is registered with this address, you will receive password reset instructions.
            </p>

            {resetSuccess && (
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] dark:bg-[#132E22] text-[#065F46] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#065F46] text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  If an account exists for {resetEmail}, instructions have been sent. Please check your inbox and spam folder.
                </span>
              </div>
            )}

            {resetError && (
              <div className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#2A1416] text-[#DC2626] dark:text-[#F87171] border border-[#FECACA] dark:border-[#5C2328] text-xs flex items-start gap-2.5">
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
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
                />

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setResetModalOpen(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetSubmitting}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#202020] dark:hover:bg-[#FFFFFF] text-[#FFFFFF] dark:text-[#171717] transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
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
                  className="px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black cursor-pointer"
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
