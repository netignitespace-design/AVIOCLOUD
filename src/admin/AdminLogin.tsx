import React, { useState } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Eye, EyeOff, Loader2, AlertCircle, Shield, CheckCircle2, Info } from 'lucide-react';
import { isClientSupabaseConfigured } from '../lib/supabase';

export function AdminLogin() {
  const { user, login, logout, requestPasswordReset, isLoading: authLoading } = usePortalAuth();
  const { navigate, getSearchParam } = useRouter();

  const returnUrl = getSearchParam('redirect');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Password reset modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // If already authenticated as administrator, navigate to destination
  React.useEffect(() => {
    if (user && !authLoading) {
      const hasAdmin = user.role === 'admin' || Boolean(user.availableRoles?.includes('admin'));
      if (hasAdmin) {
        const dest = returnUrl && returnUrl.startsWith('/admin') ? returnUrl : '/admin/dashboard';
        navigate(dest);
      }
    }
  }, [user, authLoading, returnUrl, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setErrorMessage('Please enter your administrator email address.');
      return;
    }

    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setErrorMessage('Please enter your administrator password.');
      return;
    }

    // Proceed with admin login

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const res = await login(cleanEmail, password);

      if (res.success) {
        const hasAdmin = res.role === 'admin' || Boolean(res.availableRoles?.includes('admin'));
        if (hasAdmin) {
          const dest = returnUrl && returnUrl.startsWith('/admin') ? returnUrl : '/admin/dashboard';
          navigate(dest);
        } else {
          // Log out user if they authenticated with wrong portal account
          await logout();
          setErrorMessage('Invalid email address or password.');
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

  return (
    <>
      <SEOHead
        title="Admin Sign In"
        description="Private administrator access to AVIO CLOUD operations console."
        path="/admin"
      />

      <div className="min-h-screen bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] flex flex-col items-center pt-28 pb-12 px-4 sm:px-6 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="w-full max-w-md mx-auto relative z-10">
            {/* Card Container */}
            <div className="p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 glass-rich elevation-3 border border-[#E2E2E2] dark:border-[#526984]/40 shadow-2xl dark:shadow-[#0C1421]/80 relative">
              {/* Header */}
              <div className="flex flex-col gap-2 mb-8 text-center">
                <div className="flex items-center justify-center">
                  <span className="text-[10px] font-mono uppercase tracking-wider font-semibold px-3 py-1 rounded-full bg-[#171717]/5 dark:bg-[#1B2A40] text-[#666666] dark:text-[#AAB7C7] border dark:border-[#526984]/40 flex items-center gap-1.5">
                    <Shield className="w-3 h-3 text-[#35577D] dark:text-[#7F91A8]" />
                    <span>Admin Console</span>
                  </span>
                </div>

                <div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                    Sign In
                  </h1>
                  <p className="text-xs sm:text-sm text-[#666666] dark:text-[#AAB7C7] mt-1 leading-relaxed">
                    Enter your credentials to access operations.
                  </p>
                </div>
              </div>

              {/* Error Message */}
              {errorMessage && (
                <div
                  className="mb-6 p-3.5 rounded-full text-xs flex items-center justify-center gap-2.5 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400"
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="leading-relaxed">{errorMessage}</span>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Field 1: Email Address */}
              <div>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  disabled={isSubmitting}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  required
                  placeholder="Administrator Email"
                  className="w-full px-5 py-3 rounded-full border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D] transition-colors disabled:opacity-60"
                />
              </div>

              {/* Field 2: Password */}
              <div>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    disabled={isSubmitting}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    required
                    placeholder="Password"
                    className="w-full pl-5 pr-11 py-3 rounded-full border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D] transition-colors disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 p-1 text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors focus:outline-none cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex justify-end mt-2">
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
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-mirage-primary text-xs uppercase tracking-wider py-3.5 px-6 w-full cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
              </div>
            </form>
            </div>
        </div>

        {/* Password Reset Modal */}
        {resetModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0C1421]/80 backdrop-blur-md">
            <div className="w-full max-w-sm rounded-3xl bg-[#FFFFFF] dark:bg-[#172438] glass-deep elevation-4 border border-[#E2E2E2] dark:border-[#526984]/40 p-8 shadow-2xl relative text-center text-[#171717] dark:text-[#F1F4F8]">
              <h3 className="text-lg font-bold text-[#171717] dark:text-[#F1F4F8] mb-2">
                Password Recovery
              </h3>
              <p className="text-xs text-[#666666] dark:text-[#AAB7C7] mb-6 leading-relaxed">
                Enter your verified administrator email address to receive secure reset instructions.
              </p>

              {resetSuccess ? (
                <div className="py-4 text-center space-y-3">
                  <div className="w-10 h-10 mx-auto rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    Reset link dispatched. Please inspect your inbox.
                  </p>
                  <button
                    type="button"
                    onClick={() => setResetModalOpen(false)}
                    className="btn-mirage-primary text-xs uppercase tracking-wider py-2.5 px-6 w-full mt-2 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetSubmit} className="space-y-4">
                  {resetError && (
                    <div className="p-3 rounded-full text-xs bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400">
                      {resetError}
                    </div>
                  )}
                  <div>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="admin@aviocloud.co.za"
                      className="w-full px-5 py-3 rounded-full border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D]"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setResetModalOpen(false)}
                      className="flex-1 py-3 rounded-full border border-[#E2E2E2] dark:border-[#526984]/40 text-xs font-semibold text-[#666666] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={resetSubmitting}
                      className="btn-mirage-primary flex-1 py-3 text-xs uppercase tracking-wider disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {resetSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>Send Link</span>}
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
