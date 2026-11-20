import React, { useEffect, useState } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { isClientSupabaseConfigured, supabase } from '../lib/supabase';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput.js';

export function AffiliateActivationPage() {
  const { navigate, getSearchParam } = useRouter();
  const { login } = usePortalAuth();
  const tokenHash = getSearchParam('token_hash');
  const tokenType = getSearchParam('type');
  const [checking, setChecking] = useState(true);
  const [verified, setVerified] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function verify() {
      try {
        if (!tokenHash || !['invite', 'recovery'].includes(tokenType || '')) {
          throw new Error('This activation link is invalid. Request a new activation email from AVIO CLOUD.');
        }
        if (!isClientSupabaseConfigured || !supabase) {
          throw new Error('Account verification is temporarily unavailable. Please contact AVIO CLOUD support.');
        }
        window.history.replaceState({}, document.title, '/affiliate-activate');
        const { data, error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: tokenType as 'invite' | 'recovery',
        });
        if (verifyError || !data.user) {
          throw new Error('This activation link is invalid or has expired. Request a new one from AVIO CLOUD.');
        }
        if (!cancelled) {
          setEmail(data.user.email || '');
          setVerified(true);
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'We could not verify this activation link.');
      } finally {
        if (!cancelled) setChecking(false);
      }
    }
    verify();
    return () => { cancelled = true; };
  }, [tokenHash, tokenType]);

  const handleActivate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !verified) return;
    if (password.length < 8) {
      setError('Your password must contain at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      const result = await login(email, password);
      if (!result.success) {
        throw new Error('Your password was saved, but we could not sign you in automatically. Please sign in using your new password.');
      }
      setComplete(true);
      window.setTimeout(() => navigate('/affiliate/dashboard'), 1200);
    } catch (err: any) {
      setError(err.message || 'We could not activate your affiliate account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SEOHead title="Activate Affiliate Account" description="Securely activate your AVIO CLOUD affiliate partner account." path="/affiliate-activate" />
      <section className="auth-page min-h-[75vh] pt-28 pb-16 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] text-[#171717] dark:text-[#F1F4F8] flex items-center justify-center px-4 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none" />
        <div className="auth-card w-full max-w-md mx-auto relative z-10 p-8 sm:p-10 rounded-3xl bg-white dark:bg-[#172438]/90 border border-[#E2E2E2] dark:border-[#526984]/40 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-[#35577D]/10 border border-[#35577D]/20 text-[#35577D] dark:text-[#AAB7C7] flex items-center justify-center mx-auto mb-5">
            {complete ? <CheckCircle2 className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
          </div>
          <div className="text-center mb-7">
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] font-bold text-[#7F91A8] mb-2">AVIO CLOUD PARTNER NETWORK</div>
            <h1 className="text-2xl font-bold tracking-tight">{complete ? 'Account activated' : 'Activate your account'}</h1>
            <p className="mt-2 text-sm text-[#68778A] dark:text-[#AAB7C7]">
              {complete ? 'Your partner account is ready. Redirecting you to your dashboard.' : 'Your affiliate application has been approved. Create a password to access your partner dashboard.'}
            </p>
          </div>
          {checking ? (
            <div className="py-8 flex items-center justify-center gap-3 text-sm text-[#68778A]"><Loader2 className="w-5 h-5 animate-spin" /> Verifying your secure link...</div>
          ) : error && !verified ? (
            <div className="text-center space-y-5">
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm flex gap-2 text-left"><AlertCircle className="w-5 h-5 shrink-0" />{error}</div>
              <button onClick={() => navigate('/affiliate/login')} className="btn-mirage-primary w-full py-3 rounded-xl text-xs font-bold uppercase tracking-wider">Go to partner sign in</button>
            </div>
          ) : complete ? (
            <div className="py-5 text-center"><CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" /></div>
          ) : (
            <form onSubmit={handleActivate} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5">Email address</label>
                <input value={email} readOnly className="w-full px-4 py-3 min-h-[44px] rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#F1F1F1] dark:bg-[#0C1421] text-sm opacity-80" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5">Create password</label>
                <PasswordInput autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} className="w-full px-4 py-3 min-h-[44px] rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm" placeholder="At least 8 characters" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5">Confirm password</label>
                <PasswordInput autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required minLength={8} className="w-full px-4 py-3 min-h-[44px] rounded-xl border border-[#E2E2E2] dark:border-[#526984]/40 bg-[#FAFAFA] dark:bg-[#0C1421] text-sm" placeholder="Re-enter password" />
                {password.length > 0 && (
                  <span
                    className={`text-[11px] font-mono mt-1.5 block ${
                      password.length < 8
                        ? 'text-[#68778A] dark:text-[#7F91A8]'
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
              {error && <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm">{error}</div>}
              <button type="submit" disabled={submitting} className="btn-mirage-primary w-full min-h-[46px] py-3.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50">
                {submitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Activating account...</> : 'Activate affiliate account'}
              </button>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
