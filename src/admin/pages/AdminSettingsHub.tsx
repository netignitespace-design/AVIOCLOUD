import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useRouter } from '../../router/RouterContext';
import { AdminPaymentSettings } from './AdminPaymentSettings';
import {
  Building2,
  CreditCard,
  Shield,
  Bell,
  Save,
  Globe,
  Tags,
  ArrowRight,
  Receipt,
} from 'lucide-react';
import type { EffectiveTaxPolicy } from '../../portal/types';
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
  Select,
  Textarea,
  NoticeBanner,
  ErrorBanner,
  SkeletonCard,
  cn,
} from '../../components/portal-ui';

export function AdminSettingsHub() {
  const { token } = usePortalAuth();
  const { navigate } = useRouter();

  const [activeTab, setActiveTab] = useState<
    'company' | 'payments' | 'notifications' | 'security' | 'integrations'
  >('company');
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Authoritative Company Profile State (verified channels only by default)
  const [companyName, setCompanyName] = useState('AVIO CLOUD');
  const [legalEntityName, setLegalEntityName] = useState('');
  const [companyRegistration, setCompanyRegistration] = useState('');
  const [supportEmail, setSupportEmail] = useState('hello@aviocloud.space');
  const [billingEmail, setBillingEmail] = useState('');
  const [phone, setPhone] = useState('0692410916');
  const [physicalAddress, setPhysicalAddress] = useState('');
  const [postalAddress, setPostalAddress] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');

  // Central VAT Policy State
  const [vatEnabled, setVatEnabled] = useState(false);
  const [vatRegistrationNumber, setVatRegistrationNumber] = useState('');
  const [vatEffectiveDate, setVatEffectiveDate] = useState('');
  const [defaultVatRatePercent, setDefaultVatRatePercent] = useState('15');
  const [taxPolicy, setTaxPolicy] = useState<EffectiveTaxPolicy | null>(null);

  // Invoice Defaults State
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [defaultPaymentTerms, setDefaultPaymentTerms] = useState('Due on Receipt');
  const [defaultInvoiceNotes, setDefaultInvoiceNotes] = useState('');

  // Optional EFT Banking State (blank until configured by admin)
  const [bankName, setBankName] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankBranchCode, setBankBranchCode] = useState('');
  const [bankAccountType, setBankAccountType] = useState('');

  // Notification Preferences
  const [notifyNewLeads, setNotifyNewLeads] = useState(true);
  const [notifyInvoices, setNotifyInvoices] = useState(true);
  const [notifyTickets, setNotifyTickets] = useState(true);
  const [notifyAffiliates, setNotifyAffiliates] = useState(true);

  // Security Settings
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState('60');
  const [ipRestrictionEnabled, setIpRestrictionEnabled] = useState(false);
  const [allowedIps, setAllowedIps] = useState('');

  const applySettingsPayload = (s: any, policy?: EffectiveTaxPolicy | null) => {
    if (!s) return;
    setCompanyName(s.companyName || 'AVIO CLOUD');
    setLegalEntityName(s.legalEntityName || '');
    setCompanyRegistration(s.companyRegistrationNumber || '');
    setSupportEmail(s.supportEmail || 'hello@aviocloud.space');
    setBillingEmail(s.billingEmail || '');
    setPhone(s.supportPhone || '0692410916');
    setPhysicalAddress(s.physicalAddress || '');
    setPostalAddress(s.postalAddress || '');
    setWebsiteUrl(s.websiteUrl || '');
    setVatEnabled(Boolean(s.vatEnabled));
    setVatRegistrationNumber(s.vatRegistrationNumber || '');
    setVatEffectiveDate(s.vatEffectiveDate || '');
    setDefaultVatRatePercent(
      s.defaultVatRatePercent !== undefined && s.defaultVatRatePercent !== null
        ? String(s.defaultVatRatePercent)
        : '15'
    );
    setInvoicePrefix(s.invoicePrefix || 'INV');
    setDefaultPaymentTerms(s.defaultPaymentTerms || 'Due on Receipt');
    setDefaultInvoiceNotes(s.defaultInvoiceNotes || '');
    setBankName(s.bankName || '');
    setBankAccountHolder(s.bankAccountHolder || '');
    setBankAccountNumber(s.bankAccountNumber || '');
    setBankBranchCode(s.bankBranchCode || '');
    setBankAccountType(s.bankAccountType || '');
    if (policy) {
      setTaxPolicy(policy);
    }
  };

  useEffect(() => {
    if (!token) {
      setIsLoadingSettings(false);
      return;
    }
    let cancelled = false;
    async function loadCompanySettings() {
      setIsLoadingSettings(true);
      try {
        const res = await fetch('/api/portal/admin/company-settings', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && json.success && json.settings) {
          applySettingsPayload(json.settings, json.taxPolicy || null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setErrorMessage(err?.message || 'Unable to load central company & tax settings.');
        }
      } finally {
        if (!cancelled) setIsLoadingSettings(false);
      }
    }
    loadCompanySettings();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSaveCompanyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    if (vatEnabled && (!vatRegistrationNumber.trim() || !vatEffectiveDate.trim())) {
      setIsSaving(false);
      setErrorMessage(
        'VAT registration number and VAT effective date are both required before enabling VAT.'
      );
      return;
    }

    try {
      const res = await fetch('/api/portal/admin/company-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          companyName: companyName.trim() || 'AVIO CLOUD',
          legalEntityName: legalEntityName.trim() || null,
          companyRegistrationNumber: companyRegistration.trim() || null,
          supportEmail: supportEmail.trim(),
          billingEmail: billingEmail.trim() || null,
          supportPhone: phone.trim(),
          physicalAddress: physicalAddress.trim() || null,
          postalAddress: postalAddress.trim() || null,
          websiteUrl: websiteUrl.trim() || null,
          vatEnabled,
          vatRegistrationNumber: vatRegistrationNumber.trim() || null,
          vatEffectiveDate: vatEffectiveDate.trim() || null,
          defaultVatRatePercent: Number(defaultVatRatePercent),
          invoicePrefix: invoicePrefix.trim() || 'INV',
          defaultPaymentTerms: defaultPaymentTerms.trim() || 'Due on Receipt',
          defaultInvoiceNotes: defaultInvoiceNotes.trim() || null,
          bankName: bankName.trim() || null,
          bankAccountHolder: bankAccountHolder.trim() || null,
          bankAccountNumber: bankAccountNumber.trim() || null,
          bankBranchCode: bankBranchCode.trim() || null,
          bankAccountType: bankAccountType.trim() || null,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save central company & VAT configuration.');
      }

      applySettingsPayload(json.settings, json.taxPolicy || null);
      setSuccessMessage(json.message || 'Central company profile and VAT settings saved.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save central company settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveNotifications = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage('Admin notification preferences are not connected to a persistent settings service. No changes were saved.');
  };

  const handleSaveSecurity = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage('Admin security and session policy controls are not connected to an authoritative settings service. No security policy was changed.');
  };

  const vatPolicyBadgeText = taxPolicy?.vatActive
    ? `VAT ACTIVE (${taxPolicy.effectiveVatRatePercent}%)`
    : taxPolicy?.reason === 'BEFORE_EFFECTIVE_DATE'
      ? `SCHEDULED FOR ${taxPolicy.vatEffectiveDate} (0% UNTIL THEN)`
      : 'VAT INACTIVE (0% CHARGED)';

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <Tabs
        variant="underline"
        ariaLabel="Settings sections"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'company',
            label: 'Company, VAT & Banking',
            icon: <Building2 className="w-3.5 h-3.5" />,
          },
          {
            id: 'payments',
            label: 'Payment Gateway (Paystack)',
            icon: <CreditCard className="w-3.5 h-3.5" />,
          },
          {
            id: 'notifications',
            label: 'Alerts & Notifications',
            icon: <Bell className="w-3.5 h-3.5" />,
          },
          {
            id: 'security',
            label: 'Security & Access',
            icon: <Shield className="w-3.5 h-3.5" />,
          },
          {
            id: 'integrations',
            label: 'Integrations & API',
            icon: <Globe className="w-3.5 h-3.5" />,
          },
        ]}
      />

      {successMessage && (
        <NoticeBanner
          tone="success"
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
        />
      )}

      {errorMessage && (
        <ErrorBanner message={errorMessage} />
      )}

      {/* TAB 1: COMPANY, VAT & BANKING PROFILE */}
      {activeTab === 'company' && (
        <div className="flex flex-col gap-6">
          <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text)] flex items-center justify-center shrink-0">
                <Tags className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[var(--portal-text)]">
                  Service & Package Pricing Manager
                </h3>
                <p className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
                  Configure authoritative package pricing, billing intervals, and public checkout availability in Supabase.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              size="md"
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              onClick={() => navigate('/admin/pricing')}
              className="shrink-0 self-start sm:self-auto"
            >
              Manage Packages
            </Button>
          </Card>

          {isLoadingSettings ? (
            <SkeletonCard rows={5} />
          ) : (
            <form onSubmit={handleSaveCompanyProfile} className="flex flex-col gap-6">
              {/* Central VAT Engine Card */}
              <Card padding="lg" className="flex flex-col gap-5">
                <CardHeader className="mb-0">
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        'w-9 h-9 rounded-lg border flex items-center justify-center shrink-0',
                        taxPolicy?.vatActive
                          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400'
                      )}
                    >
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div>
                      <CardTitle>Central VAT & Tax Engine</CardTitle>
                      <CardDescription className="mt-0.5">
                        VAT stays disabled across invoices, checkout, and renewals until registered VAT credentials and the effective date are active.
                      </CardDescription>
                    </div>
                  </div>
                  <Badge tone={taxPolicy?.vatActive ? 'success' : 'warning'} size="md" dot>
                    {vatPolicyBadgeText}
                  </Badge>
                </CardHeader>

                {!taxPolicy?.vatActive && (
                  <NoticeBanner
                    tone="warning"
                    message={
                      <>
                        VAT is currently inactive. Invoices, service packages, onboarding checkouts, and monthly renewals charge{' '}
                        <strong>0% VAT</strong> until VAT is enabled with a verified VAT number and effective registration date.
                      </>
                    }
                  />
                )}

                <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] cursor-pointer text-xs">
                  <div className="flex flex-col">
                    <span className="font-semibold text-[var(--portal-text)]">
                      Enable South African VAT Collection
                    </span>
                    <span className="text-[11px] text-[var(--portal-text-secondary)]">
                      Requires both a SARS VAT registration number and an effective VAT registration date.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={vatEnabled}
                    onChange={(e) => setVatEnabled(e.target.checked)}
                    className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field label="VAT Registration Number" required={vatEnabled}>
                    <Input
                      type="text"
                      value={vatRegistrationNumber}
                      onChange={(e) => setVatRegistrationNumber(e.target.value)}
                      placeholder="Leave blank until VAT registered"
                      className="font-mono"
                    />
                  </Field>

                  <Field label="VAT Effective Date" required={vatEnabled}>
                    <Input
                      type="date"
                      value={vatEffectiveDate}
                      onChange={(e) => setVatEffectiveDate(e.target.value)}
                      className="font-mono"
                    />
                  </Field>

                  <Field label="Standard VAT Rate (%)">
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={defaultVatRatePercent}
                      onChange={(e) => setDefaultVatRatePercent(e.target.value)}
                      className="font-mono tabular-nums"
                    />
                  </Field>
                </div>
              </Card>

              {/* Company Profile & Contact Details */}
              <Card padding="lg" className="flex flex-col gap-5">
                <div>
                  <CardTitle>Company Identity & Verified Contact Channels</CardTitle>
                  <CardDescription className="mt-0.5">
                    Populated across generated invoices, receipts, and portal communications. Unverified corporate fields remain blank until configured.
                  </CardDescription>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Trading / Display Name" required>
                    <Input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                    />
                  </Field>

                  <Field label="Legal Entity Name (Optional)">
                    <Input
                      type="text"
                      value={legalEntityName}
                      onChange={(e) => setLegalEntityName(e.target.value)}
                      placeholder="Leave blank if unverified"
                    />
                  </Field>

                  <Field label="CIPC Registration Number (Optional)">
                    <Input
                      type="text"
                      value={companyRegistration}
                      onChange={(e) => setCompanyRegistration(e.target.value)}
                      placeholder="Leave blank if unverified"
                      className="font-mono"
                    />
                  </Field>

                  <Field label="Official Website URL (Optional)">
                    <Input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://aviocloud.space"
                    />
                  </Field>

                  <Field label="Support Email Address" required>
                    <Input
                      type="email"
                      required
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                    />
                  </Field>

                  <Field label="Billing Email Address (Optional)">
                    <Input
                      type="email"
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      placeholder="Defaults to support email on invoices"
                    />
                  </Field>

                  <Field label="WhatsApp / Contact Phone" required>
                    <Input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="font-mono"
                    />
                  </Field>

                  <Field label="Physical Address (Optional)">
                    <Input
                      type="text"
                      value={physicalAddress}
                      onChange={(e) => setPhysicalAddress(e.target.value)}
                      placeholder="Leave blank if unverified"
                    />
                  </Field>

                  <Field label="Postal Address (Optional)" className="sm:col-span-2">
                    <Input
                      type="text"
                      value={postalAddress}
                      onChange={(e) => setPostalAddress(e.target.value)}
                      placeholder="Leave blank if unverified"
                    />
                  </Field>
                </div>
              </Card>

              {/* Invoice Defaults & Optional EFT Banking */}
              <Card padding="lg" className="flex flex-col gap-5">
                <div>
                  <CardTitle>Invoice Defaults & EFT Banking Details (Optional)</CardTitle>
                  <CardDescription className="mt-0.5">
                    Leave banking fields blank until verified. Invoices only display EFT account details when explicitly configured here.
                  </CardDescription>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field label="Invoice Number Prefix" required>
                    <Input
                      type="text"
                      required
                      value={invoicePrefix}
                      onChange={(e) => setInvoicePrefix(e.target.value)}
                      className="font-mono"
                    />
                  </Field>

                  <Field label="Default Payment Terms" className="sm:col-span-2">
                    <Input
                      type="text"
                      value={defaultPaymentTerms}
                      onChange={(e) => setDefaultPaymentTerms(e.target.value)}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Bank Name">
                    <Input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Unconfigured"
                    />
                  </Field>

                  <Field label="Account Holder Name">
                    <Input
                      type="text"
                      value={bankAccountHolder}
                      onChange={(e) => setBankAccountHolder(e.target.value)}
                      placeholder="Unconfigured"
                    />
                  </Field>

                  <Field label="Account Number">
                    <Input
                      type="text"
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                      placeholder="Unconfigured"
                      className="font-mono"
                    />
                  </Field>

                  <Field label="Branch Code">
                    <Input
                      type="text"
                      value={bankBranchCode}
                      onChange={(e) => setBankBranchCode(e.target.value)}
                      placeholder="Unconfigured"
                      className="font-mono"
                    />
                  </Field>

                  <Field label="Account Type">
                    <Input
                      type="text"
                      value={bankAccountType}
                      onChange={(e) => setBankAccountType(e.target.value)}
                      placeholder="e.g. Business Cheque Account"
                    />
                  </Field>

                  <Field label="Default Client Notes">
                    <Input
                      type="text"
                      value={defaultInvoiceNotes}
                      onChange={(e) => setDefaultInvoiceNotes(e.target.value)}
                      placeholder="Optional footer payment instructions"
                    />
                  </Field>
                </div>
              </Card>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isSaving}
                  leftIcon={<Save className="w-4 h-4" />}
                >
                  Save Company & Tax Settings
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: PAYMENT GATEWAY (PAYSTACK) */}
      {activeTab === 'payments' && <AdminPaymentSettings />}

      {/* TAB 3: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <form onSubmit={handleSaveNotifications} className="flex flex-col gap-6">
          <Card padding="lg" className="flex flex-col gap-5">
            <div>
              <CardTitle>Admin Notification Preferences</CardTitle>
              <CardDescription className="mt-0.5">
                Configure when and how administrators receive alerts regarding inbound leads, invoices, and support requests.
              </CardDescription>
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-semibold text-[var(--portal-text)]">New Lead Inquiries</span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)]">
                    Receive immediate notification when a prospective client submits a project inquiry.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={notifyNewLeads}
                  onChange={(e) => setNotifyNewLeads(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-semibold text-[var(--portal-text)]">
                    Invoice Payments & Settlements
                  </span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)]">
                    Get alerted when a Paystack online card payment or manual EFT is confirmed.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={notifyInvoices}
                  onChange={(e) => setNotifyInvoices(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-semibold text-[var(--portal-text)]">Support Desk Tickets</span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)]">
                    Alert admin team when a client submits a new support ticket or replies.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={notifyTickets}
                  onChange={(e) => setNotifyTickets(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-semibold text-[var(--portal-text)]">
                    Affiliate Partner Signups
                  </span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)]">
                    Notify operations when a new partner application is submitted for review.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={notifyAffiliates}
                  onChange={(e) => setNotifyAffiliates(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
                />
              </label>
            </div>
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSaving}
              leftIcon={<Save className="w-4 h-4" />}
            >
              Save Notification Preferences
            </Button>
          </div>
        </form>
      )}

      {/* TAB 4: SECURITY & ACCESS */}
      {activeTab === 'security' && (
        <form onSubmit={handleSaveSecurity} className="flex flex-col gap-6">
          <Card padding="lg" className="flex flex-col gap-5">
            <div>
              <CardTitle>Admin Security & Session Policy</CardTitle>
              <CardDescription className="mt-0.5">
                Enforce stringent operational security across administrator logins and session timeouts.
              </CardDescription>
            </div>

            <div className="space-y-4 text-xs">
              <Field label="Admin Session Timeout (Minutes)">
                <Select
                  value={sessionTimeoutMinutes}
                  onChange={(e) => setSessionTimeoutMinutes(e.target.value)}
                >
                  <option value="30">30 Minutes of Inactivity</option>
                  <option value="60">1 Hour</option>
                  <option value="240">4 Hours</option>
                  <option value="1440">24 Hours</option>
                </Select>
              </Field>

              <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-semibold text-[var(--portal-text)]">
                    Require Two-Factor Authentication (2FA)
                  </span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)]">
                    Force administrators to verify identity via authenticator app on login.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={twoFactorRequired}
                  onChange={(e) => setTwoFactorRequired(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-semibold text-[var(--portal-text)]">IP Address Restriction</span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)]">
                    Restrict admin console access to approved corporate IP ranges only.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={ipRestrictionEnabled}
                  onChange={(e) => setIpRestrictionEnabled(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
                />
              </label>

              {ipRestrictionEnabled && (
                <Field label="Allowed IP Addresses (CIDR Notation)">
                  <Textarea
                    rows={2}
                    value={allowedIps}
                    onChange={(e) => setAllowedIps(e.target.value)}
                    placeholder="e.g. 192.168.1.0/24, 41.0.0.0/8"
                    className="font-mono"
                  />
                </Field>
              )}
            </div>
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSaving}
              leftIcon={<Save className="w-4 h-4" />}
            >
              Save Security Policy
            </Button>
          </div>
        </form>
      )}

      {/* TAB 5: INTEGRATIONS & API */}
      {activeTab === 'integrations' && (
        <Card padding="lg" className="flex flex-col gap-5">
          <div>
            <CardTitle>API Access & External Integrations</CardTitle>
            <CardDescription className="mt-0.5">
              Manage webhook dispatchers, REST API keys, and third-party operational tools.
            </CardDescription>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] flex items-center justify-center font-mono text-xs font-bold shrink-0">
                  API
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-semibold text-[var(--portal-text)]">
                    AVIO CLOUD Operations REST API
                  </span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)]">
                    Server-side access key for automated lead ingestion and project dispatch.
                  </span>
                </div>
              </div>
              <Badge tone="success" size="sm" dot>
                Active
              </Badge>
            </div>

            <div className="p-4 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] flex items-center justify-center font-mono text-xs font-bold shrink-0">
                  WH
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-semibold text-[var(--portal-text)]">
                    Global Outbound Webhook Dispatcher
                  </span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)]">
                    Dispatch lead conversion and invoice settlement events to external endpoints.
                  </span>
                </div>
              </div>
              <Badge tone="neutral" size="sm">
                Configured
              </Badge>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
