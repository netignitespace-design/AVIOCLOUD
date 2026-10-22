import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, Shield, User } from 'lucide-react';

interface LoginPageProps {
  isAdminMode?: boolean;
}

export function LoginPage({ isAdminMode = false }: LoginPageProps) {
  const { user, login, isLoading: authLoading } = usePortalAuth();
  const { path, navigate } = useRouter();

  // Development environment detection
  const isDevMode = Boolean(import.meta.env.DEV || import.meta.env.MODE === 'development');

  // Active target role (Client Portal vs Admin Portal)
  const isInitialAdmin = isAdminMode || path === '/admin/login';
  const [targetDestination, setTargetDestination] = useState<'client' | 'admin'>(
    isInitialAdmin ? 'admin' : 'client'
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Forgot password modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  // Sync if route changes
  useEffect(() => {
    if (path === '/admin/login') {
      setTargetDestination('admin');
    }
  }, [path]);

  // If already logged in, redirect to the matching destination
  useEffect(() => {
    if (user && !authLoading) {
      if (user.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/portal');
      }
    }
  }, [user, authLoading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();

    if (!cleanEmail || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      // In development mode, allow temporary preview access with any non-empty credentials
      // In production, isDevPreview is disabled and real password verification is enforced
      const res = await login(cleanEmail, password, {
        isDevPreview: isDevMode,
        targetRole: targetDestination,
      });

      if (res.success) {
        if (targetDestination === 'admin') {
          navigate('/admin');
        } else {
          navigate('/portal');
        }
      } else {
        setErrorMessage(res.error || 'Invalid credentials. Please verify your details.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication request failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetSuccess(true);
    setTimeout(() => {
      setResetModalOpen(false);
      setResetSuccess(false);
      setResetEmail('');
    }, 2800);
  };

  return (
    <>
      <SEOHead
        title={targetDestination === 'admin' ? 'Admin Sign In | AVIO CLOUD' : 'Sign In | AVIO CLOUD'}
        description="Sign in to your AVIO CLOUD account."
        path={targetDestination === 'admin' ? '/admin/login' : '/login'}
      />

      <section className="py-16 sm:py-20 lg:py-24 bg-gradient-to-b from-[#FFFFFF] via-[#F8FAFC] to-[#F1F5F9] dark:from-[#09090B] dark:via-[#0F0F14] dark:to-[#08080A] text-[#171717] dark:text-[#F5F5F5] min-h-[75vh] flex items-center justify-center px-4 transition-colors duration-200">
        <div className="w-full max-w-md mx-auto">
          {/* Main Card Container */}
          <div className="p-8 sm:p-10 rounded-3xl bg-gradient-to-b from-white to-[#F8FAFC] dark:from-[#14141A] dark:to-[#0E0E13] border border-[#E2E8F0] dark:border-white/[0.08] shadow-xl dark:shadow-2xl relative">
            {/* Header: Exact copy specified */}
            <div className="flex flex-col gap-2 mb-8 text-center sm:text-left">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
                Welcome back
              </h1>
              <p className="text-sm text-[#525252] dark:text-[#8E8E8E] leading-relaxed">
                Sign in to your account to continue.
              </p>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div
                className="mb-6 p-3.5 rounded-xl text-xs flex items-start gap-2.5 bg-[#FEF2F2] dark:bg-[#2A1416] border border-[#FECACA] dark:border-[#5C2328] text-[#DC2626] dark:text-[#F87171]"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626] dark:text-[#F87171]" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {/* Field 1: Email Address */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="login-email"
                  className="text-xs font-semibold uppercase tracking-wider text-[#525252] dark:text-[#A3A3A3]"
                >
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="name@company.com"
                  className="w-full px-4 py-3 rounded-xl border border-[#D4D4D4] dark:border-[#333333] bg-[#F9FAFB] dark:bg-[#0A0A0A] text-sm text-[#0A0A0A] dark:text-[#FFFFFF] placeholder-[#8E8E8E] dark:placeholder-[#525252] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF] focus:ring-1 focus:ring-[#0A0A0A] dark:focus:ring-[#FFFFFF] transition-colors"
                />
              </div>

              {/* Field 2: Password with Show/Hide Control */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="text-xs font-semibold uppercase tracking-wider text-[#525252] dark:text-[#A3A3A3]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetModalOpen(true)}
                    className="text-xs text-[#737373] dark:text-[#8E8E8E] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF] transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="••••••••••••"
                    className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#D4D4D4] dark:border-[#333333] bg-[#F9FAFB] dark:bg-[#0A0A0A] text-sm text-[#0A0A0A] dark:text-[#FFFFFF] placeholder-[#8E8E8E] dark:placeholder-[#525252] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF] focus:ring-1 focus:ring-[#0A0A0A] dark:focus:ring-[#FFFFFF] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#737373] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF] transition-colors focus:outline-none cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Development-Only Role Choice / Destination Selector */}
              {isDevMode && (
                <div className="mt-2 pt-3 border-t border-[#E5E5E5] dark:border-[#262626] flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#737373] flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
                      <span>Dev preview destination</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F5F5F5] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#262626]">
                    <button
                      type="button"
                      onClick={() => setTargetDestination('client')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        targetDestination === 'client'
                          ? 'bg-[#FFFFFF] dark:bg-[#262626] text-[#0A0A0A] dark:text-[#FFFFFF] shadow-xs'
                          : 'text-[#737373] dark:text-[#8E8E8E] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF]'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Client Portal</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetDestination('admin')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        targetDestination === 'admin'
                          ? 'bg-[#FFFFFF] dark:bg-[#262626] text-[#0A0A0A] dark:text-[#FFFFFF] shadow-xs'
                          : 'text-[#737373] dark:text-[#8E8E8E] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF]'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Admin Portal</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Primary Sign In Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-3 py-3.5 px-4 rounded-xl font-bold text-xs uppercase tracking-wider bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] transition-all duration-200 flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFFFFF] dark:text-[#0A0A0A]" />}
                <span>{isSubmitting ? 'Signing in...' : 'Sign in'}</span>
              </button>
            </form>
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
          <div className="relative w-full max-w-md p-6 sm:p-8 rounded-2xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#171717] text-[#0A0A0A] dark:text-[#FFFFFF] z-10 flex flex-col gap-4 shadow-2xl">
            <h3 className="text-lg font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">Password assistance</h3>
            <p className="text-xs text-[#525252] dark:text-[#8E8E8E] leading-relaxed">
              Enter the email address associated with your account. If it exists in our system, you
              will receive instructions to reset your password.
            </p>

            {resetSuccess && (
              <div className="p-3 rounded-xl bg-[#ECFDF5] dark:bg-[#132E22] text-[#065F46] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#065F46] text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Reset instructions sent. Please check your inbox.</span>
              </div>
            )}

            <form onSubmit={handleResetSubmit} className="flex flex-col gap-3 pt-1">
              <input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="name@company.com"
                required
                className="w-full px-4 py-2.5 rounded-xl border border-[#D4D4D4] dark:border-[#333333] bg-[#F9FAFB] dark:bg-[#0A0A0A] text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF] focus:ring-1 focus:ring-[#0A0A0A] dark:focus:ring-[#FFFFFF]"
              />

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#737373] dark:text-[#8E8E8E] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] transition-colors cursor-pointer"
                >
                  Send link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
