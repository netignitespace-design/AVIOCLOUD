import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { PasswordInput } from '../../components/PasswordInput.js';
import {
  CreditCard,
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  Power,
  Globe,
  Lock,
} from 'lucide-react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  Badge,
  Button,
  Tabs,
  Field,
  Input,
  ConfirmDialog,
  NoticeBanner,
  SkeletonCard,
} from '../../components/portal-ui';

interface PaystackAdminConfig {
  managedExternally?: boolean;
  environment: 'test' | 'live';
  enabled: boolean;
  status?: 'connected' | 'not_configured' | 'error' | 'disconnected';
  secretKeyMasked: string;
  publicKeyMasked: string;
  webhookSecretMasked: string;
  hasSecretKey: boolean;
  hasPublicKey: boolean;
  hasWebhookSecret: boolean;
  lastConnectionTest?: {
    timestamp: string;
    success: boolean;
    environment: 'test' | 'live';
    httpStatus?: number;
    message: string;
  } | null;
  lastWebhookReceived?: {
    timestamp: string;
    eventType?: string;
    status: string;
  } | null;
  lastPaymentActivity?: {
    timestamp: string;
    amountCents?: number;
    invoiceNumber?: string;
    status: string;
  } | null;
  webhookUrl: string;
  updatedAt: string;
}

const PASSWORD_INPUT_CLASSES =
  'w-full rounded-lg border text-xs sm:text-sm text-[var(--portal-text)] placeholder-[var(--portal-text-muted)] transition-colors duration-150 ' +
  'bg-[var(--portal-surface)] border-[var(--portal-border)] hover:border-[var(--portal-border-strong)] ' +
  'focus:outline-none focus:border-[var(--portal-accent)] focus:ring-2 focus:ring-[var(--portal-accent-soft)] ' +
  'disabled:opacity-55 disabled:cursor-not-allowed disabled:bg-[var(--portal-surface-subtle)] min-h-[38px] px-3 py-2 font-mono';

