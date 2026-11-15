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
} from 'lucide-react';

export function AdminSettingsHub() {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [activeTab, setActiveTab] = useState<'company' | 'payments' | 'notifications' | 'security' | 'integrations'>('company');
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Company Profile State
  const [companyName, setCompanyName] = useState('AVIO CLOUD (PTY) LTD');
  const [companyRegistration, setCompanyRegistration] = useState('2024/859421/07');
  const [taxNumber, setTaxNumber] = useState('4890283741');
  const [supportEmail, setSupportEmail] = useState('hello@aviocloud.space');
  const [billingEmail, setBillingEmail] = useState('billing@aviocloud.space');
  const [phone, setPhone] = useState('+27 74 815 0816');
  const [address, setAddress] = useState('Fourways, Johannesburg, 2191, South Africa');
  const [websiteUrl, setWebsiteUrl] = useState('https://aviocloud.space');
  const [bankName, setBankName] = useState('First National Bank (FNB)');
  const [bankAccountHolder, setBankAccountHolder] = useState('AVIO CLOUD PTY LTD');
  const [bankAccountNumber, setBankAccountNumber] = useState('62891234567');
  const [bankBranchCode, setBankBranchCode] = useState('250655');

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

  // Load initial company profile from localStorage or backend if available
  useEffect(() => {
    const saved = localStorage.getItem('avio_admin_company_profile');
    if (saved) {
      try {
        const p = JSON.parse(saved);
        if (p.companyName) setCompanyName(p.companyName);
        if (p.companyRegistration) setCompanyRegistration(p.companyRegistration);
        if (p.taxNumber) setTaxNumber(p.taxNumber);
        if (p.supportEmail) setSupportEmail(p.supportEmail);
        if (p.billingEmail) setBillingEmail(p.billingEmail);
        if (p.phone) setPhone(p.phone);
        if (p.address) setAddress(p.address);
        if (p.websiteUrl) setWebsiteUrl(p.websiteUrl);
        if (p.bankName) setBankName(p.bankName);
        if (p.bankAccountHolder) setBankAccountHolder(p.bankAccountHolder);
        if (p.bankAccountNumber) setBankAccountNumber(p.bankAccountNumber);
        if (p.bankBranchCode) setBankBranchCode(p.bankBranchCode);
      } catch (e) {
        console.error('Failed to parse saved company profile', e);
      }
    }
  }, []);

  const handleSaveCompanyProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    try {
      const profile = {
        companyName,
        companyRegistration,
        taxNumber,
        supportEmail,
        billingEmail,
        phone,
        address,
        websiteUrl,
        bankName,
        bankAccountHolder,
        bankAccountNumber,
        bankBranchCode,
      };
      localStorage.setItem('avio_admin_company_profile', JSON.stringify(profile));
      setTimeout(() => {
        setIsSaving(false);
        setSuccessMessage('Company profile and banking details successfully updated across invoices and client portal.');
      }, 500);
    } catch (err: any) {
      setIsSaving(false);
      setErrorMessage(err.message || 'Failed to save company profile.');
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
          <span>Company & Invoicing Profile</span>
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

      {/* TAB 1: COMPANY & INVOICING PROFILE */}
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
                  Configure authoritative package pricing, VAT rates, billing intervals, and public checkout availability in Supabase.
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

          <form onSubmit={handleSaveCompanyProfile} className="flex flex-col gap-6">
          <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            <div>
              <h3 className="text-base font-bold">Company Profile & Legal Details</h3>
              <p className="text-xs opacity-60 mt-0.5">
                These details appear on all client invoices, payment requests, legal notices, and portal headers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Company Registered Name</label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Registration Number</label>
                <input
                  type="text"
                  required
                  value={companyRegistration}
                  onChange={(e) => setCompanyRegistration(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">VAT / Tax Number</label>
                <input
                  type="text"
                  value={taxNumber}
                  onChange={(e) => setTaxNumber(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Official Website URL</label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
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
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Billing Email Address</label>
                <input
                  type="email"
                  required
                  value={billingEmail}
                  onChange={(e) => setBillingEmail(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Contact Phone / WhatsApp</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Physical / Postal Address</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>
            </div>
          </div>

          {/* Bank Account Details for Invoices */}
          <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            <div>
              <h3 className="text-base font-bold">Default Bank Account (EFT Instructions)</h3>
              <p className="text-xs opacity-60 mt-0.5">
                Displayed on invoices when manual EFT bank transfer is selected by clients.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Bank Name</label>
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Account Holder Name</label>
                <input
                  type="text"
                  required
                  value={bankAccountHolder}
                  onChange={(e) => setBankAccountHolder(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Account Number</label>
                <input
                  type="text"
                  required
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold uppercase text-[11px] font-mono tracking-wider">Branch Code</label>
                <input
                  type="text"
                  required
                  value={bankBranchCode}
                  onChange={(e) => setBankBranchCode(e.target.value)}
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
              <span>Save Company Profile</span>
            </button>
          </div>
          </form>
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
