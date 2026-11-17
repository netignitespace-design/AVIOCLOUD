import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { supabase, isClientSupabaseConfigured } from '../lib/supabase';
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, Lock, ArrowLeft } from 'lucide-react';

export function ResetPasswordPage() {
  const { updatePassword, isRecoveryMode } = usePortalAuth();
  const { navigate } = useRouter();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Recovery token check from hash or query
  const [hasRecoverySession, setHasRecoverySession] = useState<boolean>(isRecoveryMode);
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [linkExpired, setLinkExpired] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;

    async function verifyRecoveryLink() {
      try {
        if (typeof window === 'undefined') return;

        const hash = window.location.hash || '';
        const searchParams = new URLSearchParams(window.location.search || '');
        const hashParams = new URLSearchParams(hash.replace(/^#/, ''));

        // Supabase may return an error in either the query string or URL fragment.
        const errorDescription =
          hashParams.get('error_description') ||
          searchParams.get('error_description');
        if (hashParams.has('error') || searchParams.has('error')) {
          if (!cancelled) {
            setLinkExpired(true);
            setErrorMessage(errorDescription || 'This password reset link is invalid or has expired.');
          }
          return;
        }

        // Custom AVIO CLOUD recovery emails carry a one-time token hash on our
        // own domain. Exchange it for a Supabase recovery session before showing
        // the password form, then remove the token from the visible URL.
        const tokenHash = searchParams.get('token_hash');
        const tokenType = searchParams.get('type');
        if (tokenHash) {
          // Remove the one-time secret from the address bar and browser history
          // before exchanging it, so it is not retained in subsequent navigation.
          window.history.replaceState({}, document.title, '/reset-password');
          if (!isClientSupabaseConfigured || !supabase || tokenType !== 'recovery') {
            if (!cancelled) {
              setLinkExpired(true);
              setErrorMessage('This password reset link is invalid. Please request a new one.');
            }
            return;
          }

          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });

          if (error || !data.session) {
            if (!cancelled) {
              setLinkExpired(true);
              setErrorMessage('This password reset link is invalid or has expired. Please request a new one.');
            }
            return;
          }

          if (!cancelled) {
            setHasRecoverySession(true);
          }
          return;
        }

        // Backwards compatibility for recovery links already issued by Supabase
        // that return a session in the URL fragment.
        if (isClientSupabaseConfigured && supabase) {
          const { data: { session } } = await supabase.auth.getSession();
          if (!cancelled) {
            setHasRecoverySession(Boolean(
              session || isRecoveryMode || hashParams.get('type') === 'recovery' || hashParams.has('access_token')
            ));
          }
        } else if (!cancelled) {
          setHasRecoverySession(false);
        }
      } catch {
        if (!cancelled) {
          setHasRecoverySession(false);
          setLinkExpired(true);
          setErrorMessage('We could not verify this password reset link. Please request a new one.');
        }
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    }

    verifyRecoveryLink();
    return () => {
      cancelled = true;
    };
  }, [isRecoveryMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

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
      const res = await updatePassword(password);
      if (res.success) {
        setSuccessMessage('Your password has been successfully updated. You may now sign in with your new credentials.');
      } else {
        setErrorMessage(res.error || 'Failed to update password. Your recovery link may have expired.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred while updating your password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <SEOHead
        title="Set New Password | AVIO CLOUD"
        description="Choose a new secure password for your AVIO CLOUD account."
        path="/reset-password"
      />

      <section className="py-12 sm:py-16 lg:py-20 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] min-h-[75vh] flex items-center justify-center px-4 transition-colors duration-200 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="w-full max-w-md mx-auto relative z-10">
          <div className="p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#172438]/90 backdrop-blur-xl border border-[#E2E2E2] dark:border-[#526984]/40 shadow-2xl dark:shadow-[#0C1421]/80 relative">
            
            {checkingSession ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#171717] dark:text-[#F1F4F8]" />
                <span className="text-xs font-mono uppercase tracking-wider text-[#666666] dark:text-[#7F91A8]">
                  Verifying Password Reset Token...
                </span>
              </div>
            ) : linkExpired ? (
              <div className="py-6 flex flex-col items-center text-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-[#171717] dark:text-[#F1F4F8]">
                    Reset Link Expired or Invalid
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#AAB7C7] leading-relaxed max-w-xs mx-auto">
                    {errorMessage || 'This recovery link has expired or has already been used. Please request a new password reset.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-2.5 mt-3"
                >
                  Return to Sign In
                </button>
              </div>
            ) : successMessage ? (
              <div className="py-8 flex flex-col items-center text-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-[#171717] dark:text-[#F1F4F8]">
                    Password Updated
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#AAB7C7] leading-relaxed max-w-xs mx-auto">
                    {successMessage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-3 mt-3 flex items-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Sign In Now</span>
                </button>
              </div>
            ) : !hasRecoverySession ? (
              <div className="py-6 flex flex-col items-center text-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#E2E2E2] dark:bg-[#1B2A40] text-[#666666] dark:text-[#AAB7C7] flex items-center justify-center border dark:border-[#526984]/40">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-[#171717] dark:text-[#F1F4F8]">
                    No Reset Session Found
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#AAB7C7] leading-relaxed max-w-xs mx-auto">
                    To reset your password, please click the link sent to your email address, or request a new reset link from the sign-in page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="btn-mirage-primary text-xs uppercase tracking-wider px-6 py-2.5 mt-3"
                >
                  Return to Sign In
                </button>
              </div>
            ) : (
              <div>
                <div className="flex flex-col gap-2 mb-8 text-center sm:text-left">
                  <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#666666] dark:text-[#7F91A8]">
                    SECURITY RECOVERY
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F1F4F8]">
                    Set new password
                  </h1>
                  <p className="text-xs text-[#666666] dark:text-[#AAB7C7] leading-relaxed">
                    Choose a strong password with at least 8 characters to secure your account.
                  </p>
                </div>

                {errorMessage && (
                  <div
                    className="mb-6 p-3.5 rounded-xl text-xs flex items-start gap-2.5 bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  {/* New Password */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="new-password"
                      className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F1F4F8]"
                    >
                      New password
                    </label>
                    <div className="relative">
                      <input
                        id="new-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        placeholder="At least 8 characters"
                        className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Confirm Password */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="confirm-new-password"
                      className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F1F4F8]"
                    >
                      Confirm new password
                    </label>
                    <div className="relative">
                      <input
                        id="confirm-new-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        placeholder="Re-enter new password"
                        className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm text-[#171717] dark:text-[#F1F4F8] placeholder-[#858585] dark:placeholder-[#7F91A8] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#35577D] dark:focus:border-[#35577D] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#858585] dark:text-[#7F91A8] hover:text-[#171717] dark:hover:text-[#F1F4F8] transition-colors cursor-pointer"
                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-mirage-primary text-xs uppercase tracking-wider py-3.5 px-4 w-full mt-3 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSubmitting ? 'Updating Password...' : 'Save New Password'}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