export function AdminPaymentSettings() {
  const { token } = usePortalAuth();

  const [config, setConfig] = useState<PaystackAdminConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [showDisconnectModal, setShowDisconnectModal] = useState(false);

  // Form Fields
  const [environment, setEnvironment] = useState<'test' | 'live'>('test');
  const [secretKey, setSecretKey] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');

  // Edit toggles for masked fields
  const [isEditingSecret, setIsEditingSecret] = useState(false);
  const [isEditingWebhook, setIsEditingWebhook] = useState(false);

  // Alerts
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const fetchSettings = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      const res = await fetch('/api/portal/admin/settings/paystack', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success && data.config) {
        setConfig(data.config);
        setEnvironment(data.config.environment || 'test');
      }
    } catch (err: any) {
      console.error('Failed to load Paystack settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, [token]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (config?.managedExternally) {
      setFeedback({
        type: 'error',
        message: 'Hosted Paystack settings are managed through Vercel environment variables.',
      });
      return;
    }

    try {
      setIsSaving(true);
      setFeedback(null);

      const payload: any = {
        environment,
        enabled: true,
      };

      if (isEditingSecret || !config?.hasSecretKey) payload.secretKey = secretKey;
      if (publicKey.trim()) payload.publicKey = publicKey;
      if (isEditingWebhook || !config?.hasWebhookSecret) payload.webhookSecret = webhookSecret;

      const res = await fetch('/api/portal/admin/settings/paystack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save Paystack settings');
      }

      setConfig(data.config);
      setFeedback({
        type: 'success',
        message: 'Paystack payment credentials and settings saved successfully.',
      });
      setIsEditingSecret(false);
      setIsEditingWebhook(false);
      setSecretKey('');
      setWebhookSecret('');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error saving settings.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!token) return;
    try {
      setIsTesting(true);
      setFeedback(null);

      const res = await fetch('/api/portal/admin/settings/paystack/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Connection test failed');
      }

      const testResult = data.result;
      if (testResult.success) {
        setFeedback({
          type: 'success',
          message: `Paystack Connection Verified: ${testResult.message}`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: `Paystack Connection Failed: ${testResult.message}`,
        });
      }

      fetchSettings();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error executing connection test.' });
    } finally {
      setIsTesting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!token || config?.managedExternally) return;
    try {
      setIsDisconnecting(true);
      const res = await fetch('/api/portal/admin/settings/paystack/disconnect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setConfig(data.config);
        setShowDisconnectModal(false);
        setFeedback({
          type: 'success',
          message:
            'Paystack gateway disabled. Online checkouts are paused while manual EFT payments remain active.',
        });
      } else {
        throw new Error(data.error || 'Failed to disconnect gateway');
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error disconnecting gateway.' });
    } finally {
      setIsDisconnecting(false);
    }
  };

  const copyWebhookUrl = () => {
    const url = config?.webhookUrl || `${window.location.origin}/api/payments/webhook/paystack`;
    navigator.clipboard.writeText(url);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 max-w-4xl">
        <SkeletonCard rows={4} />
        <SkeletonCard rows={5} />
      </div>
    );
  }

  const isConnected = config?.enabled && config?.hasSecretKey;
  const hasSecret = config?.hasSecretKey;
  const maskedSecret = config?.secretKeyMasked;
  const hasWebhook = config?.hasWebhookSecret;
  const maskedWebhook = config?.webhookSecretMasked;

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      {feedback && (
        <NoticeBanner
          tone={feedback.type === 'success' ? 'success' : 'danger'}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {config?.managedExternally && (
        <NoticeBanner
          tone="info"
          title="Production configuration is managed externally"
          message="Paystack keys and gateway enablement are read from deployment environment variables. This portal is read-only on hosted deployments because filesystem changes do not persist. Update PAYSTACK_PUBLIC_KEY, PAYSTACK_SECRET_KEY, PAYSTACK_WEBHOOK_SECRET, PAYSTACK_ENV and PAYSTACK_ENABLED in Vercel instead."
        />
      )}

      {/* Gateway Overview Card */}
      <Card padding="lg" className="flex flex-col gap-5">
        <CardHeader className="mb-0">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] flex items-center justify-center text-[var(--portal-text)] shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle>Paystack Payment Gateway</CardTitle>
                <Badge tone={isConnected ? 'success' : 'warning'} size="sm" dot>
                  {isConnected ? 'Active & Connected' : 'Configuration Pending'}
                </Badge>
                <Badge tone="info" size="sm">
                  {config?.environment?.toUpperCase() || 'TEST'} MODE
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Exclusive payment engine for automated ZAR card processing, subscription billing, and atomic invoice settlement.
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleTestConnection}
              isLoading={isTesting}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Test API
            </Button>

            {isConnected && !config?.managedExternally && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setShowDisconnectModal(true)}
                leftIcon={<Power className="w-3.5 h-3.5" />}
              >
                Disable
              </Button>
            )}
          </div>
        </CardHeader>

        {/* Status Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card surface="subtle" padding="sm" className="flex flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
              Settlement Engine
            </span>
            <div className="flex items-center gap-1.5 font-semibold text-xs text-[var(--portal-text)]">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Atomic RPC (PostgreSQL)</span>
            </div>
            <span className="text-[11px] font-mono text-[var(--portal-text-muted)]">
              settle_invoice_payment_atomic
            </span>
          </Card>

          <Card surface="subtle" padding="sm" className="flex flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
              Webhook Verification
            </span>
            <div className="flex items-center gap-1.5 font-semibold text-xs text-[var(--portal-text)]">
              <Lock className="w-4 h-4 text-[var(--portal-text-secondary)] shrink-0" />
              <span>HMAC-SHA512 Verified</span>
            </div>
            <span className="text-[11px] text-[var(--portal-text-muted)]">
              Raw-body replay protected
            </span>
          </Card>

          <Card surface="subtle" padding="sm" className="flex flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
              Last Online Activity
            </span>
            {config?.lastPaymentActivity ? (
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5 font-semibold text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    R{' '}
                    {((config.lastPaymentActivity.amountCents || 0) / 100).toLocaleString(
                      undefined,
                      { minimumFractionDigits: 2 }
                    )}
                  </span>
                  {config.lastPaymentActivity.invoiceNumber && (
                    <span className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                      ({config.lastPaymentActivity.invoiceNumber})
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[var(--portal-text-muted)]">
                  {new Date(config.lastPaymentActivity.timestamp).toLocaleString('en-ZA')}
                </span>
              </div>
            ) : (
              <span className="text-xs text-[var(--portal-text-muted)]">
                R 0.00 online settlements
              </span>
            )}
          </Card>
        </div>
      </Card>

      {/* Configuration Form */}
      <form onSubmit={handleSaveSettings} className="flex flex-col gap-6">
        <fieldset disabled={Boolean(config?.managedExternally)} className="contents">
          {/* Credential Inputs */}
          <Card padding="lg" className="flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle>Paystack API Credentials</CardTitle>
                <CardDescription className="mt-0.5">
                  Obtained from your Paystack Dashboard (
                  <a
                    href="https://dashboard.paystack.com/#/settings/developer"
                    target="_blank"
                    rel="noreferrer"
                    className="underline hover:text-[var(--portal-text)]"
                  >
                    dashboard.paystack.com
                  </a>
                  ).
                </CardDescription>
              </div>

              <Tabs
                variant="segmented"
                ariaLabel="Paystack gateway environment"
                value={environment}
                onChange={setEnvironment}
                items={[
                  { id: 'test', label: 'Test Mode' },
                  { id: 'live', label: 'Live Production' },
                ]}
              />
            </div>

            <div className="space-y-4">
              {/* Secret API Key */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[var(--portal-text)]">
                    Secret Key ({environment === 'live' ? 'sk_live_...' : 'sk_test_...'})
                  </label>
                  {hasSecret && !isEditingSecret && (
                    <button
                      type="button"
                      onClick={() => setIsEditingSecret(true)}
                      className="text-xs font-medium text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] underline underline-offset-2 cursor-pointer"
                    >
                      Replace Key
                    </button>
                  )}
                </div>

                {hasSecret && !isEditingSecret ? (
                  <div className="px-3 py-2 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] font-mono text-xs flex items-center justify-between gap-2">
                    <span className="text-[var(--portal-text)]">{maskedSecret}</span>
                    <Badge tone="success" size="sm">
                      Configured
                    </Badge>
                  </div>
                ) : (
                  <PasswordInput
                    autoComplete="off"
                    spellCheck={false}
                    value={secretKey}
                    onChange={(e) => setSecretKey(e.target.value)}
                    placeholder={environment === 'live' ? 'sk_live_...' : 'sk_test_...'}
                    className={PASSWORD_INPUT_CLASSES}
                  />
                )}
                <p className="text-[11px] text-[var(--portal-text-muted)]">
                  Used strictly server-side for authenticated checkout session creation and transaction verification. Never sent to browser clients.
                </p>
              </div>

              {/* Public Key */}
              <Field
                label={`Public Key (${environment === 'live' ? 'pk_live_...' : 'pk_test_...'})`}
                hint="Client-safe public identifier used for checkout initialization and public onboarding modal."
              >
                <Input
                  type="text"
                  value={publicKey}
                  onChange={(e) => setPublicKey(e.target.value)}
                  placeholder={
                    config?.publicKeyMasked || (environment === 'live' ? 'pk_live_...' : 'pk_test_...')
                  }
                  className="font-mono"
                />
              </Field>

              {/* Webhook Secret */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[var(--portal-text)]">
                    Webhook Secret / Signing Key
                  </label>
                  {hasWebhook && !isEditingWebhook && (
                    <button
                      type="button"
                      onClick={() => setIsEditingWebhook(true)}
                      className="text-xs font-medium text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] underline underline-offset-2 cursor-pointer"
                    >
                      Replace Secret
                    </button>
                  )}
                </div>

                {hasWebhook && !isEditingWebhook ? (
                  <div className="px-3 py-2 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] font-mono text-xs flex items-center justify-between gap-2">
                    <span className="text-[var(--portal-text)]">{maskedWebhook}</span>
                    <Badge tone="success" size="sm">
                      Configured
                    </Badge>
                  </div>
                ) : (
                  <PasswordInput
                    autoComplete="off"
                    spellCheck={false}
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    placeholder="Paystack Secret Key or Webhook Signature Key"
                    className={PASSWORD_INPUT_CLASSES}
                  />
                )}
                <p className="text-[11px] text-[var(--portal-text-muted)]">
                  Used to verify HMAC-SHA512 signatures on incoming webhook notifications from Paystack servers.
                </p>
              </div>
            </div>
          </Card>

          {/* Webhook Endpoint Instructions Card */}
          <Card padding="lg" className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[var(--portal-text-muted)]" />
              <CardTitle>Paystack Webhook URL Configuration</CardTitle>
            </div>
            <CardDescription>
              Register this exact webhook endpoint in your Paystack Dashboard under{' '}
              <strong>Settings &rarr; Preferences &rarr; Webhook URL</strong>.
            </CardDescription>

            <div className="p-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] font-mono text-xs flex items-center justify-between gap-3">
              <span className="select-all overflow-x-auto text-[11px] text-[var(--portal-text)]">
                {config?.webhookUrl || `${window.location.origin}/api/payments/webhook/paystack`}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={copyWebhookUrl}
                leftIcon={
                  copiedWebhook ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )
                }
                title="Copy Webhook URL"
              >
                {copiedWebhook ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </Card>

          <div className="flex items-center justify-end gap-3">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSaving}
              disabled={Boolean(config?.managedExternally)}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
            >
              {isSaving ? 'Saving Credentials...' : 'Save Paystack Settings'}
            </Button>
          </div>
        </fieldset>
      </form>

      {/* Disconnect Confirmation Modal */}
      <ConfirmDialog
        open={showDisconnectModal}
        onCancel={() => {
          if (!isDisconnecting) setShowDisconnectModal(false);
        }}
        onConfirm={handleDisconnect}
        title="Disable Paystack Gateway?"
        confirmLabel="Confirm Disable"
        confirmTone="danger"
        isConfirming={isDisconnecting}
      >
        <p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">
          Disabling Paystack will temporarily suspend online credit card checkouts. Invoices will direct clients to manual EFT bank payments until re-enabled.
        </p>
      </ConfirmDialog>
    </div>
  );
}
