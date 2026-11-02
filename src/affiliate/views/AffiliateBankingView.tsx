import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
  CreditCard,
} from 'lucide-react';

const SA_BANKS = [
  'Standard Bank',
  'First National Bank (FNB)',
  'Nedbank',
  'Absa Bank',
  'Capitec Bank',
  'Investec',
  'TymeBank',
  'Discovery Bank',
  'African Bank',
  'Bidvest Bank',
  'Other South African Bank',
];

const ACCOUNT_TYPES = [
  'Cheque / Current',
  'Savings',
  'Transmission',
];

export function AffiliateBankingView() {
  const { token } = usePortalAuth();

  const [bankName, setBankName] = useState('Standard Bank');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [accountType, setAccountType] = useState('Cheque / Current');

  const [hasExistingDetails, setHasExistingDetails] = useState(false);
  const [savedMaskedAccount, setSavedMaskedAccount] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchProfile = async () => {
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const res = await fetch('/api/portal/affiliates/me', {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch affiliate profile.');
      }

      const aff = data.affiliate;
      if (aff.payoutBankName && aff.payoutAccountNumber) {
        setHasExistingDetails(true);
        setBankName(aff.payoutBankName);
        setAccountHolder(aff.payoutAccountHolder || '');
        setBranchCode(aff.payoutBranchCode || '');
        setAccountType(aff.payoutAccountType || 'Cheque / Current');
        setSavedMaskedAccount(`••••••••${aff.payoutAccountNumber.slice(-4)}`);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error loading banking information.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (!accountHolder.trim() || !accountNumber.trim() || !branchCode.trim()) {
      setErrorMessage('Account holder, account number, and branch code are required.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    setSaveSuccess(false);

    try {
      const res = await fetch('/api/portal/affiliates/payout-details', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bankName,
          accountHolder: accountHolder.trim(),
          accountNumber: accountNumber.trim(),
          branchCode: branchCode.trim(),
          accountType,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update banking details.');
      }

      setSaveSuccess(true);
      setHasExistingDetails(true);
      setSavedMaskedAccount(`••••••••${accountNumber.trim().slice(-4)}`);
      setAccountNumber(''); // clear sensitive raw number from input
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating banking details.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading Banking Profile...</span>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      {/* Information Banner */}
      <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs flex items-center gap-3 text-xs text-[#858585] dark:text-[#737373]">
        <Lock className="w-4 h-4 text-emerald-500 shrink-0" />
        <span>
          <strong>Encrypted & Role-Protected:</strong> Your banking details are strictly utilized by authorized AVIO CLOUD operations to process manual EFT commission payouts. They are never exposed publicly or to third parties.
        </span>
      </div>

      {/* Existing Details Card */}
      {hasExistingDetails && (
        <div className="p-5 rounded-2xl bg-[#FAFAFA] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs flex items-center justify-between text-xs">
          <div>
            <div className="text-[10px] font-mono uppercase text-[#858585] dark:text-[#737373] font-bold">
              Current Active EFT Account
            </div>
            <div className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5] mt-0.5">
              {bankName} · {savedMaskedAccount}
            </div>
            <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
              Holder: {accountHolder} · Type: {accountType}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified
          </span>
        </div>
      )}

      {/* Main Form Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
        <div className="mb-6">
          <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
            {hasExistingDetails ? 'Update EFT Banking Details' : 'Configure EFT Banking Details'}
          </h3>
          <p className="text-xs text-[#858585] dark:text-[#737373] mt-1">
            Provide a valid South African bank account in your name to receive monthly commission settlements.
          </p>
        </div>

        {saveSuccess && (
          <div className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Your EFT banking details have been updated successfully.</span>
          </div>
        )}

        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
              Bank Name <span className="text-red-500">*</span>
            </label>
            <select
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E2E2E2] dark:border-white/10 text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
            >
              {SA_BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
              Account Holder Full Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="e.g. S. Mabaso or Business Name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E2E2E2] dark:border-white/10 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                Account Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                placeholder={hasExistingDetails ? 'Enter new number to update' : 'e.g. 10123456789'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E2E2E2] dark:border-white/10 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
                Branch Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 051001 or universal code"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E2E2E2] dark:border-white/10 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] dark:text-[#F5F5F5] mb-1.5">
              Account Type
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ACCOUNT_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setAccountType(type)}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium transition-all ${
                    accountType === type
                      ? 'bg-[#171717] text-white dark:bg-[#F5F5F5] dark:text-[#090909] border-[#171717] dark:border-[#F5F5F5]'
                      : 'bg-[#FAFAFA] dark:bg-[#1E1E24] border-[#E2E2E2] dark:border-white/10 text-[#858585] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Banking Details...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Banking Details</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
