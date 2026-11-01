import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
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

interface YocoPublicConfig {
  environment: 'test' | 'live';
  enabled: boolean;
  status: 'connected' | 'not_configured' | 'error' | 'disconnected';
  testSecretKeyMasked: string;
  testPublicKeyMasked: string;
  testWebhookSecretMasked: string;
  liveSecretKeyMasked: string;
  livePublicKeyMasked: string;
  liveWebhookSecretMasked: string;
  hasTestSecretKey: boolean;
  hasTestPublicKey: boolean;
  hasTestWebhookSecret: boolean;
  hasLiveSecretKey: boolean;
  hasLivePublicKey: boolean;
  hasLiveWebhookSecret: boolean;
  lastConnectionTest: {
    timestamp: string;
    success: boolean;
    environment: 'test' | 'live';
    httpStatus?: number;
    message: string;
  } | null;
  lastWebhookReceived: {
    timestamp: string;
    eventType?: string;
    status: string;
  } | null;
  lastPaymentActivity: {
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

  const [config, setConfig] = useState<YocoPublicConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [showDisconnectModal, setShowDisconnectModal] = useState(false);

  // Form Fields
  const [environment, setEnvironment] = useState<'test' | 'live'>('test');
  const [testSecretKey, setTestSecretKey] = useState('');
  const [testPublicKey, setTestPublicKey] = useState('');
  const [testWebhookSecret, setTestWebhookSecret] = useState('');

  const [liveSecretKey, setLiveSecretKey] = useState('');
  const [livePublicKey, setLivePublicKey] = useState('');
  const [liveWebhookSecret, setLiveWebhookSecret] = useState('');

  // Edit toggles for masked fields
  const [isEditingTestSecret, setIsEditingTestSecret] = useState(false);
  const [isEditingLiveSecret, setIsEditingLiveSecret] = useState(false);
  const [isEditingTestWebhook, setIsEditingTestWebhook] = useState(false);
  const [isEditingLiveWebhook, setIsEditingLiveWebhook] = useState(false);

  // Alerts
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const fetchSettings = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      const res = await fetch('/api/portal/admin/settings/yoco', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success && data.config) {
        setConfig(data.config);
        setEnvironment(data.config.environment);
      }
    } catch (err: any) {
      console.error('Failed to load Yoco settings:', err);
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

    try {
      setIsSaving(true);
      setFeedback(null);

      const payload: any = {
        environment,
        enabled: true,
      };

      if (environment === 'test') {
        if (isEditingTestSecret || !config?.hasTestSecretKey) payload.testSecretKey = testSecretKey;
        if (testPublicKey.trim()) payload.testPublicKey = testPublicKey;
        if (isEditingTestWebhook || !config?.hasTestWebhookSecret) payload.testWebhookSecret = testWebhookSecret;
      } else {
        if (isEditingLiveSecret || !config?.hasLiveSecretKey) payload.liveSecretKey = liveSecretKey;
        if (livePublicKey.trim()) payload.livePublicKey = livePublicKey;
        if (isEditingLiveWebhook || !config?.hasLiveWebhookSecret) payload.liveWebhookSecret = liveWebhookSecret;
      }

      const res = await fetch('/api/portal/admin/settings/yoco', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save Yoco settings');
      }

      setConfig(data.config);
      setFeedback({ type: 'success', message: 'Yoco payment settings updated and validated successfully.' });
      setIsEditingTestSecret(false);
      setIsEditingLiveSecret(false);
      setIsEditingTestWebhook(false);
      setIsEditingLiveWebhook(false);
      setTestSecretKey('');
      setLiveSecretKey('');
      setTestWebhookSecret('');
      setLiveWebhookSecret('');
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

      const res = await fetch('/api/portal/admin/settings/yoco/test', {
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
          message: `Connection Verified: ${testResult.message} (${testResult.environment.toUpperCase()} Mode)`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: `Connection Failed: ${testResult.message}`,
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
    if (!token) return;
    try {
      setIsDisconnecting(true);
      const res = await fetch('/api/portal/admin/settings/yoco/disconnect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setConfig(data.config);
        setShowDisconnectModal(false);
        setFeedback({
          type: 'success',
          message: 'Yoco payment gateway has been disconnected. Online checkouts are disabled while historical records remain intact.',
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
    const url = config?.webhookUrl || `${window.location.origin}/api/payments/webhook/yoco`;
    navigator.clipboard.writeText(url);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading Yoco Gateway Settings...</span>
      </div>
    );
  }

  const isLive = environment === 'live';
  const hasSecret = isLive ? config?.hasLiveSecretKey : config?.hasTestSecretKey;
  const maskedSecret = isLive ? config?.liveSecretKeyMasked : config?.testSecretKeyMasked;
  const hasWebhook = isLive ? config?.hasLiveWebhookSecret : config?.hasTestWebhookSecret;
  const maskedWebhook = isLive ? config?.liveWebhookSecretMasked : config?.testWebhookSecretMasked;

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
              <XCircle className="w-4 h-4 shrink-0" />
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

      {/* Gateway Overview Card */}
      <div
        className={`p-6 rounded-2xl border flex flex-col gap-5 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-inherit pb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm tracking-tight shadow-xs">
              YOCO
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">Yoco Payment Gateway</h3>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                    config?.status === 'connected'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : config?.status === 'disconnected'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {config?.status === 'connected'
                    ? 'Connected'
                    : config?.status === 'disconnected'
                    ? 'Disconnected'
                    : 'Configuration Required'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                    config?.environment === 'live'
                      ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                      : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {config?.environment === 'live' ? 'Live Mode' : 'Test Mode'}
                </span>
              </div>
              <p className="text-xs opacity-60 mt-0.5">
                Sole supported online card gateway for client invoice checkouts and automated settlements.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTesting || !hasSecret}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-inherit bg-inherit hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1.5 transition-colors disabled:opacity-40"
              title="Test connection using active Yoco API secret key"
            >
              {isTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Test Connection</span>
            </button>

            {config?.enabled && (
              <button
                type="button"
                onClick={() => setShowDisconnectModal(true)}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 border border-red-500/30 hover:bg-red-500/10 flex items-center gap-1.5 transition-colors"
                title="Disconnect gateway"
              >
                <Power className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Metrics Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
          <div className="p-3.5 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col gap-1">
            <span className="text-[10px] uppercase opacity-60">Last Connection Test</span>
            {config?.lastConnectionTest ? (
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5 font-bold">
                  {config.lastConnectionTest.success ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                  )}
                  <span className={config.lastConnectionTest.success ? 'text-emerald-500' : 'text-red-500'}>
                    {config.lastConnectionTest.success ? 'Verified' : 'Failed'}
                  </span>
                  <span className="text-[10px] opacity-60">({config.lastConnectionTest.environment.toUpperCase()})</span>
                </div>
                <span className="text-[10px] opacity-50">
                  {new Date(config.lastConnectionTest.timestamp).toLocaleString('en-ZA')}
                </span>
              </div>
            ) : (
              <span className="opacity-50 text-[11px]">No test executed yet</span>
            )}
          </div>

          <div className="p-3.5 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col gap-1">
            <span className="text-[10px] uppercase opacity-60">Last Webhook Received</span>
            {config?.lastWebhookReceived ? (
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5 font-bold">
                  <Activity className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span>{config.lastWebhookReceived.eventType || 'payment.succeeded'}</span>
                </div>
                <span className="text-[10px] opacity-50">
                  {new Date(config.lastWebhookReceived.timestamp).toLocaleString('en-ZA')}
                </span>
              </div>
            ) : (
              <span className="opacity-50 text-[11px]">No webhooks recorded</span>
            )}
          </div>

          <div className="p-3.5 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col gap-1">
            <span className="text-[10px] uppercase opacity-60">Last Payment Activity</span>
            {config?.lastPaymentActivity ? (
              <div className="flex flex-col gap-0.5">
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
        {/* Environment Selection */}
        <div
          className={`p-6 rounded-2xl border flex flex-col gap-4 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div>
            <h4 className="font-bold text-sm">Operating Environment</h4>
            <p className="text-xs opacity-60 mt-0.5">
              Select whether online checkouts operate in sandbox test mode or live card processing mode.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                environment === 'test'
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-inherit hover:bg-neutral-500/5 opacity-70'
              }`}
            >
              <input
                type="radio"
                name="environment"
                value="test"
                checked={environment === 'test'}
                onChange={() => setEnvironment('test')}
                className="mt-0.5 cursor-pointer"
              />
              <div className="flex flex-col">
                <span className="font-bold text-xs">Test Mode (Sandbox)</span>
                <span className="text-[11px] opacity-70 mt-0.5">
                  Safe testing environment. Use Yoco test card numbers to verify checkout and webhook callbacks.
                </span>
              </div>
            </label>

            <label
              className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                environment === 'live'
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-inherit hover:bg-neutral-500/5 opacity-70'
              }`}
            >
              <input
                type="radio"
                name="environment"
                value="live"
                checked={environment === 'live'}
                onChange={() => setEnvironment('live')}
                className="mt-0.5 cursor-pointer"
              />
              <div className="flex flex-col">
                <span className="font-bold text-xs">Live Mode (Production)</span>
                <span className="text-[11px] opacity-70 mt-0.5">
                  Active production environment. Processes real bank cards and deposits settled funds into your FNB bank account.
                </span>
              </div>
            </label>
          </div>

          {/* Live Mode Warning Notice */}
          {environment === 'live' && (
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Live Mode Warning:</strong> You are configuring production Yoco credentials. All client invoice checkouts will charge real credit/debit cards in South African Rands (ZAR).
              </div>
            </div>
          )}
        </div>

        {/* Credential Inputs */}
        <div
          className={`p-6 rounded-2xl border flex flex-col gap-5 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div>
            <h4 className="font-bold text-sm">
              {environment === 'live' ? 'Live Production Credentials' : 'Test Sandbox Credentials'}
            </h4>
            <p className="text-xs opacity-60 mt-0.5">
              Obtained from your Yoco Developer Portal (<a href="https://portal.yoco.com" target="_blank" rel="noreferrer" className="underline hover:opacity-100">portal.yoco.com</a>).
            </p>
          </div>

          <div className="space-y-4 text-xs">
            {/* Secret API Key */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                  Secret Key ({environment === 'live' ? 'sk_live_...' : 'sk_test_...'})
                </label>
                {hasSecret && !(isLive ? isEditingLiveSecret : isEditingTestSecret) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isLive) setIsEditingLiveSecret(true);
                      else setIsEditingTestSecret(true);
                    }}
                    className="text-[10px] text-blue-500 hover:underline"
                  >
                    Replace Key
                  </button>
                )}
              </div>

              {hasSecret && !(isLive ? isEditingLiveSecret : isEditingTestSecret) ? (
                <div className="p-2.5 rounded-xl border border-inherit bg-neutral-500/5 font-mono text-xs flex items-center justify-between">
                  <span className="opacity-80">{maskedSecret}</span>
                  <span className="text-[10px] text-emerald-500 font-semibold uppercase">Configured</span>
                </div>
              ) : (
                <input
                  type="password"
                  value={isLive ? liveSecretKey : testSecretKey}
                  onChange={(e) => {
                    if (isLive) setLiveSecretKey(e.target.value);
                    else setTestSecretKey(e.target.value);
                  }}
                  placeholder={environment === 'live' ? 'sk_live_...' : 'sk_test_...'}
                  className={`w-full p-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              )}
              <span className="text-[10px] opacity-50">
                Used strictly server-side for authenticated checkout session creation. Never sent to browser clients.
              </span>
            </div>

            {/* Public Key */}
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                Public Key ({environment === 'live' ? 'pk_live_...' : 'pk_test_...'})
              </label>
              <input
                type="text"
                value={isLive ? livePublicKey : testPublicKey}
                onChange={(e) => {
                  if (isLive) setLivePublicKey(e.target.value);
                  else setTestPublicKey(e.target.value);
                }}
                placeholder={isLive ? (config?.livePublicKeyMasked || 'pk_live_...') : (config?.testPublicKeyMasked || 'pk_test_...')}
                className={`w-full p-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
              <span className="text-[10px] opacity-50">
                Client-safe public identifier used for hosted checkout redirect initialization.
              </span>
            </div>

            {/* Webhook Secret */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                  Webhook Secret (whsec_...)
                </label>
                {hasWebhook && !(isLive ? isEditingLiveWebhook : isEditingTestWebhook) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isLive) setIsEditingLiveWebhook(true);
                      else setIsEditingTestWebhook(true);
                    }}
                    className="text-[10px] text-blue-500 hover:underline"
                  >
                    Replace Secret
                  </button>
                )}
              </div>

              {hasWebhook && !(isLive ? isEditingLiveWebhook : isEditingTestWebhook) ? (
                <div className="p-2.5 rounded-xl border border-inherit bg-neutral-500/5 font-mono text-xs flex items-center justify-between">
                  <span className="opacity-80">{maskedWebhook}</span>
                  <span className="text-[10px] text-emerald-500 font-semibold uppercase">Configured</span>
                </div>
              ) : (
                <input
                  type="password"
                  value={isLive ? liveWebhookSecret : testWebhookSecret}
                  onChange={(e) => {
                    if (isLive) setLiveWebhookSecret(e.target.value);
                    else setTestWebhookSecret(e.target.value);
                  }}
                  placeholder="whsec_..."
                  className={`w-full p-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              )}
              <span className="text-[10px] opacity-50">
                Required for cryptographic HMAC-SHA256 signature verification over incoming Yoco webhook notifications.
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
            <Globe className="w-4 h-4 text-blue-500" />
            <h4 className="font-bold text-sm">Yoco Webhook URL Configuration</h4>
          </div>
          <p className="text-xs opacity-70 leading-relaxed">
            Register this exact webhook endpoint in your Yoco Developer Portal under <strong>Webhooks</strong>. Set event subscription to <code>payment.succeeded</code>.
          </p>

          <div className="p-3 rounded-xl border border-inherit bg-neutral-500/5 font-mono text-xs flex items-center justify-between gap-3">
            <span className="select-all overflow-x-auto text-[11px]">{config?.webhookUrl || `${window.location.origin}/api/payments/webhook/yoco`}</span>
            <button
              type="button"
              onClick={copyWebhookUrl}
              className="p-1.5 rounded-lg border border-inherit hover:bg-neutral-500/10 text-xs shrink-0 flex items-center gap-1 transition-colors"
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
            disabled={isSaving}
            className="px-6 py-2.5 rounded-xl font-semibold bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors disabled:opacity-50 shadow-xs"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving Configuration...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Save Settings</span>
              </>
            )}
          </button>
        </div>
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
              <h4 className="font-bold text-sm">Disconnect Yoco Payment Gateway?</h4>
            </div>

            <p className="leading-relaxed opacity-90">
              Disconnecting will temporarily disable online client credit card checkouts. Invoices will direct clients to manual EFT payments until reconnected.
            </p>

            <div className="p-3 rounded-xl border border-inherit bg-neutral-500/5 text-[11px] space-y-1">
              <div>✓ Historical payment records are retained completely.</div>
              <div>✓ Invoices, client profiles, and receipts remain unaffected.</div>
              <div>✓ Manual EFT payment recording remains fully functional.</div>
            </div>

            <div className="pt-2 border-t border-inherit flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDisconnecting}
                onClick={() => setShowDisconnectModal(false)}
                className="px-3.5 py-2 rounded-lg border border-inherit font-medium opacity-80 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDisconnecting}
                onClick={handleDisconnect}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs"
              >
                {isDisconnecting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Disconnecting...</span>
                  </>
                ) : (
                  <>
                    <Power className="w-3.5 h-3.5" />
                    <span>Confirm Disconnect</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
