import React, { useState } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { usePortalAuth } from '../context/PortalAuthContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { Shield, CheckCircle2, ArrowRight } from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput.js';
import {
  PortalFrame,
  Card,
  Badge,
  Button,
  Field,
  Input,
  Modal,
  ErrorBanner,
} from '../components/portal-ui';

export function AdminLogin() {
  const { user, login, logout, requestPasswordReset, isLoading: authLoading } = usePortalAuth();
  const { navigate, getSearchParam } = useRouter();

  const returnUrl = getSearchParam('redirect');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  return (
    <>
      <SEOHead
        title="Admin Sign In"
        description="Private administrator access to AVIO CLOUD operations console."
        path="/admin"
        noindex={true}
      />

      <PortalFrame className="justify-between">
        {/* Compact Top Bar */}
        <header className="w-full px-4 sm:px-8 h-16 flex items-center justify-between border-b border-[var(--portal-border)] bg-[var(--portal-header)] portal-glass-header">
          <div className="flex items-center gap-2.5">
            <span className="font-bold text-sm tracking-tight text-[var(--portal-text)]">
              AVIOCLOUD
            </span>
            <Badge tone="accent" size="sm">
              Admin
            </Badge>
          </div>
          <ThemeToggle variant="portal" />
        </header>

        {/* Centered Monochrome Auth Card */}
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md flex flex-col gap-5">
            <Card padding="lg" className="shadow-sm">
              <div className="flex flex-col gap-2 mb-6">
                <div className="flex items-center gap-2">
                  <Badge tone="neutral" size="sm">
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    <span>Operations Console</span>
                  </Badge>
                </div>
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)] mt-1">
                  Administrator Sign In
                </h1>
                <p className="text-xs sm:text-sm text-[var(--portal-text-secondary)] leading-relaxed">
                  Enter your verified credentials to access AVIO CLOUD operations.
                </p>
              </div>

              {errorMessage && <ErrorBanner message={errorMessage} className="mb-5" />}

              <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                <Field label="Email Address" htmlFor="admin-email" required>
                  <Input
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
                    placeholder="admin@aviocloud.space"
                  />
                </Field>

                <Field label="Password" htmlFor="admin-password" required>
                  <PasswordInput
                    id="admin-password"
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
                  {isSubmitting ? 'Authenticating...' : 'Sign In'}
                </Button>
              </form>
            </Card>
          </div>
        </main>

        {/* Password Reset Modal */}
        <Modal
          open={resetModalOpen}
          onClose={() => {
            if (!resetSubmitting) setResetModalOpen(false);
          }}
          title="Password Recovery"
          description="Enter your verified administrator email address to receive secure reset instructions."
          size="sm"
          preventClose={resetSubmitting}
        >
          {resetSuccess ? (
            <div className="py-2 text-center flex flex-col items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-xs sm:text-sm text-[var(--portal-text)] font-medium leading-relaxed">
                Reset link dispatched. Please inspect your inbox.
              </p>
              <Button
                variant="primary"
                fullWidth
                onClick={() => setResetModalOpen(false)}
                className="mt-1"
              >
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={handleResetSubmit} className="flex flex-col gap-4">
              {resetError && <ErrorBanner message={resetError} />}
              <Field label="Administrator Email" htmlFor="reset-admin-email" required>
                <Input
                  id="reset-admin-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="admin@aviocloud.space"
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
      </PortalFrame>
    </>
  );
}
