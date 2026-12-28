import React, { useState, useEffect, useCallback } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { calculateAffiliatePayoutPreview } from '../../shared/affiliatePayoutMath.js';
import { useRouter } from '../router/RouterContext';
import { supabase, isClientSupabaseConfigured } from '../lib/supabase';
import { RecordFollowupsPanel } from './components/RecordFollowupsPanel';
import {
  CheckCircle2,
  XCircle,
  ExternalLink,
  ShieldCheck,
  UserCheck,
  Clock,
  RefreshCw,
  Ban,
  Percent,
  TrendingUp,
  DollarSign,
  CreditCard,
  Settings,
  CheckSquare,
  Square,
  AlertTriangle,
  Archive,
  RotateCcw,
  Trash2,
  Download,
  Eye,
  Check,
} from 'lucide-react';
import {
  Card,
  CardTitle,
  CardDescription,
  MetricCard,
  Badge,
  Button,
  Tabs,
  Field,
  Input,
  Select,
  Textarea,
  SearchInput,
  Modal,
  NoticeBanner,
  ErrorBanner,
  EmptyState,
  SkeletonCard,
  SkeletonTable,
  cn,
} from '../components/portal-ui';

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
  status: 'Pending' | 'Approved' | 'Rejected' | 'Suspended' | 'Archived';
  archived?: boolean;
  archivedAt?: string;
  reviewNotes?: string;
  clicksCount?: number;
  referralsCount?: number;
  convertedCount?: number;
  approvedUnpaidCents?: number;
  pendingClawbackCents?: number;
  rawApprovedUnpaidCents?: number;
  totalPaidCents?: number;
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
  referralId?: string;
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
  const { token } = usePortalAuth();
  const { getSearchParam } = useRouter();

  // Subtabs
  const [activeTab, setActiveTab] = useState<'partners' | 'commissions' | 'payouts' | 'settings'>(
    'partners'
  );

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
  const [statusFilter, setStatusFilter] = useState<
    'All' | 'Pending' | 'Approved' | 'Rejected' | 'Suspended' | 'Archived'
  >('All');
  const [selectedAffiliateIds, setSelectedAffiliateIds] = useState<string[]>([]);

  // Single Affiliate Dossier Modal state
  const [selectedAffiliate, setSelectedAffiliate] = useState<AffiliateItem | null>(null);
  const [dossierTab, setDossierTab] = useState<
    'overview' | 'referrals' | 'commissions' | 'payouts' | 'followups' | 'audit'
  >('overview');
  const [detailReferrals, setDetailReferrals] = useState<any[]>([]);
  const [detailCommissions, setDetailCommissions] = useState<any[]>([]);
  const [detailPayouts, setDetailPayouts] = useState<any[]>([]);
  const [, setLoadingDetail] = useState(false);

  // Review notes state
  const [editNotes, setEditNotes] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Bulk action modals & inputs
  const [bulkNotesModalOpen, setBulkNotesModalOpen] = useState(false);
  const [bulkNotesInput, setBulkNotesInput] = useState('');
  const [isExecutingBulk, setIsExecutingBulk] = useState(false);

  // Deletion modal state
  const [deleteTargetAffiliate, setDeleteTargetAffiliate] = useState<AffiliateItem | null>(null);
  const [isDeletingAffiliate, setIsDeletingAffiliate] = useState(false);
  const [deletionBlockedReason, setDeletionBlockedReason] = useState<string | null>(null);

  // Commissions state
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [isLoadingCommissions, setIsLoadingCommissions] = useState(false);
  const [commissionStatusFilter, setCommissionStatusFilter] = useState<
    'All' | 'Pending' | 'Approved' | 'Paid' | 'Disputed' | 'Reversed'
  >('All');
  const [selectedCommissionForAction, setSelectedCommissionForAction] =
    useState<CommissionItem | null>(null);
  const [commissionActionModal, setCommissionActionModal] = useState<'dispute' | 'reverse' | null>(
    null
  );
  const [disputeReasonInput, setDisputeReasonInput] = useState('');
  const [isProcessingCommissionAction, setIsProcessingCommissionAction] = useState(false);

  // Payouts runner state
  const [selectedPayoutAffiliateId, setSelectedPayoutAffiliateId] = useState<string>('');
  const [selectedCommissionIds, setSelectedCommissionIds] = useState<string[]>([]);
  const [bankReferenceInput, setBankReferenceInput] = useState('');
  const [payoutNotesInput, setPayoutNotesInput] = useState('');
  const [isExecutingPayout, setIsExecutingPayout] = useState(false);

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

  // Clipboard copy helpers
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  // Global notifications
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/portal/admin/affiliates/overview', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success && data.overview) setOverview(data.overview);
    } catch (err) {
      console.warn('Error fetching affiliate overview:', err);
    }
  }, [token]);

  const fetchAffiliates = useCallback(async (signal?: AbortSignal) => {
    if (!token) return;
    try {
      setIsLoadingPartners(true);
      setErrorNotice(null);
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (statusFilter !== 'All') params.append('status', statusFilter);
      const res = await fetch(`/api/portal/admin/affiliates?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal,
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to fetch affiliate applications.');
      setAffiliates(data.affiliates || []);
      if (data.overview) setOverview(data.overview);
    } catch (err: any) {
      if (err?.name !== 'AbortError') setErrorNotice(err.message || 'Error loading affiliates.');
    } finally {
      if (!signal?.aborted) setIsLoadingPartners(false);
    }
  }, [token, searchQuery, statusFilter]);

  const fetchCommissions = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoadingCommissions(true);
      setErrorNotice(null);
      const params = new URLSearchParams();
      if (commissionStatusFilter !== 'All') params.append('status', commissionStatusFilter);
      const res = await fetch(`/api/portal/admin/affiliates/commissions/all?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to fetch commissions.');
      setCommissions(data.commissions || []);
    } catch (err: any) {
      setErrorNotice(err.message || 'Error loading commissions ledger.');
    } finally {
      setIsLoadingCommissions(false);
    }
  }, [token, commissionStatusFilter]);

  const fetchSettings = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoadingSettings(true);
      const res = await fetch('/api/portal/admin/affiliates/settings', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success && data.settings) setSettings(data.settings);
    } catch (err) {
      console.warn('Error fetching settings:', err);
    } finally {
      setIsLoadingSettings(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void fetchOverview();
  }, [token, fetchOverview]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      void fetchAffiliates(controller.signal);
    }, 250);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [token, fetchAffiliates]);

  const deepLinkedAffiliateId = getSearchParam('affiliateId');
  useEffect(() => {
    if (deepLinkedAffiliateId && affiliates.length > 0 && !selectedAffiliate) {
      const matched = affiliates.find((a) => a.id === deepLinkedAffiliateId);
      if (matched) openAffiliateDetail(matched, 'followups');
    }
  }, [deepLinkedAffiliateId, affiliates]);

  useEffect(() => {
    if (!token) return;
    if (activeTab === 'commissions') {
      void fetchCommissions();
    } else if (activeTab === 'payouts') {
      void fetchCommissions();
      void fetchAffiliates();
    } else if (activeTab === 'settings') {
      void fetchSettings();
    }
  }, [token, activeTab, fetchCommissions, fetchAffiliates, fetchSettings]);
  // Realtime updates subscription for live dashboard
  useEffect(() => {
    if (!isClientSupabaseConfigured || !supabase) return;
    const sb = supabase;

    const channel = sb
      .channel('admin-affiliates-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'affiliates' },
        () => {
          fetchOverview();
          fetchAffiliates();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'affiliate_referrals' },
        () => {
          fetchOverview();
          fetchAffiliates();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'affiliate_commissions' },
        () => {
          fetchOverview();
          fetchCommissions();
          fetchAffiliates();
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [token, fetchOverview, fetchAffiliates, fetchCommissions]);

  // Bulk Delete state & actions
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [isEvaluatingBulkDelete, setIsEvaluatingBulkDelete] = useState(false);
  const [isExecutingBulkDelete, setIsExecutingBulkDelete] = useState(false);
  const [bulkDeleteEvaluation, setBulkDeleteEvaluation] = useState<{
    eligibleCount: number;
    blockedCount: number;
    evaluations: any[];
  } | null>(null);

  const openBulkDeleteModal = async () => {
    if (selectedAffiliateIds.length === 0) return;
    setBulkDeleteModalOpen(true);
    setIsEvaluatingBulkDelete(true);
    setBulkDeleteEvaluation(null);

    try {
      const res = await fetch('/api/portal/admin/affiliates/check-deletion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ affiliateIds: selectedAffiliateIds }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBulkDeleteEvaluation({
          eligibleCount: data.eligibleCount || 0,
          blockedCount: data.blockedCount || 0,
          evaluations: data.evaluations || [],
        });
      }
    } catch (err) {
      console.warn('Error checking bulk deletion eligibility:', err);
    } finally {
      setIsEvaluatingBulkDelete(false);
    }
  };

  const confirmExecuteBulkDelete = async () => {
    if (selectedAffiliateIds.length === 0) return;
    setIsExecutingBulkDelete(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch('/api/portal/admin/affiliates/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ affiliateIds: selectedAffiliateIds }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to execute bulk deletion.');
      }

      setBulkDeleteModalOpen(false);
      setSelectedAffiliateIds([]);
      let msg = `Permanently deleted ${data.deletedCount} partner(s).`;
      if (data.blockedCount > 0) {
        msg += ` (${data.blockedCount} partner(s) blocked to maintain financial audit integrity).`;
      }
      setSuccessNotice(msg);
      fetchOverview();
      fetchAffiliates();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error deleting selected partners.');
    } finally {
      setIsExecutingBulkDelete(false);
    }
  };

  // Bulk selection logic
  const handleToggleSelectAll = () => {
    if (selectedAffiliateIds.length === affiliates.length && affiliates.length > 0) {
      setSelectedAffiliateIds([]);
    } else {
      setSelectedAffiliateIds(affiliates.map((a) => a.id));
    }
  };

  const handleToggleSelectRow = (id: string) => {
    if (selectedAffiliateIds.includes(id)) {
      setSelectedAffiliateIds(selectedAffiliateIds.filter((item) => item !== id));
    } else {
      setSelectedAffiliateIds([...selectedAffiliateIds, id]);
    }
  };

  const handleExecuteBulkStatusUpdate = async (
    status: 'Approved' | 'Rejected' | 'Suspended' | 'Archived',
    notes?: string
  ) => {
    if (selectedAffiliateIds.length === 0) return;
    setIsExecutingBulk(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch('/api/portal/admin/affiliates/bulk-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          affiliateIds: selectedAffiliateIds,
          status,
          reviewNotes: notes?.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update partner statuses in bulk.');
      }

      setSuccessNotice(`Updated ${data.updatedCount} partner(s) to status '${status}'.`);
      setSelectedAffiliateIds([]);
      setBulkNotesModalOpen(false);
      setBulkNotesInput('');
      fetchAffiliates();
      fetchOverview();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error processing bulk action.');
    } finally {
      setIsExecutingBulk(false);
    }
  };

  const handleExportData = async () => {
    if (!token) {
      setErrorNotice('Your administrator session has expired. Sign in again before exporting.');
      return;
    }
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.append('search', searchQuery.trim());
    if (statusFilter !== 'All') params.append('status', statusFilter);
    try {
      setErrorNotice(null);
      const response = await fetch(`/api/portal/admin/affiliates/export?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || `Affiliate export failed (HTTP ${response.status}).`);
      }
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('text/csv')) {
        throw new Error('The server did not return a CSV file. Please retry or contact support.');
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = 'avio-affiliates.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err: any) {
      setErrorNotice(err.message || 'Unable to export affiliate data.');
    }
  };

  const openAffiliateDetail = async (
    aff: AffiliateItem,
    defaultTab: 'overview' | 'referrals' | 'commissions' | 'payouts' | 'followups' | 'audit' = 'overview'
  ) => {
    setSelectedAffiliate(aff);
    setDossierTab(defaultTab);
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
        setDetailCommissions(data.commissions || []);
        setDetailPayouts(data.payouts || []);
        if (data.affiliate) setSelectedAffiliate(data.affiliate);
      }
    } catch (err) {
      console.warn('Error fetching affiliate detail dossier:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleUpdateSingleStatus = async (
    affId: string,
    newStatus: 'Approved' | 'Rejected' | 'Suspended'
  ) => {
    setIsUpdatingStatus(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch(`/api/portal/admin/affiliates/${affId}/status`, {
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
        throw new Error(data.error || 'Failed to update partner status.');
      }

      setSuccessNotice(`Partner status updated to '${newStatus}'.`);
      if (selectedAffiliate && selectedAffiliate.id === affId) {
        setSelectedAffiliate(data.affiliate);
      }
      fetchAffiliates();
      fetchOverview();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error updating status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleArchiveSingle = async (affId: string) => {
    setIsUpdatingStatus(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch(`/api/portal/admin/affiliates/${affId}/archive`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to archive partner.');
      }

      setSuccessNotice('Partner archived successfully.');
      if (selectedAffiliate && selectedAffiliate.id === affId) {
        setSelectedAffiliate(data.affiliate);
      }
      fetchAffiliates();
      fetchOverview();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error archiving partner.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleRestoreSingle = async (affId: string) => {
    setIsUpdatingStatus(true);
    setSuccessNotice(null);
    setErrorNotice(null);

    try {
      const res = await fetch(`/api/portal/admin/affiliates/${affId}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to restore partner.');
      }

      setSuccessNotice('Archived partner restored successfully.');
      if (selectedAffiliate && selectedAffiliate.id === affId) {
        setSelectedAffiliate(data.affiliate);
      }
      fetchAffiliates();
      fetchOverview();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error restoring partner.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleDeleteSingle = async (aff: AffiliateItem) => {
    setDeleteTargetAffiliate(aff);
    setDeletionBlockedReason(null);
  };

  const confirmDeleteSingle = async () => {
    if (!deleteTargetAffiliate) return;
    setIsDeletingAffiliate(true);
    setDeletionBlockedReason(null);

    try {
      const res = await fetch(`/api/portal/admin/affiliates/${deleteTargetAffiliate.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setDeletionBlockedReason(data.error || 'Cannot delete affiliate due to linked records.');
        return;
      }

      setSuccessNotice(`Partner ${deleteTargetAffiliate.fullName} permanently deleted.`);
      if (selectedAffiliate?.id === deleteTargetAffiliate.id) {
        setSelectedAffiliate(null);
      }
      setDeleteTargetAffiliate(null);
      fetchAffiliates();
      fetchOverview();
    } catch (err: any) {
      setDeletionBlockedReason(err.message || 'Error deleting partner.');
    } finally {
      setIsDeletingAffiliate(false);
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
        body: JSON.stringify({ notes: editNotes.trim() }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save notes.');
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
      fetchAffiliates();
    } catch (err: any) {
      setErrorNotice(err.message || 'Error updating commission.');
    } finally {
      setIsProcessingCommissionAction(false);
    }
  };

  // Payout runner actions
  const selectedAffiliateForPayout = affiliates.find((a) => a.id === selectedPayoutAffiliateId);
  const payoutBankDetails = selectedAffiliateForPayout?.payoutDetails;
  const hasVerifiedPayoutBankDetails = Boolean(
    payoutBankDetails?.bankName?.trim() &&
    payoutBankDetails?.accountHolder?.trim() &&
    payoutBankDetails?.branchCode?.trim() &&
    payoutBankDetails?.accountNumberMasked?.trim() &&
    payoutBankDetails.accountNumberMasked !== '••••••••'
  );
  const eligibleCommissionsForSelectedAffiliate = commissions.filter(
    (c) => c.affiliateId === selectedPayoutAffiliateId && c.status === 'Approved'
  );

  const totalSelectedPayoutCents = eligibleCommissionsForSelectedAffiliate
    .filter((c) => selectedCommissionIds.includes(c.id))
    .reduce((sum, c) => sum + c.commissionAmountCents, 0);
  const pendingClawbackCents = Math.max(0, Number(selectedAffiliateForPayout?.pendingClawbackCents || 0));
  const payoutPreview = calculateAffiliatePayoutPreview(
    totalSelectedPayoutCents,
    pendingClawbackCents,
    settings.minPayoutThresholdCents,
  );
  const netSelectedPayoutCents = payoutPreview.netPayoutCents;
  const netPayoutMeetsMinimum = payoutPreview.meetsMinimum;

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
    if (!hasVerifiedPayoutBankDetails) {
      setErrorNotice('Complete and verified EFT banking details are required before recording a payout.');
      return;
    }
    if (netSelectedPayoutCents <= 0) {
      setErrorNotice('Pending clawbacks fully offset the selected commissions. No positive EFT payout is available.');
      return;
    }
    if (!netPayoutMeetsMinimum) {
      setErrorNotice(`Net payout is below the minimum threshold of R ${(settings.minPayoutThresholdCents / 100).toFixed(2)}.`);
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

  const copyToClipboard = (text: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedLink(text);
      setTimeout(() => setCopiedLink(null), 2000);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Approved':
        return (
          <Badge tone="success" size="sm" dot>
            Approved
          </Badge>
        );
      case 'Pending':
        return (
          <Badge tone="warning" size="sm" dot>
            Pending Review
          </Badge>
        );
      case 'Paid':
        return (
          <Badge tone="info" size="sm">
            Paid
          </Badge>
        );
      case 'Rejected':
      case 'Disputed':
        return (
          <Badge tone="danger" size="sm">
            {status}
          </Badge>
        );
      case 'Reversed':
        return (
          <Badge tone="neutral" size="sm">
            Reversed
          </Badge>
        );
      case 'Suspended':
        return (
          <Badge tone="accent" size="sm">
            Suspended
          </Badge>
        );
      case 'Archived':
        return (
          <Badge tone="neutral" size="sm">
            Archived
          </Badge>
        );
      default:
        return (
          <Badge tone="neutral" size="sm">
            {status}
          </Badge>
        );
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Overview Metrics Banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard
          label="Active Partners"
          value={overview.activeAffiliates}
          hint={`${overview.pendingApplications} pending review`}
          icon={<ShieldCheck className="w-4 h-4" />}
        />
        <MetricCard
          label="Attributed Revenue"
          value={`R ${(overview.totalRevenueAttributedCents / 100).toLocaleString(undefined, {
            minimumFractionDigits: 2,
          })}`}
          hint="Net qualifying payments"
          icon={<TrendingUp className="w-4 h-4" />}
        />
        <MetricCard
          label="Approved Unpaid"
          value={`R ${(overview.approvedCommissionCents / 100).toLocaleString(undefined, {
            minimumFractionDigits: 2,
          })}`}
          tone="warning"
          hint="Awaiting EFT payout"
          icon={<Clock className="w-4 h-4" />}
        />
        <MetricCard
          label="Total Paid Out"
          value={`R ${(overview.totalPaidOutCents / 100).toLocaleString(undefined, {
            minimumFractionDigits: 2,
          })}`}
          tone="success"
          hint="Settled via manual EFT"
          icon={<DollarSign className="w-4 h-4" />}
        />
      </div>

      {successNotice && (
        <NoticeBanner
          tone="success"
          message={successNotice}
          onDismiss={() => setSuccessNotice(null)}
        />
      )}
      {errorNotice && <ErrorBanner message={errorNotice} />}

      {/* Primary Subnavigation Tab Switcher */}
      <Tabs
        variant="underline"
        ariaLabel="Affiliate programme sections"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'partners',
            label: 'Partners & Applications',
            count: overview.pendingApplications > 0 ? overview.pendingApplications : undefined,
            icon: <UserCheck className="w-3.5 h-3.5" />,
          },
          {
            id: 'commissions',
            label: 'Commissions Ledger',
            icon: <Percent className="w-3.5 h-3.5" />,
          },
          {
            id: 'payouts',
            label: 'EFT Payouts Runner',
            icon: <CreditCard className="w-3.5 h-3.5" />,
          },
          {
            id: 'settings',
            label: 'Programme Settings',
            icon: <Settings className="w-3.5 h-3.5" />,
          },
        ]}
      />

      {/* TAB 1: PARTNERS & APPLICATIONS */}
      {activeTab === 'partners' && (
        <div className="flex flex-col gap-4">
          {selectedAffiliateIds.length > 0 && (
            <Card
              padding="sm"
              className="bg-[#111214] dark:bg-[#181B22] text-white border-[var(--portal-border-strong)] flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <Badge tone="neutral" size="md" className="bg-white/10 text-white border-white/15">
                  {selectedAffiliateIds.length} partner
                  {selectedAffiliateIds.length > 1 ? 's' : ''} selected
                </Badge>
                <button
                  type="button"
                  onClick={() => setSelectedAffiliateIds([])}
                  className="text-xs text-white/75 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Deselect All
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  onClick={() => handleExecuteBulkStatusUpdate('Approved')}
                >
                  Approve Selected
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<XCircle className="w-3.5 h-3.5" />}
                  onClick={() => setBulkNotesModalOpen(true)}
                >
                  Reject Selected
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Ban className="w-3.5 h-3.5" />}
                  onClick={() => handleExecuteBulkStatusUpdate('Suspended')}
                >
                  Suspend Selected
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Archive className="w-3.5 h-3.5" />}
                  onClick={() => handleExecuteBulkStatusUpdate('Archived')}
                >
                  Archive Selected
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={openBulkDeleteModal}
                >
                  Delete Permanently
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  onClick={handleExportData}
                >
                  Export Selected
                </Button>
              </div>
            </Card>
          )}

          {/* Filter Bar */}
          <Card
            padding="sm"
            className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3"
          >
            <Tabs
              variant="segmented"
              ariaLabel="Filter affiliate partners by status"
              value={statusFilter}
              onChange={setStatusFilter}
              items={[
                { id: 'All', label: 'All' },
                {
                  id: 'Pending',
                  label: 'Pending',
                  count: overview.pendingApplications > 0 ? overview.pendingApplications : undefined,
                },
                { id: 'Approved', label: 'Approved' },
                { id: 'Rejected', label: 'Rejected' },
                { id: 'Suspended', label: 'Suspended' },
                { id: 'Archived', label: 'Archived' },
              ]}
            />

            <div className="flex items-center gap-2">
              <div className="flex-1 sm:w-64">
                <SearchInput
                  placeholder="Search name, email, code..."
                  value={searchQuery}
                  onChange={setSearchQuery}
                />
              </div>
              <Button
                variant="secondary"
                size="icon"
                onClick={handleExportData}
                title="Export Data CSV"
                aria-label="Export Data CSV"
              >
                <Download className="w-4 h-4" />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                onClick={() => void fetchAffiliates()}
                title="Refresh List"
                aria-label="Refresh List"
              >
                <RefreshCw className="w-4 h-4" />
              </Button>
            </div>
          </Card>

          {/* Partners Table / Mobile Cards */}
          {isLoadingPartners ? (
            <SkeletonTable rows={5} columns={5} />
          ) : (
            <Card padding="none" className="overflow-hidden">
              {affiliates.length === 0 ? (
                <EmptyState
                  icon={<UserCheck className="w-5 h-5" />}
                  title="No applications found"
                  description={
                    searchQuery
                      ? 'No affiliate applications matched your search terms.'
                      : 'No affiliate applications submitted under this status category yet.'
                  }
                />
              ) : (
                <>
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                          <th className="py-3 px-3 w-10 text-center">
                            <button
                              type="button"
                              onClick={handleToggleSelectAll}
                              className="text-[var(--portal-text-muted)] hover:text-[var(--portal-text)] cursor-pointer"
                              aria-label="Select all affiliates"
                            >
                              {selectedAffiliateIds.length === affiliates.length &&
                              affiliates.length > 0 ? (
                                <CheckSquare className="w-4 h-4 text-emerald-500" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </th>
                          <th className="py-3 px-4">Partner & Contact</th>
                          <th className="py-3 px-4">Channel & Code</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Performance</th>
                          <th className="py-3 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--portal-border)]">
                        {affiliates.map((aff) => {
                          const isSelected = selectedAffiliateIds.includes(aff.id);
                          return (
                            <tr
                              key={aff.id}
                              className={cn(
                                'hover:bg-[var(--portal-surface-hover)]/45 transition-colors',
                                isSelected && 'bg-[var(--portal-surface-subtle)]/70'
                              )}
                            >
                              <td className="py-3.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleSelectRow(aff.id)}
                                  className="text-[var(--portal-text-muted)] hover:text-[var(--portal-text)] cursor-pointer"
                                  aria-label={`Select ${aff.fullName}`}
                                >
                                  {isSelected ? (
                                    <CheckSquare className="w-4 h-4 text-emerald-500" />
                                  ) : (
                                    <Square className="w-4 h-4" />
                                  )}
                                </button>
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => openAffiliateDetail(aff, 'overview')}
                                    className="font-semibold text-sm hover:underline text-left cursor-pointer text-[var(--portal-text)]"
                                  >
                                    {aff.fullName}
                                  </button>
                                  {aff.businessName && (
                                    <Badge tone="neutral" size="sm">
                                      {aff.businessName}
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-[11px] text-[var(--portal-text-muted)] flex items-center gap-2 mt-0.5 font-mono">
                                  <span>{aff.email}</span>
                                  <span>·</span>
                                  <span>{aff.whatsapp}</span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-xs text-[var(--portal-text)]">
                                    {aff.promotionalPlatform}
                                  </span>
                                  <Badge tone="neutral" size="sm" className="font-mono font-bold">
                                    {aff.referralCode}
                                  </Badge>
                                </div>
                                {aff.promotionalUrl && (
                                  <a
                                    href={
                                      aff.promotionalUrl.startsWith('http')
                                        ? aff.promotionalUrl
                                        : `https://${aff.promotionalUrl}`
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[11px] text-[var(--portal-text-secondary)] hover:underline flex items-center gap-1 mt-0.5 truncate max-w-[200px]"
                                  >
                                    <span className="truncate">{aff.promotionalUrl}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                )}
                              </td>

                              <td className="py-3.5 px-4">{getStatusBadge(aff.status)}</td>

                              <td className="py-3.5 px-4 font-mono tabular-nums text-[11px]">
                                <div className="flex items-center gap-3">
                                  <div>
                                    <span className="text-[var(--portal-text-muted)]">Clicks: </span>
                                    <span className="font-semibold text-[var(--portal-text)]">
                                      {aff.clicksCount || 0}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[var(--portal-text-muted)]">Leads: </span>
                                    <span className="font-semibold text-[var(--portal-text)]">
                                      {aff.referralsCount || 0}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[var(--portal-text-muted)]">Won: </span>
                                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                      {aff.convertedCount || 0}
                                    </span>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-5 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    leftIcon={<Eye className="w-3.5 h-3.5" />}
                                    onClick={() => openAffiliateDetail(aff, 'overview')}
                                  >
                                    Dossier
                                  </Button>

                                  {aff.status === 'Pending' && (
                                    <Button
                                      variant="primary"
                                      size="icon"
                                      onClick={() => handleUpdateSingleStatus(aff.id, 'Approved')}
                                      title="Approve Partner"
                                      aria-label={`Approve ${aff.fullName}`}
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                    </Button>
                                  )}

                                  {aff.status === 'Approved' && (
                                    <Button
                                      variant="secondary"
                                      size="icon"
                                      onClick={() => handleUpdateSingleStatus(aff.id, 'Suspended')}
                                      title="Suspend Partner"
                                      aria-label={`Suspend ${aff.fullName}`}
                                    >
                                      <Ban className="w-4 h-4" />
                                    </Button>
                                  )}

                                  {aff.status === 'Suspended' && (
                                    <Button
                                      variant="secondary"
                                      size="icon"
                                      onClick={() => handleUpdateSingleStatus(aff.id, 'Approved')}
                                      title="Reactivate Partner"
                                      aria-label={`Reactivate ${aff.fullName}`}
                                    >
                                      <RotateCcw className="w-4 h-4" />
                                    </Button>
                                  )}

                                  {aff.status !== 'Archived' ? (
                                    <Button
                                      variant="secondary"
                                      size="icon"
                                      onClick={() => handleArchiveSingle(aff.id)}
                                      title="Archive Partner"
                                      aria-label={`Archive ${aff.fullName}`}
                                    >
                                      <Archive className="w-4 h-4" />
                                    </Button>
                                  ) : (
                                    <Button
                                      variant="secondary"
                                      size="icon"
                                      onClick={() => handleRestoreSingle(aff.id)}
                                      title="Restore Partner"
                                      aria-label={`Restore ${aff.fullName}`}
                                    >
                                      <RotateCcw className="w-4 h-4" />
                                    </Button>
                                  )}

                                  <Button
                                    variant="danger"
                                    size="icon"
                                    onClick={() => handleDeleteSingle(aff)}
                                    title="Delete Partner"
                                    aria-label={`Delete ${aff.fullName}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Cards */}
                  <div className="lg:hidden divide-y divide-[var(--portal-border)]">
                    {affiliates.map((aff) => {
                      const isSelected = selectedAffiliateIds.includes(aff.id);
                      return (
                        <div key={aff.id} className="p-4 flex flex-col gap-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => handleToggleSelectRow(aff.id)}
                                className="mt-0.5 text-[var(--portal-text-muted)] cursor-pointer shrink-0"
                                aria-label={`Select ${aff.fullName}`}
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-emerald-500" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => openAffiliateDetail(aff, 'overview')}
                                  className="text-sm font-semibold text-[var(--portal-text)] hover:underline text-left truncate block"
                                >
                                  {aff.fullName}
                                </button>
                                <div className="text-[11px] font-mono text-[var(--portal-text-muted)] truncate">
                                  {aff.email} · {aff.referralCode}
                                </div>
                              </div>
                            </div>
                            {getStatusBadge(aff.status)}
                          </div>

                          <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums text-[var(--portal-text-secondary)]">
                            <span>Clicks: {aff.clicksCount || 0}</span>
                            <span>Leads: {aff.referralsCount || 0}</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Won: {aff.convertedCount || 0}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={<Eye className="w-3.5 h-3.5" />}
                              onClick={() => openAffiliateDetail(aff, 'overview')}
                            >
                              Dossier
                            </Button>
                            {aff.status === 'Pending' && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => handleUpdateSingleStatus(aff.id, 'Approved')}
                              >
                                Approve
                              </Button>
                            )}
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => handleDeleteSingle(aff)}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: COMMISSIONS LEDGER */}
      {activeTab === 'commissions' && (
        <div className="flex flex-col gap-4">
          <Card padding="sm" className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <Tabs
              variant="segmented"
              ariaLabel="Filter commissions by status"
              value={commissionStatusFilter}
              onChange={setCommissionStatusFilter}
              items={[
                { id: 'All', label: 'All' },
                { id: 'Pending', label: 'Pending' },
                { id: 'Approved', label: 'Approved' },
                { id: 'Paid', label: 'Paid' },
                { id: 'Disputed', label: 'Disputed' },
                { id: 'Reversed', label: 'Reversed' },
              ]}
            />

            <Button
              variant="secondary"
              size="icon"
              onClick={fetchCommissions}
              title="Refresh Commissions"
              aria-label="Refresh Commissions"
              className="self-end sm:self-auto"
            >
              <RefreshCw className="w-4 h-4" />
            </Button>
          </Card>

          {isLoadingCommissions ? (
            <SkeletonTable rows={5} columns={7} />
          ) : (
            <Card padding="none" className="overflow-hidden">
              {commissions.length === 0 ? (
                <EmptyState
                  icon={<Percent className="w-5 h-5" />}
                  title="No commissions recorded"
                  description="Commissions are automatically calculated on qualifying client payments excluding VAT."
                />
              ) : (
                <>
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                          <th className="py-3 px-5">Affiliate Partner</th>
                          <th className="py-3 px-4">Payment / Invoice</th>
                          <th className="py-3 px-4">Qualifying Net</th>
                          <th className="py-3 px-4">Rate</th>
                          <th className="py-3 px-4">Commission</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--portal-border)]">
                        {commissions.map((comm) => (
                          <tr
                            key={comm.id}
                            className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                          >
                            <td className="py-3.5 px-5">
                              <div className="font-semibold text-[var(--portal-text)]">
                                {comm.affiliateName || 'Partner'}
                              </div>
                              <div className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                                {comm.affiliateEmail}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-[var(--portal-text)]">
                              <div>
                                R{' '}
                                {(comm.paymentAmountCents / 100).toLocaleString(undefined, {
                                  minimumFractionDigits: 2,
                                })}{' '}
                                incl. VAT
                              </div>
                              <div className="text-[var(--portal-text-muted)]">
                                {comm.paymentId ? `Pay #${comm.paymentId.slice(0, 8)}` : 'Initial'}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-[var(--portal-text)]">
                              R{' '}
                              {(comm.qualifyingAmountCents / 100).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                              })}
                              <div className="text-[10px] text-[var(--portal-text-muted)]">
                                Excl. {comm.vatRatePercent}% VAT
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] font-semibold text-[var(--portal-text)]">
                              {comm.commissionRatePercent}%
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              R{' '}
                              {(comm.commissionAmountCents / 100).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                              })}
                            </td>
                            <td className="py-3.5 px-4">
                              {getStatusBadge(comm.status)}
                              {comm.disputeReason && (
                                <div
                                  className="text-[10px] text-rose-600 dark:text-rose-400 mt-1 max-w-[160px] truncate"
                                  title={comm.disputeReason}
                                >
                                  {comm.disputeReason}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] whitespace-nowrap">
                              {new Date(comm.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {comm.status === 'Pending' && (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() =>
                                      handleCommissionStatusChange(comm.id, 'Approved')
                                    }
                                  >
                                    Approve
                                  </Button>
                                )}
                                {comm.status !== 'Paid' && comm.status !== 'Reversed' && (
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedCommissionForAction(comm);
                                      setCommissionActionModal('dispute');
                                    }}
                                  >
                                    Reject
                                  </Button>
                                )}
                                {comm.status === 'Approved' && (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedCommissionForAction(comm);
                                      setCommissionActionModal('reverse');
                                    }}
                                  >
                                    Reverse
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Cards */}
                  <div className="lg:hidden divide-y divide-[var(--portal-border)]">
                    {commissions.map((comm) => (
                      <div key={comm.id} className="p-4 flex flex-col gap-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-[var(--portal-text)]">
                              {comm.affiliateName || 'Partner'}
                            </div>
                            <div className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                              {comm.affiliateEmail}
                            </div>
                          </div>
                          {getStatusBadge(comm.status)}
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[var(--portal-text-secondary)]">
                            Net R {(comm.qualifyingAmountCents / 100).toLocaleString()} ({comm.commissionRatePercent}%)
                          </span>
                          <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            R{' '}
                            {(comm.commissionAmountCents / 100).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                            })}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {comm.status === 'Pending' && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleCommissionStatusChange(comm.id, 'Approved')}
                            >
                              Approve
                            </Button>
                          )}
                          {comm.status !== 'Paid' && comm.status !== 'Reversed' && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => {
                                setSelectedCommissionForAction(comm);
                                setCommissionActionModal('dispute');
                              }}
                            >
                              Reject
                            </Button>
                          )}
                          {comm.status === 'Approved' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setSelectedCommissionForAction(comm);
                                setCommissionActionModal('reverse');
                              }}
                            >
                              Reverse
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: EFT PAYOUTS RUNNER */}
      {activeTab === 'payouts' && (
        <Card padding="lg" className="flex flex-col gap-6">
          <div>
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[var(--portal-text-muted)]" />
              <CardTitle>Manual South African EFT Payout Runner</CardTitle>
            </div>
            <CardDescription className="mt-1 max-w-2xl">
              Select an approved affiliate partner to view their unpaid approved commissions. Confirm their South African EFT banking details, select line items to settle, enter the bank payment confirmation reference, and record the payout atomically.
            </CardDescription>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] px-3 py-2">
            <p className="text-[11px] text-[var(--portal-text-secondary)]">
              Refresh before arranging an EFT so the net amount includes the latest commission reversals and clawbacks.
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={isLoadingPartners || isLoadingCommissions}
              isLoading={isLoadingPartners || isLoadingCommissions}
              onClick={() => {
                void fetchOverview();
                void fetchAffiliates();
                void fetchCommissions();
              }}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh payout data
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Select Affiliate Partner">
              <Select
                value={selectedPayoutAffiliateId}
                onChange={(e) => {
                  setSelectedPayoutAffiliateId(e.target.value);
                  setSelectedCommissionIds([]);
                }}
              >
                <option value="">-- Choose an approved partner --</option>
                {affiliates
                  .filter((a) => a.status === 'Approved')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.email}) - {a.referralCode}
                    </option>
                  ))}
              </Select>
            </Field>

            <Field label="EFT Banking Details (POPIA Compliant)">
              {selectedAffiliateForPayout ? (
                selectedAffiliateForPayout.payoutDetails?.bankName ? (
                  <Card surface="subtle" padding="sm" className="text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--portal-text)]">
                        {selectedAffiliateForPayout.payoutDetails.bankName}
                      </span>
                      <Badge tone="success" size="sm" className="font-mono">
                        {selectedAffiliateForPayout.payoutDetails.accountType}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-[var(--portal-text-secondary)] flex items-center justify-between">
                      <span>Holder: {selectedAffiliateForPayout.payoutDetails.accountHolder}</span>
                      <span>Branch: {selectedAffiliateForPayout.payoutDetails.branchCode}</span>
                    </div>
                    <div className="font-mono text-xs text-[var(--portal-text)] pt-0.5">
                      Acc:{' '}
                      {selectedAffiliateForPayout.payoutDetails.accountNumberMasked ||
                        selectedAffiliateForPayout.payoutDetails.accountNumber}
                    </div>
                  </Card>
                ) : (
                  <NoticeBanner
                    tone="warning"
                    message="Partner has not yet saved EFT banking details in their portal."
                  />
                )
              ) : (
                <Card surface="subtle" padding="sm" className="text-xs text-[var(--portal-text-muted)]">
                  Select a partner above to verify bank credentials.
                </Card>
              )}
            </Field>
          </div>

          {selectedPayoutAffiliateId && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Eligible Approved Commissions ({eligibleCommissionsForSelectedAffiliate.length})
                </h4>
                {eligibleCommissionsForSelectedAffiliate.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleToggleSelectAllCommissions}
                    leftIcon={
                      selectedCommissionIds.length ===
                      eligibleCommissionsForSelectedAffiliate.length ? (
                        <Square className="w-3.5 h-3.5" />
                      ) : (
                        <CheckSquare className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    {selectedCommissionIds.length ===
                    eligibleCommissionsForSelectedAffiliate.length
                      ? 'Deselect All'
                      : 'Select All'}
                  </Button>
                )}
              </div>

              {eligibleCommissionsForSelectedAffiliate.length === 0 ? (
                <Card surface="subtle" padding="md" className="text-xs text-[var(--portal-text-muted)] text-center">
                  This partner has no approved unpaid commissions at this time. Commissions must be approved in the Commissions Ledger first.
                </Card>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {eligibleCommissionsForSelectedAffiliate.map((comm) => {
                    const isSelected = selectedCommissionIds.includes(comm.id);
                    return (
                      <button
                        key={comm.id}
                        type="button"
                        onClick={() => handleToggleSelectCommission(comm.id)}
                        className={cn(
                          'w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-colors',
                          isSelected
                            ? 'bg-[var(--portal-surface-subtle)] border-[var(--portal-border-strong)] border-l-2 border-l-[var(--portal-accent)]'
                            : 'bg-[var(--portal-surface)] border-[var(--portal-border)] hover:bg-[var(--portal-surface-hover)]/45'
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-[var(--portal-text)]">
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Square className="w-4 h-4 text-[var(--portal-text-muted)]" />
                            )}
                          </span>
                          <div>
                            <div className="font-semibold text-[var(--portal-text)]">
                              Commission on Payment R{' '}
                              {(comm.paymentAmountCents / 100).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                              })}
                            </div>
                            <div className="text-[11px] text-[var(--portal-text-muted)] font-mono">
                              Approved on{' '}
                              {comm.approvedAt
                                ? new Date(comm.approvedAt).toLocaleDateString()
                                : 'N/A'}{' '}
                              · ID: {comm.id.slice(0, 8)}
                            </div>
                          </div>
                        </div>
                        <div className="font-mono tabular-nums font-bold text-sm text-emerald-600 dark:text-emerald-400">
                          R{' '}
                          {(comm.commissionAmountCents / 100).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-4 border-t border-[var(--portal-border)] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field
                    label="Bank Payment Reference"
                    required
                    hint="The official bank statement transaction reference provided during the bank EFT transfer."
                  >
                    <Input
                      type="text"
                      placeholder="e.g. AVIO-EFT-202611-001"
                      value={bankReferenceInput}
                      onChange={(e) => setBankReferenceInput(e.target.value)}
                      className="font-mono"
                    />
                  </Field>

                  <Field label="Internal Accounting Notes (Optional)">
                    <Input
                      type="text"
                      placeholder="e.g. Monthly Affiliate EFT Settlement"
                      value={payoutNotesInput}
                      onChange={(e) => setPayoutNotesInput(e.target.value)}
                    />
                  </Field>
                </div>

                <Card
                  surface="subtle"
                  padding="sm"
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)]">
                      EFT payout reconciliation
                    </div>
                    <div className="flex items-center justify-between gap-6 text-xs text-[var(--portal-text-secondary)]">
                      <span>Gross selected commissions</span>
                      <span className="font-mono tabular-nums">R {(totalSelectedPayoutCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                    {pendingClawbackCents > 0 && (
                      <div className="flex items-center justify-between gap-6 text-xs text-amber-700 dark:text-amber-400">
                        <span>Pending clawback offset</span>
                        <span className="font-mono tabular-nums">−R {(pendingClawbackCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-6 pt-1">
                      <span className="text-xs font-semibold text-[var(--portal-text)]">Net EFT payout</span>
                      <span className={cn(
                        'text-2xl font-bold font-mono tabular-nums',
                        netSelectedPayoutCents > 0 && netPayoutMeetsMinimum
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      )}>
                        R {Math.max(0, netSelectedPayoutCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--portal-text-secondary)]">
                      {selectedCommissionIds.length} commission item(s) selected · Minimum R {(settings.minPayoutThresholdCents / 100).toFixed(2)}
                    </div>
                    {selectedCommissionIds.length > 0 && netSelectedPayoutCents <= 0 && (
                      <NoticeBanner tone="warning" message="Pending clawbacks fully offset the selected commissions. No payout can be recorded." />
                    )}
                    {selectedCommissionIds.length > 0 && netSelectedPayoutCents > 0 && !netPayoutMeetsMinimum && (
                      <NoticeBanner tone="warning" message="Net payout is below the configured minimum threshold." />
                    )}
                  </div>

                  <Button
                    variant="primary"
                    size="lg"
                    isLoading={isExecutingPayout}
                    disabled={
                      isExecutingPayout ||
                      selectedCommissionIds.length === 0 ||
                      !hasVerifiedPayoutBankDetails ||
                      netSelectedPayoutCents <= 0 ||
                      !netPayoutMeetsMinimum ||
                      !bankReferenceInput.trim()
                    }
                    onClick={handleExecutePayout}
                    leftIcon={<CheckCircle2 className="w-4 h-4" />}
                  >
                    {isExecutingPayout ? 'Recording Payout...' : 'Record EFT Settlement'}
                  </Button>
                </Card>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: PROGRAMME SETTINGS */}
      {activeTab === 'settings' && (
        <div className="max-w-2xl">
          {isLoadingSettings ? (
            <SkeletonCard rows={4} />
          ) : (
            <Card padding="lg">
              <form onSubmit={handleSaveSettings} className="space-y-5">
                <div>
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-[var(--portal-text-muted)]" />
                    <CardTitle>Affiliate Programme Policy & Settings</CardTitle>
                  </div>
                  <CardDescription className="mt-1">
                    Configure global affiliate programme rates and attribution rules. Changes are audited server-side.
                  </CardDescription>
                </div>

                <label className="p-4 rounded-lg bg-[var(--portal-surface-subtle)] border border-[var(--portal-border)] flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-[var(--portal-text)]">
                      Affiliate Programme Status
                    </div>
                    <div className="text-[11px] text-[var(--portal-text-secondary)]">
                      When disabled, new referral link clicks and attribution cookie drops are paused.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.programmeEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, programmeEnabled: e.target.checked })
                    }
                    className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
                  />
                </label>

                <Field
                  label="Standard Commission Rate (%)"
                  hint="Applied to qualifying invoice payments excluding applicable VAT. Default: 20%."
                >
                  <Input
                    type="number"
                    min="1"
                    max="50"
                    step="1"
                    value={settings.commissionRatePercent}
                    onChange={(e) =>
                      setSettings({ ...settings, commissionRatePercent: Number(e.target.value) })
                    }
                    className="w-36 font-mono tabular-nums"
                  />
                </Field>

                <Field
                  label="Attribution Window (Days)"
                  hint="Referral cookie attribution duration from first visitor link click. Default: 30 days."
                >
                  <Input
                    type="number"
                    min="1"
                    max="365"
                    step="1"
                    value={settings.attributionWindowDays}
                    onChange={(e) =>
                      setSettings({ ...settings, attributionWindowDays: Number(e.target.value) })
                    }
                    className="w-36 font-mono tabular-nums"
                  />
                </Field>

                <div className="pt-2 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    isLoading={isSavingSettings}
                    leftIcon={<Check className="w-4 h-4" />}
                  >
                    {isSavingSettings ? 'Saving Settings...' : 'Save Programme Settings'}
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>
      )}

      {/* MODAL: DETAILED AFFILIATE PROFILE & DOSSIER */}
      <Modal
        open={Boolean(selectedAffiliate)}
        onClose={() => setSelectedAffiliate(null)}
        size="lg"
        title={
          selectedAffiliate ? (
            <div className="flex items-center gap-2.5 flex-wrap">
              <span>{selectedAffiliate.fullName}</span>
              {selectedAffiliate.businessName && (
                <span className="text-xs font-normal text-[var(--portal-text-muted)]">
                  ({selectedAffiliate.businessName})
                </span>
              )}
              {getStatusBadge(selectedAffiliate.status)}
            </div>
          ) : (
            ''
          )
        }
        description={
          selectedAffiliate ? (
            <span className="font-mono text-[11px]">
              Partner Dossier · {selectedAffiliate.referralCode}
            </span>
          ) : undefined
        }
        footer={
          selectedAffiliate ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex flex-wrap items-center gap-2">
                {selectedAffiliate.status !== 'Approved' && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isUpdatingStatus}
                    onClick={() => handleUpdateSingleStatus(selectedAffiliate.id, 'Approved')}
                  >
                    Approve
                  </Button>
                )}
                {selectedAffiliate.status === 'Approved' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isUpdatingStatus}
                    onClick={() => handleUpdateSingleStatus(selectedAffiliate.id, 'Suspended')}
                  >
                    Suspend
                  </Button>
                )}
                {selectedAffiliate.status !== 'Archived' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isUpdatingStatus}
                    onClick={() => handleArchiveSingle(selectedAffiliate.id)}
                  >
                    Archive
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isUpdatingStatus}
                    onClick={() => handleRestoreSingle(selectedAffiliate.id)}
                  >
                    Restore
                  </Button>
                )}
              </div>
              <Button variant="secondary" size="sm" onClick={() => setSelectedAffiliate(null)}>
                Close
              </Button>
            </div>
          ) : undefined
        }
      >
        {selectedAffiliate && (
          <div className="flex flex-col gap-5">
            <Tabs
              variant="underline"
              ariaLabel="Partner dossier tabs"
              value={dossierTab}
              onChange={setDossierTab}
              items={[
                { id: 'overview', label: 'Overview & Application' },
                { id: 'referrals', label: 'Referral Pipeline', count: detailReferrals.length },
                { id: 'commissions', label: 'Commissions', count: detailCommissions.length },
                { id: 'payouts', label: 'Payout Info & Bank' },
                { id: 'followups', label: 'Follow-ups' },
                { id: 'audit', label: 'Audit Trail' },
              ]}
            />

            {dossierTab === 'overview' && (
              <div className="space-y-5">
                <Card surface="subtle" padding="sm">
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <dt className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)]">
                        Email Address
                      </dt>
                      <dd className="font-semibold text-[var(--portal-text)] mt-0.5 break-all">
                        {selectedAffiliate.email}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)]">
                        WhatsApp / Phone
                      </dt>
                      <dd className="font-semibold text-[var(--portal-text)] mt-0.5">
                        {selectedAffiliate.whatsapp}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)]">
                        Country
                      </dt>
                      <dd className="font-semibold text-[var(--portal-text)] mt-0.5">
                        {selectedAffiliate.country}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)]">
                        Referral Code
                      </dt>
                      <dd className="font-mono font-bold text-[var(--portal-text)] mt-0.5">
                        {selectedAffiliate.referralCode}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)]">
                        Audience Size
                      </dt>
                      <dd className="font-semibold text-[var(--portal-text)] mt-0.5">
                        {selectedAffiliate.audienceSize || 'Not specified'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)]">
                        Applied Date
                      </dt>
                      <dd className="font-mono tabular-nums text-[var(--portal-text)] mt-0.5">
                        {new Date(selectedAffiliate.createdAt).toLocaleDateString()}
                      </dd>
                    </div>
                  </dl>
                </Card>

                <div className="space-y-2">
                  <h4 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                    Promotional Channel
                  </h4>
                  <Card surface="subtle" padding="sm" className="text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--portal-text)]">
                        {selectedAffiliate.promotionalPlatform}
                      </span>
                      {selectedAffiliate.promotionalUrl && (
                        <a
                          href={
                            selectedAffiliate.promotionalUrl.startsWith('http')
                              ? selectedAffiliate.promotionalUrl
                              : `https://${selectedAffiliate.promotionalUrl}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="text-[var(--portal-text-secondary)] hover:underline flex items-center gap-1 font-mono"
                        >
                          <span>{selectedAffiliate.promotionalUrl}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                    {selectedAffiliate.audienceDescription && (
                      <p className="text-[var(--portal-text-secondary)] text-xs border-t border-[var(--portal-border)] pt-2">
                        <span className="font-semibold text-[var(--portal-text)]">Audience: </span>
                        {selectedAffiliate.audienceDescription}
                      </p>
                    )}
                    {selectedAffiliate.promotionStrategy && (
                      <p className="text-[var(--portal-text-secondary)] text-xs border-t border-[var(--portal-border)] pt-2">
                        <span className="font-semibold text-[var(--portal-text)]">Strategy: </span>
                        {selectedAffiliate.promotionStrategy}
                      </p>
                    )}
                  </Card>
                </div>

                <div className="space-y-2">
                  <Field label="Internal Operations Notes">
                    <Textarea
                      rows={3}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Record review notes..."
                    />
                  </Field>
                  <div className="flex justify-end">
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={isSavingNotes}
                      onClick={handleSaveNotes}
                    >
                      {isSavingNotes ? 'Saving...' : 'Save Internal Notes'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {dossierTab === 'referrals' && (
              <div className="space-y-4">
                <Card surface="subtle" padding="sm" className="space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                    Partner Referral Link
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="text"
                      readOnly
                      value={`https://www.aviocloud.space/?ref=${selectedAffiliate.referralCode}`}
                      className="flex-1 font-mono"
                    />
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() =>
                        copyToClipboard(
                          `https://www.aviocloud.space/?ref=${selectedAffiliate.referralCode}`
                        )
                      }
                    >
                      {copiedLink ===
                      `https://www.aviocloud.space/?ref=${selectedAffiliate.referralCode}`
                        ? 'Copied'
                        : 'Copy'}
                    </Button>
                  </div>
                </Card>

                <div className="space-y-2">
                  <h4 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                    Attributed Customer Inquiries & Leads ({detailReferrals.length})
                  </h4>
                  {detailReferrals.length === 0 ? (
                    <EmptyState
                      title="No client inquiries attributed yet"
                      description="Attributed referrals submitted through this partner's link will appear here."
                    />
                  ) : (
                    <div className="space-y-2">
                      {detailReferrals.map((ref) => (
                        <Card
                          key={ref.id}
                          surface="subtle"
                          padding="sm"
                          className="text-xs flex items-center justify-between"
                        >
                          <div>
                            <div className="font-semibold text-[var(--portal-text)]">
                              {ref.leadName || ref.maskedReference || 'Attributed Customer Inquiry'}
                            </div>
                            <div className="text-[11px] text-[var(--portal-text-muted)] font-mono mt-0.5">
                              Referred on {new Date(ref.referredAt).toLocaleDateString()}
                            </div>
                          </div>
                          <Badge tone="info" size="sm">
                            {ref.status}
                          </Badge>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {dossierTab === 'commissions' && (
              <div className="space-y-3">
                <h4 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Commission History ({detailCommissions.length})
                </h4>
                {detailCommissions.length === 0 ? (
                  <EmptyState
                    title="No commissions calculated yet"
                    description="Qualifying commissions appear here once referred clients settle invoices."
                  />
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {detailCommissions.map((comm) => (
                      <Card
                        key={comm.id}
                        surface="subtle"
                        padding="sm"
                        className="text-xs flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-[var(--portal-text)] font-mono tabular-nums">
                            R{' '}
                            {(comm.commissionAmountCents / 100).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                            })}{' '}
                            Net Commission
                          </div>
                          <div className="text-[11px] text-[var(--portal-text-muted)] font-mono mt-0.5">
                            Qualifying Net: R {(comm.qualifyingAmountCents / 100).toLocaleString()} (20% rate)
                          </div>
                        </div>
                        <div className="text-right">
                          {getStatusBadge(comm.status)}
                          <div className="text-[10px] text-[var(--portal-text-muted)] font-mono mt-1">
                            {new Date(comm.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {dossierTab === 'payouts' && (
              <div className="space-y-5">
                <Card surface="subtle" padding="sm" className="text-xs space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                    Saved EFT Banking Credentials (POPIA Compliant)
                  </div>
                  {selectedAffiliate.payoutDetails?.bankName ? (
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[var(--portal-text)]">
                          {selectedAffiliate.payoutDetails.bankName}
                        </span>
                        <Badge tone="success" size="sm" className="font-mono">
                          {selectedAffiliate.payoutDetails.accountType}
                        </Badge>
                      </div>
                      <div className="text-[var(--portal-text-secondary)] flex items-center justify-between">
                        <span>Holder: {selectedAffiliate.payoutDetails.accountHolder}</span>
                        <span>Branch Code: {selectedAffiliate.payoutDetails.branchCode}</span>
                      </div>
                      <div className="font-mono text-[var(--portal-text)] font-semibold pt-1">
                        Account Number:{' '}
                        {selectedAffiliate.payoutDetails.accountNumberMasked ||
                          selectedAffiliate.payoutDetails.accountNumber}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[var(--portal-text-muted)]">
                      No EFT banking details saved yet by partner.
                    </div>
                  )}
                </Card>

                <div className="space-y-3">
                  <h4 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                    EFT Payout History ({detailPayouts.length})
                  </h4>
                  {detailPayouts.length === 0 ? (
                    <EmptyState
                      title="No EFT payouts issued yet"
                      description="Completed manual EFT settlements for this partner appear here."
                    />
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {detailPayouts.map((p) => (
                        <Card
                          key={p.id}
                          surface="subtle"
                          padding="sm"
                          className="text-xs flex items-center justify-between"
                        >
                          <div>
                            <div className="font-semibold text-[var(--portal-text)] font-mono tabular-nums">
                              R{' '}
                              {(p.amountCents / 100).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                              })}
                            </div>
                            <div className="text-[11px] text-[var(--portal-text-muted)] font-mono mt-0.5">
                              Bank Ref: {p.bankReference} · {p.payoutReference}
                            </div>
                          </div>
                          <div className="text-right font-mono text-[11px] text-[var(--portal-text-muted)]">
                            {new Date(p.paidAt || p.createdAt).toLocaleDateString()}
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {dossierTab === 'followups' && (
              <RecordFollowupsPanel
                recordType="affiliate"
                recordId={selectedAffiliate.id}
                recordLabel={`${selectedAffiliate.fullName} (${selectedAffiliate.referralCode})`}
                defaultCategory="operations"
                title="Affiliate Partner Follow-ups & Reviews"
              />
            )}

            {dossierTab === 'audit' && (
              <div className="space-y-3">
                <h4 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Account Event Timeline
                </h4>
                <Card surface="subtle" padding="sm" className="space-y-3 text-xs">
                  <div className="flex items-start gap-3">
                    <span className="w-2 h-2 rounded-xs bg-sky-500 mt-1.5 shrink-0" />
                    <div>
                      <div className="font-semibold text-[var(--portal-text)]">
                        Application Submitted
                      </div>
                      <div className="text-[11px] text-[var(--portal-text-muted)] font-mono">
                        {new Date(selectedAffiliate.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {selectedAffiliate.approvedAt && (
                    <div className="flex items-start gap-3">
                      <span className="w-2 h-2 rounded-xs bg-emerald-500 mt-1.5 shrink-0" />
                      <div>
                        <div className="font-semibold text-[var(--portal-text)]">
                          Partner Application Approved
                        </div>
                        <div className="text-[11px] text-[var(--portal-text-muted)] font-mono">
                          {new Date(selectedAffiliate.approvedAt).toLocaleString()} by{' '}
                          {selectedAffiliate.approvedBy || 'Administrator'}
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedAffiliate.archived && (
                    <div className="flex items-start gap-3">
                      <span className="w-2 h-2 rounded-xs bg-[var(--portal-text-muted)] mt-1.5 shrink-0" />
                      <div>
                        <div className="font-semibold text-[var(--portal-text)]">
                          Account Archived
                        </div>
                        <div className="text-[11px] text-[var(--portal-text-muted)] font-mono">
                          {selectedAffiliate.archivedAt
                            ? new Date(selectedAffiliate.archivedAt).toLocaleString()
                            : 'Archived'}
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL: BULK REJECT NOTES */}
      <Modal
        open={bulkNotesModalOpen}
        onClose={() => {
          if (!isExecutingBulk) setBulkNotesModalOpen(false);
        }}
        preventClose={isExecutingBulk}
        size="sm"
        title="Bulk Reject Rationale"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setBulkNotesModalOpen(false)}
              disabled={isExecutingBulk}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={isExecutingBulk}
              onClick={() => handleExecuteBulkStatusUpdate('Rejected', bulkNotesInput)}
            >
              Confirm Bulk Rejection
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--portal-text-secondary)]">
            Optionally provide review notes for rejecting the selected {selectedAffiliateIds.length}{' '}
            partner application(s).
          </p>
          <Textarea
            rows={3}
            value={bulkNotesInput}
            onChange={(e) => setBulkNotesInput(e.target.value)}
            placeholder="e.g. Ineligible promotional channel / Incomplete application details."
          />
        </div>
      </Modal>

      {/* MODAL: DELETE AFFILIATE SAFETY GUARD */}
      <Modal
        open={Boolean(deleteTargetAffiliate)}
        onClose={() => {
          if (!isDeletingAffiliate) setDeleteTargetAffiliate(null);
        }}
        preventClose={isDeletingAffiliate}
        size="sm"
        title="Delete Partner Account"
        footer={
          deleteTargetAffiliate ? (
            deletionBlockedReason ? (
              <>
                <Button variant="secondary" onClick={() => setDeleteTargetAffiliate(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const affId = deleteTargetAffiliate.id;
                    setDeleteTargetAffiliate(null);
                    handleArchiveSingle(affId);
                  }}
                >
                  Archive Partner Instead
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="secondary"
                  onClick={() => setDeleteTargetAffiliate(null)}
                  disabled={isDeletingAffiliate}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  isLoading={isDeletingAffiliate}
                  onClick={confirmDeleteSingle}
                >
                  {isDeletingAffiliate ? 'Verifying & Deleting...' : 'Confirm Permanent Deletion'}
                </Button>
              </>
            )
          ) : undefined
        }
      >
        {deleteTargetAffiliate && (
          <div className="space-y-3">
            {deletionBlockedReason ? (
              <ErrorBanner message={deletionBlockedReason} />
            ) : (
              <>
                <p className="text-xs text-[var(--portal-text-secondary)]">
                  Are you sure you want to permanently delete partner{' '}
                  <strong className="text-[var(--portal-text)]">
                    {deleteTargetAffiliate.fullName}
                  </strong>{' '}
                  ({deleteTargetAffiliate.email})?
                </p>
                <p className="text-[11px] text-[var(--portal-text-muted)]">
                  This action will fail if linked referral, commission, or payout records exist to protect financial audit integrity.
                </p>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL: COMMISSION ACTION (DISPUTE / REVERSE) */}
      <Modal
        open={Boolean(commissionActionModal && selectedCommissionForAction)}
        onClose={() => {
          if (!isProcessingCommissionAction) {
            setCommissionActionModal(null);
            setSelectedCommissionForAction(null);
          }
        }}
        preventClose={isProcessingCommissionAction}
        size="sm"
        title={
          commissionActionModal === 'dispute' ? 'Reject / Dispute Commission' : 'Reverse Commission'
        }
        footer={
          selectedCommissionForAction ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setCommissionActionModal(null);
                  setSelectedCommissionForAction(null);
                }}
                disabled={isProcessingCommissionAction}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                isLoading={isProcessingCommissionAction}
                disabled={isProcessingCommissionAction || !disputeReasonInput.trim()}
                onClick={() =>
                  handleCommissionStatusChange(
                    selectedCommissionForAction.id,
                    commissionActionModal === 'dispute' ? 'Disputed' : 'Reversed',
                    disputeReasonInput.trim()
                  )
                }
              >
                Confirm Action
              </Button>
            </>
          ) : undefined
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--portal-text-secondary)]">
            {commissionActionModal === 'dispute'
              ? 'Provide the reason for rejecting or disputing this commission item.'
              : 'Reversing this commission will mark it as reversed.'}
          </p>
          <Field label="Reason / Note" required>
            <Textarea
              rows={3}
              value={disputeReasonInput}
              onChange={(e) => setDisputeReasonInput(e.target.value)}
              placeholder="e.g. Client requested a full refund."
            />
          </Field>
        </div>
      </Modal>

      {/* MODAL: BULK DELETE REVIEW & CONFIRMATION */}
      <Modal
        open={bulkDeleteModalOpen}
        onClose={() => {
          if (!isExecutingBulkDelete) setBulkDeleteModalOpen(false);
        }}
        preventClose={isExecutingBulkDelete}
        size="md"
        title="Bulk Permanent Deletion Review"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setBulkDeleteModalOpen(false)}
              disabled={isExecutingBulkDelete}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={isExecutingBulkDelete}
              disabled={
                isExecutingBulkDelete ||
                !bulkDeleteEvaluation ||
                bulkDeleteEvaluation.eligibleCount === 0
              }
              onClick={confirmExecuteBulkDelete}
            >
              {isExecutingBulkDelete
                ? 'Deleting...'
                : `Confirm Delete (${bulkDeleteEvaluation?.eligibleCount || 0} Eligible)`}
            </Button>
          </>
        }
      >
        {isEvaluatingBulkDelete ? (
          <SkeletonCard rows={3} />
        ) : bulkDeleteEvaluation ? (
          <div className="space-y-4">
            <Card surface="subtle" padding="sm" className="text-xs space-y-1">
              <div className="font-semibold text-[var(--portal-text)]">
                Selected Partners: {selectedAffiliateIds.length}
              </div>
              <div className="flex items-center gap-4 text-[11px]">
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  Eligible: {bulkDeleteEvaluation.eligibleCount}
                </span>
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  Blocked: {bulkDeleteEvaluation.blockedCount}
                </span>
              </div>
            </Card>

            {bulkDeleteEvaluation.blockedCount > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-medium uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
                  Blocked Partners (Financial History)
                </span>
                <div className="max-h-40 overflow-y-auto divide-y divide-[var(--portal-border)] border border-amber-500/25 rounded-lg bg-amber-500/5 p-2 text-xs">
                  {bulkDeleteEvaluation.evaluations
                    .filter((e) => !e.canDelete)
                    .map((item) => (
                      <div key={item.id} className="py-1.5 px-1 space-y-0.5">
                        <div className="font-semibold text-[var(--portal-text)]">
                          {item.name || item.id} ({item.email || 'No email'})
                        </div>
                        <div className="text-[11px] text-amber-700 dark:text-amber-300">
                          {item.reason}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {bulkDeleteEvaluation.eligibleCount > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                  Eligible for Permanent Deletion
                </span>
                <div className="max-h-32 overflow-y-auto divide-y divide-[var(--portal-border)] border border-emerald-500/25 rounded-lg bg-emerald-500/5 p-2 text-xs">
                  {bulkDeleteEvaluation.evaluations
                    .filter((e) => e.canDelete)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="py-1 px-1 flex items-center justify-between text-[var(--portal-text)]"
                      >
                        <span>
                          {item.name || item.id} ({item.email})
                        </span>
                        <Badge tone="success" size="sm">
                          Ready
                        </Badge>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <p className="text-[11px] text-[var(--portal-text-muted)] leading-relaxed">
              Permanent deletion completely removes partner accounts and associated test clicks/leads. Blocked accounts will be skipped to protect financial audit integrity.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
