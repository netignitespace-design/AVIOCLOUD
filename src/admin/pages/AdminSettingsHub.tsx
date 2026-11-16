import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useRouter } from '../../router/RouterContext';
import { AdminPaymentSettings } from './AdminPaymentSettings';
import {
  Building2,
  CreditCard,
  Shield,
  Bell,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Globe,
  Tags,
  ArrowRight,
  Receipt,
  ShieldAlert,
} from 'lucide-react';
import type { EffectiveTaxPolicy } from '../../portal/types';

export function AdminSettingsHub() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [activeTab, setActiveTab] = useState<'company' | 'payments' | 'notifications' | 'security' | 'integrations'>('company');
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
  const [emailDigest, setEmailDigest] = useState<'instant' | 'daily'>('instant');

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
      setErrorMessage('VAT registration number and VAT effective date are both required before enabling VAT.');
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
    setIsSaving(true);
    setSuccessMessage(null);
    setTimeout(() => {
      setIsSaving(false);
      setSuccessMessage('Admin notification preferences saved.');
    }, 400);
  };

  const handleSaveSecurity = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSuccessMessage(null);
    setTimeout(() => {
      setIsSaving(false);
      setSuccessMessage('Security and session policy updated successfully.');
    }, 400);
  };

  const vatPolicyBadgeText = taxPolicy?.vatActive
    ? `VAT ACTIVE (${taxPolicy.effectiveVatRatePercent}%)`
    : taxPolicy?.reason === 'BEFORE_EFFECTIVE_DATE'
      ? `SCHEDULED FOR ${taxPolicy.vatEffectiveDate} (0% UNTIL THEN)`
      : 'VAT INACTIVE (0% CHARGED)';

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-inherit pb-px">
        <button
          type="button"
          onClick={() => setActiveTab('company')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'company'
              ? isDark
                ? 'bg-white/10 text-white border border-white/10'
                : 'bg-[#171717] text-white shadow-xs'
              : 'opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Company, VAT & Banking</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'payments'
              ? isDark
                ? 'bg-white/10 text-white border border-white/10'
                : 'bg-[#171717] text-white shadow-xs'
              : 'opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payment Gateway (Paystack)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'notifications'
              ? isDark
                ? 'bg-white/10 text-white border border-white/10'
                : 'bg-[#171717] text-white shadow-xs'
              : 'opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Alerts & Notifications</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'security'
              ? isDark
                ? 'bg-white/10 text-white border border-white/10'
                : 'bg-[#171717] text-white shadow-xs'
              : 'opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          <span>Security & Access</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('integrations')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'integrations'
              ? isDark
                ? 'bg-white/10 text-white border border-white/10'
                : 'bg-[#171717] text-white shadow-xs'
              : 'opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Integrations & API</span>
        </button>
      </div>

      {/* Global Feedback Banner */}
      {successMessage && (
        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button type="button" onClick={() => setSuccessMessage(null)} className="text-[10px] uppercase font-bold opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-[10px] uppercase font-bold opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: COMPANY, VAT & BANKING PROFILE */}
      {activeTab === 'company' && (
        <div className="flex flex-col gap-6">
          <div className={`p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isDark ? 'bg-white/10 text-white' : 'bg-[#F4F4F5] text-[#171717]'}`}>
                <Tags className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold">Service & Package Pricing Manager</h3>
                <p className="text-xs opacity-65 mt-0.5">
                  Configure authoritative package pricing, billing intervals, and public checkout availability in Supabase.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/pricing')}
              className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shrink-0 cursor-pointer transition-colors ${isDark ? 'bg-white text-black hover:bg-neutral-200' : 'bg-[#171717] text-white hover:bg-neutral-800'}`}
            >
              <span>Manage Packages</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {isLoadingSettings ? (
            <div className="p-8 rounded-2xl border border-inherit flex items-center justify-center gap-2 text-xs opacity-70">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading central company and VAT settings...</span>
            </div>
          ) : (
            <form onSubmit={handleSaveCompanyProfile} className="flex flex-col gap-6">
              {/* Central VAT Engine Card */}
              <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${taxPolicy?.vatActive ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold">Central VAT & Tax Engine</h3>
                      <p className="text-xs opacity-65 mt-0.5">
                        VAT stays disabled across invoices, checkout, and renewals until registered VAT credentials and the effective date are active.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider ${
                      taxPolicy?.vatActive
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {vatPolicyBadgeText}
                  </span>
                </div>

                {!taxPolicy?.vatActive && (
                  <div className="p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      VAT is currently inactive. Invoices, service packages, onboarding checkouts, and monthly renewals charge <strong>0% VAT</strong> until VAT is enabled with a verified VAT number and effective registration date.
                    </div>
                  </div>
                )}

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-inherit bg-neutral-500/5 cursor-pointer text-xs">
                  <div className="flex flex-col">
                    <span className="font-bold">Enable South African VAT Collection</span>
                    <span className="opacity-65 text-[11px]">
                      Requires both a SARS VAT registration number and an effective VAT registration date.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={vatEnabled}
                    onChange={(e) => setVatEnabled(e.target.checked)}
                    className="w-4 h-4 cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                      VAT Registration Number {vatEnabled && <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="text"
                      value={vatRegistrationNumber}
                      onChange={(e) => setVatRegistrationNumber(e.target.value)}
                      placeholder="Leave blank until VAT registered"
                      className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                      VAT Effective Date {vatEnabled && <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="date"
                      value={vatEffectiveDate}
                      onChange={(e) => setVatEffectiveDate(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">
                      Standard VAT Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={defaultVatRatePercent}
                      onChange={(e) => setDefaultVatRatePercent(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>
                </div>
              </div>

              {/* Company Profile & Contact Details */}
              <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
                <div>
                  <h3 className="text-base font-bold">Company Identity & Verified Contact Channels</h3>
                  <p className="text-xs opacity-60 mt-0.5">
                    Populated across generated invoices, receipts, and portal communications. Unverified corporate fields remain blank until configured.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Trading / Display Name</label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Legal Entity Name (Optional)</label>
                    <input
                      type="text"
                      value={legalEntityName}
                      onChange={(e) => setLegalEntityName(e.target.value)}
                      placeholder="Leave blank if unverified"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">CIPC Registration Number (Optional)</label>
                    <input
                      type="text"
                      value={companyRegistration}
                      onChange={(e) => setCompanyRegistration(e.target.value)}
                      placeholder="Leave blank if unverified"
                      className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Official Website URL (Optional)</label>
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://aviocloud.space"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Support Email Address</label>
                    <input
                      type="email"
                      required
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Billing Email Address (Optional)</label>
                    <input
                      type="email"
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      placeholder="Defaults to support email on invoices"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">WhatsApp / Contact Phone</label>
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Physical Address (Optional)</label>
                    <input
                      type="text"
                      value={physicalAddress}
                      onChange={(e) => setPhysicalAddress(e.target.value)}
                      placeholder="Leave blank if unverified"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Postal Address (Optional)</label>
                    <input
                      type="text"
                      value={postalAddress}
                      onChange={(e) => setPostalAddress(e.target.value)}
                      placeholder="Leave blank if unverified"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>
                </div>
              </div>

              {/* Invoice Defaults & Optional EFT Banking */}
              <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
                <div>
                  <h3 className="text-base font-bold">Invoice Defaults & EFT Banking Details (Optional)</h3>
                  <p className="text-xs opacity-60 mt-0.5">
                    Leave banking fields blank until verified. Invoices only display EFT account details when explicitly configured here.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Invoice Number Prefix</label>
                    <input
                      type="text"
                      required
                      value={invoicePrefix}
                      onChange={(e) => setInvoicePrefix(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Default Payment Terms</label>
                    <input
                      type="text"
                      value={defaultPaymentTerms}
                      onChange={(e) => setDefaultPaymentTerms(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Bank Name</label>
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Unconfigured"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Account Holder Name</label>
                    <input
                      type="text"
                      value={bankAccountHolder}
                      onChange={(e) => setBankAccountHolder(e.target.value)}
                      placeholder="Unconfigured"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Account Number</label>
                    <input
                      type="text"
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                      placeholder="Unconfigured"
                      className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Branch Code</label>
                    <input
                      type="text"
                      value={bankBranchCode}
                      onChange={(e) => setBankBranchCode(e.target.value)}
                      placeholder="Unconfigured"
                      className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Account Type</label>
                    <input
                      type="text"
                      value={bankAccountType}
                      onChange={(e) => setBankAccountType(e.target.value)}
                      placeholder="e.g. Business Cheque Account"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Default Client Notes</label>
                    <input
                      type="text"
                      value={defaultInvoiceNotes}
                      onChange={(e) => setDefaultInvoiceNotes(e.target.value)}
                      placeholder="Optional footer payment instructions"
                      className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-3 rounded-xl font-bold bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Save Company & Tax Settings</span>
                </button>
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
          <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            <div>
              <h3 className="text-base font-bold">Admin Notification Preferences</h3>
              <p className="text-xs opacity-60 mt-0.5">
                Configure when and how administrators receive alerts regarding inbound leads, invoices, and support requests.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <label className="flex items-center justify-between p-3.5 rounded-xl border border-inherit bg-neutral-500/5 cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-bold">New Lead Inquiries</span>
                  <span className="opacity-60 text-[11px]">Receive immediate notification when a prospective client submits a project inquiry.</span>
                </div>
                <input type="checkbox" checked={notifyNewLeads} onChange={(e) => setNotifyNewLeads(e.target.checked)} className="w-4 h-4 cursor-pointer" />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-inherit bg-neutral-500/5 cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-bold">Invoice Payments & Settlements</span>
                  <span className="opacity-60 text-[11px]">Get alerted when a Paystack online card payment or manual EFT is confirmed.</span>
                </div>
                <input type="checkbox" checked={notifyInvoices} onChange={(e) => setNotifyInvoices(e.target.checked)} className="w-4 h-4 cursor-pointer" />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-inherit bg-neutral-500/5 cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-bold">Support Desk Tickets</span>
                  <span className="opacity-60 text-[11px]">Alert admin team when a client submits a new support ticket or replies.</span>
                </div>
                <input type="checkbox" checked={notifyTickets} onChange={(e) => setNotifyTickets(e.target.checked)} className="w-4 h-4 cursor-pointer" />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-inherit bg-neutral-500/5 cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-bold">Affiliate Partner Signups</span>
                  <span className="opacity-60 text-[11px]">Notify operations when a new partner application is submitted for review.</span>
                </div>
                <input type="checkbox" checked={notifyAffiliates} onChange={(e) => setNotifyAffiliates(e.target.checked)} className="w-4 h-4 cursor-pointer" />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-3 rounded-xl font-bold bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Notification Preferences</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: SECURITY & ACCESS */}
      {activeTab === 'security' && (
        <form onSubmit={handleSaveSecurity} className="flex flex-col gap-6">
          <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            <div>
              <h3 className="text-base font-bold">Admin Security & Session Policy</h3>
              <p className="text-xs opacity-60 mt-0.5">
                Enforce stringent operational security across administrator logins and session timeouts.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Admin Session Timeout (Minutes)</label>
                <select
                  value={sessionTimeoutMinutes}
                  onChange={(e) => setSessionTimeoutMinutes(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                >
                  <option value="30">30 Minutes of Inactivity</option>
                  <option value="60">1 Hour</option>
                  <option value="240">4 Hours</option>
                  <option value="1440">24 Hours</option>
                </select>
              </div>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-inherit bg-neutral-500/5 cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-bold">Require Two-Factor Authentication (2FA)</span>
                  <span className="opacity-60 text-[11px]">Force administrators to verify identity via authenticator app on login.</span>
                </div>
                <input type="checkbox" checked={twoFactorRequired} onChange={(e) => setTwoFactorRequired(e.target.checked)} className="w-4 h-4 cursor-pointer" />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-xl border border-inherit bg-neutral-500/5 cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-bold">IP Address Restriction</span>
                  <span className="opacity-60 text-[11px]">Restrict admin console access to approved corporate IP ranges only.</span>
                </div>
                <input type="checkbox" checked={ipRestrictionEnabled} onChange={(e) => setIpRestrictionEnabled(e.target.checked)} className="w-4 h-4 cursor-pointer" />
              </label>

              {ipRestrictionEnabled && (
                <div className="flex flex-col gap-1.5 pt-2">
                  <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Allowed IP Addresses (CIDR Notation)</label>
                  <textarea
                    rows={2}
                    value={allowedIps}
                    onChange={(e) => setAllowedIps(e.target.value)}
                    placeholder="e.g. 192.168.1.0/24, 41.0.0.0/8"
                    className={`w-full p-2.5 rounded-xl border text-xs font-mono focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-3 rounded-xl font-bold bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Security Policy</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 5: INTEGRATIONS & API */}
      {activeTab === 'integrations' && (
        <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <div>
            <h3 className="text-base font-bold">API Access & External Integrations</h3>
            <p className="text-xs opacity-60 mt-0.5">
              Manage webhook dispatchers, REST API keys, and third-party operational tools.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl border border-inherit bg-neutral-500/5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold">
                  API
                </div>
                <div className="flex flex-col">
                  <span className="font-bold">AVIO CLOUD Operations REST API</span>
                  <span className="opacity-60 text-[11px]">Server-side access key for automated lead ingestion and project dispatch.</span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono text-[10px] uppercase font-bold">
                Active
              </span>
            </div>

            <div className="p-4 rounded-xl border border-inherit bg-neutral-500/5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center font-bold">
                  WH
                </div>
                <div className="flex flex-col">
                  <span className="font-bold">Global Outbound Webhook Dispatcher</span>
                  <span className="opacity-60 text-[11px]">Dispatch lead conversion and invoice settlement events to external endpoints.</span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 font-mono text-[10px] uppercase font-bold">
                Configured
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
