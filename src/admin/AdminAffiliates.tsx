import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Mail,
  Phone,
  Building2,
  ExternalLink,
  Copy,
  Check,
  X,
  Share2,
  ShieldCheck,
  UserCheck,
  Clock,
  Sparkles,
  RefreshCw,
  Ban,
  Percent,
  TrendingUp,
  FileText,
  DollarSign,
  CreditCard,
  Settings,
  ArrowUpRight,
  CheckSquare,
  Square,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';

export interface AffiliateItem {
  id: string;
  fullName: string;
  email: string;
  normalizedEmail: string;
  whatsapp: string;
  country: string;
  businessName?: string;
  promotionalPlatform: string;
  promotionalUrl?: string;
  audienceSize?: string;
  audienceDescription?: string;
  promotionStrategy?: string;
  preferredContactMethod?: string;
  termsAccepted?: boolean;
  referralCode: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Suspended';
  reviewNotes?: string;
  clicksCount?: number;
  referralsCount?: number;
  convertedCount?: number;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  payoutDetails?: {
    bankName: string;
    accountHolder: string;
    accountNumber: string;
    accountNumberMasked?: string;
    branchCode: string;
    accountType: string;
  };
}

export interface AdminAffiliateOverview {
  totalAffiliates: number;
  pendingApplications: number;
  activeAffiliates: number;
  suspendedAffiliates: number;
  totalRevenueAttributedCents: number;
  pendingCommissionCents: number;
  approvedCommissionCents: number;
  totalPaidOutCents: number;
}

