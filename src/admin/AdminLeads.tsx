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
  X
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

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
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
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null);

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
        sortBy,
        sortOrder,
        page: page.toString(),
        limit: '15',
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

  useEffect(() => {
    loadLeads();
  }, [token, searchQuery, statusFilter, sortBy, sortOrder, page]);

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

      {/* Filter and Search Bar */}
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

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 text-xs">
            <Filter className="w-3.5 h-3.5 opacity-50" />
            <span className="opacity-60 text-[11px]">Status:</span>
          </div>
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
                      <th className="py-3 px-4">Contact / Business</th>
                      <th className="py-3 px-4">Requested Service</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-inherit">
                    {leads.map((l) => {
                      const isSelected = selectedLeadId === l.id;
                      return (
                        <tr
                          key={l.id}
                          onClick={() => loadLeadDetail(l.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? isDark
                                ? 'bg-white/10 font-medium'
                                : 'bg-[#F4F4F5] font-medium'
                              : isDark
                              ? 'hover:bg-white/[0.04]'
                              : 'hover:bg-black/[0.02]'
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex flex-col">
                              <span className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">{l.fullName}</span>
                              <span className="text-[11px] opacity-70">{l.businessName || 'Individual Setup'}</span>
                              <span className="text-[10px] font-mono opacity-50">{l.email}</span>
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
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                loadLeadDetail(l.id);
                              }}
                              className="p-1 rounded-lg hover:bg-inherit opacity-70 hover:opacity-100"
                              title="View details"
                            >
                              <ChevronRight className="w-4 h-4" />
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
    </div>
  );
}
