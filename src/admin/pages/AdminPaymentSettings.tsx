import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { PasswordInput } from '../../components/PasswordInput.js';
import {
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  Power,
  Globe,
  Lock,
  Radio,
  FileCheck,
  Activity,
  ArrowUpRight
} from 'lucide-react';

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

export function AdminPaymentSettings() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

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
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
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
      setFeedback({ type: 'error', message: 'Hosted Paystack settings are managed through Vercel environment variables.' });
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
      setFeedback({ type: 'success', message: 'Paystack payment credentials and settings saved successfully.' });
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
          message: 'Paystack gateway disabled. Online checkouts are paused while manual EFT payments remain active.',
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
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading Paystack Gateway Settings...</span>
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
      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
              : 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[10px] uppercase font-bold opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {config?.managedExternally && (
        <div className="p-4 rounded-xl border border-sky-500/25 bg-sky-500/5 text-xs leading-relaxed">
          <div className="font-semibold mb-1">Production configuration is managed externally</div>
          Paystack keys and gateway enablement are read from deployment environment variables. This portal is read-only on hosted deployments because filesystem changes do not persist. Update PAYSTACK_PUBLIC_KEY, PAYSTACK_SECRET_KEY, PAYSTACK_WEBHOOK_SECRET, PAYSTACK_ENV and PAYSTACK_ENABLED in Vercel instead.
        </div>
      )}

      {/* Gateway Overview Card */}
      <div
        className={`p-6 rounded-2xl border flex flex-col gap-5 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-inherit">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0BA4DB]/10 border border-[#0BA4DB]/20 flex items-center justify-center text-[#0BA4DB]">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">Paystack Payment Gateway</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                    isConnected
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                  }`}
                >
                  {isConnected ? 'Active & Connected' : 'Configuration Pending'}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  {config?.environment?.toUpperCase() || 'TEST'} MODE
                </span>
              </div>
              <p className="text-xs opacity-60 mt-0.5">
                Exclusive payment engine for automated ZAR card processing, subscription billing, and atomic invoice settlement.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTesting}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-inherit hover:bg-neutral-500/10 flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Test API</span>
            </button>

            {isConnected && !config?.managedExternally && (
              <button
                type="button"
                onClick={() => setShowDisconnectModal(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 border border-red-500/20 hover:bg-red-500/10 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Power className="w-3.5 h-3.5" />
                <span>Disable</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-3.5 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Settlement Engine</span>
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Atomic RPC (PostgreSQL)</span>
            </div>
            <span className="text-[10px] opacity-50">settle_invoice_payment_atomic</span>
          </div>

          <div className="p-3.5 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Webhook Verification</span>
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Lock className="w-4 h-4 text-[#0BA4DB] shrink-0" />
              <span>HMAC-SHA512 Verified</span>
            </div>
            <span className="text-[10px] opacity-50">Raw-body replay protected</span>
          </div>

          <div className="p-3.5 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Last Online Activity</span>
            {config?.lastPaymentActivity ? (
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    R {((config.lastPaymentActivity.amountCents || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  {config.lastPaymentActivity.invoiceNumber && (
                    <span className="text-[10px] opacity-70">({config.lastPaymentActivity.invoiceNumber})</span>
                  )}
                </div>
                <span className="text-[10px] opacity-50">
                  {new Date(config.lastPaymentActivity.timestamp).toLocaleString('en-ZA')}
                </span>
              </div>
            ) : (
              <span className="opacity-50 text-[11px]">R 0.00 online settlements</span>
            )}
          </div>
        </div>
      </div>

      {/* Configuration Form */}
      <form onSubmit={handleSaveSettings} className="flex flex-col gap-6">
        <fieldset disabled={Boolean(config?.managedExternally)} className="contents">
        {/* Credential Inputs */}
        <div
          className={`p-6 rounded-2xl border flex flex-col gap-5 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-bold text-sm">Paystack API Credentials</h4>
              <p className="text-xs opacity-60 mt-0.5">
                Obtained from your Paystack Dashboard (<a href="https://dashboard.paystack.com/#/settings/developer" target="_blank" rel="noreferrer" className="underline hover:opacity-100 text-[#0BA4DB]">dashboard.paystack.com</a>).
              </p>
            </div>

            {/* Environment Toggle */}
            <div className="flex items-center gap-2 p-1 rounded-xl border border-inherit bg-neutral-500/5 text-xs">
              <button
                type="button"
                onClick={() => setEnvironment('test')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  environment === 'test'
                    ? 'bg-[#0BA4DB] text-white shadow-xs'
                    : 'opacity-60 hover:opacity-100'
                }`}
              >
                Test Mode
              </button>
              <button
                type="button"
                onClick={() => setEnvironment('live')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  environment === 'live'
                    ? 'bg-[#0BA4DB] text-white shadow-xs'
                    : 'opacity-60 hover:opacity-100'
                }`}
              >
                Live Production
              </button>
            </div>
          </div>

          <div className="space-y-4 text-xs">
            {/* Secret API Key */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                  Secret Key ({environment === 'live' ? 'sk_live_...' : 'sk_test_...'})
                </label>
                {hasSecret && !isEditingSecret && (
                  <button
                    type="button"
                    onClick={() => setIsEditingSecret(true)}
                    className="text-[10px] text-[#0BA4DB] hover:underline cursor-pointer"
                  >
                    Replace Key
                  </button>
                )}
              </div>

              {hasSecret && !isEditingSecret ? (
                <div className="p-2.5 rounded-xl border border-inherit bg-neutral-500/5 font-mono text-xs flex items-center justify-between">
                  <span className="opacity-80">{maskedSecret}</span>
                  <span className="text-[10px] text-emerald-500 font-semibold uppercase">Configured</span>
                </div>
              ) : (
                <PasswordInput
                  autoComplete="off"
                  spellCheck={false}
                  value={secretKey}
                  onChange={(e) => setSecretKey(e.target.value)}
                  placeholder={environment === 'live' ? 'sk_live_...' : 'sk_test_...'}
                  className={`w-full p-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              )}
              <span className="text-[10px] opacity-50">
                Used strictly server-side for authenticated checkout session creation and transaction verification. Never sent to browser clients.
              </span>
            </div>

            {/* Public Key */}
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                Public Key ({environment === 'live' ? 'pk_live_...' : 'pk_test_...'})
              </label>
              <input
                type="text"
                value={publicKey}
                onChange={(e) => setPublicKey(e.target.value)}
                placeholder={config?.publicKeyMasked || (environment === 'live' ? 'pk_live_...' : 'pk_test_...')}
                className={`w-full p-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
              <span className="text-[10px] opacity-50">
                Client-safe public identifier used for checkout initialization and public onboarding modal.
              </span>
            </div>

            {/* Webhook Secret */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                  Webhook Secret / Signing Key
                </label>
                {hasWebhook && !isEditingWebhook && (
                  <button
                    type="button"
                    onClick={() => setIsEditingWebhook(true)}
                    className="text-[10px] text-[#0BA4DB] hover:underline cursor-pointer"
                  >
                    Replace Secret
                  </button>
                )}
              </div>

              {hasWebhook && !isEditingWebhook ? (
                <div className="p-2.5 rounded-xl border border-inherit bg-neutral-500/5 font-mono text-xs flex items-center justify-between">
                  <span className="opacity-80">{maskedWebhook}</span>
                  <span className="text-[10px] text-emerald-500 font-semibold uppercase">Configured</span>
                </div>
              ) : (
                <PasswordInput
                  autoComplete="off"
                  spellCheck={false}
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder="Paystack Secret Key or Webhook Signature Key"
                  className={`w-full p-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              )}
              <span className="text-[10px] opacity-50">
                Used to verify HMAC-SHA512 signatures on incoming webhook notifications from Paystack servers.
              </span>
            </div>
          </div>
        </div>

        {/* Webhook Endpoint Instructions Card */}
        <div
          className={`p-6 rounded-2xl border flex flex-col gap-3 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#0BA4DB]" />
            <h4 className="font-bold text-sm">Paystack Webhook URL Configuration</h4>
          </div>
          <p className="text-xs opacity-70 leading-relaxed">
            Register this exact webhook endpoint in your Paystack Dashboard under <strong>Settings &rarr; Preferences &rarr; Webhook URL</strong>.
          </p>

          <div className="p-3 rounded-xl border border-inherit bg-neutral-500/5 font-mono text-xs flex items-center justify-between gap-3">
            <span className="select-all overflow-x-auto text-[11px]">{config?.webhookUrl || `${window.location.origin}/api/payments/webhook/paystack`}</span>
            <button
              type="button"
              onClick={copyWebhookUrl}
              className="p-1.5 rounded-lg border border-inherit hover:bg-neutral-500/10 text-xs shrink-0 flex items-center gap-1 transition-colors cursor-pointer"
              title="Copy Webhook URL"
            >
              {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedWebhook ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={isSaving || Boolean(config?.managedExternally)}
            className="px-6 py-2.5 rounded-xl font-semibold bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors disabled:opacity-50 shadow-xs cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving Credentials...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Save Paystack Settings</span>
              </>
            )}
          </button>
        </div>
        </fieldset>
      </form>

      {/* Disconnect Confirmation Modal */}
      {showDisconnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 text-xs ${
              isDark ? 'bg-[#18181B] border-red-500/30 text-[#F5F5F5]' : 'bg-[#FFFFFF] border-red-500/30 text-[#171717]'
            }`}
          >
            <div className="flex items-center gap-3 border-b border-inherit pb-3 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h4 className="font-bold text-sm">Disable Paystack Gateway?</h4>
            </div>

            <p className="leading-relaxed opacity-90">
              Disabling Paystack will temporarily suspend online credit card checkouts. Invoices will direct clients to manual EFT bank payments until re-enabled.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDisconnectModal(false)}
                disabled={isDisconnecting}
                className="px-4 py-2 rounded-xl border border-inherit hover:bg-neutral-500/10 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDisconnect}
                disabled={isDisconnecting}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isDisconnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />}
                <span>Confirm Disable</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