export interface CommissionItem {
  id: string;
  affiliateId: string;
  affiliateName?: string;
  affiliateEmail?: string;
  referralId: string;
  paymentId?: string;
  invoiceId?: string;
  paymentAmountCents: number;
  vatRatePercent: number;
  qualifyingAmountCents: number;
  commissionRatePercent: number;
  commissionAmountCents: number;
  currency: string;
  status: 'Pending' | 'Approved' | 'Paid' | 'Disputed' | 'Reversed';
  disputeReason?: string;
  approvedAt?: string;
  approvedBy?: string;
  paidAt?: string;
  payoutReference?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayoutRecord {
  id: string;
  affiliateId: string;
  affiliateName?: string;
  amountCents: number;
  currency: string;
  commissionIds: string[];
  bankReference: string;
  status: 'Processing' | 'Completed' | 'Failed';
  processedBy: string;
  processedAt: string;
  notes?: string;
}

export interface ProgrammeSettings {
  commissionRatePercent: number;
  attributionWindowDays: number;
  programmeEnabled: boolean;
  minPayoutThresholdCents: number;
  payoutSchedule: string;
}

export function AdminAffiliates() {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();

  // Active top-level subtab
  const [activeTab, setActiveTab] = useState<'partners' | 'commissions' | 'payouts' | 'settings'>('partners');

  // Overview metrics
  const [overview, setOverview] = useState<AdminAffiliateOverview>({
    totalAffiliates: 0,
    pendingApplications: 0,
    activeAffiliates: 0,
    suspendedAffiliates: 0,
    totalRevenueAttributedCents: 0,
    pendingCommissionCents: 0,
    approvedCommissionCents: 0,
    totalPaidOutCents: 0,
  });

  // Partners state
  const [affiliates, setAffiliates] = useState<AffiliateItem[]>([]);
  const [isLoadingPartners, setIsLoadingPartners] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedAffiliate, setSelectedAffiliate] = useState<AffiliateItem | null>(null);
  const [detailReferrals, setDetailReferrals] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);

  // Commissions state
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [isLoadingCommissions, setIsLoadingCommissions] = useState(false);
  const [commissionStatusFilter, setCommissionStatusFilter] = useState<string>('All');
  const [selectedCommissionForAction, setSelectedCommissionForAction] = useState<CommissionItem | null>(null);
  const [commissionActionModal, setCommissionActionModal] = useState<'dispute' | 'reverse' | null>(null);
  const [disputeReasonInput, setDisputeReasonInput] = useState('');
  const [isProcessingCommissionAction, setIsProcessingCommissionAction] = useState(false);

  // Payouts runner state
  const [selectedPayoutAffiliateId, setSelectedPayoutAffiliateId] = useState<string>('');
  const [selectedCommissionIds, setSelectedCommissionIds] = useState<string[]>([]);
  const [bankReferenceInput, setBankReferenceInput] = useState('');
  const [payoutNotesInput, setPayoutNotesInput] = useState('');
  const [isExecutingPayout, setIsExecutingPayout] = useState(false);
  const [recentPayouts, setRecentPayouts] = useState<PayoutRecord[]>([]);

  // Settings state
  const [settings, setSettings] = useState<ProgrammeSettings>({
    commissionRatePercent: 20,
    attributionWindowDays: 30,
    programmeEnabled: true,
    minPayoutThresholdCents: 0,
    payoutSchedule: 'Manual South African EFT',
  });
  const [isLoadingSettings, setIsLoadingSettings] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Global notification notices
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const fetchOverview = async () => {
    try {
      const res = await fetch('/api/portal/admin/affiliates/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success && data.overview) {
        setOverview(data.overview);
      }
    } catch (err) {
      console.warn('Error fetching affiliate overview:', err);
    }
  };

  const fetchAffiliates = async () => {
    try {
      setIsLoadingPartners(true);
      setErrorNotice(null);

      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (statusFilter !== 'All') params.append('status', statusFilter);

      const res = await fetch(`/api/portal/admin/affiliates?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch affiliate applications.');
      }

      setAffiliates(data.affiliates || []);
      if (data.overview) setOverview(data.overview);
    } catch (err: any) {
      setErrorNotice(err.message || 'Error loading affiliates.');
    } finally {
      setIsLoadingPartners(false);
    }
  };

  const fetchCommissions = async () => {
    try {
      setIsLoadingCommissions(true);
      setErrorNotice(null);

      const params = new URLSearchParams();
      if (commissionStatusFilter !== 'All') params.append('status', commissionStatusFilter);

      const res = await fetch(`/api/portal/admin/affiliates/commissions/all?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch commissions.');
      }

      setCommissions(data.commissions || []);
    } catch (err: any) {
      setErrorNotice(err.message || 'Error loading commissions ledger.');
    } finally {
      setIsLoadingCommissions(false);
    }
  };

  const fetchSettings = async () => {
    try {
      setIsLoadingSettings(true);
      const res = await fetch('/api/portal/admin/affiliates/settings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success && data.settings) {
        setSettings(data.settings);
      }
    } catch (err) {
      console.warn('Error fetching settings:', err);
    } finally {
      setIsLoadingSettings(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchAffiliates();
  }, [statusFilter]);

  useEffect(() => {
    if (activeTab === 'commissions') {
      fetchCommissions();
    } else if (activeTab === 'payouts') {
      fetchCommissions();
      fetchAffiliates();
    } else if (activeTab === 'settings') {
      fetchSettings();
    }
  }, [activeTab, commissionStatusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAffiliates();
  };

  const openAffiliateDetail = async (aff: AffiliateItem) => {
    setSelectedAffiliate(aff);
    setEditNotes(aff.reviewNotes || '');
    setLoadingDetail(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch(`/api/portal/admin/affiliates/${aff.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDetailReferrals(data.referrals || []);
        if (data.affiliate) setSelectedAffiliate(data.affiliate);
      }
    } catch (err) {
      console.warn('Error fetching affiliate detail referrals:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleUpdateStatus = async (newStatus: 'Approved' | 'Rejected' | 'Suspended') => {
    if (!selectedAffiliate) return;
    setIsUpdatingStatus(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch(`/api/portal/admin/affiliates/${selectedAffiliate.id}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStatus,
          reviewNotes: editNotes.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update affiliate status.');
      }

      setSuccessNotice(`Affiliate status updated to ${newStatus}.`);
      setSelectedAffiliate(data.affiliate);
      fetchAffiliates();
      fetchOverview();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error updating affiliate status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedAffiliate) return;
    setIsSavingNotes(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch(`/api/portal/admin/affiliates/${selectedAffiliate.id}/notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          notes: editNotes.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save review notes.');
      }

      setSuccessNotice('Internal review notes saved.');
      setSelectedAffiliate(data.affiliate);
      fetchAffiliates();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error saving notes.');
    } finally {
      setIsSavingNotes(false);
    }
  };

  // Commission status action
  const handleCommissionStatusChange = async (
    commissionId: string,
    newStatus: 'Approved' | 'Disputed' | 'Reversed',
    reason?: string
  ) => {
    setIsProcessingCommissionAction(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch(`/api/portal/admin/affiliates/commissions/${commissionId}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStatus,
          disputeReason: reason,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update commission.');
      }

      setSuccessNotice(`Commission marked as ${newStatus}.`);
      setCommissionActionModal(null);
      setSelectedCommissionForAction(null);
      setDisputeReasonInput('');
      fetchCommissions();
      fetchOverview();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error updating commission.');
    } finally {
      setIsProcessingCommissionAction(false);
    }
  };

  // Payout runner actions
  const selectedAffiliateForPayout = affiliates.find((a) => a.id === selectedPayoutAffiliateId);
  const eligibleCommissionsForSelectedAffiliate = commissions.filter(
    (c) => c.affiliateId === selectedPayoutAffiliateId && c.status === 'Approved'
  );

  const totalSelectedPayoutCents = eligibleCommissionsForSelectedAffiliate
    .filter((c) => selectedCommissionIds.includes(c.id))
    .reduce((sum, c) => sum + c.commissionAmountCents, 0);

  const handleToggleSelectAllCommissions = () => {
    if (selectedCommissionIds.length === eligibleCommissionsForSelectedAffiliate.length) {
      setSelectedCommissionIds([]);
    } else {
      setSelectedCommissionIds(eligibleCommissionsForSelectedAffiliate.map((c) => c.id));
    }
  };

  const handleToggleSelectCommission = (id: string) => {
    if (selectedCommissionIds.includes(id)) {
      setSelectedCommissionIds(selectedCommissionIds.filter((item) => item !== id));
    } else {
      setSelectedCommissionIds([...selectedCommissionIds, id]);
    }
  };

  const handleExecutePayout = async () => {
    if (!selectedPayoutAffiliateId) {
      setErrorNotice('Please select an affiliate partner for payout.');
      return;
    }
    if (selectedCommissionIds.length === 0) {
      setErrorNotice('Please select at least one approved commission item to pay.');
      return;
    }
    if (!bankReferenceInput.trim()) {
      setErrorNotice('Bank payment reference is required for audit trail.');
      return;
    }

    setIsExecutingPayout(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch('/api/portal/admin/affiliates/payouts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          affiliateId: selectedPayoutAffiliateId,
          commissionIds: selectedCommissionIds,
          bankReference: bankReferenceInput.trim(),
          notes: payoutNotesInput.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record manual EFT payout.');
      }

      setSuccessNotice(data.message || 'Payout recorded successfully.');
      setSelectedCommissionIds([]);
      setBankReferenceInput('');
      setPayoutNotesInput('');
      fetchCommissions();
      fetchOverview();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error processing EFT payout.');
    } finally {
      setIsExecutingPayout(false);
    }
  };

  // Settings save action
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch('/api/portal/admin/affiliates/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save settings.');
      }

      setSuccessNotice('Affiliate programme configuration saved.');
      setSettings(data.settings);
    } catch (err: any) {
      setErrorNotice(err.message || 'Error saving settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const copyToClipboard = (text: string, type: 'code' | 'link') => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      if (type === 'code') {
        setCopiedCode(text);
        setTimeout(() => setCopiedCode(null), 2000);
      } else {
        setCopiedLink(text);
        setTimeout(() => setCopiedLink(null), 2000);
      }
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3 h-3" />
            Approved
          </span>
        );
      case 'Pending':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Clock className="w-3 h-3" />
            Pending Review
          </span>
        );
      case 'Paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
            <Check className="w-3 h-3" />
            Paid
          </span>
        );
      case 'Rejected':
      case 'Disputed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
            <XCircle className="w-3 h-3" />
            {status}
          </span>
        );
      case 'Reversed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-500/10 text-neutral-600 dark:text-neutral-400 border border-neutral-500/20">
            <Ban className="w-3 h-3" />
            Reversed
          </span>
        );
      case 'Suspended':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
            <Ban className="w-3 h-3" />
            Suspended
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-500/10 text-neutral-600 dark:text-neutral-400">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview Metrics Banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-xs font-mono uppercase font-semibold">Active Partners</span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5] mt-2">
            {overview.activeAffiliates}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-1">
            {overview.pendingApplications} pending review
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-xs font-mono uppercase font-semibold">Attributed Revenue</span>
            <TrendingUp className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5] mt-2">
            R {(overview.totalRevenueAttributedCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-1">
            Net qualifying payments
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-xs font-mono uppercase font-semibold">Approved Unpaid</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-2">
            R {(overview.approvedCommissionCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-1">
            Awaiting EFT payout
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-xs font-mono uppercase font-semibold">Total Paid Out</span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-2">
            R {(overview.totalPaidOutCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-1">
            Settled via manual EFT
          </div>
        </div>
      </div>

      {/* Global Alerts */}
      {successNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successNotice}</span>
          </div>
          <button onClick={() => setSuccessNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorNotice && (
        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorNotice}</span>
          </div>
          <button onClick={() => setErrorNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Primary Subnavigation Tab Switcher */}
      <div className="flex border-b border-[#E2E2E2] dark:border-[#303030] overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab('partners')}
          className={`pb-3 px-4 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'partners'
              ? 'border-b-2 border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
              : 'text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Partners & Applications</span>
          {overview.pendingApplications > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold font-mono">
              {overview.pendingApplications}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('commissions')}
          className={`pb-3 px-4 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'commissions'
              ? 'border-b-2 border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
              : 'text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
          }`}
        >
          <Percent className="w-4 h-4" />
          <span>Commissions Ledger</span>
        </button>

        <button
          onClick={() => setActiveTab('payouts')}
          className={`pb-3 px-4 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'payouts'
              ? 'border-b-2 border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
              : 'text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>EFT Payouts Runner</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`pb-3 px-4 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'settings'
              ? 'border-b-2 border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
              : 'text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Programme Settings</span>
        </button>
      </div>

      {/* TAB 1: PARTNERS & APPLICATIONS */}
      {activeTab === 'partners' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Pending', 'Approved', 'Rejected', 'Suspended'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-[#171717] text-white dark:bg-[#F5F5F5] dark:text-[#090909]'
                      : 'bg-[#FAFAFA] dark:bg-[#1E1E1E] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  {tab}
                  {tab === 'Pending' && overview.pendingApplications > 0 && (
                    <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold">
                      {overview.pendingApplications}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#858585]" />
                <input
                  type="text"
                  placeholder="Search name, email, code..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                />
              </form>

              <button
                type="button"
                onClick={fetchAffiliates}
                title="Refresh List"
                className="p-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#1E1E1E] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Partners Table */}
          <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs overflow-hidden">
            {isLoadingPartners ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs font-mono uppercase tracking-wider">Loading Partners...</span>
              </div>
            ) : affiliates.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
                <UserCheck className="w-8 h-8 opacity-40 mb-1" />
                <div className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">No applications found</div>
                <p className="text-xs text-[#666666] dark:text-[#A3A3A3] max-w-sm">
                  {searchQuery
                    ? 'No affiliate applications matched your search terms.'
                    : 'No affiliate applications submitted under this status category yet.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFAFA] dark:bg-[#1A1A1A] border-b border-[#E2E2E2] dark:border-[#303030] text-[#858585] dark:text-[#737373] font-mono uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Applicant</th>
                      <th className="py-3 px-4 font-semibold">Channel & Platform</th>
                      <th className="py-3 px-4 font-semibold">Referral Code</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Performance</th>
                      <th className="py-3 px-4 font-semibold">Applied</th>
                      <th className="py-3 px-4 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E2E2] dark:divide-[#303030] text-[#171717] dark:text-[#F5F5F5]">
                    {affiliates.map((aff) => {
                      const refLink = `https://www.aviocloud.space/?ref=${aff.referralCode}`;
                      return (
                        <tr
                          key={aff.id}
                          className="hover:bg-[#FAFAFA] dark:hover:bg-[#1A1A1A] transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-xs sm:text-sm">{aff.fullName}</div>
                            <div className="text-[11px] text-[#858585] dark:text-[#737373] flex items-center gap-2 mt-0.5">
                              <span className="font-mono">{aff.email}</span>
                              <span>·</span>
                              <span>{aff.whatsapp}</span>
                            </div>
                            {aff.businessName && (
                              <div className="text-[11px] text-[#666666] dark:text-[#A3A3A3] mt-0.5">
                                {aff.businessName}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-xs">{aff.promotionalPlatform}</div>
                            {aff.promotionalUrl && (
                              <a
                                href={aff.promotionalUrl.startsWith('http') ? aff.promotionalUrl : `https://${aff.promotionalUrl}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 mt-0.5 truncate max-w-[200px]"
                              >
                                <span className="truncate">{aff.promotionalUrl}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            )}
                            {aff.audienceSize && (
                              <div className="text-[10px] text-[#858585] mt-0.5">
                                Audience: {aff.audienceSize}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E2E2E2] dark:border-[#303030] text-xs font-bold text-[#171717] dark:text-[#F5F5F5]">
                                {aff.referralCode}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyToClipboard(aff.referralCode, 'code')}
                                title="Copy Referral Code"
                                className="p-1 rounded text-[#858585] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                              >
                                {copiedCode === aff.referralCode ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            {getStatusBadge(aff.status)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3 text-[11px] font-mono">
                              <div>
                                <span className="text-[#858585] dark:text-[#737373]">Clicks: </span>
                                <span className="font-semibold">{aff.clicksCount || 0}</span>
                              </div>
                              <div>
                                <span className="text-[#858585] dark:text-[#737373]">Leads: </span>
                                <span className="font-semibold">{aff.referralsCount || 0}</span>
                              </div>
                              <div>
                                <span className="text-[#858585] dark:text-[#737373]">Won: </span>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                  {aff.convertedCount || 0}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-[#858585] dark:text-[#737373] text-[11px] font-mono whitespace-nowrap">
                            {new Date(aff.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openAffiliateDetail(aff)}
                              className="px-3 py-1.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#1E1E1E] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#FAFAFA] dark:hover:bg-[#252525] transition-colors cursor-pointer"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: COMMISSIONS LEDGER */}
      {activeTab === 'commissions' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Pending', 'Approved', 'Paid', 'Disputed', 'Reversed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCommissionStatusFilter(tab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    commissionStatusFilter === tab
                      ? 'bg-[#171717] text-white dark:bg-[#F5F5F5] dark:text-[#090909]'
                      : 'bg-[#FAFAFA] dark:bg-[#1E1E1E] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={fetchCommissions}
              className="p-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#1E1E1E] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer self-end sm:self-auto"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs overflow-hidden">
            {isLoadingCommissions ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs font-mono uppercase tracking-wider">Loading Commissions...</span>
              </div>
            ) : commissions.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
                <Percent className="w-8 h-8 opacity-40 mb-1" />
                <div className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">No commissions recorded</div>
                <p className="text-xs text-[#666666] dark:text-[#A3A3A3] max-w-sm">
                  Commissions are automatically calculated at 20% on qualifying client payments excluding VAT.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFAFA] dark:bg-[#1A1A1A] border-b border-[#E2E2E2] dark:border-[#303030] text-[#858585] dark:text-[#737373] font-mono uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Affiliate Partner</th>
                      <th className="py-3 px-4 font-semibold">Payment / Invoice</th>
                      <th className="py-3 px-4 font-semibold">Qualifying Net</th>
                      <th className="py-3 px-4 font-semibold">Rate</th>
                      <th className="py-3 px-4 font-semibold">Commission</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E2E2] dark:divide-[#303030] text-[#171717] dark:text-[#F5F5F5]">
                    {commissions.map((comm) => (
                      <tr key={comm.id} className="hover:bg-[#FAFAFA] dark:hover:bg-[#1A1A1A] transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold">{comm.affiliateName || 'Partner'}</div>
                          <div className="text-[11px] font-mono text-[#858585]">{comm.affiliateEmail}</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px]">
                          <div>R {(comm.paymentAmountCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })} incl. VAT</div>
                          <div className="text-[#858585]">{comm.paymentId ? `Pay #${comm.paymentId.slice(0, 8)}` : 'Initial'}</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px]">
                          R {(comm.qualifyingAmountCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          <div className="text-[10px] text-[#858585]">Excl. {comm.vatRatePercent}% VAT</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] font-bold">
                          {comm.commissionRatePercent}%
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          R {(comm.commissionAmountCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-3.5 px-4">
                          {getStatusBadge(comm.status)}
                          {comm.disputeReason && (
                            <div className="text-[10px] text-red-500 mt-0.5 max-w-[150px] truncate" title={comm.disputeReason}>
                              {comm.disputeReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[11px] font-mono text-[#858585] whitespace-nowrap">
                          {new Date(comm.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {comm.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() => handleCommissionStatusChange(comm.id, 'Approved')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {comm.status !== 'Paid' && comm.status !== 'Reversed' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCommissionForAction(comm);
                                  setCommissionActionModal('dispute');
                                }}
                                className="px-2.5 py-1 rounded-lg border border-red-500/30 text-red-600 hover:bg-red-500/10 text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                            {comm.status === 'Approved' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCommissionForAction(comm);
                                  setCommissionActionModal('reverse');
                                }}
                                className="px-2.5 py-1 rounded-lg border border-[#E2E2E2] dark:border-[#303030] text-[#858585] hover:text-[#171717] dark:hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                Reverse
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: EFT PAYOUTS RUNNER */}
      {activeTab === 'payouts' && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5] flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-500" />
                <span>Manual South African EFT Payout Runner</span>
              </h3>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3] mt-1 max-w-2xl">
                Select an approved affiliate partner to view their unpaid approved commissions. Confirm their South African EFT banking details, select line items to settle, enter the bank payment confirmation reference, and record the payout atomically.
              </p>
            </div>

            {/* Step 1: Select Affiliate */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase font-semibold text-[#858585] dark:text-[#737373] mb-2">
                  Select Affiliate Partner
                </label>
                <select
                  value={selectedPayoutAffiliateId}
                  onChange={(e) => {
                    setSelectedPayoutAffiliateId(e.target.value);
                    setSelectedCommissionIds([]);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                >
                  <option value="">-- Choose an approved partner --</option>
                  {affiliates
                    .filter((a) => a.status === 'Approved')
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.fullName} ({a.email}) - {a.referralCode}
                      </option>
                    ))}
                </select>
              </div>

              {/* Step 2: EFT Banking Details Preview */}
              <div>
                <label className="block text-xs font-mono uppercase font-semibold text-[#858585] dark:text-[#737373] mb-2">
                  EFT Banking Details (POPIA Compliant)
                </label>
                {selectedAffiliateForPayout ? (
                  selectedAffiliateForPayout.payoutDetails?.bankName ? (
                    <div className="p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                          {selectedAffiliateForPayout.payoutDetails.bankName}
                        </span>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          {selectedAffiliateForPayout.payoutDetails.accountType}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#666666] dark:text-[#A3A3A3] flex items-center justify-between">
                        <span>Holder: {selectedAffiliateForPayout.payoutDetails.accountHolder}</span>
                        <span>Branch: {selectedAffiliateForPayout.payoutDetails.branchCode}</span>
                      </div>
                      <div className="font-mono text-xs text-[#171717] dark:text-[#F5F5F5] pt-0.5">
                        Acc: {selectedAffiliateForPayout.payoutDetails.accountNumberMasked || selectedAffiliateForPayout.payoutDetails.accountNumber}
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Partner has not yet saved EFT banking details in their portal.</span>
                    </div>
                  )
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#858585]">
                    Select a partner above to verify bank credentials.
                  </div>
                )}
              </div>
            </div>

            {/* Step 3: Commission Selection */}
            {selectedPayoutAffiliateId && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-mono uppercase font-bold text-[#858585] dark:text-[#737373]">
                    Eligible Approved Commissions ({eligibleCommissionsForSelectedAffiliate.length})
                  </h4>
                  {eligibleCommissionsForSelectedAffiliate.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleSelectAllCommissions}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      {selectedCommissionIds.length === eligibleCommissionsForSelectedAffiliate.length ? (
                        <>
                          <Square className="w-3.5 h-3.5" />
                          <span>Deselect All</span>
                        </>
                      ) : (
                        <>
                          <CheckSquare className="w-3.5 h-3.5" />
                          <span>Select All</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {eligibleCommissionsForSelectedAffiliate.length === 0 ? (
                  <div className="p-6 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#858585] text-center">
                    This partner has no approved unpaid commissions at this time. Commissions must be approved in the Commissions Ledger first.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {eligibleCommissionsForSelectedAffiliate.map((comm) => {
                      const isSelected = selectedCommissionIds.includes(comm.id);
                      return (
                        <div
                          key={comm.id}
                          onClick={() => handleToggleSelectCommission(comm.id)}
                          className={`p-3 rounded-xl border text-xs flex items-center justify-between cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#171717]/5 dark:bg-[#F5F5F5]/10 border-[#171717] dark:border-[#F5F5F5]'
                              : 'bg-[#FAFAFA] dark:bg-[#1A1A1A] border-[#E2E2E2] dark:border-[#303030]'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="text-[#171717] dark:text-[#F5F5F5]">
                              {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 opacity-50" />}
                            </div>
                            <div>
                              <div className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                                Commission on Payment R {(comm.paymentAmountCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </div>
                              <div className="text-[11px] text-[#858585] font-mono">
                                Approved on {comm.approvedAt ? new Date(comm.approvedAt).toLocaleDateString() : 'N/A'} · ID: {comm.id.slice(0, 8)}
                              </div>
                            </div>
                          </div>
                          <div className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                            R {(comm.commissionAmountCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Step 4: Bank Payment Reference & Execution */}
            {selectedPayoutAffiliateId && (
              <div className="pt-4 border-t border-[#E2E2E2] dark:border-[#303030] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase font-semibold text-[#858585] dark:text-[#737373] mb-1">
                      Bank Payment Reference <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. AVIO-EFT-202611-001"
                      value={bankReferenceInput}
                      onChange={(e) => setBankReferenceInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs font-mono text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                    />
                    <span className="text-[10px] text-[#858585] mt-1 block">
                      The official bank statement transaction reference provided during the bank EFT transfer.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase font-semibold text-[#858585] dark:text-[#737373] mb-1">
                      Internal Accounting Notes (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Cleared via FNB Business Banking"
                      value={payoutNotesInput}
                      onChange={(e) => setPayoutNotesInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                    />
                  </div>
                </div>

                {/* Total and Process button */}
                <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E2E2E2] dark:border-[#303030] flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase text-[#858585]">Total Payout Amount</div>
                    <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                      R {(totalSelectedPayoutCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[11px] text-[#858585]">
                      {selectedCommissionIds.length} commission item(s) selected
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isExecutingPayout || selectedCommissionIds.length === 0 || !bankReferenceInput.trim()}
                    onClick={handleExecutePayout}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#171717] hover:bg-[#303030] dark:bg-[#F5F5F5] dark:hover:bg-[#E2E2E2] text-white dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isExecutingPayout ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Recording Payout...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Record EFT Settlement</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PROGRAMME SETTINGS */}
      {activeTab === 'settings' && (
        <div className="max-w-2xl">
          <form
            onSubmit={handleSaveSettings}
            className="p-6 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs space-y-6"
          >
            <div>
              <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5] flex items-center gap-2">
                <Settings className="w-5 h-5 text-blue-500" />
                <span>Affiliate Programme Policy & Settings</span>
              </h3>
              <p className="text-xs text-[#666666] dark:text-[#A3A3A3] mt-1">
                Configure global affiliate programme rates and attribution rules. Changes are audited server-side.
              </p>
            </div>

            {/* Toggle Programme Status */}
            <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-[#171717] dark:text-[#F5F5F5]">
                  Affiliate Programme Status
                </div>
                <div className="text-[11px] text-[#858585]">
                  When disabled, new referral link clicks and attribution cookie drops are paused.
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.programmeEnabled}
                  onChange={(e) => setSettings({ ...settings, programmeEnabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-emerald-600"></div>
              </label>
            </div>

            {/* Commission Rate */}
            <div>
              <label className="block text-xs font-mono uppercase font-semibold text-[#858585] dark:text-[#737373] mb-1">
                Standard Commission Rate (%)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  value={settings.commissionRatePercent}
                  onChange={(e) => setSettings({ ...settings, commissionRatePercent: Number(e.target.value) })}
                  className="w-32 px-3.5 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs font-mono font-bold text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                />
                <span className="text-xs text-[#858585]">
                  Applied to qualifying invoice payments excluding 15% South African VAT. Default: 20%.
                </span>
              </div>
            </div>

            {/* Attribution Window */}
            <div>
              <label className="block text-xs font-mono uppercase font-semibold text-[#858585] dark:text-[#737373] mb-1">
                Attribution Window (Days)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="1"
                  max="365"
                  step="1"
                  value={settings.attributionWindowDays}
                  onChange={(e) => setSettings({ ...settings, attributionWindowDays: Number(e.target.value) })}
                  className="w-32 px-3.5 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs font-mono font-bold text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                />
                <span className="text-xs text-[#858585]">
                  Referral cookie attribution duration from first visitor link click. Default: 30 days.
                </span>
              </div>
            </div>

            {/* Payout Schedule Note */}
            <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#858585] space-y-1">
              <div className="font-semibold text-[#171717] dark:text-[#F5F5F5]">Settlement Method</div>
              <div>South African EFT direct bank transfer with mandatory bank transaction reference logging.</div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSavingSettings}
                className="px-6 py-2.5 rounded-xl bg-[#171717] hover:bg-[#303030] dark:bg-[#F5F5F5] dark:hover:bg-[#E2E2E2] text-white dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSavingSettings ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Settings...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Save Programme Settings</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: APPLICANT REVIEW DETAIL */}
      {selectedAffiliate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] rounded-3xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-[#E2E2E2] dark:border-[#303030] flex items-center justify-between">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                  Affiliate Partner Dossier
                </span>
                <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
                  {selectedAffiliate.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAffiliate(null)}
                className="p-2 rounded-xl text-[#858585] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#FAFAFA] dark:hover:bg-[#1E1E1E] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Partner Overview Card */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs">
                <div>
                  <span className="text-[#858585] dark:text-[#737373] text-[10px] font-mono uppercase block">Email</span>
                  <span className="font-semibold">{selectedAffiliate.email}</span>
                </div>
                <div>
                  <span className="text-[#858585] dark:text-[#737373] text-[10px] font-mono uppercase block">WhatsApp / Phone</span>
                  <span className="font-semibold">{selectedAffiliate.whatsapp}</span>
                </div>
                <div>
                  <span className="text-[#858585] dark:text-[#737373] text-[10px] font-mono uppercase block">Country</span>
                  <span className="font-semibold">{selectedAffiliate.country}</span>
                </div>
                <div>
                  <span className="text-[#858585] dark:text-[#737373] text-[10px] font-mono uppercase block">Referral Code</span>
                  <span className="font-mono font-bold">{selectedAffiliate.referralCode}</span>
                </div>
                <div>
                  <span className="text-[#858585] dark:text-[#737373] text-[10px] font-mono uppercase block">Audience Size</span>
                  <span className="font-semibold">{selectedAffiliate.audienceSize || 'Not specified'}</span>
                </div>
                <div>
                  <span className="text-[#858585] dark:text-[#737373] text-[10px] font-mono uppercase block">Current Status</span>
                  {getStatusBadge(selectedAffiliate.status)}
                </div>
              </div>

              {/* Promotional Strategy */}
              {selectedAffiliate.promotionStrategy && (
                <div className="space-y-1">
                  <div className="text-xs font-mono uppercase font-bold text-[#858585]">Promotion Strategy</div>
                  <p className="text-xs text-[#666666] dark:text-[#A3A3A3] p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030]">
                    {selectedAffiliate.promotionStrategy}
                  </p>
                </div>
              )}

              {/* Attributed Referrals Pipeline */}
              <div className="space-y-3">
                <h4 className="text-xs font-mono uppercase font-bold text-[#858585] dark:text-[#737373]">
                  Attributed Inquiries & Leads ({detailReferrals.length})
                </h4>
                {loadingDetail ? (
                  <div className="p-4 text-center text-xs text-[#858585]">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading leads...
                  </div>
                ) : detailReferrals.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#858585] text-center">
                    No client inquiries attributed to this referral code yet.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {detailReferrals.map((ref) => (
                      <div
                        key={ref.id}
                        className="p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                            {ref.maskedReference || 'Attributed Customer Inquiry'}
                          </div>
                          <div className="text-[11px] text-[#858585] dark:text-[#737373]">
                            Referred on {new Date(ref.referredAt).toLocaleDateString()}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400">
                          {ref.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Internal Review Notes */}
              <div className="space-y-3">
                <h4 className="text-xs font-mono uppercase font-bold text-[#858585] dark:text-[#737373]">
                  Internal Operations Notes
                </h4>
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Record notes on applicant background, platform verification, or review rationale..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isSavingNotes}
                      onClick={handleSaveNotes}
                      className="px-4 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#1E1E1E] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#FAFAFA] dark:hover:bg-[#252525] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isSavingNotes ? 'Saving Notes...' : 'Save Internal Notes'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Status Action Buttons */}
              <div className="pt-4 border-t border-[#E2E2E2] dark:border-[#303030] flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#858585]">
                  Status transitions automatically write audit log entries.
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedAffiliate.status !== 'Approved' && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleUpdateStatus('Approved')}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve Application</span>
                    </button>
                  )}

                  {selectedAffiliate.status !== 'Rejected' && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleUpdateStatus('Rejected')}
                      className="px-4 py-2 rounded-xl bg-red-600/10 hover:bg-red-600/20 text-red-600 dark:text-red-400 border border-red-500/20 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject Application</span>
                    </button>
                  )}

                  {selectedAffiliate.status === 'Approved' && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleUpdateStatus('Suspended')}
                      className="px-4 py-2 rounded-xl bg-purple-600/10 hover:bg-purple-600/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Ban className="w-4 h-4" />
                      <span>Suspend Partner</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: COMMISSION ACTION (DISPUTE / REVERSE) */}
      {commissionActionModal && selectedCommissionForAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5]">
                {commissionActionModal === 'dispute' ? 'Reject / Dispute Commission' : 'Reverse Commission'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCommissionActionModal(null);
                  setSelectedCommissionForAction(null);
                }}
                className="text-[#858585] hover:text-[#171717] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#666666] dark:text-[#A3A3A3]">
              {commissionActionModal === 'dispute'
                ? 'Provide the reason for rejecting or disputing this commission item. The affiliate will see the reason in their ledger.'
                : 'Reversing this commission will mark it as reversed and deduct it from the partner’s payable balance. Applicable on refunds or cancellations.'}
            </p>

            <div>
              <label className="block text-xs font-mono uppercase font-semibold text-[#858585] mb-1">
                Reason / Note <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={disputeReasonInput}
                onChange={(e) => setDisputeReasonInput(e.target.value)}
                placeholder="e.g. Client requested a full refund / Chargeback initiated / Ineligible referral."
                className="w-full px-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCommissionActionModal(null);
                  setSelectedCommissionForAction(null);
                }}
                className="px-4 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isProcessingCommissionAction || !disputeReasonInput.trim()}
                onClick={() =>
                  handleCommissionStatusChange(
                    selectedCommissionForAction.id,
                    commissionActionModal === 'dispute' ? 'Disputed' : 'Reversed',
                    disputeReasonInput.trim()
                  )
                }
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isProcessingCommissionAction ? 'Processing...' : 'Confirm Action'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
