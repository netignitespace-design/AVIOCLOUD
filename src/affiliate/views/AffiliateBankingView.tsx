import React, { useState, useEffect, useCallback } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorBanner,
  Field,
  Input,
  NoticeBanner,
  Select,
  SkeletonCard,
  cn,
} from '../../components/portal-ui';
import {
  Building2,
  Lock,
  Save,
  ShieldCheck,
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

function formatMaskedTail(rawOrMasked: string): string {
  const clean = String(rawOrMasked || '').trim();
  if (!clean) return '••••';
  return `••••${clean.slice(-4)}`;
}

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
  const [fieldErrors, setFieldErrors] = useState<{
    accountHolder?: string;
    accountNumber?: string;
    branchCode?: string;
  }>({});

  const fetchProfile = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setErrorMessage(null);

      const res = await fetch('/api/portal/affiliates/me', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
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
        setSavedMaskedAccount(formatMaskedTail(aff.payoutAccountNumber));
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error loading banking information.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const validateForm = () => {
    const errors: {
      accountHolder?: string;
      accountNumber?: string;
      branchCode?: string;
    } = {};

    if (!accountHolder.trim()) {
      errors.accountHolder = 'Account holder full name is required.';
    }
    const cleanAcct = accountNumber.trim();
    if (!cleanAcct) {
      errors.accountNumber = 'Enter your full South African bank account number to save.';
    } else if (cleanAcct.length < 6) {
      errors.accountNumber = 'Account number must contain at least 6 digits.';
    }
    const cleanBranch = branchCode.trim();
    if (!cleanBranch) {
      errors.branchCode = 'Branch code is required.';
    } else if (cleanBranch.length < 4) {
      errors.branchCode = 'Branch code must contain at least 4 digits.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    setErrorMessage(null);
    setSaveSuccess(false);

    if (!validateForm()) {
      setErrorMessage('Please review the highlighted banking fields before saving.');
      return;
    }

    setIsSaving(true);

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
      setSavedMaskedAccount(formatMaskedTail(accountNumber.trim()));
      setAccountNumber(''); // clear sensitive raw number from input immediately
      setFieldErrors({});
      setTimeout(() => setSaveSuccess(false), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating banking details.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-2xl space-y-6">
        <SkeletonCard rows={2} />
        <SkeletonCard rows={6} />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      {/* Security Notice */}
      <NoticeBanner
        tone="info"
        title="Encrypted & Role-Protected"
        message="Your banking details are encrypted at rest and used strictly by authorized AVIO CLOUD operations to process manual EFT commission payouts. Account numbers are masked on display and never exposed publicly."
      />

      {/* Existing Active EFT Account Card */}
      {hasExistingDetails && (
        <Card padding="md" surface="subtle" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)] font-semibold">
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Current Active EFT Account</span>
            </div>
            <div className="text-sm font-semibold text-[var(--portal-text)] font-mono">
              {bankName} · {savedMaskedAccount}
            </div>
            <div className="text-xs text-[var(--portal-text-secondary)]">
              Holder: {accountHolder} · Type: {accountType}
              {branchCode ? ` · Branch: ${branchCode}` : ''}
            </div>
          </div>

          <Badge tone="success" size="md" dot className="self-start sm:self-center">
            On File
          </Badge>
        </Card>
      )}

      {/* Banking Details Form Card */}
      <Card padding="lg">
        <CardHeader>
          <div className="space-y-1">
            <CardTitle>
              {hasExistingDetails ? 'Update EFT Banking Details' : 'Configure EFT Banking Details'}
            </CardTitle>
            <CardDescription>
              Provide a valid South African bank account in your name or business name to receive manual EFT commission settlements.
            </CardDescription>
          </div>
          <Badge tone="neutral" size="sm">
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>SA EFT</span>
          </Badge>
        </CardHeader>

        {saveSuccess && (
          <NoticeBanner
            tone="success"
            title="Banking details saved"
            message="Your nominated EFT banking details have been encrypted and updated."
            className="mb-5"
          />
        )}

        {errorMessage && (
          <ErrorBanner
            message={errorMessage}
            onRetry={!hasExistingDetails && !accountHolder ? fetchProfile : undefined}
            className="mb-5"
          />
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Field label="South African Bank" htmlFor="affiliate-bank-name" required>
            <Select
              id="affiliate-bank-name"
              value={bankName}
              disabled={isSaving}
              onChange={(e) => setBankName(e.target.value)}
            >
              {SA_BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Account Holder Full Name"
            htmlFor="affiliate-account-holder"
            required
            error={fieldErrors.accountHolder}
          >
            <Input
              id="affiliate-account-holder"
              type="text"
              autoComplete="off"
              disabled={isSaving}
              required
              value={accountHolder}
              onChange={(e) => {
                setAccountHolder(e.target.value);
                if (fieldErrors.accountHolder) {
                  setFieldErrors((prev) => ({ ...prev, accountHolder: undefined }));
                }
              }}
              placeholder="e.g. S. Mabaso or Business Name"
              hasError={Boolean(fieldErrors.accountHolder)}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label="Account Number"
              htmlFor="affiliate-account-number"
              required
              hint={
                hasExistingDetails
                  ? `Masked on file (${savedMaskedAccount}). Re-enter full number to update.`
                  : 'Digits only (6–16 characters).'
              }
              error={fieldErrors.accountNumber}
            >
              <Input
                id="affiliate-account-number"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                disabled={isSaving}
                required
                maxLength={20}
                value={accountNumber}
                onChange={(e) => {
                  setAccountNumber(e.target.value.replace(/\D/g, ''));
                  if (fieldErrors.accountNumber) {
                    setFieldErrors((prev) => ({ ...prev, accountNumber: undefined }));
                  }
                }}
                placeholder={hasExistingDetails ? 'Enter full number to update' : 'e.g. 10123456789'}
                hasError={Boolean(fieldErrors.accountNumber)}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field
              label="Branch Code"
              htmlFor="affiliate-branch-code"
              required
              hint="6-digit universal or specific branch code."
              error={fieldErrors.branchCode}
            >
              <Input
                id="affiliate-branch-code"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                disabled={isSaving}
                required
                maxLength={10}
                value={branchCode}
                onChange={(e) => {
                  setBranchCode(e.target.value.replace(/\D/g, ''));
                  if (fieldErrors.branchCode) {
                    setFieldErrors((prev) => ({ ...prev, branchCode: undefined }));
                  }
                }}
                placeholder="e.g. 051001"
                hasError={Boolean(fieldErrors.branchCode)}
                className="font-mono tabular-nums"
              />
            </Field>
          </div>

          <Field label="Account Type" htmlFor="affiliate-account-type">
            <div
              id="affiliate-account-type"
              role="radiogroup"
              aria-label="Bank account type"
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              {ACCOUNT_TYPES.map((type) => {
                const selected = accountType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isSaving}
                    onClick={() => setAccountType(type)}
                    className={cn(
                      'min-h-[40px] py-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-accent)]',
                      'disabled:opacity-55 disabled:cursor-not-allowed',
                      selected
                        ? 'bg-[var(--portal-btn-primary-bg)] text-[var(--portal-btn-primary-text)] border-[var(--portal-btn-primary-bg)] font-semibold'
                        : 'bg-[var(--portal-surface-subtle)] border-[var(--portal-border)] text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] hover:border-[var(--portal-border-strong)]'
                    )}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="pt-3 border-t border-[var(--portal-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--portal-text-muted)]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Encrypted transmission & masked storage</span>
            </span>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSaving}
              leftIcon={!isSaving ? <Save className="w-3.5 h-3.5" /> : undefined}
            >
              {isSaving ? 'Saving Banking Details...' : 'Save Banking Details'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
