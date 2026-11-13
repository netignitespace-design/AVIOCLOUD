import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import { supabase, isClientSupabaseConfigured } from '../lib/supabase';
import { RecordFollowupsPanel } from './components/RecordFollowupsPanel';
import {
  Search,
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
  MoreVertical,
  Eye,
  ChevronDown,
  Layers,
  History,
  FileSpreadsheet,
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
  status: 'Pending' | 'Approved' | 'Rejected' | 'Suspended' | 'Archived';
  archived?: boolean;
  archivedAt?: string;
  reviewNotes?: string;
  clicksCount?: number;
  referralsCount?: number;
  convertedCount?: number;
  approvedUnpaidCents?: number;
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
  const { isDark } = useTheme();
  const { getSearchParam } = useRouter();

  // Subtabs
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
  const [selectedAffiliateIds, setSelectedAffiliateIds] = useState<string[]>([]);
  
  // Single Affiliate Dossier Modal state
  const [selectedAffiliate, setSelectedAffiliate] = useState<AffiliateItem | null>(null);
  const [dossierTab, setDossierTab] = useState<'overview' | 'referrals' | 'commissions' | 'payouts' | 'followups' | 'audit'>('overview');
  const [detailReferrals, setDetailReferrals] = useState<any[]>([]);
  const [detailCommissions, setDetailCommissions] = useState<any[]>([]);
  const [detailPayouts, setDetailPayouts] = useState<any[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  
  // Review notes state
  const [editNotes, setEditNotes] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Bulk action modals & inputs
  const [bulkNotesModalOpen, setBulkNotesModalOpen] = useState(false);
  const [bulkActionTargetStatus, setBulkActionTargetStatus] = useState<'Approved' | 'Rejected' | 'Suspended' | 'Archived'>('Approved');
  const [bulkNotesInput, setBulkNotesInput] = useState('');
  const [isExecutingBulk, setIsExecutingBulk] = useState(false);

  // Deletion modal state
  const [deleteTargetAffiliate, setDeleteTargetAffiliate] = useState<AffiliateItem | null>(null);
  const [isDeletingAffiliate, setIsDeletingAffiliate] = useState(false);
  const [deletionBlockedReason, setDeletionBlockedReason] = useState<string | null>(null);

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
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  // Global notifications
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

  const deepLinkedAffiliateId = getSearchParam('affiliateId');
  useEffect(() => {
    if (deepLinkedAffiliateId && affiliates.length > 0 && !selectedAffiliate) {
      const matched = affiliates.find((a) => a.id === deepLinkedAffiliateId);
      if (matched) {
        openAffiliateDetail(matched, 'followups');
      }
    }
  }, [deepLinkedAffiliateId, affiliates]);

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
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [token]);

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

  const handleExecuteBulkStatusUpdate = async (status: 'Approved' | 'Rejected' | 'Suspended' | 'Archived', notes?: string) => {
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

  const handleExportData = () => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.append('search', searchQuery.trim());
    if (statusFilter !== 'All') params.append('status', statusFilter);

    window.open(`/api/portal/admin/affiliates/export?${params.toString()}`, '_blank');
  };

  const openAffiliateDetail = async (aff: AffiliateItem, defaultTab: 'overview' | 'referrals' | 'commissions' | 'payouts' | 'followups' | 'audit' = 'overview') => {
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

  const handleUpdateSingleStatus = async (affId: string, newStatus: 'Approved' | 'Rejected' | 'Suspended') => {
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
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            Approved
          </span>
        );
      case 'Pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Pending Review
          </span>
        );
      case 'Paid':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
            <Check className="w-3 h-3" />
            Paid
          </span>
        );
      case 'Rejected':
      case 'Disputed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
            <XCircle className="w-3 h-3" />
            {status}
          </span>
        );
      case 'Reversed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-500/10 text-neutral-600 dark:text-neutral-400 border border-neutral-500/20">
            <Ban className="w-3 h-3" />
            Reversed
          </span>
        );
      case 'Suspended':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
            <Ban className="w-3 h-3" />
            Suspended
          </span>
        );
      case 'Archived':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-500/10 text-neutral-500 dark:text-neutral-400 border border-neutral-500/20">
            <Archive className="w-3 h-3" />
            Archived
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-500/10 text-neutral-600 dark:text-neutral-400">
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
          {/* Floating / Sticky Bulk Action Toolbar */}
          {selectedAffiliateIds.length > 0 && (
            <div className="p-3 px-4 rounded-2xl bg-[#171717] dark:bg-[#1E1E1E] text-white shadow-lg flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-200 border border-[#303030]">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded-lg bg-[#303030] text-xs font-mono font-bold">
                  {selectedAffiliateIds.length} partner{selectedAffiliateIds.length > 1 ? 's' : ''} selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedAffiliateIds([])}
                  className="text-xs text-[#A3A3A3] hover:text-white underline cursor-pointer"
                >
                  Deselect All
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExecuteBulkStatusUpdate('Approved')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve Selected</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBulkActionTargetStatus('Rejected');
                    setBulkNotesModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-red-600/80 hover:bg-red-600 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject Selected</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExecuteBulkStatusUpdate('Suspended')}
                  className="px-3 py-1.5 rounded-xl bg-purple-600/80 hover:bg-purple-600 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Suspend Selected</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExecuteBulkStatusUpdate('Archived')}
                  className="px-3 py-1.5 rounded-xl bg-neutral-700 hover:bg-neutral-600 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive Selected</span>
                </button>

                <button
                  type="button"
                  onClick={openBulkDeleteModal}
                  className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Permanently</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportData}
                  className="px-3 py-1.5 rounded-xl border border-[#404040] hover:bg-[#303030] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Selected</span>
                </button>
              </div>
            </div>
          )}

          {/* Filter Bar */}
          <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Pending', 'Approved', 'Rejected', 'Suspended', 'Archived'] as const).map((tab) => (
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
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#858585]" />
                <input
                  type="text"
                  placeholder="Search name, email, code..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
                />
              </div>

              <button
                type="button"
                onClick={handleExportData}
                title="Export Data CSV"
                className="p-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#1E1E1E] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>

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

          {/* Compact Table */}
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
                      <th className="py-3 px-3 w-10 text-center">
                        <button
                          type="button"
                          onClick={handleToggleSelectAll}
                          className="text-[#858585] hover:text-[#171717] dark:hover:text-white cursor-pointer"
                        >
                          {selectedAffiliateIds.length === affiliates.length && affiliates.length > 0 ? (
                            <CheckSquare className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </th>
                      <th className="py-3 px-4 font-semibold">Partner & Contact</th>
                      <th className="py-3 px-4 font-semibold">Channel & Code</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold">Performance</th>
                      <th className="py-3 px-4 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E2E2] dark:divide-[#303030] text-[#171717] dark:text-[#F5F5F5]">
                    {affiliates.map((aff) => {
                      const isSelected = selectedAffiliateIds.includes(aff.id);
                      return (
                        <tr
                          key={aff.id}
                          className={`hover:bg-[#FAFAFA] dark:hover:bg-[#1A1A1A] transition-colors ${
                            isSelected ? 'bg-[#171717]/5 dark:bg-[#F5F5F5]/5' : ''
                          }`}
                        >
                          <td className="py-3.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleSelectRow(aff.id)}
                              className="text-[#858585] hover:text-[#171717] dark:hover:text-white cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-emerald-500" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openAffiliateDetail(aff, 'overview')}
                                className="font-semibold text-xs sm:text-sm hover:underline text-left cursor-pointer text-[#171717] dark:text-[#F5F5F5]"
                              >
                                {aff.fullName}
                              </button>
                              {aff.businessName && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#FAFAFA] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] text-[#858585]">
                                  {aff.businessName}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#858585] dark:text-[#737373] flex items-center gap-2 mt-0.5 font-mono">
                              <span>{aff.email}</span>
                              <span>·</span>
                              <span>{aff.whatsapp}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-xs text-[#171717] dark:text-[#F5F5F5]">
                                {aff.promotionalPlatform}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E2E2E2] dark:border-[#303030] font-mono font-bold text-[11px]">
                                {aff.referralCode}
                              </span>
                            </div>
                            {aff.promotionalUrl && (
                              <a
                                href={aff.promotionalUrl.startsWith('http') ? aff.promotionalUrl : `https://${aff.promotionalUrl}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 mt-0.5 truncate max-w-[180px]"
                              >
                                <span className="truncate">{aff.promotionalUrl}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            {getStatusBadge(aff.status)}
                          </td>

                          <td className="py-3.5 px-4 font-mono text-[11px]">
                            <div className="flex items-center gap-3">
                              <div>
                                <span className="text-[#858585]">Clicks: </span>
                                <span className="font-semibold">{aff.clicksCount || 0}</span>
                              </div>
                              <div>
                                <span className="text-[#858585]">Leads: </span>
                                <span className="font-semibold">{aff.referralsCount || 0}</span>
                              </div>
                              <div>
                                <span className="text-[#858585]">Won: </span>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                  {aff.convertedCount || 0}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openAffiliateDetail(aff, 'overview')}
                                title="View Dossier"
                                className="px-2.5 py-1.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#1E1E1E] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:bg-[#FAFAFA] dark:hover:bg-[#252525] transition-colors cursor-pointer flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#858585]" />
                                <span>Dossier</span>
                              </button>

                              {aff.status === 'Pending' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSingleStatus(aff.id, 'Approved')}
                                  title="Approve Partner"
                                  className="p-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              )}

                              {aff.status === 'Approved' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSingleStatus(aff.id, 'Suspended')}
                                  title="Suspend Partner"
                                  className="p-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 cursor-pointer"
                                >
                                  <Ban className="w-4 h-4" />
                                </button>
                              )}

                              {aff.status === 'Suspended' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSingleStatus(aff.id, 'Approved')}
                                  title="Reactivate Partner"
                                  className="p-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 cursor-pointer"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              )}

                              {aff.status !== 'Archived' ? (
                                <button
                                  type="button"
                                  onClick={() => handleArchiveSingle(aff.id)}
                                  title="Archive Partner"
                                  className="p-1.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-[#858585] hover:text-[#171717] dark:hover:text-white cursor-pointer"
                                >
                                  <Archive className="w-4 h-4" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRestoreSingle(aff.id)}
                                  title="Restore Partner"
                                  className="p-1.5 rounded-xl border border-blue-500/20 text-blue-600 hover:bg-blue-500/10 cursor-pointer"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDeleteSingle(aff)}
                                title="Delete Partner"
                                className="p-1.5 rounded-xl border border-red-500/20 text-red-600 hover:bg-red-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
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

      {/* MODAL: DETAILED AFFILIATE PROFILE & DOSSIER (5 TABS) */}
      {selectedAffiliate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-3xl max-h-[90vh] rounded-3xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-[#E2E2E2] dark:border-[#303030] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                    Partner Dossier
                  </span>
                  {getStatusBadge(selectedAffiliate.status)}
                </div>
                <h3 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5] mt-1 flex items-center gap-2">
                  <span>{selectedAffiliate.fullName}</span>
                  {selectedAffiliate.businessName && (
                    <span className="text-xs font-normal text-[#858585]">
                      ({selectedAffiliate.businessName})
                    </span>
                  )}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {selectedAffiliate.status !== 'Approved' && (
                  <button
                    type="button"
                    disabled={isUpdatingStatus}
                    onClick={() => handleUpdateSingleStatus(selectedAffiliate.id, 'Approved')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Approve
                  </button>
                )}

                {selectedAffiliate.status === 'Approved' && (
                  <button
                    type="button"
                    disabled={isUpdatingStatus}
                    onClick={() => handleUpdateSingleStatus(selectedAffiliate.id, 'Suspended')}
                    className="px-3 py-1.5 rounded-xl bg-purple-600/10 hover:bg-purple-600/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 text-xs font-semibold cursor-pointer"
                  >
                    Suspend
                  </button>
                )}

                {selectedAffiliate.status !== 'Archived' ? (
                  <button
                    type="button"
                    onClick={() => handleArchiveSingle(selectedAffiliate.id)}
                    className="px-3 py-1.5 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold text-[#858585] hover:text-[#171717] dark:hover:text-white cursor-pointer"
                  >
                    Archive
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRestoreSingle(selectedAffiliate.id)}
                    className="px-3 py-1.5 rounded-xl border border-blue-500/20 text-xs font-semibold text-blue-600 hover:bg-blue-500/10 cursor-pointer"
                  >
                    Restore
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedAffiliate(null)}
                  className="p-2 rounded-xl text-[#858585] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#FAFAFA] dark:hover:bg-[#1E1E1E] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Dossier Tabs */}
            <div className="flex border-b border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#1A1A1A] px-6 overflow-x-auto">
              <button
                type="button"
                onClick={() => setDossierTab('overview')}
                className={`py-3 px-4 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors cursor-pointer shrink-0 ${
                  dossierTab === 'overview'
                    ? 'border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
                    : 'border-transparent text-[#858585] hover:text-[#171717] dark:hover:text-white'
                }`}
              >
                Overview & Application
              </button>
              <button
                type="button"
                onClick={() => setDossierTab('referrals')}
                className={`py-3 px-4 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors cursor-pointer shrink-0 ${
                  dossierTab === 'referrals'
                    ? 'border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
                    : 'border-transparent text-[#858585] hover:text-[#171717] dark:hover:text-white'
                }`}
              >
                Referral Pipeline ({detailReferrals.length})
              </button>
              <button
                type="button"
                onClick={() => setDossierTab('commissions')}
                className={`py-3 px-4 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors cursor-pointer shrink-0 ${
                  dossierTab === 'commissions'
                    ? 'border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
                    : 'border-transparent text-[#858585] hover:text-[#171717] dark:hover:text-white'
                }`}
              >
                Commissions ({detailCommissions.length})
              </button>
              <button
                type="button"
                onClick={() => setDossierTab('payouts')}
                className={`py-3 px-4 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors cursor-pointer shrink-0 ${
                  dossierTab === 'payouts'
                    ? 'border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
                    : 'border-transparent text-[#858585] hover:text-[#171717] dark:hover:text-white'
                }`}
              >
                Payout Info & Bank
              </button>
              <button
                type="button"
                onClick={() => setDossierTab('followups')}
                className={`py-3 px-4 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors cursor-pointer shrink-0 ${
                  dossierTab === 'followups'
                    ? 'border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
                    : 'border-transparent text-[#858585] hover:text-[#171717] dark:hover:text-white'
                }`}
              >
                Follow-ups
              </button>
              <button
                type="button"
                onClick={() => setDossierTab('audit')}
                className={`py-3 px-4 text-xs font-semibold uppercase tracking-wider border-b-2 transition-colors cursor-pointer shrink-0 ${
                  dossierTab === 'audit'
                    ? 'border-[#171717] dark:border-[#F5F5F5] text-[#171717] dark:text-[#F5F5F5]'
                    : 'border-transparent text-[#858585] hover:text-[#171717] dark:hover:text-white'
                }`}
              >
                Audit Trail
              </button>
            </div>

            {/* Modal Body Tab Contents */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {dossierTab === 'overview' && (
                <div className="space-y-6">
                  {/* Contact & Profile Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs">
                    <div>
                      <span className="text-[#858585] text-[10px] font-mono uppercase block">Email Address</span>
                      <span className="font-semibold">{selectedAffiliate.email}</span>
                    </div>
                    <div>
                      <span className="text-[#858585] text-[10px] font-mono uppercase block">WhatsApp / Phone</span>
                      <span className="font-semibold">{selectedAffiliate.whatsapp}</span>
                    </div>
                    <div>
                      <span className="text-[#858585] text-[10px] font-mono uppercase block">Country</span>
                      <span className="font-semibold">{selectedAffiliate.country}</span>
                    </div>
                    <div>
                      <span className="text-[#858585] text-[10px] font-mono uppercase block">Referral Code</span>
                      <span className="font-mono font-bold text-[#171717] dark:text-[#F5F5F5]">
                        {selectedAffiliate.referralCode}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#858585] text-[10px] font-mono uppercase block">Audience Size</span>
                      <span className="font-semibold">{selectedAffiliate.audienceSize || 'Not specified'}</span>
                    </div>
                    <div>
                      <span className="text-[#858585] text-[10px] font-mono uppercase block">Applied Date</span>
                      <span className="font-mono">{new Date(selectedAffiliate.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>

                  {/* Promotional Details */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-mono uppercase font-bold text-[#858585]">Promotional Channel</h4>
                    <div className="p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{selectedAffiliate.promotionalPlatform}</span>
                        {selectedAffiliate.promotionalUrl && (
                          <a
                            href={selectedAffiliate.promotionalUrl.startsWith('http') ? selectedAffiliate.promotionalUrl : `https://${selectedAffiliate.promotionalUrl}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-mono"
                          >
                            <span>{selectedAffiliate.promotionalUrl}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      {selectedAffiliate.audienceDescription && (
                        <p className="text-[#666666] dark:text-[#A3A3A3] text-xs border-t border-[#E2E2E2] dark:border-[#303030] pt-2">
                          <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">Audience: </span>
                          {selectedAffiliate.audienceDescription}
                        </p>
                      )}
                      {selectedAffiliate.promotionStrategy && (
                        <p className="text-[#666666] dark:text-[#A3A3A3] text-xs border-t border-[#E2E2E2] dark:border-[#303030] pt-2">
                          <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">Strategy: </span>
                          {selectedAffiliate.promotionStrategy}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Review Notes */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-mono uppercase font-bold text-[#858585]">Internal Operations Notes</h4>
                    <textarea
                      rows={3}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Record review notes..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={isSavingNotes}
                        onClick={handleSaveNotes}
                        className="px-4 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold hover:bg-[#FAFAFA] dark:hover:bg-[#202020] cursor-pointer"
                      >
                        {isSavingNotes ? 'Saving...' : 'Save Internal Notes'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {dossierTab === 'referrals' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs space-y-2">
                    <div className="text-xs font-mono uppercase font-bold text-[#858585]">Partner Referral Link</div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={`https://www.aviocloud.space/?ref=${selectedAffiliate.referralCode}`}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => copyToClipboard(`https://www.aviocloud.space/?ref=${selectedAffiliate.referralCode}`, 'link')}
                        className="px-3 py-1.5 rounded-lg bg-[#171717] text-white dark:bg-[#F5F5F5] dark:text-[#090909] font-semibold text-xs cursor-pointer"
                      >
                        {copiedLink === `https://www.aviocloud.space/?ref=${selectedAffiliate.referralCode}` ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-mono uppercase font-bold text-[#858585]">
                      Attributed Customer Inquiries & Leads ({detailReferrals.length})
                    </h4>
                    {detailReferrals.length === 0 ? (
                      <div className="p-6 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#858585] text-center">
                        No client inquiries attributed to this partner yet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {detailReferrals.map((ref) => (
                          <div
                            key={ref.id}
                            className="p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs flex items-center justify-between"
                          >
                            <div>
                              <div className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                                {ref.leadName || ref.maskedReference || 'Attributed Customer Inquiry'}
                              </div>
                              <div className="text-[11px] text-[#858585] font-mono mt-0.5">
                                Referred on {new Date(ref.referredAt).toLocaleDateString()}
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                              {ref.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {dossierTab === 'commissions' && (
                <div className="space-y-4">
                  <h4 className="text-xs font-mono uppercase font-bold text-[#858585]">
                    Commission History ({detailCommissions.length})
                  </h4>
                  {detailCommissions.length === 0 ? (
                    <div className="p-6 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#858585] text-center">
                      No commissions calculated for this partner yet.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {detailCommissions.map((comm) => (
                        <div
                          key={comm.id}
                          className="p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs flex items-center justify-between"
                        >
                          <div>
                            <div className="font-bold text-[#171717] dark:text-[#F5F5F5]">
                              R {(comm.commissionAmountCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })} Net Commission
                            </div>
                            <div className="text-[11px] text-[#858585] font-mono mt-0.5">
                              Qualifying Net: R {(comm.qualifyingAmountCents / 100).toLocaleString()} (20% rate)
                            </div>
                          </div>
                          <div className="text-right">
                            {getStatusBadge(comm.status)}
                            <div className="text-[10px] text-[#858585] font-mono mt-1">
                              {new Date(comm.createdAt).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {dossierTab === 'payouts' && (
                <div className="space-y-6">
                  <div className="p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs space-y-2">
                    <div className="text-xs font-mono uppercase font-bold text-[#858585]">
                      Saved EFT Banking Credentials (POPIA Compliant)
                    </div>
                    {selectedAffiliate.payoutDetails?.bankName ? (
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm">{selectedAffiliate.payoutDetails.bankName}</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">
                            {selectedAffiliate.payoutDetails.accountType}
                          </span>
                        </div>
                        <div className="text-[#858585] flex items-center justify-between">
                          <span>Holder: {selectedAffiliate.payoutDetails.accountHolder}</span>
                          <span>Branch Code: {selectedAffiliate.payoutDetails.branchCode}</span>
                        </div>
                        <div className="font-mono text-[#171717] dark:text-[#F5F5F5] font-bold pt-1">
                          Account Number: {selectedAffiliate.payoutDetails.accountNumberMasked || selectedAffiliate.payoutDetails.accountNumber}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[#858585]">No EFT banking details saved yet by partner.</div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-mono uppercase font-bold text-[#858585]">
                      EFT Payout History ({detailPayouts.length})
                    </h4>
                    {detailPayouts.length === 0 ? (
                      <div className="p-6 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#858585] text-center">
                        No EFT payouts issued yet.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {detailPayouts.map((p) => (
                          <div
                            key={p.id}
                            className="p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs flex items-center justify-between"
                          >
                            <div>
                              <div className="font-bold text-[#171717] dark:text-[#F5F5F5]">
                                R {(p.amountCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </div>
                              <div className="text-[11px] text-[#858585] font-mono mt-0.5">
                                Bank Ref: {p.bankReference} · {p.payoutReference}
                              </div>
                            </div>
                            <div className="text-right font-mono text-[11px] text-[#858585]">
                              {new Date(p.paidAt || p.createdAt).toLocaleDateString()}
                            </div>
                          </div>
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
                  <h4 className="text-xs font-mono uppercase font-bold text-[#858585]">
                    Account Event Timeline
                  </h4>
                  <div className="space-y-3 p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs">
                    <div className="flex items-start gap-3">
                      <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0"></div>
                      <div>
                        <div className="font-semibold">Application Submitted</div>
                        <div className="text-[11px] text-[#858585] font-mono">
                          {new Date(selectedAffiliate.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    {selectedAffiliate.approvedAt && (
                      <div className="flex items-start gap-3">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0"></div>
                        <div>
                          <div className="font-semibold">Partner Application Approved</div>
                          <div className="text-[11px] text-[#858585] font-mono">
                            {new Date(selectedAffiliate.approvedAt).toLocaleString()} by {selectedAffiliate.approvedBy || 'Administrator'}
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedAffiliate.archived && (
                      <div className="flex items-start gap-3">
                        <div className="w-2 h-2 rounded-full bg-neutral-500 mt-1.5 shrink-0"></div>
                        <div>
                          <div className="font-semibold">Account Archived</div>
                          <div className="text-[11px] text-[#858585] font-mono">
                            {selectedAffiliate.archivedAt ? new Date(selectedAffiliate.archivedAt).toLocaleString() : 'Archived'}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BULK REJECT NOTES */}
      {bulkNotesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#171717] dark:text-[#F5F5F5]">
                Bulk Reject Rationale
              </h3>
              <button
                type="button"
                onClick={() => setBulkNotesModalOpen(false)}
                className="text-[#858585] hover:text-[#171717] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#666666] dark:text-[#A3A3A3]">
              Optionally provide review notes for rejecting the selected {selectedAffiliateIds.length} partner application(s).
            </p>

            <textarea
              rows={3}
              value={bulkNotesInput}
              onChange={(e) => setBulkNotesInput(e.target.value)}
              placeholder="e.g. Ineligible promotional channel / Incomplete application details."
              className="w-full px-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBulkNotesModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isExecutingBulk}
                onClick={() => handleExecuteBulkStatusUpdate('Rejected', bulkNotesInput)}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isExecutingBulk ? 'Processing...' : 'Confirm Bulk Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE AFFILIATE SAFETY GUARD */}
      {deleteTargetAffiliate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-red-600 dark:text-red-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>Delete Partner Account</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTargetAffiliate(null)}
                className="text-[#858585] hover:text-[#171717] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deletionBlockedReason ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                  {deletionBlockedReason}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteTargetAffiliate(null)}
                    className="px-4 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const affId = deleteTargetAffiliate.id;
                      setDeleteTargetAffiliate(null);
                      handleArchiveSingle(affId);
                    }}
                    className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Archive Partner Instead
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-[#666666] dark:text-[#A3A3A3]">
                  Are you sure you want to permanently delete partner <span className="font-bold text-[#171717] dark:text-white">{deleteTargetAffiliate.fullName}</span> ({deleteTargetAffiliate.email})?
                </p>
                <p className="text-[11px] text-[#858585]">
                  This action will fail if linked referral, commission, or payout records exist to protect financial audit integrity.
                </p>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteTargetAffiliate(null)}
                    className="px-4 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingAffiliate}
                    onClick={confirmDeleteSingle}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isDeletingAffiliate ? 'Verifying & Deleting...' : 'Confirm Permanent Deletion'}
                  </button>
                </div>
              </div>
            )}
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
                ? 'Provide the reason for rejecting or disputing this commission item.'
                : 'Reversing this commission will mark it as reversed.'}
            </p>

            <div>
              <label className="block text-xs font-mono uppercase font-semibold text-[#858585] mb-1">
                Reason / Note <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={disputeReasonInput}
                onChange={(e) => setDisputeReasonInput(e.target.value)}
                placeholder="e.g. Client requested a full refund."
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
      {/* MODAL: BULK DELETE REVIEW & CONFIRMATION */}
      {bulkDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-red-600 dark:text-red-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>Bulk Permanent Deletion Review</span>
              </h3>
              <button
                type="button"
                onClick={() => setBulkDeleteModalOpen(false)}
                className="text-[#858585] hover:text-[#171717] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isEvaluatingBulkDelete ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#858585]">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs font-mono uppercase tracking-wider">Evaluating Deletion Safety...</span>
              </div>
            ) : bulkDeleteEvaluation ? (
              <div className="space-y-4 overflow-y-auto pr-1 flex-1">
                <div className="p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1A1A1A] border border-[#E2E2E2] dark:border-[#303030] text-xs space-y-1">
                  <div className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                    Selected Partners: {selectedAffiliateIds.length}
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-[#858585]">
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      Eligible: {bulkDeleteEvaluation.eligibleCount}
                    </span>
                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                      Blocked: {bulkDeleteEvaluation.blockedCount}
                    </span>
                  </div>
                </div>

                {/* List of Blocked Partners if any */}
                {bulkDeleteEvaluation.blockedCount > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-mono uppercase font-bold text-amber-600 dark:text-amber-400 block">
                      Blocked Partners (Financial History)
                    </span>
                    <div className="max-h-40 overflow-y-auto divide-y divide-[#E2E2E2] dark:divide-[#303030] border border-amber-500/20 rounded-xl bg-amber-500/5 p-2 text-xs">
                      {bulkDeleteEvaluation.evaluations
                        .filter((e) => !e.canDelete)
                        .map((item) => (
                          <div key={item.id} className="py-1.5 px-1 space-y-0.5">
                            <div className="font-bold text-[#171717] dark:text-[#F5F5F5]">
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

                {/* List of Eligible Partners if any */}
                {bulkDeleteEvaluation.eligibleCount > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-mono uppercase font-bold text-emerald-600 dark:text-emerald-400 block">
                      Eligible for Permanent Deletion
                    </span>
                    <div className="max-h-32 overflow-y-auto divide-y divide-[#E2E2E2] dark:divide-[#303030] border border-emerald-500/20 rounded-xl bg-emerald-500/5 p-2 text-xs">
                      {bulkDeleteEvaluation.evaluations
                        .filter((e) => e.canDelete)
                        .map((item) => (
                          <div key={item.id} className="py-1 px-1 flex items-center justify-between text-[#171717] dark:text-[#F5F5F5]">
                            <span>{item.name || item.id} ({item.email})</span>
                            <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">Ready</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-[#858585] leading-relaxed">
                  Permanent deletion completely removes partner accounts and associated test clicks/leads. Blocked accounts will be skipped to protect financial audit integrity.
                </p>
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E2E2] dark:border-[#303030] shrink-0">
              <button
                type="button"
                onClick={() => setBulkDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E2E2E2] dark:border-[#303030] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isExecutingBulkDelete || !bulkDeleteEvaluation || bulkDeleteEvaluation.eligibleCount === 0}
                onClick={confirmExecuteBulkDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isExecutingBulkDelete
                  ? 'Deleting...'
                  : `Confirm Delete (${bulkDeleteEvaluation?.eligibleCount || 0} Eligible)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
