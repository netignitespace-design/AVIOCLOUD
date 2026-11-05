import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { ManagementLead, ManagementLeadStatus, AgreementStatus, PaymentStatus, ClientManagementService, ClientRecord, ClientInvitation } from '../portal/types';
import {
  Search,
  Filter,
  ArrowUpDown,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  Phone,
  Building2,
  ExternalLink,
  ChevronRight,
  UserCheck,
  Send,
  Plus,
  ShieldAlert,
  Server,
  RefreshCw,
  Clock,
  FileText,
  DollarSign,
  Copy,
  Check,
  X,
  Trash2,
  Ban,
  AlertTriangle
} from 'lucide-react';

export function AdminLeads() {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();

  const [leads, setLeads] = useState<ManagementLead[]>([]);
  const [metrics, setMetrics] = useState({
    totalLeads: 0,
    newLeads: 0,
    discussionLeads: 0,
    approvedLeads: 0,
    activeClients: 0,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Selection State
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);

  // Action Notices
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null);
  const [actionErrorNotice, setActionErrorNotice] = useState<string | null>(null);

  // CRM View Modes
  const [crmView, setCrmView] = useState<'pipeline' | 'all' | 'active_clients' | 'followups' | 'closed'>('pipeline');

  // Follow-ups & Activities State
  const [followups, setFollowups] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [newFollowupTitle, setNewFollowupTitle] = useState('');
  const [newFollowupDate, setNewFollowupDate] = useState('');
  const [newFollowupLeadId, setNewFollowupLeadId] = useState('');
  const [newFollowupNotes, setNewFollowupNotes] = useState('');
  const [isCreatingFollowup, setIsCreatingFollowup] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'direct' | 'affiliate'>('all');
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Selected Lead Details
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [leadDetail, setLeadDetail] = useState<{
    lead: ManagementLead;
    client: ClientRecord | null;
    invitations: ClientInvitation[];
    services: ClientManagementService[];
  } | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);

  // Editable Lead State
  const [editInternalNotes, setEditInternalNotes] = useState('');
  const [editStatus, setEditStatus] = useState<ManagementLeadStatus>('new');
  const [editAgreementStatus, setEditAgreementStatus] = useState<AgreementStatus>('none');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('none');
  const [isSavingLead, setIsSavingLead] = useState(false);

  // Single Decline / Delete Modal States
  const [leadToDecline, setLeadToDecline] = useState<ManagementLead | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [isSubmittingDecline, setIsSubmittingDecline] = useState(false);

  const [leadToDelete, setLeadToDelete] = useState<ManagementLead | null>(null);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);

  // Bulk Decline / Delete Modal States
  const [showBulkDeclineModal, setShowBulkDeclineModal] = useState(false);
  const [bulkDeclineReason, setBulkDeclineReason] = useState('');
  const [isSubmittingBulkDecline, setIsSubmittingBulkDecline] = useState(false);

  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [isSubmittingBulkDelete, setIsSubmittingBulkDelete] = useState(false);

  // Action Modals & States
  const [isApproving, setIsApproving] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [inviteResult, setInviteResult] = useState<{ link: string; clientName: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Attach Service Form
  const [showAddServiceModal, setShowAddServiceModal] = useState(false);
  const [newServiceType, setNewServiceType] = useState('Managed Hosting');
  const [newServicePriceRands, setNewServicePriceRands] = useState('200');
  const [newServiceInterval, setNewServiceInterval] = useState<'monthly' | 'annual'>('monthly');
  const [newServiceDomain, setNewServiceDomain] = useState('');
  const [newServiceNotes, setNewServiceNotes] = useState('');
  const [isAddingService, setIsAddingService] = useState(false);

  const loadLeads = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
      const params = new URLSearchParams({
        search: searchQuery,
        status: statusFilter,
        source: sourceFilter,
        sortBy,
        sortOrder,
        page: page.toString(),
        limit: '50',
      });

      const res = await fetch(`/api/portal/admin/management-leads?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Failed to load management leads');
      const data = await res.json();

      if (data.success) {
        setLeads(data.leads || []);
        setMetrics(data.metrics || metrics);
        setTotalPages(data.totalPages || 1);
      }
    } catch (err: any) {
      setError(err.message || 'Error fetching leads');
    } finally {
      setIsLoading(false);
    }
  };

  const loadCrmExtraData = async () => {
    if (!token) return;
    try {
      const [folRes, actRes] = await Promise.all([
        fetch('/api/portal/admin/crm/followups', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/crm/activities', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (folRes.ok) {
        const json = await folRes.json();
        if (json.success) setFollowups(json.followups || []);
      }
      if (actRes.ok) {
        const json = await actRes.json();
        if (json.success) setActivities(json.activities || []);
      }
    } catch (e) {
      console.error('Error loading CRM extra data:', e);
    }
  };

  useEffect(() => {
    loadLeads();
    loadCrmExtraData();
  }, [token, searchQuery, statusFilter, sourceFilter, sortBy, sortOrder, page]);

  const handleUpdateLeadStatus = async (leadId: string, newStatus: ManagementLeadStatus) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/portal/admin/management-leads/${leadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessNotice(`Lead stage updated to ${newStatus.replace('_', ' ')}.`);
        loadLeads();
        if (selectedLeadId === leadId) loadLeadDetail(leadId);
      }
    } catch (err: any) {
      setActionErrorNotice(err.message || 'Error updating status');
    }
  };

  const handleCreateFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newFollowupTitle || !newFollowupDate) return;
    try {
      setIsCreatingFollowup(true);
      const targetLead = leads.find((l) => l.id === newFollowupLeadId);
      const res = await fetch('/api/portal/admin/crm/followups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          leadId: newFollowupLeadId || undefined,
          leadName: targetLead ? `${targetLead.fullName} (${targetLead.businessName || targetLead.email})` : undefined,
          title: newFollowupTitle,
          scheduledAt: newFollowupDate,
          notes: newFollowupNotes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessNotice('Follow-up scheduled.');
        setNewFollowupTitle('');
        setNewFollowupDate('');
        setNewFollowupNotes('');
        setNewFollowupLeadId('');
        loadCrmExtraData();
      }
    } catch (err: any) {
      setActionErrorNotice(err.message || 'Error creating follow-up');
    } finally {
      setIsCreatingFollowup(false);
    }
  };

  const handleToggleFollowupComplete = async (folId: string, currentStatus: boolean) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/portal/admin/crm/followups/${folId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ completed: !currentStatus }),
      });
      const data = await res.json();
      if (data.success) {
        loadCrmExtraData();
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  // Load Lead Detail
  const loadLeadDetail = async (id: string) => {
    if (!token) return;
    try {
      setIsDetailLoading(true);
      setSelectedLeadId(id);
      setActionSuccessNotice(null);

      const res = await fetch(`/api/portal/admin/management-leads/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Lead not found');
      const data = await res.json();

      if (data.success) {
        setLeadDetail(data);
        setEditInternalNotes(data.lead.internalNotes || '');
        setEditStatus(data.lead.status);
        setEditAgreementStatus(data.lead.agreementStatus);
        setEditPaymentStatus(data.lead.paymentStatus);
        setNewServiceDomain(data.lead.websiteUrl ? data.lead.websiteUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '') : '');
        setNewServiceType(data.lead.requestedService);
        if (data.lead.requestedService === 'Website Care') setNewServicePriceRands('1000');
        else if (data.lead.requestedService === 'Systems Management') setNewServicePriceRands('5000');
        else setNewServicePriceRands('200');
      }
    } catch (err: any) {
      setError(err.message || 'Error loading lead details');
    } finally {
      setIsDetailLoading(false);
    }
  };

  // Selection helpers
  const isAllOnPageSelected = leads.length > 0 && leads.every((l) => selectedLeadIds.includes(l.id));

  const toggleSelectAllOnPage = () => {
    if (isAllOnPageSelected) {
      const pageIds = new Set(leads.map((l) => l.id));
      setSelectedLeadIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const pageIds = leads.map((l) => l.id);
      setSelectedLeadIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectLead = (id: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const clearSelection = () => {
    setSelectedLeadIds([]);
  };

  // Handle Single Decline
  const handleConfirmDecline = async () => {
    if (!token || !leadToDecline) return;
    try {
      setIsSubmittingDecline(true);
      setActionErrorNotice(null);
      const res = await fetch(`/api/portal/admin/management-leads/${leadToDecline.id}/decline`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: declineReason }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to decline lead');
      }

      setActionSuccessNotice(`Lead "${leadToDecline.fullName}" has been marked as Not Proceeding.`);
      const targetId = leadToDecline.id;
      setLeadToDecline(null);
      setDeclineReason('');
      if (selectedLeadId === targetId) {
        loadLeadDetail(targetId);
      }
      loadLeads();
    } catch (err: any) {
      setActionErrorNotice(err.message || 'Error declining lead');
    } finally {
      setIsSubmittingDecline(false);
    }
  };

  // Handle Single Delete
  const handleConfirmDelete = async () => {
    if (!token || !leadToDelete) return;
    try {
      setIsSubmittingDelete(true);
      setActionErrorNotice(null);
      const res = await fetch(`/api/portal/admin/management-leads/${leadToDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete lead');
      }

      setActionSuccessNotice(`Lead "${leadToDelete.fullName}" was permanently deleted from the database.`);
      const deletedId = leadToDelete.id;
      setLeadToDelete(null);
      setSelectedLeadIds((prev) => prev.filter((id) => id !== deletedId));
      if (selectedLeadId === deletedId) {
        setSelectedLeadId(null);
        setLeadDetail(null);
      }
      loadLeads();
    } catch (err: any) {
      setActionErrorNotice(err.message || 'Error deleting lead');
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  // Handle Bulk Decline
  const handleConfirmBulkDecline = async () => {
    if (!token || selectedLeadIds.length === 0) return;
    try {
      setIsSubmittingBulkDecline(true);
      setActionErrorNotice(null);
      const res = await fetch('/api/portal/admin/management-leads/bulk-decline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          leadIds: selectedLeadIds,
          reason: bulkDeclineReason,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to decline selected leads');
      }

      setActionSuccessNotice(data.message || `${data.updatedCount} leads marked as Not Proceeding.`);
      setShowBulkDeclineModal(false);
      setBulkDeclineReason('');
      setSelectedLeadIds([]);
      if (selectedLeadId && selectedLeadIds.includes(selectedLeadId)) {
        loadLeadDetail(selectedLeadId);
      }
      loadLeads();
    } catch (err: any) {
      setActionErrorNotice(err.message || 'Error executing bulk decline');
    } finally {
      setIsSubmittingBulkDecline(false);
    }
  };

  // Handle Bulk Delete
  const handleConfirmBulkDelete = async () => {
    if (!token || selectedLeadIds.length === 0) return;
    try {
      setIsSubmittingBulkDelete(true);
      setActionErrorNotice(null);
      const res = await fetch('/api/portal/admin/management-leads/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ leadIds: selectedLeadIds }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete selected leads');
      }

      setActionSuccessNotice(data.message || `${data.deletedCount} leads permanently removed.`);
      setShowBulkDeleteModal(false);
      const deletedIds = selectedLeadIds;
      setSelectedLeadIds([]);
      if (selectedLeadId && deletedIds.includes(selectedLeadId)) {
        setSelectedLeadId(null);
        setLeadDetail(null);
      }
      loadLeads();
    } catch (err: any) {
      setActionErrorNotice(err.message || 'Error executing bulk deletion');
    } finally {
      setIsSubmittingBulkDelete(false);
    }
  };

  const handleSaveLeadDetails = async () => {
    if (!token || !selectedLeadId) return;
    try {
      setIsSavingLead(true);
      const res = await fetch(`/api/portal/admin/management-leads/${selectedLeadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: editStatus,
          agreementStatus: editAgreementStatus,
          paymentStatus: editPaymentStatus,
          internalNotes: editInternalNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update lead');
      }

      setActionSuccessNotice('Lead updated successfully.');
      loadLeadDetail(selectedLeadId);
      loadLeads();
    } catch (err: any) {
      alert(err.message || 'Error updating lead');
    } finally {
      setIsSavingLead(false);
    }
  };

  const handleApproveLead = async () => {
    if (!token || !selectedLeadId) return;
    const confirmed = window.confirm(
      'Approve this lead for onboarding? This verifies that their requirements have been reviewed and authorizes invitation generation.'
    );
    if (!confirmed) return;

    try {
      setIsApproving(true);
      const res = await fetch(`/api/portal/admin/management-leads/${selectedLeadId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to approve lead');
      }

      setActionSuccessNotice('Lead approved for onboarding. You may now issue a client portal invitation.');
      loadLeadDetail(selectedLeadId);
      loadLeads();
    } catch (err: any) {
      alert(err.message || 'Error approving lead');
    } finally {
      setIsApproving(false);
    }
  };

  const handleInviteLead = async () => {
    if (!token || !selectedLeadId) return;
    try {
      setIsInviting(true);
      const res = await fetch(`/api/portal/admin/management-leads/${selectedLeadId}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to issue invitation');
      }

      const fullUrl = `${window.location.origin}${data.inviteLink}`;
      setInviteResult({
        link: fullUrl,
        clientName: leadDetail?.lead.fullName || 'Client',
      });
      setActionSuccessNotice('Invitation generated and active.');
      loadLeadDetail(selectedLeadId);
      loadLeads();
    } catch (err: any) {
      alert(err.message || 'Error creating invitation');
    } finally {
      setIsInviting(false);
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedLeadId) return;

    try {
      setIsAddingService(true);
      const priceCents = Math.round(parseFloat(newServicePriceRands || '0') * 100);

      const res = await fetch(`/api/portal/admin/management-leads/${selectedLeadId}/services`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          serviceType: newServiceType,
          agreedPriceCents: priceCents,
          billingInterval: newServiceInterval,
          domain: newServiceDomain,
          scopeNotes: newServiceNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to attach management service');
      }

      setShowAddServiceModal(false);
      setActionSuccessNotice('Management service attached to client profile.');
      loadLeadDetail(selectedLeadId);
    } catch (err: any) {
      alert(err.message || 'Error attaching service');
    } finally {
      setIsAddingService(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const getStatusBadge = (status: ManagementLeadStatus) => {
    switch (status) {
      case 'new':
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400">NEW INQUIRY</span>;
      case 'contacted':
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400">CONTACTED</span>;
      case 'discussion':
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">IN DISCUSSION</span>;
      case 'awaiting_agreement':
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-orange-500/15 text-orange-600 dark:text-orange-400">AWAITING AGREEMENT</span>;
      case 'approved':
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">APPROVED</span>;
      case 'invitation_sent':
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">INVITATION SENT</span>;
      case 'active_client':
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-green-500/15 text-green-600 dark:text-green-400">ACTIVE CLIENT</span>;
      case 'not_proceeding':
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-zinc-500/15 text-zinc-600 dark:text-zinc-400">NOT PROCEEDING</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-zinc-500/15 text-zinc-500">{status}</span>;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* CRM Navigation Sub-Tabs */}
      <div className={`p-1.5 rounded-2xl border flex items-center gap-1 overflow-x-auto ${isDark ? 'bg-[#141418] border-[#27272A]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
        <button
          type="button"
          onClick={() => setCrmView('pipeline')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            crmView === 'pipeline'
              ? isDark ? 'bg-white/10 text-white shadow-xs' : 'bg-white text-zinc-900 shadow-xs border border-[#E2E8F0]'
              : 'opacity-60 hover:opacity-100'
          }`}
        >
          Sales Pipeline
        </button>
        <button
          type="button"
          onClick={() => setCrmView('all')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            crmView === 'all'
              ? isDark ? 'bg-white/10 text-white shadow-xs' : 'bg-white text-zinc-900 shadow-xs border border-[#E2E8F0]'
              : 'opacity-60 hover:opacity-100'
          }`}
        >
          All Leads & Contacts ({metrics.totalLeads})
        </button>
        <button
          type="button"
          onClick={() => setCrmView('active_clients')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            crmView === 'active_clients'
              ? isDark ? 'bg-white/10 text-white shadow-xs' : 'bg-white text-zinc-900 shadow-xs border border-[#E2E8F0]'
              : 'opacity-60 hover:opacity-100'
          }`}
        >
          Active Clients ({metrics.activeClients})
        </button>
        <button
          type="button"
          onClick={() => setCrmView('followups')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            crmView === 'followups'
              ? isDark ? 'bg-white/10 text-white shadow-xs' : 'bg-white text-zinc-900 shadow-xs border border-[#E2E8F0]'
              : 'opacity-60 hover:opacity-100'
          }`}
        >
          Follow-ups & Activities ({followups.filter((f) => !f.completed).length})
        </button>
        <button
          type="button"
          onClick={() => setCrmView('closed')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            crmView === 'closed'
              ? isDark ? 'bg-white/10 text-white shadow-xs' : 'bg-white text-zinc-900 shadow-xs border border-[#E2E8F0]'
              : 'opacity-60 hover:opacity-100'
          }`}
        >
          Closed / Archived
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4">
        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Total Leads</span>
          <span className="text-xl sm:text-2xl font-bold">{metrics.totalLeads}</span>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider text-blue-500 font-bold">New Submissions</span>
          <span className="text-xl sm:text-2xl font-bold text-blue-600 dark:text-blue-400">{metrics.newLeads}</span>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-500 font-bold">In Discussion</span>
          <span className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400">{metrics.discussionLeads}</span>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-500 font-bold">Approved Onboarding</span>
          <span className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">{metrics.approvedLeads}</span>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <span className="text-[10px] font-mono uppercase tracking-wider text-green-500 font-bold">Converted Clients</span>
          <span className="text-xl sm:text-2xl font-bold text-green-600 dark:text-green-400">{metrics.activeClients}</span>
        </div>
      </div>

      {/* 1. SALES PIPELINE KANBAN VIEW */}
      {crmView === 'pipeline' && (
        <div className="overflow-x-auto pb-4">
          <div className="flex gap-4 min-w-[1400px]">
            {[
              { key: 'new', title: '1. New Lead', color: 'border-blue-500/40 bg-blue-500/5' },
              { key: 'contacted', title: '2. Contacted', color: 'border-purple-500/40 bg-purple-500/5' },
              { key: 'discussion', title: '3. Qualified', color: 'border-amber-500/40 bg-amber-500/5' },
              { key: 'awaiting_agreement', title: '4. Proposal Sent', color: 'border-orange-500/40 bg-orange-500/5' },
              { key: 'approved', title: '5. Awaiting Decision', color: 'border-emerald-500/40 bg-emerald-500/5' },
              { key: 'invitation_sent', title: '6. Awaiting Payment', color: 'border-indigo-500/40 bg-indigo-500/5' },
              { key: 'active_client', title: '7. Won (Client)', color: 'border-green-500/40 bg-green-500/5' },
              { key: 'not_proceeding', title: '8. Lost / Archived', color: 'border-zinc-500/40 bg-zinc-500/5' },
            ].map((col) => {
              const stageLeads = leads.filter((l) => l.status === col.key);
              return (
                <div
                  key={col.key}
                  className={`w-72 shrink-0 rounded-2xl border p-3 flex flex-col gap-3 ${col.color} ${
                    isDark ? 'bg-[#14141A]' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-inherit">
                    <span className="text-xs font-bold tracking-tight">{col.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/10 border border-inherit">
                      {stageLeads.length}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2.5 max-h-[600px] overflow-y-auto pr-1">
                    {stageLeads.length === 0 ? (
                      <div className="py-8 text-center text-[11px] opacity-40">No leads in stage</div>
                    ) : (
                      stageLeads.map((lead) => (
                        <div
                          key={lead.id}
                          onClick={() => loadLeadDetail(lead.id)}
                          className={`p-3 rounded-xl border flex flex-col gap-2 cursor-pointer transition-all hover:scale-[1.01] ${
                            isDark ? 'bg-[#181820] border-white/10 hover:border-white/20' : 'bg-white border-[#E2E8F0] hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span className="text-xs font-bold truncate">{lead.fullName}</span>
                            <span className="text-[10px] font-mono opacity-50 shrink-0">
                              {new Date(lead.createdAt).toLocaleDateString()}
                            </span>
                          </div>

                          {lead.businessName && (
                            <span className="text-[11px] opacity-70 font-medium truncate">{lead.businessName}</span>
                          )}

                          <div className="flex items-center justify-between gap-1 pt-1">
                            <span className="px-2 py-0.5 rounded text-[9px] font-mono bg-white/5 border border-inherit">
                              {lead.requestedService}
                            </span>
                            {lead.source === 'affiliate' ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-purple-500/15 text-purple-600 dark:text-purple-400">
                                Ref: {lead.referralCode || 'AFF'}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono opacity-50">Direct</span>
                            )}
                          </div>

                          <div className="pt-2 border-t border-inherit flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
                            <span className="text-[10px] opacity-50">Move stage:</span>
                            <select
                              value={lead.status}
                              onChange={(e) => handleUpdateLeadStatus(lead.id, e.target.value as ManagementLeadStatus)}
                              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-transparent border border-inherit focus:outline-none cursor-pointer"
                            >
                              <option value="new">New Lead</option>
                              <option value="contacted">Contacted</option>
                              <option value="discussion">Qualified</option>
                              <option value="awaiting_agreement">Proposal Sent</option>
                              <option value="approved">Awaiting Decision</option>
                              <option value="invitation_sent">Awaiting Payment</option>
                              <option value="active_client">Won</option>
                              <option value="not_proceeding">Lost</option>
                            </select>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. FOLLOW-UPS & CUSTOMER ACTIVITY TIMELINE */}
      {crmView === 'followups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div className={`p-5 rounded-2xl border ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'}`}>
              <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-500" />
                <span>Schedule New Follow-up Task</span>
              </h3>
              <form onSubmit={handleCreateFollowup} className="flex flex-col gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Target Lead / Customer</label>
                  <select
                    value={newFollowupLeadId}
                    onChange={(e) => setNewFollowupLeadId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  >
                    <option value="">General Task / Unassigned Lead</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.fullName} — {l.businessName || l.email} ({l.requestedService})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Follow-up Goal / Title *</label>
                  <input
                    type="text"
                    required
                    value={newFollowupTitle}
                    onChange={(e) => setNewFollowupTitle(e.target.value)}
                    placeholder="e.g. Call John to confirm Managed Hosting migration details..."
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Scheduled Date & Time *</label>
                    <input
                      type="datetime-local"
                      required
                      value={newFollowupDate}
                      onChange={(e) => setNewFollowupDate(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Internal Notes</label>
                    <input
                      type="text"
                      value={newFollowupNotes}
                      onChange={(e) => setNewFollowupNotes(e.target.value)}
                      placeholder="Optional notes or details..."
                      className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isCreatingFollowup}
                  className="mt-1 w-full py-2.5 px-4 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-bold text-xs hover:opacity-90 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isCreatingFollowup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Schedule Follow-up</span>
                </button>
              </form>
            </div>

            <div className={`p-5 rounded-2xl border ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'}`}>
              <h3 className="text-sm font-bold mb-3 flex items-center justify-between">
                <span>Scheduled Follow-ups ({followups.length})</span>
                <span className="text-[10px] font-mono opacity-50">
                  {followups.filter((f) => !f.completed).length} Pending
                </span>
              </h3>

              <div className="flex flex-col gap-2.5">
                {followups.length === 0 ? (
                  <p className="text-xs opacity-50 text-center py-6">No follow-ups scheduled.</p>
                ) : (
                  followups.map((fol) => {
                    const isOverdue = new Date(fol.scheduledAt) < new Date() && !fol.completed;
                    return (
                      <div
                        key={fol.id}
                        className={`p-3 rounded-xl border flex items-start gap-3 transition-colors ${
                          fol.completed
                            ? 'opacity-50 line-through'
                            : isOverdue
                            ? 'border-red-500/40 bg-red-500/5'
                            : isDark
                            ? 'bg-[#14141A] border-white/10'
                            : 'bg-[#F8FAFC] border-[#E2E8F0]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={fol.completed}
                          onChange={() => handleToggleFollowupComplete(fol.id, fol.completed)}
                          className="mt-1 w-4 h-4 rounded border-gray-300 cursor-pointer"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold truncate">{fol.title}</span>
                            {isOverdue && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-red-500/20 text-red-600 dark:text-red-400">
                                OVERDUE
                              </span>
                            )}
                          </div>
                          {fol.leadName && <span className="text-[11px] opacity-70 block">{fol.leadName}</span>}
                          <div className="flex items-center gap-2 mt-1 text-[10px] font-mono opacity-50">
                            <Clock className="w-3 h-3" />
                            <span>{new Date(fol.scheduledAt).toLocaleString()}</span>
                          </div>
                          {fol.notes && <p className="text-[11px] opacity-80 mt-1">{fol.notes}</p>}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className={`lg:col-span-6 p-5 rounded-2xl border ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'}`}>
            <h3 className="text-sm font-bold mb-4 flex items-center justify-between">
              <span>Customer Activity Timeline</span>
              <span className="text-[10px] font-mono opacity-50">Live Event Feed</span>
            </h3>

            <div className="flex flex-col gap-4 relative pl-4 border-l border-inherit">
              {activities.length === 0 ? (
                <p className="text-xs opacity-50 text-center py-6">No recent activity logged.</p>
              ) : (
                activities.map((act) => (
                  <div key={act.id} className="relative flex flex-col gap-1">
                    <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-inherit" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{act.action}</span>
                      <span className="text-[10px] font-mono opacity-50">{new Date(act.timestamp).toLocaleString()}</span>
                    </div>
                    <p className="text-xs opacity-80">{act.description}</p>
                    <span className="text-[10px] font-mono opacity-40">Actor: {act.actorName}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. ACTIVE CLIENTS DIRECTORY */}
      {crmView === 'active_clients' && (
        <div className={`p-5 rounded-2xl border ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'}`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold">Converted Active Clients ({leads.filter((l) => l.status === 'active_client' || l.convertedClientId).length})</h3>
            <span className="text-[10px] font-mono opacity-50">Authorized Portal Accounts</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {leads.filter((l) => l.status === 'active_client' || l.convertedClientId).length === 0 ? (
              <div className="col-span-full py-12 text-center text-xs opacity-60">
                No active clients converted yet. Approved leads become active clients once onboarding payment is verified.
              </div>
            ) : (
              leads
                .filter((l) => l.status === 'active_client' || l.convertedClientId)
                .map((clientLead) => (
                  <div
                    key={clientLead.id}
                    className={`p-4 rounded-xl border flex flex-col gap-2.5 ${
                      isDark ? 'bg-[#14141A] border-white/10' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold">{clientLead.fullName}</h4>
                        {clientLead.businessName && (
                          <span className="text-[11px] opacity-70 block">{clientLead.businessName}</span>
                        )}
                      </div>
                      <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-green-500/15 text-green-600 dark:text-green-400">
                        ACTIVE CLIENT
                      </span>
                    </div>

                    <div className="flex flex-col gap-1 text-[11px] opacity-80 font-mono">
                      <span>Email: {clientLead.email}</span>
                      <span>Phone: {clientLead.phone}</span>
                      <span>Service: {clientLead.requestedService}</span>
                      {clientLead.referralCode && <span>Affiliate Ref: {clientLead.referralCode}</span>}
                    </div>

                    <div className="pt-2 border-t border-inherit flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => loadLeadDetail(clientLead.id)}
                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        View Full Profile →
                      </button>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* 4. CLOSED / ARCHIVED OPPORTUNITIES */}
      {crmView === 'closed' && (
        <div className={`p-5 rounded-2xl border ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'}`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold">Closed / Lost Opportunities ({leads.filter((l) => l.status === 'not_proceeding').length})</h3>
            <span className="text-[10px] font-mono opacity-50">Historical Records Preserved</span>
          </div>

          <div className="flex flex-col gap-3">
            {leads.filter((l) => l.status === 'not_proceeding').length === 0 ? (
              <p className="text-xs opacity-50 text-center py-12">No closed or lost opportunities.</p>
            ) : (
              leads
                .filter((l) => l.status === 'not_proceeding')
                .map((lostLead) => (
                  <div
                    key={lostLead.id}
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                      isDark ? 'bg-[#14141A] border-white/10' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold">{lostLead.fullName}</span>
                        {lostLead.businessName && <span className="text-xs opacity-60">({lostLead.businessName})</span>}
                        <span className="px-2 py-0.5 rounded text-[9px] font-mono bg-zinc-500/15 text-zinc-500">
                          CLOSED / LOST
                        </span>
                      </div>
                      <p className="text-[11px] opacity-70 mt-1">
                        Service: {lostLead.requestedService} · Email: {lostLead.email} · Phone: {lostLead.phone}
                      </p>
                      {lostLead.internalNotes && (
                        <p className="text-[11px] opacity-80 mt-1 italic">Reason: "{lostLead.internalNotes}"</p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUpdateLeadStatus(lostLead.id, 'new')}
                      className="px-3 py-1.5 rounded-lg border border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Reopen Opportunity
                    </button>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* Filter and Search Bar (For All Leads view) */}
      {(crmView === 'all' || crmView === 'pipeline') && (
        <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search leads by name, business, email, phone, or requirements..."
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-inherit bg-transparent focus:outline-none focus:ring-1 focus:ring-current"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="opacity-60 text-[11px] font-mono">Source:</span>
              <select
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value as any);
                  setPage(1);
                }}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-inherit bg-transparent focus:outline-none"
              >
                <option value="all">All Sources</option>
                <option value="direct">Direct Inquiries</option>
                <option value="affiliate">Affiliate Referred</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 opacity-50" />
            <span className="opacity-60 text-[11px] font-mono">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-inherit bg-transparent focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="new">New Inquiry</option>
              <option value="contacted">Contacted</option>
              <option value="discussion">In Discussion</option>
              <option value="awaiting_agreement">Awaiting Agreement</option>
              <option value="approved">Approved</option>
              <option value="invitation_sent">Invitation Sent</option>
              <option value="active_client">Active Client</option>
              <option value="not_proceeding">Not Proceeding</option>
            </select>
          </div>
        </div>
      </div>
      )}

      {/* Action Feedback Alerts */}
      {actionSuccessNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-between gap-2 transition-all">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionSuccessNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccessNotice(null)}
            className="p-1 opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionErrorNotice && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-2 transition-all">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionErrorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionErrorNotice(null)}
            className="p-1 opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bulk Action Bar (Visible when leads are selected) */}
      {selectedLeadIds.length > 0 && (
        <div
          className={`p-3 sm:px-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs transition-colors ${
            isDark ? 'bg-[#181820] border-white/10' : 'bg-[#F4F4F5] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="font-bold">
              {selectedLeadIds.length} lead{selectedLeadIds.length === 1 ? '' : 's'} selected
            </span>
            <span className="opacity-40">·</span>
            <button
              type="button"
              onClick={clearSelection}
              className="text-xs opacity-70 hover:opacity-100 underline"
            >
              Clear selection
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBulkDeclineReason('');
                setShowBulkDeclineModal(true);
              }}
              className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 transition-colors ${
                isDark
                  ? 'border-amber-500/30 text-amber-400 hover:bg-amber-500/10'
                  : 'border-amber-600/30 text-amber-700 hover:bg-amber-50'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Decline selected ({selectedLeadIds.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBulkDeleteModal(true)}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete selected ({selectedLeadIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Table / Detail Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Leads Table */}
        <div className={`${selectedLeadId ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-col gap-4`}>
          <div className={`rounded-2xl border overflow-hidden ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            {isLoading ? (
              <div className="p-12 flex flex-col items-center justify-center gap-3 opacity-60">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs font-mono uppercase tracking-wider">Loading Management Leads...</span>
              </div>
            ) : leads.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center gap-2 opacity-60">
                <p className="text-sm font-semibold">No management leads matching query.</p>
                <p className="text-xs">Incoming website management inquiries will appear here automatically.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className={`border-b border-inherit font-mono uppercase tracking-wider text-[10px] ${isDark ? 'bg-[#141416] text-[#A1A1AA]' : 'bg-[#FAFAFA] text-[#71717A]'}`}>
                      <th className="py-3 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={isAllOnPageSelected}
                          onChange={toggleSelectAllOnPage}
                          title="Select all leads on this page"
                          className="rounded cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-4">Contact / Business</th>
                      <th className="py-3 px-4">Requested Service</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-inherit">
                    {leads.map((l) => {
                      const isSelected = selectedLeadId === l.id;
                      const isChecked = selectedLeadIds.includes(l.id);
                      return (
                        <tr
                          key={l.id}
                          onClick={() => loadLeadDetail(l.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? isDark
                                ? 'bg-white/10 font-medium'
                                : 'bg-[#F4F4F5] font-medium'
                              : isChecked
                              ? isDark
                                ? 'bg-white/[0.06]'
                                : 'bg-black/[0.03]'
                              : isDark
                              ? 'hover:bg-white/[0.04]'
                              : 'hover:bg-black/[0.02]'
                          }`}
                        >
                          <td
                            className="py-3.5 px-3 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectLead(l.id)}
                              className="rounded cursor-pointer"
                            />
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">{l.fullName}</span>
                              <span className="text-[11px] opacity-70">{l.businessName || 'Individual Setup'}</span>
                              <span className="text-[10px] font-mono opacity-50">{l.email}</span>
                              {(l.source === 'affiliate' || l.affiliateId || l.referralCode) && (
                                <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 w-fit">
                                  REF: {l.referralCode || 'AFFILIATE'}{l.affiliateName ? ` (${l.affiliateName})` : ''}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-col gap-1 items-start">
                              <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-medium border border-inherit">
                                {l.requestedService}
                              </span>
                              {l.sourcePage === '/website-design' || (l as any).leadType === 'design' ? (
                                <span className="text-[9px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-bold">
                                  Design Project
                                </span>
                              ) : (l as any).leadType === 'general' || l.sourcePage === '/contact' ? (
                                <span className="text-[9px] font-mono uppercase tracking-wider text-purple-600 dark:text-purple-400 font-medium">
                                  General Enquiry
                                </span>
                              ) : (
                                <span className="text-[9px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 font-medium">
                                  Management
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            {getStatusBadge(l.status)}
                          </td>

                          <td className="py-3.5 px-4 font-mono text-[11px] opacity-70">
                            {new Date(l.createdAt).toLocaleDateString()}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1 justify-end">
                              {l.status !== 'not_proceeding' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLeadToDecline(l);
                                    setDeclineReason('');
                                  }}
                                  className="p-1.5 rounded-lg hover:bg-inherit opacity-60 hover:opacity-100 text-amber-600 dark:text-amber-400"
                                  title="Decline lead"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setLeadToDelete(l);
                                }}
                                className="p-1.5 rounded-lg hover:bg-inherit opacity-60 hover:opacity-100 text-red-600 dark:text-red-400"
                                title="Delete lead permanently"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  loadLeadDetail(l.id);
                                }}
                                className="p-1.5 rounded-lg hover:bg-inherit opacity-70 hover:opacity-100"
                                title="View details"
                              >
                                <ChevronRight className="w-4 h-4" />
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

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="p-3 border-t border-inherit flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    setSelectedLeadIds([]);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-inherit font-medium disabled:opacity-40 hover:bg-inherit"
                >
                  Previous
                </button>
                <span className="font-mono text-[11px] opacity-70">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    setSelectedLeadIds([]);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-inherit font-medium disabled:opacity-40 hover:bg-inherit"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Lead Detail Panel */}
        {selectedLeadId && (
          <div className="lg:col-span-5 flex flex-col gap-4 sticky top-6">
            <div className={`p-6 rounded-2xl border flex flex-col gap-5 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
              {/* Header with Close */}
              <div className="flex items-start justify-between border-b pb-4 border-inherit">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#858585] block">
                    Management Lead Dossier
                  </span>
                  <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
                    {leadDetail?.lead.fullName}
                  </h3>
                  <span className="text-xs text-[#666666] dark:text-[#A3A3A3]">
                    {leadDetail?.lead.businessName || 'Individual Client'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedLeadId(null);
                    setLeadDetail(null);
                  }}
                  className="p-1 rounded-lg opacity-60 hover:opacity-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {isDetailLoading || !leadDetail ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 opacity-60">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span className="text-xs font-mono">Loading details...</span>
                </div>
              ) : (
                <div className="flex flex-col gap-5 text-xs">
                  {/* Action Success Banner */}
                  {actionSuccessNotice && (
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{actionSuccessNotice}</span>
                    </div>
                  )}

                  {/* Generated Invitation Link Box */}
                  {inviteResult && (
                    <div className="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex flex-col gap-2">
                      <span className="font-bold text-xs">Single-Use Portal Invitation Link</span>
                      <p className="text-[11px] leading-relaxed text-[#171717] dark:text-[#F5F5F5]">
                        Share this secure invitation link with <strong>{inviteResult.clientName}</strong> to allow them to create a password and access the client portal.
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          type="text"
                          readOnly
                          value={inviteResult.link}
                          className="flex-1 px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-[#141414] border border-inherit"
                        />
                        <button
                          type="button"
                          onClick={() => copyToClipboard(inviteResult.link)}
                          className="px-3 py-1.5 rounded-lg bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black font-bold text-xs flex items-center gap-1.5"
                        >
                          {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Contact Methods */}
                  <div className="p-3.5 rounded-xl border border-inherit space-y-2 bg-[#FAFAFA] dark:bg-[#202020]">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Direct Communication</span>
                      <span className="text-[10px] font-semibold">Pref: {leadDetail.lead.preferredContactMethod || 'Email'}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <a
                        href={`mailto:${leadDetail.lead.email}`}
                        className="flex items-center gap-1.5 p-2 rounded-lg border border-inherit bg-white dark:bg-[#141414] hover:border-current text-xs truncate"
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0 opacity-60" />
                        <span className="truncate">{leadDetail.lead.email}</span>
                      </a>

                      <a
                        href={`tel:${leadDetail.lead.phone}`}
                        className="flex items-center gap-1.5 p-2 rounded-lg border border-inherit bg-white dark:bg-[#141414] hover:border-current text-xs truncate"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0 opacity-60" />
                        <span className="truncate">{leadDetail.lead.phone}</span>
                      </a>
                    </div>

                    {leadDetail.lead.websiteUrl && (
                      <div className="pt-1">
                        <a
                          href={leadDetail.lead.websiteUrl.startsWith('http') ? leadDetail.lead.websiteUrl : `https://${leadDetail.lead.websiteUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 text-xs font-mono text-blue-500 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{leadDetail.lead.websiteUrl}</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Requirements Box */}
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 block mb-1">
                      Requested Service & Requirements
                    </span>
                    <div className="p-3 rounded-xl border border-inherit bg-white dark:bg-[#141414] space-y-1">
                      <div className="font-bold text-xs text-[#171717] dark:text-[#F5F5F5]">
                        {leadDetail.lead.requestedService}
                      </div>
                      <p className="text-xs text-[#666666] dark:text-[#A3A3A3] leading-relaxed whitespace-pre-wrap">
                        {leadDetail.lead.requirements}
                      </p>
                    </div>
                  </div>

                  {/* Affiliate Referral Attribution Section */}
                  {(leadDetail.lead.source === 'affiliate' || leadDetail.lead.affiliateId || leadDetail.lead.referralCode) && (
                    <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-amber-700 dark:text-amber-400">
                          Affiliate Referral Attribution
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300">
                          Attribution Locked
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                        <div>
                          <span className="text-[10px] opacity-60 block font-mono">Referral Code</span>
                          <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                            {leadDetail.lead.referralCode || 'N/A'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] opacity-60 block font-mono">Partner Name</span>
                          <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">
                            {leadDetail.lead.affiliateName || 'Affiliate Partner'}
                          </span>
                        </div>
                        {leadDetail.lead.attributionLockedAt && (
                          <div className="col-span-2">
                            <span className="text-[10px] opacity-60 block font-mono">Attribution Locked At</span>
                            <span className="font-mono text-[10px]">
                              {new Date(leadDetail.lead.attributionLockedAt).toLocaleString()}
                            </span>
                          </div>
                        )}
                      </div>
                      <p className="text-[10px] text-amber-700/80 dark:text-amber-300/80 pt-1 leading-normal">
                        Lead is attributed to this partner. Converted client payments will calculate 20% Net commission (VAT exclusive).
                      </p>
                    </div>
                  )}

                  {/* Status, Agreement & Payment Controls */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[10px] font-mono uppercase tracking-wider opacity-60 block mb-1">Status</label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as ManagementLeadStatus)}
                        className="w-full text-xs p-2 rounded-lg border border-inherit bg-transparent"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="discussion">In Discussion</option>
                        <option value="awaiting_agreement">Awaiting Agreement</option>
                        <option value="approved">Approved</option>
                        <option value="invitation_sent">Invitation Sent</option>
                        <option value="active_client">Active Client</option>
                        <option value="not_proceeding">Not Proceeding</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono uppercase tracking-wider opacity-60 block mb-1">Agreement</label>
                      <select
                        value={editAgreementStatus}
                        onChange={(e) => setEditAgreementStatus(e.target.value as AgreementStatus)}
                        className="w-full text-xs p-2 rounded-lg border border-inherit bg-transparent"
                      >
                        <option value="none">None</option>
                        <option value="drafted">Drafted</option>
                        <option value="sent">Sent</option>
                        <option value="signed">Signed</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-mono uppercase tracking-wider opacity-60 block mb-1">Payment</label>
                      <select
                        value={editPaymentStatus}
                        onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                        className="w-full text-xs p-2 rounded-lg border border-inherit bg-transparent"
                      >
                        <option value="none">None</option>
                        <option value="deposit_pending">Deposit Pending</option>
                        <option value="paid">Paid</option>
                        <option value="waived">Waived</option>
                      </select>
                    </div>
                  </div>

                  {/* Internal Notes (Never exposed to client) */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Internal Staff Notes</span>
                      <span className="text-[10px] text-amber-500 font-semibold">Strictly Confidential</span>
                    </div>
                    <textarea
                      rows={3}
                      value={editInternalNotes}
                      onChange={(e) => setEditInternalNotes(e.target.value)}
                      placeholder="Add technical assessment, quote details, or follow-up notes..."
                      className="w-full p-2.5 rounded-xl border border-inherit text-xs bg-white dark:bg-[#141414] focus:outline-none"
                    />
                    <div className="flex justify-end mt-1">
                      <button
                        type="button"
                        onClick={handleSaveLeadDetails}
                        disabled={isSavingLead}
                        className="px-3 py-1.5 rounded-lg border border-inherit font-semibold text-xs hover:bg-inherit disabled:opacity-50"
                      >
                        {isSavingLead ? 'Saving...' : 'Save Notes & Status'}
                      </button>
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="pt-3 border-t border-inherit flex flex-col gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Administrative Actions</span>

                    <div className="grid grid-cols-2 gap-2">
                      {/* Approve Onboarding */}
                      <button
                        type="button"
                        onClick={handleApproveLead}
                        disabled={isApproving || leadDetail.lead.status === 'approved' || leadDetail.lead.status === 'active_client'}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors ${
                          leadDetail.lead.status === 'approved' || leadDetail.lead.status === 'active_client'
                            ? 'opacity-40 border-inherit cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white border-transparent shadow-xs'
                        }`}
                      >
                        {isApproving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                        <span>{leadDetail.lead.status === 'approved' ? 'Approved' : 'Approve Onboarding'}</span>
                      </button>

                      {/* Issue Portal Invitation */}
                      <button
                        type="button"
                        onClick={handleInviteLead}
                        disabled={isInviting || (leadDetail.lead.status !== 'approved' && leadDetail.lead.status !== 'invitation_sent' && leadDetail.lead.status !== 'active_client')}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors ${
                          leadDetail.lead.status !== 'approved' && leadDetail.lead.status !== 'invitation_sent' && leadDetail.lead.status !== 'active_client'
                            ? 'opacity-40 border-inherit cursor-not-allowed'
                            : 'bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-white dark:text-black border-transparent shadow-xs'
                        }`}
                      >
                        {isInviting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>{leadDetail.lead.status === 'invitation_sent' ? 'Resend Invite' : 'Send Invite'}</span>
                      </button>
                    </div>

                    {/* Configure Services Button */}
                    <button
                      type="button"
                      onClick={() => setShowAddServiceModal(true)}
                      className="w-full py-2 px-3 rounded-xl border border-inherit text-xs font-semibold hover:bg-inherit flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Attach / Configure Management Service</span>
                    </button>

                    {/* Direct Lead Status & Deletion Actions */}
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-inherit">
                      {leadDetail.lead.status !== 'not_proceeding' && (
                        <button
                          type="button"
                          onClick={() => {
                            setLeadToDecline(leadDetail.lead);
                            setDeclineReason('');
                          }}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                            isDark
                              ? 'border-amber-500/40 text-amber-400 hover:bg-amber-500/10'
                              : 'border-amber-600/40 text-amber-700 hover:bg-amber-50'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Decline Lead</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setLeadToDelete(leadDetail.lead);
                        }}
                        className={`py-2 px-3 rounded-xl border border-red-500/40 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center justify-center gap-1.5 transition-colors ${
                          leadDetail.lead.status === 'not_proceeding' ? 'col-span-2' : ''
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Lead</span>
                      </button>
                    </div>
                  </div>

                  {/* Attached Services List */}
                  {leadDetail.services.length > 0 && (
                    <div className="pt-2 border-t border-inherit">
                      <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 block mb-2">
                        Configured Management Services ({leadDetail.services.length})
                      </span>
                      <div className="space-y-1.5">
                        {leadDetail.services.map((srv) => (
                          <div key={srv.id} className="p-2.5 rounded-lg border border-inherit bg-[#FAFAFA] dark:bg-[#141414] flex items-center justify-between text-xs">
                            <div>
                              <span className="font-bold block">{srv.serviceType}</span>
                              <span className="text-[10px] opacity-60 font-mono">
                                R {(srv.agreedPriceCents / 100).toLocaleString()} / {srv.billingInterval}
                                {srv.domain && ` • ${srv.domain}`}
                              </span>
                            </div>
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase font-bold bg-green-500/15 text-green-600 dark:text-green-400">
                              {srv.serviceStatus}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add Management Service Modal */}
      {showAddServiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl flex flex-col gap-4 text-xs">
            <div className="flex items-center justify-between border-b pb-3 border-inherit">
              <h4 className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">Configure Management Service</h4>
              <button type="button" onClick={() => setShowAddServiceModal(false)} className="opacity-60 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddService} className="space-y-3">
              <div>
                <label className="font-bold block mb-1">Service Type</label>
                <select
                  value={newServiceType}
                  onChange={(e) => {
                    setNewServiceType(e.target.value);
                    if (e.target.value === 'Managed Hosting') setNewServicePriceRands('200');
                    if (e.target.value === 'Website Care') setNewServicePriceRands('1000');
                    if (e.target.value === 'Systems Management') setNewServicePriceRands('5000');
                  }}
                  className="w-full p-2 rounded-lg border border-inherit bg-transparent"
                >
                  <option value="Managed Hosting">Managed Hosting (R200/mo)</option>
                  <option value="Website Care">Website Care (R1,000/mo)</option>
                  <option value="Systems Management">Systems Management (R5,000/mo)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">Agreed Rate (ZAR)</label>
                  <input
                    type="number"
                    value={newServicePriceRands}
                    onChange={(e) => setNewServicePriceRands(e.target.value)}
                    className="w-full p-2 rounded-lg border border-inherit bg-transparent font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold block mb-1">Billing Interval</label>
                  <select
                    value={newServiceInterval}
                    onChange={(e) => setNewServiceInterval(e.target.value as any)}
                    className="w-full p-2 rounded-lg border border-inherit bg-transparent"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">Primary Domain / Host</label>
                <input
                  type="text"
                  value={newServiceDomain}
                  onChange={(e) => setNewServiceDomain(e.target.value)}
                  placeholder="e.g. clientdomain.co.za"
                  className="w-full p-2 rounded-lg border border-inherit bg-transparent"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Agreed Scope Notes</label>
                <textarea
                  rows={2}
                  value={newServiceNotes}
                  onChange={(e) => setNewServiceNotes(e.target.value)}
                  placeholder="Details of agreed maintenance SLA, hours, or technical boundaries..."
                  className="w-full p-2 rounded-lg border border-inherit bg-transparent"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddServiceModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-inherit"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingService}
                  className="px-4 py-1.5 rounded-lg bg-[#171717] dark:bg-[#F5F5F5] text-white dark:text-black font-bold uppercase tracking-wider text-[11px]"
                >
                  {isAddingService ? 'Saving...' : 'Attach Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Decline Lead Confirmation Modal */}
      {leadToDecline && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 text-xs ${
            isDark ? 'bg-[#18181B] border-[#27272A] text-[#F5F5F5]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#171717]'
          }`}>
            <div className="flex items-start justify-between border-b pb-3 border-inherit">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-500">
                  <Ban className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Decline Management Lead</h4>
                  <span className="text-[11px] opacity-60">Update status to Not Proceeding</span>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingDecline}
                onClick={() => setLeadToDecline(null)}
                className="opacity-60 hover:opacity-100 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="leading-relaxed opacity-90">
                Are you sure you want to decline the lead from{' '}
                <strong className="font-semibold">{leadToDecline.fullName}</strong>
                {leadToDecline.businessName && ` (${leadToDecline.businessName})`}?
              </p>

              <div className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 text-[11px] leading-relaxed flex items-start gap-2 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Note:</strong> Declining will not delete this lead. The record, contact information, and history will remain in the database marked as <em>Not Proceeding</em>.
                </span>
              </div>

              <div>
                <label className="font-bold block mb-1 text-[11px]">
                  Reason / Internal Note <span className="opacity-50 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={3}
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                  placeholder="e.g. Budget mismatch, out of scope, or client chose alternative..."
                  className="w-full p-2.5 rounded-lg border border-inherit bg-transparent focus:outline-none text-xs"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-inherit flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmittingDecline}
                onClick={() => setLeadToDecline(null)}
                className="px-3.5 py-2 rounded-lg border border-inherit font-medium opacity-80 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingDecline}
                onClick={handleConfirmDecline}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs"
              >
                {isSubmittingDecline ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating...</span>
                  </>
                ) : (
                  <>
                    <Ban className="w-3.5 h-3.5" />
                    <span>Confirm Decline</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Delete Lead Confirmation Modal */}
      {leadToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 text-xs ${
            isDark ? 'bg-[#18181B] border-red-500/30 text-[#F5F5F5]' : 'bg-[#FFFFFF] border-red-500/30 text-[#171717]'
          }`}>
            <div className="flex items-start justify-between border-b pb-3 border-inherit">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-red-500/15 text-red-500">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-red-600 dark:text-red-400">Permanently Delete Lead</h4>
                  <span className="text-[11px] opacity-60">Irreversible Database Removal</span>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingDelete}
                onClick={() => setLeadToDelete(null)}
                className="opacity-60 hover:opacity-100 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="leading-relaxed opacity-90">
                You are about to permanently delete the lead record for:
              </p>

              <div className="p-3.5 rounded-xl border border-inherit bg-black/5 dark:bg-white/5 space-y-1">
                <div className="font-bold text-sm">{leadToDelete.fullName}</div>
                {leadToDelete.businessName && (
                  <div className="opacity-70 text-[11px]">{leadToDelete.businessName}</div>
                )}
                <div className="font-mono text-[11px] opacity-60">{leadToDelete.email}</div>
                <div className="text-[10px] font-mono text-blue-600 dark:text-blue-400">
                  Service: {leadToDelete.requestedService} · Submitted {new Date(leadToDelete.createdAt).toLocaleDateString()}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-[11px] leading-relaxed text-red-600 dark:text-red-400 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Warning:</strong> This will permanently delete the lead record from the live database. Client accounts, invoices, and payments (if any exist) will not be affected. This action cannot be undone.
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-inherit flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmittingDelete}
                onClick={() => setLeadToDelete(null)}
                className="px-3.5 py-2 rounded-lg border border-inherit font-medium opacity-80 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingDelete}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs"
              >
                {isSubmittingDelete ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Permanently Delete Lead</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Decline Confirmation Modal */}
      {showBulkDeclineModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 text-xs ${
            isDark ? 'bg-[#18181B] border-[#27272A] text-[#F5F5F5]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#171717]'
          }`}>
            <div className="flex items-start justify-between border-b pb-3 border-inherit">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-500">
                  <Ban className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">Decline {selectedLeadIds.length} Selected Leads</h4>
                  <span className="text-[11px] opacity-60">Batch status update</span>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingBulkDecline}
                onClick={() => setShowBulkDeclineModal(false)}
                className="opacity-60 hover:opacity-100 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="leading-relaxed opacity-90">
                Are you sure you want to mark all <strong className="font-semibold">{selectedLeadIds.length}</strong> selected leads as <em>Not Proceeding</em>?
              </p>

              <div className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 text-[11px] leading-relaxed flex items-start gap-2 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  All selected records and their inquiry details will be preserved in Supabase. None of the records will be deleted.
                </span>
              </div>

              <div>
                <label className="font-bold block mb-1 text-[11px]">
                  Reason / Note to append <span className="opacity-50 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={bulkDeclineReason}
                  onChange={(e) => setBulkDeclineReason(e.target.value)}
                  placeholder="e.g. Mass review - test inquiries or closed leads..."
                  className="w-full p-2.5 rounded-lg border border-inherit bg-transparent focus:outline-none text-xs"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-inherit flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmittingBulkDecline}
                onClick={() => setShowBulkDeclineModal(false)}
                className="px-3.5 py-2 rounded-lg border border-inherit font-medium opacity-80 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingBulkDecline}
                onClick={handleConfirmBulkDecline}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs"
              >
                {isSubmittingBulkDecline ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating...</span>
                  </>
                ) : (
                  <>
                    <Ban className="w-3.5 h-3.5" />
                    <span>Decline {selectedLeadIds.length} Leads</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Modal */}
      {showBulkDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 text-xs ${
            isDark ? 'bg-[#18181B] border-red-500/30 text-[#F5F5F5]' : 'bg-[#FFFFFF] border-red-500/30 text-[#171717]'
          }`}>
            <div className="flex items-start justify-between border-b pb-3 border-inherit">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-red-500/15 text-red-500">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-red-600 dark:text-red-400">
                    Permanently Delete {selectedLeadIds.length} Leads
                  </h4>
                  <span className="text-[11px] opacity-60">Batch Irreversible Removal</span>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingBulkDelete}
                onClick={() => setShowBulkDeleteModal(false)}
                className="opacity-60 hover:opacity-100 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="leading-relaxed opacity-90">
                You are about to permanently delete <strong className="font-bold text-red-600 dark:text-red-400">{selectedLeadIds.length}</strong> selected lead records from the Supabase database.
              </p>

              <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-[11px] leading-relaxed text-red-600 dark:text-red-400 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Destructive Action:</strong> This will completely remove these records and cannot be undone. Associated client profiles, invoices, and payments (if any exist) are safely preserved.
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-inherit flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmittingBulkDelete}
                onClick={() => setShowBulkDeleteModal(false)}
                className="px-3.5 py-2 rounded-lg border border-inherit font-medium opacity-80 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingBulkDelete}
                onClick={handleConfirmBulkDelete}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 transition-colors shadow-xs"
              >
                {isSubmittingBulkDelete ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Permanently Delete ({selectedLeadIds.length})</span>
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
