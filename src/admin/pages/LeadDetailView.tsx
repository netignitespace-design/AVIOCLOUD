import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useRouter } from '../../router/RouterContext';
import {
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  Globe,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Calendar,
  Share2,
  FileText,
  DollarSign,
  Plus,
  Send,
  UserCheck,
  Ban,
  Check,
  X,
  User,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { InvoiceBuilderModal } from '../components/InvoiceBuilderModal';

interface LeadDetailViewProps {
  leadId: string;
  onBack: () => void;
}

const STAGE_LABELS: Record<string, string> = {
  new: '1. New Lead',
  contacted: '2. Contacted',
  discussion: '3. Qualified',
  awaiting_agreement: '4. Proposal Sent',
  approved: '5. Awaiting Decision',
  invitation_sent: '6. Awaiting Payment',
  active_client: '7. Won',
  not_proceeding: '8. Lost',
};

const STAGE_COLORS: Record<string, string> = {
  new: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
  contacted: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
  discussion: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
  awaiting_agreement: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30',
  approved: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  invitation_sent: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
  active_client: 'bg-green-500/15 text-green-600 dark:text-green-400 border-green-500/30',
  not_proceeding: 'bg-zinc-500/15 text-zinc-500 dark:text-zinc-400 border-zinc-500/30',
};

export function LeadDetailView({ leadId, onBack }: LeadDetailViewProps) {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [activeTab, setActiveTab] = useState<'overview' | 'activity' | 'followups' | 'quotes' | 'affiliate'>('overview');

  const [leadData, setLeadData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Status transition state
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Lost modal state
  const [showLostModal, setShowLostModal] = useState(false);
  const [lostReason, setLostReason] = useState('Price too high');
  const [customLostReason, setCustomLostReason] = useState('');

  // Add Follow-up state
  const [showAddFollowup, setShowAddFollowup] = useState(false);
  const [followupTitle, setFollowupTitle] = useState('');
  const [followupType, setFollowupType] = useState('Call');
  const [followupDate, setFollowupDate] = useState('');
  const [followupNotes, setFollowupNotes] = useState('');
  const [isSubmittingFollowup, setIsSubmittingFollowup] = useState(false);

  // Add Note state
  const [newNote, setNewNote] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);

  // Invoice builder modal
  const [showInvoiceBuilder, setShowInvoiceBuilder] = useState(false);

  const loadLead = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch(`/api/portal/admin/management-leads/${leadId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Lead not found');
      const data = await res.json();
      if (data.success) {
        setLeadData(data);
      } else {
        throw new Error(data.error || 'Failed to load lead');
      }
    } catch (err: any) {
      setError(err.message || 'Error loading lead details');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLead();
  }, [leadId, token]);

  const handleStageChange = async (newStatus: string, reason?: string) => {
    if (!token || !leadData?.lead) return;
    try {
      setIsUpdatingStatus(true);
      setActionNotice(null);

      const res = await fetch(`/api/portal/admin/management-leads/${leadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStatus,
          reason: reason || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update stage');
      }

      setActionNotice({
        type: 'success',
        message: `Lead transitioned to ${STAGE_LABELS[newStatus] || newStatus}`,
      });

      await loadLead();
    } catch (err: any) {
      setActionNotice({
        type: 'error',
        message: err.message || 'Error updating stage',
      });
    } finally {
      setIsUpdatingStatus(false);
      setShowLostModal(false);
    }
  };

  const handleConvertToCustomer = async () => {
    if (!token || !leadData?.lead) return;
    try {
      setIsUpdatingStatus(true);
      // Moving to Won idempotently creates or links customer profile
      const res = await fetch(`/api/portal/admin/management-leads/${leadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: 'active_client',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Conversion failed');
      setActionNotice({
        type: 'success',
        message: 'Lead marked as Won and linked to Customer Account.',
      });
      await loadLead();
    } catch (err: any) {
      setActionNotice({
        type: 'error',
        message: err.message || 'Failed to convert lead to customer',
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleCreateFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !leadData?.lead) return;
    try {
      setIsSubmittingFollowup(true);
      const res = await fetch('/api/portal/admin/crm/followups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          leadId,
          leadName: leadData.lead.fullName || leadData.lead.businessName || 'Lead',
          title: `[${followupType}] ${followupTitle}`,
          scheduledAt: followupDate,
          notes: followupNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to schedule follow-up');
      setShowAddFollowup(false);
      setFollowupTitle('');
      setFollowupNotes('');
      setFollowupDate('');
      setActionNotice({ type: 'success', message: 'Follow-up scheduled successfully' });
      await loadLead();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Error scheduling follow-up' });
    } finally {
      setIsSubmittingFollowup(false);
    }
  };

  const handleToggleFollowup = async (followupId: string, currentCompleted: boolean) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/portal/admin/crm/followups/${followupId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ completed: !currentCompleted }),
      });
      if (res.ok) {
        await loadLead();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newNote.trim() || !leadData?.lead) return;
    try {
      setIsAddingNote(true);
      const existingNotes = leadData.lead.internalNotes || '';
      const timestamp = new Date().toLocaleString();
      const updatedNotes = existingNotes
        ? `[${timestamp} - ${user?.fullName || 'Admin'}]: ${newNote.trim()}\n\n${existingNotes}`
        : `[${timestamp} - ${user?.fullName || 'Admin'}]: ${newNote.trim()}`;

      const res = await fetch(`/api/portal/admin/management-leads/${leadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ internalNotes: updatedNotes }),
      });
      if (res.ok) {
        setNewNote('');
        setActionNotice({ type: 'success', message: 'Note added to activity timeline' });
        await loadLead();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', message: 'Failed to add note' });
    } finally {
      setIsAddingNote(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <Loader2 className="w-8 h-8 animate-spin opacity-50" />
        <span className="text-xs font-mono opacity-60">Loading Lead Profile...</span>
      </div>
    );
  }

  if (error || !leadData?.lead) {
    return (
      <div className="p-8 text-center flex flex-col items-center gap-4">
        <AlertCircle className="w-10 h-10 text-red-500" />
        <h2 className="text-lg font-bold">Failed to load lead profile</h2>
        <p className="text-xs opacity-60 max-w-md">{error || 'Lead could not be found'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold"
        >
          Return to Pipeline
        </button>
      </div>
    );
  }

  const lead = leadData.lead;
  const stageHistory = leadData.stageHistory || [];
  const followups = leadData.followups || [];
  const invoices = leadData.invoices || [];
  const client = leadData.client;
  const affiliate = leadData.affiliate;

  const currentStageKey = lead.status || 'new';

  const hasAutomaticFollowup = followups.some(
    (f: any) => f.title === 'New Enquiry Follow-up' && !f.completed
  );

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto pb-12">
      {/* Top Back Navigation & Action Notices */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Sales Pipeline</span>
        </button>

        {client?.id && (
          <button
            type="button"
            onClick={() => navigate(`/admin/crm/clients/${client.id}`)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 cursor-pointer"
          >
            <span>View Connected Client Profile</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {actionNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-all ${
            actionNotice.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
              : 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="p-1 opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* LEAD PROFILE HEADER */}
      <div
        className={`p-6 rounded-2xl border flex flex-col gap-6 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {lead.businessName || lead.fullName}
              </h1>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold border ${
                  STAGE_COLORS[currentStageKey] || STAGE_COLORS.new
                }`}
              >
                {STAGE_LABELS[currentStageKey] || currentStageKey}
              </span>
              {hasAutomaticFollowup && (
                <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                  Auto-Set Follow-up Active
                </span>
              )}
              {lead.source === 'affiliate' ? (
                <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
                  Affiliate: {lead.referralCode || 'Referred'}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-zinc-500/10 text-zinc-500 border border-zinc-500/20">
                  Direct Enquiry
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs opacity-70 pt-1">
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                <span className="font-semibold">{lead.fullName}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                <a href={`mailto:${lead.email}`} className="hover:underline">
                  {lead.email}
                </a>
              </div>
              {lead.phone && (
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  <a href={`tel:${lead.phone}`} className="hover:underline">
                    {lead.phone}
                  </a>
                </div>
              )}
              {lead.websiteUrl && (
                <div className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  <a
                    href={lead.websiteUrl.startsWith('http') ? lead.websiteUrl : `https://${lead.websiteUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline truncate max-w-xs"
                  >
                    {lead.websiteUrl}
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Quick Actions Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono opacity-60">Stage:</span>
              <select
                disabled={isUpdatingStatus}
                value={currentStageKey}
                onChange={(e) => {
                  const newStage = e.target.value;
                  if (newStage === 'not_proceeding') {
                    setShowLostModal(true);
                  } else {
                    handleStageChange(newStage);
                  }
                }}
                className={`text-xs font-semibold px-3 py-2 rounded-xl border cursor-pointer focus:outline-none ${
                  isDark ? 'bg-[#14141A] border-white/10' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <option value="new">1. New Lead</option>
                <option value="contacted">2. Contacted</option>
                <option value="discussion">3. Qualified</option>
                <option value="awaiting_agreement">4. Proposal Sent</option>
                <option value="approved">5. Awaiting Decision</option>
                <option value="invitation_sent">6. Awaiting Payment</option>
                <option value="active_client">7. Won</option>
                <option value="not_proceeding">8. Lost</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab('followups');
                setShowAddFollowup(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-inherit hover:bg-zinc-500/10 transition-colors cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule Follow-up</span>
            </button>

            {currentStageKey !== 'active_client' && (
              <button
                type="button"
                onClick={handleConvertToCustomer}
                disabled={isUpdatingStatus}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-green-600 hover:bg-green-700 text-white transition-all shadow-xs cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Mark as Won</span>
              </button>
            )}

            {currentStageKey !== 'not_proceeding' && (
              <button
                type="button"
                onClick={() => setShowLostModal(true)}
                disabled={isUpdatingStatus}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-zinc-500/30 text-zinc-500 hover:bg-zinc-500/10 cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Mark as Lost</span>
              </button>
            )}
          </div>
        </div>

        {/* Lead Key Specs Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-inherit">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-50 block">Service Required</span>
            <span className="text-xs font-bold">{lead.requestedService || 'Managed Cloud'}</span>
          </div>
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-50 block">Inquiry Date</span>
            <span className="text-xs font-bold">{new Date(lead.createdAt).toLocaleDateString()}</span>
          </div>
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-50 block">Lead Source</span>
            <span className="text-xs font-bold">
              {lead.source === 'affiliate' ? `Affiliate (${lead.referralCode || 'Code'})` : 'Direct Submission'}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-50 block">Assigned Staff</span>
            <span className="text-xs font-bold">{lead.approvedBy || 'Admin Team'}</span>
          </div>
        </div>
      </div>

      {/* TABS NAVIGATION */}
      <div className="flex border-b border-inherit gap-2 overflow-x-auto">
        {[
          { key: 'overview', label: '1. Overview' },
          { key: 'activity', label: '2. Activity' },
          { key: 'followups', label: `3. Follow-ups (${followups.filter((f: any) => !f.completed).length})` },
          { key: 'quotes', label: `4. Quotes & Invoices (${invoices.length})` },
          { key: 'affiliate', label: '5. Affiliate Attribution' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as any)}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === tab.key
                ? 'border-current opacity-100'
                : 'border-transparent opacity-50 hover:opacity-80'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB CONTENT: 1. OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 flex flex-col gap-6">
            {/* Requirements & Description */}
            <div
              className={`p-6 rounded-2xl border flex flex-col gap-4 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <h3 className="text-sm font-bold flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-500" />
                <span>Client Requirements & Submission Scope</span>
              </h3>
              <div
                className={`p-4 rounded-xl text-xs leading-relaxed whitespace-pre-wrap font-sans ${
                  isDark ? 'bg-[#14141A] border border-white/5' : 'bg-[#F8FAFC] border border-[#E2E8F0]'
                }`}
              >
                {lead.requirements || 'No specific requirements submitted with this inquiry.'}
              </div>

              {lead.websiteUrl && (
                <div className="flex items-center gap-3 pt-2 text-xs">
                  <span className="font-semibold opacity-70">Target Domain:</span>
                  <a
                    href={lead.websiteUrl.startsWith('http') ? lead.websiteUrl : `https://${lead.websiteUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>{lead.websiteUrl}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>

            {/* Internal Staff Notes */}
            <div
              className={`p-6 rounded-2xl border flex flex-col gap-4 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <h3 className="text-sm font-bold flex items-center justify-between">
                <span>Internal Staff Notes</span>
                <span className="text-[10px] font-mono opacity-50">Private to Administrators</span>
              </h3>

              <form onSubmit={handleAddNote} className="flex flex-col gap-3">
                <textarea
                  rows={3}
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Record call outcome, proposal feedback, or internal task note..."
                  className={`w-full p-3 text-xs rounded-xl border focus:outline-none focus:ring-1 focus:ring-current ${
                    isDark ? 'bg-[#14141A] border-white/10' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                  }`}
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isAddingNote || !newNote.trim()}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 disabled:opacity-50 cursor-pointer"
                  >
                    {isAddingNote ? 'Saving...' : 'Post Internal Note'}
                  </button>
                </div>
              </form>

              {lead.internalNotes ? (
                <div
                  className={`mt-2 p-4 rounded-xl text-xs leading-relaxed whitespace-pre-wrap ${
                    isDark ? 'bg-[#14141A] border border-white/5 opacity-80' : 'bg-[#F8FAFC] border border-[#E2E8F0] opacity-90'
                  }`}
                >
                  {lead.internalNotes}
                </div>
              ) : (
                <p className="text-xs opacity-40 italic">No notes logged yet.</p>
              )}
            </div>
          </div>

          {/* Sidebar Metadata */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <div
              className={`p-6 rounded-2xl border flex flex-col gap-4 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <h3 className="text-xs font-mono uppercase tracking-wider opacity-60">Lead Information</h3>
              <div className="flex flex-col gap-3 text-xs">
                <div>
                  <span className="opacity-50 block text-[10px] font-mono">Full Contact Name</span>
                  <span className="font-bold">{lead.fullName}</span>
                </div>
                <div>
                  <span className="opacity-50 block text-[10px] font-mono">Business Name</span>
                  <span className="font-bold">{lead.businessName || 'N/A (Individual)'}</span>
                </div>
                <div>
                  <span className="opacity-50 block text-[10px] font-mono">Primary Email</span>
                  <a href={`mailto:${lead.email}`} className="font-mono text-blue-500 hover:underline">
                    {lead.email}
                  </a>
                </div>
                <div>
                  <span className="opacity-50 block text-[10px] font-mono">Contact Phone</span>
                  <span className="font-mono">{lead.phone || 'Not provided'}</span>
                </div>
                <div>
                  <span className="opacity-50 block text-[10px] font-mono">Preferred Contact Method</span>
                  <span className="font-semibold">{lead.preferredContactMethod || 'Email'}</span>
                </div>
                <div>
                  <span className="opacity-50 block text-[10px] font-mono">Origin Landing Page</span>
                  <span className="font-mono">{lead.sourcePage || '/managed-hosting'}</span>
                </div>
                <div>
                  <span className="opacity-50 block text-[10px] font-mono">Created On</span>
                  <span className="font-mono">{new Date(lead.createdAt).toLocaleString()}</span>
                </div>
                <div>
                  <span className="opacity-50 block text-[10px] font-mono">Last Activity</span>
                  <span className="font-mono">{new Date(lead.updatedAt).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: 2. ACTIVITY TIMELINE */}
      {activeTab === 'activity' && (
        <div
          className={`p-6 rounded-2xl border flex flex-col gap-6 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-500" />
              <span>Lead History & Stage Transitions</span>
            </h3>
            <span className="text-[10px] font-mono opacity-50">Authoritative Audit Trail</span>
          </div>

          <div className="flex flex-col gap-4 relative pl-6 border-l-2 border-inherit">
            {stageHistory.length === 0 ? (
              <div className="py-6 text-xs opacity-50">
                Initial lead created on {new Date(lead.createdAt).toLocaleString()}. No subsequent stage movements logged.
              </div>
            ) : (
              stageHistory.map((item: any) => (
                <div key={item.id} className="relative flex flex-col gap-1.5 pb-4">
                  <div className="absolute -left-[31px] top-1 w-3 h-3 rounded-full bg-blue-500 ring-4 ring-inherit" />
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold">
                      {STAGE_LABELS[item.previous_stage] || item.previous_stage} →{' '}
                      <span className="text-blue-600 dark:text-blue-400 font-extrabold">
                        {STAGE_LABELS[item.new_stage] || item.new_stage}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono opacity-50">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>

                  {item.reason && (
                    <p className="text-xs p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400">
                      <span className="font-bold">Reason:</span> {item.reason}
                    </p>
                  )}

                  <span className="text-[10px] font-mono opacity-40">
                    Changed by: {item.actor_name || 'System Administrator'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: 3. FOLLOW-UPS */}
      {activeTab === 'followups' && (
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-500" />
              <span>Scheduled Follow-ups for this Lead ({followups.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowAddFollowup(!showAddFollowup)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Follow-up</span>
            </button>
          </div>

          {showAddFollowup && (
            <div
              className={`p-5 rounded-2xl border ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <h4 className="text-xs font-bold mb-3">Schedule Follow-up Action</h4>
              <form onSubmit={handleCreateFollowup} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Action Type</label>
                  <select
                    value={followupType}
                    onChange={(e) => setFollowupType(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  >
                    <option value="Call">Phone Call</option>
                    <option value="Email">Send Email</option>
                    <option value="Meeting">Meeting / Demo</option>
                    <option value="Proposal Review">Proposal Review</option>
                    <option value="Follow-up">General Follow-up</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Scheduled Date & Time *</label>
                  <input
                    type="datetime-local"
                    required
                    value={followupDate}
                    onChange={(e) => setFollowupDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  >
                  </input>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Follow-up Goal / Title *</label>
                  <input
                    type="text"
                    required
                    value={followupTitle}
                    onChange={(e) => setFollowupTitle(e.target.value)}
                    placeholder="e.g. Confirm budget and discuss server migration timeline..."
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Context / Notes</label>
                  <input
                    type="text"
                    value={followupNotes}
                    onChange={(e) => setFollowupNotes(e.target.value)}
                    placeholder="Key talking points or previous objections..."
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddFollowup(false)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold opacity-70 hover:opacity-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingFollowup}
                    className="px-4 py-1.5 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 cursor-pointer"
                  >
                    {isSubmittingFollowup ? 'Scheduling...' : 'Save Follow-up'}
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {followups.length === 0 ? (
              <div
                className={`p-8 rounded-2xl border text-center text-xs opacity-50 ${
                  isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                }`}
              >
                No follow-ups currently scheduled for this lead.
              </div>
            ) : (
              followups.map((fol: any) => {
                const isOverdue = new Date(fol.scheduled_at || fol.scheduledAt) < new Date() && !fol.completed;
                return (
                  <div
                    key={fol.id}
                    className={`p-4 rounded-xl border flex items-start justify-between gap-3 transition-colors ${
                      fol.completed
                        ? 'opacity-50 line-through'
                        : isOverdue
                        ? 'border-red-500/40 bg-red-500/5'
                        : isDark
                        ? 'bg-[#18181B] border-[#27272A]'
                        : 'bg-white border-[#E4E4E7]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={fol.completed}
                        onChange={() => handleToggleFollowup(fol.id, fol.completed)}
                        className="mt-1 w-4 h-4 rounded border-gray-300 cursor-pointer"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold">{fol.title}</span>
                          {isOverdue && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-red-500/20 text-red-600 dark:text-red-400">
                              OVERDUE
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[10px] font-mono opacity-50">
                          <Clock className="w-3 h-3" />
                          <span>{new Date(fol.scheduled_at || fol.scheduledAt).toLocaleString()}</span>
                        </div>
                        {fol.notes && <p className="text-xs opacity-80 mt-1">{fol.notes}</p>}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleFollowup(fol.id, fol.completed)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-inherit hover:bg-zinc-500/10 cursor-pointer"
                    >
                      {fol.completed ? 'Mark Pending' : 'Mark Done'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: 4. QUOTES & INVOICES */}
      {activeTab === 'quotes' && (
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-500" />
              <span>Issued Quotes & Billing Invoices ({invoices.length})</span>
            </h3>

            {client?.id ? (
              <button
                type="button"
                onClick={() => setShowInvoiceBuilder(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Invoice / Quote</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConvertToCustomer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white cursor-pointer"
              >
                <span>Link Client Account First to Issue Invoices</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {invoices.length === 0 ? (
              <div
                className={`p-8 rounded-2xl border text-center text-xs opacity-50 ${
                  isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                }`}
              >
                No invoices or quotes currently issued for this lead or connected client account.
              </div>
            ) : (
              invoices.map((inv: any) => (
                <div
                  key={inv.id}
                  className={`p-4 rounded-xl border flex items-center justify-between gap-4 ${
                    isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                  }`}
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-bold font-mono">{inv.invoiceNumber}</span>
                    <span className="text-[11px] opacity-60">Due: {new Date(inv.dueDate).toLocaleDateString()}</span>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-xs font-bold font-mono">
                      R{((inv.totalAmountCents || inv.total_cents || 0) / 100).toFixed(2)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                        inv.status === 'Paid'
                          ? 'bg-emerald-500/15 text-emerald-600'
                          : 'bg-amber-500/15 text-amber-600'
                      }`}
                    >
                      {inv.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: 5. AFFILIATE ATTRIBUTION */}
      {activeTab === 'affiliate' && (
        <div
          className={`p-6 rounded-2xl border flex flex-col gap-6 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Share2 className="w-4 h-4 text-purple-500" />
              <span>Affiliate Partner Attribution & Tracking</span>
            </h3>
            <span className="text-[10px] font-mono opacity-50">Authoritative Supabase Record</span>
          </div>

          {lead.source === 'affiliate' || lead.affiliateId ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div
                className={`p-5 rounded-xl border flex flex-col gap-3 ${
                  isDark ? 'bg-[#14141A] border-white/5' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <span className="text-xs font-mono uppercase tracking-wider text-purple-500 font-bold">
                  Attributed Partner Details
                </span>
                <div className="flex flex-col gap-2 text-xs">
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Affiliate Name</span>
                    <span className="font-bold text-sm">
                      {affiliate?.full_name || lead.affiliateName || 'Registered Partner'}
                    </span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Referral Code Used</span>
                    <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                      {lead.referralCode || 'Standard Link'}
                    </span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Database Affiliate ID</span>
                    <span className="font-mono text-[11px] opacity-70">{lead.affiliateId || 'None'}</span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Partner Email</span>
                    <span className="font-mono">{affiliate?.email || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div
                className={`p-5 rounded-xl border flex flex-col gap-3 ${
                  isDark ? 'bg-[#14141A] border-white/5' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <span className="text-xs font-mono uppercase tracking-wider text-emerald-500 font-bold">
                  Commission Terms
                </span>
                <div className="flex flex-col gap-2 text-xs">
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Commission Rate</span>
                    <span className="font-bold">{affiliate?.commission_rate_percent || 10}% Recurring</span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Commission Status</span>
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      Eligible upon paid invoice settlement
                    </span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Attribution Lock Status</span>
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      Immutable (Bound at inquiry submission)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-xl border border-dashed border-inherit text-center flex flex-col items-center gap-2">
              <span className="text-xs font-bold">Direct Inquiry — No Affiliate Attribution</span>
              <p className="text-xs opacity-50 max-w-sm">
                This customer discovered AVIO CLOUD directly without an active affiliate referral link or code.
              </p>
            </div>
          )}
        </div>
      )}

      {/* LOST REASON MODAL */}
      {showLostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className={`max-w-md w-full p-6 rounded-2xl border shadow-xl flex flex-col gap-4 ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-red-600 dark:text-red-400">Mark Lead as Lost</h3>
              <button
                type="button"
                onClick={() => setShowLostModal(false)}
                className="p-1 opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs opacity-70 leading-relaxed">
              Please specify the primary reason why this sales opportunity is not proceeding. This will be preserved in the CRM audit history.
            </p>

            <div className="flex flex-col gap-2 text-xs">
              <label className="text-[10px] font-mono uppercase opacity-60">Primary Reason</label>
              <select
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                className="p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
              >
                <option value="Price too high">Price too high / Budget mismatch</option>
                <option value="Went with competitor">Went with competitor</option>
                <option value="Project cancelled">Project cancelled / Postponed indefinitely</option>
                <option value="No response / Ghosted">No response / Contact unresponsive</option>
                <option value="Requirements out of scope">Requirements out of scope</option>
                <option value="Other">Other reason</option>
              </select>

              {lostReason === 'Other' && (
                <input
                  type="text"
                  required
                  value={customLostReason}
                  onChange={(e) => setCustomLostReason(e.target.value)}
                  placeholder="Specify reason..."
                  className="mt-1 p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none text-xs"
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowLostModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold opacity-70 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => {
                  const finalReason = lostReason === 'Other' ? customLostReason : lostReason;
                  handleStageChange('not_proceeding', finalReason);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 text-white hover:bg-red-700 cursor-pointer"
              >
                {isUpdatingStatus ? 'Updating...' : 'Confirm Mark as Lost'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INVOICE BUILDER MODAL */}
      {showInvoiceBuilder && client?.id && (
        <InvoiceBuilderModal
          preselectedClientId={client.id}
          clients={[client]}
          onClose={() => {
            setShowInvoiceBuilder(false);
            loadLead();
          }}
          onSuccess={() => {
            setShowInvoiceBuilder(false);
            loadLead();
            setActionNotice({ type: 'success', message: 'Invoice issued successfully' });
          }}
        />
      )}
    </div>
  );
}
