import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { supabase, isClientSupabaseConfigured } from '../lib/supabase';
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, Lock, ArrowLeft } from 'lucide-react';

export function ResetPasswordPage() {
  const { updatePassword, isRecoveryMode } = usePortalAuth();
  const { navigate, getSearchParam } = useRouter();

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
    async function verifyRecoveryLink() {
      if (typeof window !== 'undefined') {
        const hash = window.location.hash || '';
        const search = window.location.search || '';

        // Check for Supabase error params in hash or query
        if (hash.includes('error=') || search.includes('error=')) {
          const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
          const errorDesc = hashParams.get('error_description') || getSearchParam('error_description');
          setLinkExpired(true);
          setErrorMessage(errorDesc || 'This password reset link is invalid or has expired.');
          setCheckingSession(false);
          return;
        }

        // Check if recovery token is present in hash or active session
        if (isClientSupabaseConfigured && supabase) {
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (session || isRecoveryMode || hash.includes('type=recovery') || hash.includes('access_token')) {
              setHasRecoverySession(true);
            } else {
              setHasRecoverySession(false);
            }
          } catch {
            setHasRecoverySession(false);
          }
        }
      }
      setCheckingSession(false);
    }

    verifyRecoveryLink();
  }, [isRecoveryMode, getSearchParam]);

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

      <section className="py-12 sm:py-16 lg:py-20 bg-[#FAFAFA] dark:bg-[#090909] text-[#171717] dark:text-[#F5F5F5] min-h-[75vh] flex items-center justify-center px-4 transition-colors duration-200">
        <div className="w-full max-w-md mx-auto">
          <div className="p-8 sm:p-10 rounded-3xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.4)] relative">
            
            {checkingSession ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#171717] dark:text-[#F5F5F5]" />
                <span className="text-xs font-mono uppercase tracking-wider text-[#666666] dark:text-[#A3A3A3]">
                  Verifying Password Reset Token...
                </span>
              </div>
            ) : linkExpired ? (
              <div className="py-6 flex flex-col items-center text-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">
                    Reset Link Expired or Invalid
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-xs mx-auto">
                    {errorMessage || 'This recovery link has expired or has already been used. Please request a new password reset.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="mt-3 px-6 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-white dark:text-black cursor-pointer hover:opacity-90 transition-opacity"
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
                  <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">
                    Password Updated
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-xs mx-auto">
                    {successMessage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="mt-3 px-6 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-white dark:text-black cursor-pointer hover:opacity-90 transition-opacity flex items-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Sign In Now</span>
                </button>
              </div>
            ) : !hasRecoverySession ? (
              <div className="py-6 flex flex-col items-center text-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#E2E2E2] dark:bg-[#202020] text-[#666666] dark:text-[#A3A3A3] flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5]">
                    No Reset Session Found
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-xs mx-auto">
                    To reset your password, please click the link sent to your email address, or request a new reset link from the sign-in page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="mt-3 px-6 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-xs font-bold uppercase tracking-wider text-white dark:text-black cursor-pointer hover:opacity-90 transition-opacity"
                >
                  Return to Sign In
                </button>
              </div>
            ) : (
              <div>
                <div className="flex flex-col gap-2 mb-8 text-center sm:text-left">
                  <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#666666] dark:text-[#A3A3A3]">
                    SECURITY RECOVERY
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                    Set new password
                  </h1>
                  <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                    Choose a strong password with at least 8 characters to secure your account.
                  </p>
                </div>

                {errorMessage && (
                  <div
                    className="mb-6 p-3.5 rounded-xl text-xs flex items-start gap-2.5 bg-[#FEF2F2] dark:bg-[#2A1416] border border-[#FECACA] dark:border-[#5C2328] text-[#DC2626] dark:text-[#F87171]"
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
                      className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]"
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
                        className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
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
                      className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5]"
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
                        className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#202020] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] dark:placeholder-[#737373] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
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
                    className="w-full mt-3 py-3.5 px-4 rounded-xl font-bold text-xs uppercase tracking-wider bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#202020] dark:hover:bg-[#FFFFFF] text-[#FFFFFF] dark:text-[#171717] transition-all duration-200 flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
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
