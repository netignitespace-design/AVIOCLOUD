import React, { useState } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Eye, EyeOff, Loader2, AlertCircle, Shield, CheckCircle2, Info } from 'lucide-react';
import { isClientSupabaseConfigured } from '../lib/supabase';

export function AdminLogin() {
  const { user, login, requestPasswordReset, isLoading: authLoading } = usePortalAuth();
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
      if (user.role === 'admin') {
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

    if (!isClientSupabaseConfigured) {
      setErrorMessage('Live Supabase project is not connected. Please configure SUPABASE_URL and SUPABASE_ANON_KEY in your environment variables.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const res = await login(cleanEmail, password);

      if (res.success) {
        if (res.role === 'admin') {
          const dest = returnUrl && returnUrl.startsWith('/admin') ? returnUrl : '/admin/dashboard';
          navigate(dest);
        } else {
          // Authenticated but does not possess admin role
          setErrorMessage('Access denied: Your account does not have administrator privileges.');
        }
      } else {
        setErrorMessage(res.error || 'Invalid administrator credentials. Please check your email and password.');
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

      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] flex flex-col items-center justify-center p-4 sm:p-6 transition-colors duration-200">
        <div className="w-full max-w-md mx-auto">
          {/* Card Container */}
          <div className="p-7 sm:p-9 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.4)] relative">
            
            {/* Header */}
            <div className="flex flex-col gap-2 mb-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                  AVIO CLOUD
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-[#171717]/5 dark:bg-[#F5F5F5]/10 text-[#666666] dark:text-[#A3A3A3] flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  <span>Internal</span>
                </span>
              </div>

              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                  Administrator Access
                </h1>
                <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-1 leading-relaxed">
                  Enter your credentials to access the operations console.
                </p>
              </div>
            </div>

            {!isClientSupabaseConfigured && (
              <div className="mb-5 p-3.5 rounded-xl text-xs flex items-start gap-2.5 bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="space-y-1">
                  <p className="font-semibold">Live Supabase Project Not Connected</p>
                  <p className="text-[11px] opacity-90 leading-relaxed">
                    To access the operations console, configure <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono">SUPABASE_URL</code> and <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono">SUPABASE_ANON_KEY</code> (and <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono">SUPABASE_SERVICE_ROLE_KEY</code>) in your environment variables.
                  </p>
                </div>
              </div>
            )}

            {/* Error Message */}
            {errorMessage && (
              <div
                className="mb-5 p-3.5 rounded-xl text-xs flex items-start gap-2.5 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Field 1: Email Address */}
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1.5"
                >
                  Administrator Email
                </label>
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
                  placeholder="admin@aviocloud.co.za"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-colors disabled:opacity-60"
                />
              </div>

              {/* Field 2: Password */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="admin-password"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]"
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
                    placeholder="••••••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] transition-colors disabled:opacity-60"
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

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <span>Sign In to Console</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Password Reset Modal */}
        {resetModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] p-6 shadow-xl relative">
              <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                Password Recovery
              </h3>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3] mb-4 leading-relaxed">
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
                    className="w-full py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-white dark:text-black mt-2"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetSubmit} className="space-y-4">
                  {resetError && (
                    <div className="p-3 rounded-xl text-xs bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400">
                      {resetError}
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] mb-1">
                      Email address
                    </label>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="admin@aviocloud.co.za"
                      className="w-full px-3.5 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setResetModalOpen(false)}
                      className="flex-1 py-2.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold text-[#666666] dark:text-[#A3A3A3]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={resetSubmitting}
                      className="flex-1 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-white dark:text-black flex items-center justify-center gap-1.5"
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
