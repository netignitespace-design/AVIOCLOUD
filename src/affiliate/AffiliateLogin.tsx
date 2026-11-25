import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import {
  ShieldAlert,
  CheckCircle2,
  ArrowRight,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput.js';
import {
  Card,
  Button,
  Field,
  Input,
  Modal,
  ErrorBanner,
} from '../components/portal-ui';

export function AffiliateLogin() {
  const { user, login, logout, requestPasswordReset, isLoading: authLoading } = usePortalAuth();
  const { navigate, getSearchParam } = useRouter();

  const returnUrl = getSearchParam('redirect');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Forgot password modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Determine if the current authenticated user independently holds an approved affiliate role
  const isApprovedAffiliate = Boolean(
    user &&
      (user.role === 'affiliate' || Boolean(user.availableRoles?.includes('affiliate'))) &&
      (user.affiliateStatus === 'Approved' || !user.affiliateStatus)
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
      setErrorMessage(
        err.message || 'Authentication request failed. Please check your network and try again.'
      );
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

  // Authenticated users without affiliate access receive a generic message.
  // Never expose email addresses, role-resolution details, or internal account states.
  if (user && !isApprovedAffiliate) {
    return (
      <>
        <SEOHead
          title="Access Restricted | AVIO CLOUD Partner Network"
          description="AVIO CLOUD portal access assistance."
          path="/affiliate/login"
        />
        <section className="portal-root min-h-[calc(100vh-4rem)] pt-28 pb-16 px-4 sm:px-6 flex items-center justify-center">
          <Card padding="lg" className="max-w-md w-full text-center flex flex-col items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-amber-600 dark:text-amber-400">
                ACCESS RESTRICTED
              </span>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)] mt-1">
                Partner Portal Unavailable
              </h1>
              <p className="text-xs sm:text-sm text-[var(--portal-text-secondary)] leading-relaxed">
                {"We couldn't open the partner portal. Sign in with the account associated with your partner access, or contact AVIO CLOUD support for assistance."}
              </p>
            </div>

            <div className="pt-2 w-full flex flex-col gap-2.5">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                leftIcon={<LogOut className="w-3.5 h-3.5" />}
                onClick={handleSignOutAndRetry}
              >
                Sign Out
              </Button>

              <Button
                variant="secondary"
                size="md"
                fullWidth
                rightIcon={<ExternalLink className="w-3.5 h-3.5" />}
                onClick={() => navigate('/affiliates#apply')}
              >
                Apply to Partner Programme
              </Button>

              {user.role === 'client' && (
                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  onClick={() => navigate('/portal')}
                >
                  Continue
                </Button>
              )}
            </div>
          </Card>
        </section>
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

      <section className="portal-root min-h-[calc(100vh-4rem)] pt-28 pb-16 px-4 sm:px-6 flex items-center justify-center">
        <div className="w-full max-w-md mx-auto">
          <Card padding="lg" className="shadow-sm">
            {/* Header */}
            <div className="flex flex-col gap-1.5 mb-6">
              <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[var(--portal-accent)]">
                AVIO CLOUD Partner Network
              </span>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)] mt-0.5">
                Partner Sign In
              </h1>
              <p className="text-xs sm:text-sm text-[var(--portal-text-secondary)] leading-relaxed">
                Enter your credentials to access your referral dashboard and commission accounting.
              </p>
            </div>

            {errorMessage && <ErrorBanner message={errorMessage} className="mb-5" />}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <Field label="Email Address" htmlFor="affiliate-email" required>
                <Input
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
                />
              </Field>

              <Field label="Password" htmlFor="affiliate-password" required>
                <PasswordInput
                  id="affiliate-password"
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  required
                  placeholder="Enter password"
                  className="w-full min-h-[38px] px-3 py-2 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-xs sm:text-sm text-[var(--portal-text)] placeholder-[var(--portal-text-muted)] hover:border-[var(--portal-border-strong)] focus:outline-none focus:border-[var(--portal-accent)] focus:ring-2 focus:ring-[var(--portal-accent-soft)] transition-colors disabled:opacity-55"
                />
              </Field>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setResetSuccess(false);
                    setResetError(null);
                    setResetEmail(email.trim());
                    setResetModalOpen(true);
                  }}
                  className="text-xs font-medium text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] transition-colors cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                isLoading={isSubmitting}
                rightIcon={!isSubmitting ? <ArrowRight className="w-3.5 h-3.5" /> : undefined}
                className="mt-1"
              >
                {isSubmitting ? 'Authenticating...' : 'Sign In to Partner Portal'}
              </Button>
            </form>

            {/* Footer Navigation */}
            <div className="mt-6 pt-5 border-t border-[var(--portal-border)] text-center text-xs text-[var(--portal-text-secondary)]">
              Not an affiliate partner yet?{' '}
              <button
                type="button"
                onClick={() => navigate('/affiliates#apply')}
                className="font-semibold text-[var(--portal-text)] hover:underline cursor-pointer"
              >
                Apply now
              </button>
            </div>
          </Card>
        </div>

        {/* Password Reset Modal */}
        <Modal
          open={resetModalOpen}
          onClose={() => {
            if (!resetSubmitting) setResetModalOpen(false);
          }}
          title="Reset Password"
          description="Enter your partner account email address. We will dispatch a secure password recovery link to your inbox."
          size="sm"
          preventClose={resetSubmitting}
        >
          {resetSuccess ? (
            <div className="py-2 text-center flex flex-col items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-xs sm:text-sm text-[var(--portal-text)] font-medium leading-relaxed">
                Recovery instructions sent. Please check your email inbox.
              </p>
              <Button
                variant="primary"
                fullWidth
                onClick={() => setResetModalOpen(false)}
                className="mt-1"
              >
                Close
              </Button>
            </div>
          ) : (
            <form onSubmit={handleResetSubmit} className="flex flex-col gap-4">
              {resetError && <ErrorBanner message={resetError} />}
              <Field label="Partner Email" htmlFor="reset-affiliate-email" required>
                <Input
                  id="reset-affiliate-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="partner@domain.co.za"
                />
              </Field>
              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  variant="secondary"
                  onClick={() => setResetModalOpen(false)}
                  disabled={resetSubmitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" isLoading={resetSubmitting}>
                  Send Link
                </Button>
              </div>
            </form>
          )}
        </Modal>
      </section>
    </>
  );
}
