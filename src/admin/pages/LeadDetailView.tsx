import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useRouter } from '../../router/RouterContext';
import type {
  AssignableAdminOption,
  ClientInvitation,
  LeadActivityEntry,
  LeadStageHistoryEntry,
  ManagementLead,
} from '../../portal/types';
import {
  CANONICAL_PIPELINE_STAGES,
  CanonicalPipelineStage,
  calculateWeightedDealCents,
  formatZarFromCents,
  getStageMeta,
  resolveLeadDealValueCents,
  resolveLeadProbabilityPercent,
  resolveLeadStage,
} from '../../portal/crmPipeline';
import {
  ArrowLeft,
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
  Pencil,
  Copy,
  RefreshCw,
  MessageSquarePlus,
} from 'lucide-react';
import { InvoiceBuilderModal } from '../components/InvoiceBuilderModal';
import { RecordFollowupsPanel } from '../components/RecordFollowupsPanel';
import { FollowupFormModal } from '../components/FollowupFormModal';
import { LeadFormModal } from '../components/LeadFormModal';
import { LostLeadModal } from '../components/LostLeadModal';
import { ConvertLeadModal } from '../components/ConvertLeadModal';

interface LeadDetailViewProps {
  leadId: string;
  onBack: () => void;
}

interface TimelineItem {
  id: string;
  source: 'stage_history' | 'activity' | 'followup';
  timestamp: string;
  title: string;
  subtitle?: string | null;
  detail?: string | null;
  actor?: string | null;
  fromStage?: CanonicalPipelineStage | null;
  toStage?: CanonicalPipelineStage | null;
}

const ACTIVITY_ACTION_OPTIONS = [
  { value: 'CALL_LOGGED', label: 'Call Logged' },
  { value: 'EMAIL_SENT', label: 'Email Sent' },
  { value: 'MEETING_HELD', label: 'Discovery / Scoping Meeting' },
  { value: 'PROPOSAL_SENT', label: 'Proposal / Quote Sent' },
  { value: 'INTERNAL_UPDATE', label: 'Internal CRM Update' },
] as const;

const METADATA_HIDDEN_KEYS = new Set([
  'sourcePage',
  'leadType',
  'requirements',
  'preferredContactMethod',
  'websiteUrl',
  'lostReason',
  'invitationSentAt',
  'contactedAt',
  'approvedAt',
  'approvedBy',
  'agreementStatus',
  'paymentStatus',
  'attributionLockedAt',
]);

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-ZA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-ZA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function LeadDetailView({ leadId, onBack }: LeadDetailViewProps) {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const cleanLeadId = typeof leadId === 'string' ? leadId.trim() : '';

  const [activeTab, setActiveTab] = useState<
    'overview' | 'activity' | 'followups' | 'quotes' | 'affiliate'
  >('overview');

  const [leadData, setLeadData] = useState<any | null>(null);
  const [admins, setAdmins] = useState<AssignableAdminOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  // Action feedback & modals
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isAssigningAdmin, setIsAssigningAdmin] = useState(false);
  const [isInvitingClient, setIsInvitingClient] = useState(false);
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [actionNotice, setActionNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [showEditModal, setShowEditModal] = useState(false);
  const [showLostModal, setShowLostModal] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const convertInFlightRef = useRef(false);
  const requestSeqRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const [showScheduleFollowupModal, setShowScheduleFollowupModal] = useState(false);
  const [showInvoiceBuilder, setShowInvoiceBuilder] = useState(false);

  // Internal Note state
  const [newNote, setNewNote] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);

  // Manual Activity Recording & Timeline Filter state
  const [showActivityComposer, setShowActivityComposer] = useState(false);
  const [activityAction, setActivityAction] = useState<string>('CALL_LOGGED');
  const [activityDescription, setActivityDescription] = useState('');
  const [isSavingActivity, setIsSavingActivity] = useState(false);
  const [timelineFilter, setTimelineFilter] = useState<
    'all' | 'stage_history' | 'activity' | 'followup'
  >('all');

  const loadLead = useCallback(async () => {
    activeAbortRef.current?.abort();

    if (!cleanLeadId) {
      setLeadData(null);
      setError('Missing or invalid lead identifier.');
      setErrorStatus(404);
      setIsLoading(false);
      return;
    }

    if (!token) {
      setError('Administrator authentication required. Please sign in again.');
      setErrorStatus(401);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    activeAbortRef.current = controller;
    const reqId = ++requestSeqRef.current;

    try {
      setIsLoading(true);
      setError(null);
      setErrorStatus(null);
      const encodedId = encodeURIComponent(cleanLeadId);
      const [leadRes, adminsRes] = await Promise.all([
        fetch(`/api/portal/admin/management-leads/${encodedId}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        }),
        fetch('/api/portal/admin/assignable-admins', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        }).catch(() => null),
      ]);

      if (controller.signal.aborted || reqId !== requestSeqRef.current) return;

      const data = await leadRes.json().catch(() => null);
      if (controller.signal.aborted || reqId !== requestSeqRef.current) return;

      if (!leadRes.ok || !data?.success || !data?.lead) {
        setErrorStatus(leadRes.status || null);
        throw new Error(
          data?.error ||
            (leadRes.status === 404
              ? 'The requested lead record could not be found.'
              : `Unable to load lead profile (HTTP ${leadRes.status}).`)
        );
      }

      const canonical = resolveLeadStage(data.lead);
      setLeadData({
        ...data,
        lead: {
          ...data.lead,
          status: canonical,
          pipelineStage: canonical,
        },
      });

      if (adminsRes && adminsRes.ok) {
        const admJson = await adminsRes.json().catch(() => null);
        if (
          !controller.signal.aborted &&
          reqId === requestSeqRef.current &&
          admJson?.success &&
          Array.isArray(admJson.admins)
        ) {
          setAdmins(admJson.admins);
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted || reqId !== requestSeqRef.current) {
        return;
      }
      setError(err?.message || 'Error loading lead details');
    } finally {
      if (reqId === requestSeqRef.current && !controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [cleanLeadId, token]);

  useEffect(() => {
    setLeadData(null);
    setError(null);
    setErrorStatus(null);
    setActionNotice(null);
    setLastInviteLink(null);
    setActiveTab('overview');
  }, [cleanLeadId]);

  useEffect(() => {
    loadLead();
    return () => {
      activeAbortRef.current?.abort();
    };
  }, [loadLead]);

  const adminNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const adm of admins) {
      if (adm?.id) {
        map.set(adm.id, adm.fullName || adm.email || 'Admin');
      }
    }
    return map;
  }, [admins]);

  // Extract related collections safely BEFORE hooks so hook call order never changes across renders
  const lead: ManagementLead | null = leadData?.lead ?? null;
  const stageHistory: LeadStageHistoryEntry[] = Array.isArray(leadData?.stageHistory)
    ? leadData.stageHistory
    : [];
  const activities: LeadActivityEntry[] = Array.isArray(leadData?.activities)
    ? leadData.activities
    : [];
  const followups: any[] = Array.isArray(leadData?.followups) ? leadData.followups : [];
  const invoices: any[] = Array.isArray(leadData?.invoices) ? leadData.invoices : [];
  const client = leadData?.client ?? null;
  const affiliate = leadData?.affiliate ?? null;
  const invitation: ClientInvitation | null = leadData?.invitation ?? null;
  const leadUpdatedAtFallback = lead?.updatedAt || lead?.createdAt || '';

  // Coherent chronological multi-source timeline (must be declared unconditionally above early returns)
  const mergedTimeline: TimelineItem[] = useMemo(() => {
    if (!leadData?.lead) return [];
    const items: TimelineItem[] = [];

    stageHistory.forEach((h, idx) => {
      if (!h) return;
      const fromVal = h.fromStage ?? h.previous_stage ?? null;
      const toVal = h.toStage ?? h.new_stage ?? 'new';
      const ts = h.createdAt || h.created_at || leadUpdatedAtFallback;
      const actor = h.actorName || h.actor_name || 'System';
      items.push({
        id: `sh_${h.id ?? idx}`,
        source: 'stage_history',
        timestamp: ts,
        title: fromVal
          ? `${getStageMeta(fromVal).label} -> ${getStageMeta(toVal).label}`
          : `Initial stage: ${getStageMeta(toVal).label}`,
        detail: h.reason || null,
        actor,
        fromStage: fromVal ? resolveLeadStage({ pipelineStage: fromVal }) : null,
        toStage: resolveLeadStage({ pipelineStage: toVal }),
      });
    });

    activities.forEach((act, idx) => {
      if (!act) return;
      const ts = act.createdAt || act.timestamp || leadUpdatedAtFallback;
      const rawAction =
        typeof act.action === 'string' && act.action.trim()
          ? act.action.replace(/_/g, ' ')
          : 'Activity Logged';
      items.push({
        id: `act_${act.id ?? idx}`,
        source: 'activity',
        timestamp: ts,
        title: rawAction,
        detail: act.description ?? null,
        actor: act.actorName || 'Administrator',
      });
    });

    followups.forEach((fol, idx) => {
      if (!fol) return;
      const scheduled = fol.scheduledAt || fol.dueAt || fol.createdAt || null;
      const ts = fol.completedAt || fol.updatedAt || scheduled || fol.createdAt || '';
      const baseStatus = fol.status || (fol.completed ? 'completed' : 'pending');
      const isDynOverdue =
        Boolean(fol.isOverdue) ||
        ((baseStatus === 'pending' || baseStatus === 'in_progress') &&
          Boolean(scheduled) &&
          !Number.isNaN(new Date(scheduled).getTime()) &&
          new Date(scheduled).getTime() < Date.now());
      const statusLabel = isDynOverdue ? 'overdue' : baseStatus;

      items.push({
        id: `fol_${fol.id ?? idx}`,
        source: 'followup',
        timestamp: ts,
        title: fol.title || 'Follow-up Reminder',
        subtitle: `Status: ${statusLabel} • Scheduled ${formatShortDate(scheduled)}`,
        detail: fol.outcome || fol.notes || fol.completionNotes || fol.description || null,
        actor:
          fol.assignedAdmin?.fullName ||
          fol.assignedAdminName ||
          (fol.source === 'automation' ? 'Automation' : 'CRM'),
      });
    });

    const safeTimestampMs = (ts: string | null | undefined) => {
      if (!ts) return 0;
      const ms = new Date(ts).getTime();
      return Number.isNaN(ms) ? 0 : ms;
    };

    return items.sort((a, b) => safeTimestampMs(b.timestamp) - safeTimestampMs(a.timestamp));
  }, [leadData?.lead, stageHistory, activities, followups, leadUpdatedAtFallback]);

  const filteredTimeline = useMemo(() => {
    if (timelineFilter === 'all') return mergedTimeline;
    return mergedTimeline.filter((item) => item.source === timelineFilter);
  }, [mergedTimeline, timelineFilter]);

  const handleStageChange = async (nextStage: CanonicalPipelineStage, reason?: string) => {
    if (!token || !leadData?.lead) return;
    if (nextStage === 'won') {
      setConvertError(null);
      setShowConvertModal(true);
      return;
    }
    const currentStage = resolveLeadStage(leadData.lead);
    if (nextStage === currentStage) return;

    try {
      setIsUpdatingStatus(true);
      setActionNotice(null);

      const res = await fetch(`/api/portal/admin/management-leads/${encodeURIComponent(cleanLeadId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: nextStage,
          pipelineStage: nextStage,
          reason: reason || undefined,
          lostReason: nextStage === 'lost' ? reason || undefined : undefined,
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to update stage');
      }

      setActionNotice({
        type: 'success',
        message: `Stage updated to ${getStageMeta(nextStage).label}.`,
      });
      await loadLead();
    } catch (err: any) {
      setActionNotice({
        type: 'error',
        message: err.message || 'Error updating stage.',
      });
    } finally {
      setIsUpdatingStatus(false);
      setShowLostModal(false);
    }
  };

  const handleStageRequest = (nextStage: CanonicalPipelineStage) => {
    if (isUpdatingStatus || convertInFlightRef.current) return;
    const current = leadData?.lead ? resolveLeadStage(leadData.lead) : 'new';
    const alreadyConverted =
      current === 'won' && Boolean(leadData?.client?.id || leadData?.lead?.convertedClientId);

    if (nextStage === 'won') {
      if (alreadyConverted) return;
      setConvertError(null);
      setShowConvertModal(true);
      return;
    }
    if (nextStage === current) return;
    if (nextStage === 'lost') {
      setShowLostModal(true);
      return;
    }
    handleStageChange(nextStage);
  };

  const handleConvertToClient = async () => {
    if (!token || !leadData?.lead || isUpdatingStatus || convertInFlightRef.current) return;
    convertInFlightRef.current = true;
    setIsUpdatingStatus(true);
    setConvertError(null);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/portal/admin/management-leads/${encodeURIComponent(cleanLeadId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: 'won',
          pipelineStage: 'won',
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.lead) {
        throw new Error(json?.error || 'Lead conversion failed.');
      }

      setLeadData((prev: any) =>
        prev
          ? {
              ...prev,
              lead: {
                ...prev.lead,
                ...json.lead,
              },
            }
          : prev
      );
      setActionNotice({
        type: 'success',
        message: 'Lead converted to Won and linked to Client Profile.',
      });
      setConvertError(null);
      setShowConvertModal(false);
      await loadLead();
    } catch (err: any) {
      const msg = err?.message || 'Failed to convert lead to client.';
      setConvertError(msg);
      setActionNotice({
        type: 'error',
        message: msg,
      });
    } finally {
      convertInFlightRef.current = false;
      setIsUpdatingStatus(false);
    }
  };

  const handleAssignAdminChange = async (nextAdminId: string) => {
    if (!token || !leadData?.lead) return;
    const prevLead = leadData.lead;
    const matchedAdmin = admins.find((a) => a.id === nextAdminId) || null;

    // Optimistic update
    setLeadData((prev: any) =>
      prev
        ? {
            ...prev,
            lead: {
              ...prev.lead,
              assignedAdminId: nextAdminId || null,
              assignedTo: nextAdminId || null,
              assignedAdminName: matchedAdmin ? matchedAdmin.fullName : null,
              assignedAdmin: matchedAdmin
                ? {
                    id: matchedAdmin.id,
                    fullName: matchedAdmin.fullName,
                    email: matchedAdmin.email,
                    role: matchedAdmin.role,
                  }
                : null,
            },
          }
        : prev
    );

    try {
      setIsAssigningAdmin(true);
      setActionNotice(null);
      const res = await fetch(`/api/portal/admin/management-leads/${encodeURIComponent(cleanLeadId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assignedAdminId: nextAdminId || null,
          assignedTo: nextAdminId || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to update lead owner.');
      }
      setActionNotice({
        type: 'success',
        message: matchedAdmin
          ? `Assigned opportunity to ${matchedAdmin.fullName}.`
          : 'Opportunity unassigned.',
      });
      await loadLead();
    } catch (err: any) {
      // Rollback on failure
      setLeadData((prev: any) => (prev ? { ...prev, lead: prevLead } : prev));
      setActionNotice({
        type: 'error',
        message: err.message || 'Unable to assign administrator.',
      });
    } finally {
      setIsAssigningAdmin(false);
    }
  };

  const handleInviteClient = async () => {
    if (!token || !leadData?.lead || isInvitingClient) return;
    try {
      setIsInvitingClient(true);
      setActionNotice(null);
      const res = await fetch(`/api/portal/admin/management-leads/${encodeURIComponent(cleanLeadId)}/invite`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to send client portal invitation.');
      }
      if (json.inviteLink) {
        setLastInviteLink(json.inviteLink);
      }
      setActionNotice({
        type: 'success',
        message:
          'Client portal invitation issued. Pipeline stage was preserved (conversion happens separately on Won).',
      });
      await loadLead();
    } catch (err: any) {
      setActionNotice({
        type: 'error',
        message: err.message || 'Error issuing client invitation.',
      });
    } finally {
      setIsInvitingClient(false);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!lastInviteLink) return;
    const fullUrl =
      typeof window !== 'undefined' && lastInviteLink.startsWith('/')
        ? `${window.location.origin}${lastInviteLink}`
        : lastInviteLink;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newNote.trim() || !leadData?.lead) return;
    try {
      setIsAddingNote(true);
      const existingNotes = leadData.lead.internalNotes || leadData.lead.notes || '';
      const timestamp = new Date().toLocaleString('en-ZA');
      const updatedNotes = existingNotes
        ? `[${timestamp} - ${user?.fullName || 'Admin'}]: ${newNote.trim()}\n\n${existingNotes}`
        : `[${timestamp} - ${user?.fullName || 'Admin'}]: ${newNote.trim()}`;

      const res = await fetch(`/api/portal/admin/management-leads/${encodeURIComponent(cleanLeadId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          internalNotes: updatedNotes,
          notes: updatedNotes,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to save internal note.');
      }
      setNewNote('');
      setActionNotice({ type: 'success', message: 'Internal note saved.' });
      await loadLead();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Failed to add note.' });
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleRecordActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activityDescription.trim() || isSavingActivity) return;
    try {
      setIsSavingActivity(true);
      setActionNotice(null);
      const res = await fetch(`/api/portal/admin/management-leads/${encodeURIComponent(cleanLeadId)}/activities`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: activityAction,
          description: activityDescription.trim(),
          metadata: {
            recordedFrom: 'lead_detail_workspace',
          },
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to record activity.');
      }
      setActivityDescription('');
      setShowActivityComposer(false);
      setActionNotice({ type: 'success', message: 'Activity recorded to CRM timeline.' });
      await loadLead();
    } catch (err: any) {
      setActionNotice({
        type: 'error',
        message: err.message || 'Unable to record activity.',
      });
    } finally {
      setIsSavingActivity(false);
    }
  };

  // Design tokens (AVIO CLOUD Navy Mirage dual-theme)
  const cardCls = isDark
    ? 'bg-[#172438] border-[#526984]/40 text-[#F1F4F8]'
    : 'bg-white border-[#DCE3EB] text-[#172438]';
  const subSurfaceCls = isDark
    ? 'bg-[#101827] border-[#526984]/30'
    : 'bg-[#F9FAFC] border-[#DCE3EB]';
  const mutedTextCls = isDark ? 'text-[#AAB7C7]' : 'text-[#526984]';
  const subtleTextCls = isDark ? 'text-[#7F91A8]' : 'text-[#7F8DA0]';
  const inputCls = `w-full px-3 py-2 rounded-lg border text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#FF5A1F]/40 focus:border-[#FF5A1F] ${
    isDark
      ? 'bg-[#101827] border-[#526984]/50 text-[#F1F4F8] placeholder:text-[#7F91A8]'
      : 'bg-[#F9FAFC] border-[#DCE3EB] text-[#172438] placeholder:text-[#7F8DA0]'
  }`;

  if (isLoading && !leadData) {
    return (
      <div className="flex flex-col gap-5 max-w-7xl mx-auto pb-12">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className={`inline-flex items-center gap-2 text-xs font-semibold hover:opacity-100 transition-opacity cursor-pointer ${mutedTextCls}`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sales Pipeline</span>
          </button>
          <span className={`text-xs font-mono ${subtleTextCls}`}>Loading lead profile...</span>
        </div>
        <div className={`p-6 rounded-xl border space-y-4 ${cardCls}`}>
          <div className="h-8 w-72 max-w-full rounded bg-slate-500/15 animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-500/10 animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-inherit">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 rounded bg-slate-500/10 animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !lead) {
    const isNotFound = !cleanLeadId || errorStatus === 404 || !error;
    return (
      <div className={`p-10 rounded-xl border text-center flex flex-col items-center gap-3 max-w-xl mx-auto mt-6 ${cardCls}`}>
        <AlertCircle className="w-9 h-9 text-rose-500" />
        <h2 className="text-base font-bold">
          {isNotFound ? 'Lead profile not found' : 'Failed to load lead profile'}
        </h2>
        <p className={`text-xs max-w-md ${mutedTextCls}`}>
          {error || 'The requested lead could not be found.'}
        </p>
        <div className="flex items-center gap-2 pt-2">
          {Boolean(cleanLeadId) && (
            <button
              type="button"
              onClick={loadLead}
              className={`px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                isDark ? 'border-[#526984]/50 hover:bg-white/5' : 'border-[#DCE3EB] hover:bg-[#F4F6F9]'
              }`}
            >
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-lg bg-[#FF5A1F] text-[#101827] text-xs font-bold cursor-pointer"
          >
            Return to Pipeline
          </button>
        </div>
      </div>
    );
  }

  const currentStage = resolveLeadStage(lead);
  const currentStageMeta = getStageMeta(currentStage);
  const dealValueCents = resolveLeadDealValueCents(lead);
  const probabilityPercent = resolveLeadProbabilityPercent(lead);
  const weightedDealCents = calculateWeightedDealCents(dealValueCents, probabilityPercent);
  const leadDisplayName =
    lead.businessName || lead.fullName || lead.contactName || lead.email || 'Lead Opportunity';
  const websiteHref =
    typeof lead.websiteUrl === 'string' && lead.websiteUrl.trim()
      ? lead.websiteUrl.trim().startsWith('http')
        ? lead.websiteUrl.trim()
        : `https://${lead.websiteUrl.trim()}`
      : '';

  const assignedId = lead.assignedAdminId || lead.assignedTo || '';
  const assignedAdminLabel =
    lead.assignedAdminName ||
    lead.assignedAdmin?.fullName ||
    (assignedId ? adminNameById.get(assignedId) : null) ||
    'Unassigned';

  // Open follow-ups are strictly persisted statuses 'pending' or 'in_progress'.
  // Overdue is calculated dynamically via scheduledAt < now and is never persisted as a status.
  const openFollowupsCount = followups.filter((f: any) =>
    f?.status ? f.status === 'pending' || f.status === 'in_progress' : !f?.completed
  ).length;

  const isConverted = currentStage === 'won' && Boolean(client?.id || lead.convertedClientId);
  const connectedClientId = client?.id || lead.convertedClientId || null;

  const progressiveStages = CANONICAL_PIPELINE_STAGES.filter((s) => s.value !== 'lost');
  const currentProgressiveIndex = progressiveStages.findIndex((s) => s.value === currentStage);

  const displayMetadataEntries =
    lead.metadata && typeof lead.metadata === 'object' && !Array.isArray(lead.metadata)
      ? Object.entries(lead.metadata).filter(
          ([k, v]) => !METADATA_HIDDEN_KEYS.has(k) && v !== null && v !== undefined && v !== ''
        )
      : [];

  return (
    <div className="flex flex-col gap-5 max-w-7xl mx-auto pb-12">
      {/* Top Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-2 text-xs font-semibold hover:opacity-100 transition-opacity cursor-pointer ${mutedTextCls}`}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Sales Pipeline</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadLead}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              isDark
                ? 'border-[#526984]/45 text-[#AAB7C7] hover:bg-white/5'
                : 'border-[#DCE3EB] text-[#526984] hover:bg-[#F4F6F9]'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {connectedClientId && (
            <button
              type="button"
              onClick={() => navigate(`/admin/crm/clients/${connectedClientId}`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20 cursor-pointer"
            >
              <span>View Connected Client Profile</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Action Feedback Banner */}
      {actionNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            actionNotice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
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
          <div className="flex items-center gap-2 self-end sm:self-auto">
            {lastInviteLink && actionNotice.type === 'success' && (
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-current/25 font-mono text-[11px] font-semibold hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedInvite ? 'Copied Link' : 'Copy Invite Link'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActionNotice(null)}
              className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* LEAD HEADER CARD */}
      <div className={`p-5 sm:p-6 rounded-xl border flex flex-col gap-5 ${cardCls}`}>
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          {/* Identity & Contact Summary */}
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {leadDisplayName}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${currentStageMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${currentStageMeta.dotClass}`} />
                <span>{currentStageMeta.label}</span>
              </span>
              {(lead.source === 'affiliate' || lead.leadSource === 'affiliate') && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25">
                  Affiliate: {lead.referralCode || 'Referred'}
                </span>
              )}
            </div>

            <div className={`flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs ${mutedTextCls}`}>
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 opacity-75" />
                <span className="font-semibold text-current">
                  {lead.contactName || lead.fullName || 'Contact'}
                </span>
              </div>
              {lead.email && (
                <div className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 opacity-75" />
                  <a href={`mailto:${lead.email}`} className="hover:underline">
                    {lead.email}
                  </a>
                </div>
              )}
              {lead.phone && (
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 opacity-75" />
                  <a href={`tel:${lead.phone}`} className="font-mono hover:underline">
                    {lead.phone}
                  </a>
                </div>
              )}
              {websiteHref && (
                <div className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 opacity-75" />
                  <a
                    href={websiteHref}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline truncate max-w-[220px]"
                  >
                    {lead.websiteUrl}
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowEditModal(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'border-[#526984]/50 text-[#F1F4F8] hover:bg-white/5'
                  : 'border-[#DCE3EB] text-[#172438] hover:bg-[#F4F6F9]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Lead</span>
            </button>

            <select
              aria-label="Change lead pipeline stage"
              disabled={isUpdatingStatus}
              value={currentStage}
              onChange={(e) => handleStageRequest(e.target.value as CanonicalPipelineStage)}
              className={`text-xs font-semibold px-3 py-2 rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FF5A1F]/40 ${
                isDark
                  ? 'bg-[#101827] border-[#526984]/50 text-[#F1F4F8]'
                  : 'bg-[#F9FAFC] border-[#DCE3EB] text-[#172438]'
              }`}
            >
              {CANONICAL_PIPELINE_STAGES.map((st) => (
                <option key={st.value} value={st.value}>
                  Stage: {st.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setActiveTab('activity');
                setShowActivityComposer(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'border-[#526984]/50 text-[#F1F4F8] hover:bg-white/5'
                  : 'border-[#DCE3EB] text-[#172438] hover:bg-[#F4F6F9]'
              }`}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Record Activity</span>
            </button>

            <button
              type="button"
              onClick={() => setShowScheduleFollowupModal(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                isDark
                  ? 'border-[#526984]/50 text-[#F1F4F8] hover:bg-white/5'
                  : 'border-[#DCE3EB] text-[#172438] hover:bg-[#F4F6F9]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule Follow-up</span>
            </button>

            {currentStage !== 'lost' && (
              <button
                type="button"
                onClick={handleInviteClient}
                disabled={isInvitingClient}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                  isDark
                    ? 'border-[#526984]/50 text-[#F1F4F8] hover:bg-white/5'
                    : 'border-[#DCE3EB] text-[#172438] hover:bg-[#F4F6F9]'
                }`}
              >
                {isInvitingClient ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{invitation ? 'Resend Invite' : 'Invite Client'}</span>
              </button>
            )}

            {!isConverted && (
              <button
                type="button"
                onClick={() => {
                  setConvertError(null);
                  setShowConvertModal(true);
                }}
                disabled={isUpdatingStatus}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Convert Lead</span>
              </button>
            )}

            {currentStage !== 'lost' && (
              <button
                type="button"
                onClick={() => setShowLostModal(true)}
                disabled={isUpdatingStatus}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Mark as Lost</span>
              </button>
            )}
          </div>
        </div>

        {/* Commercial Key Specs Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-inherit">
          <div>
            <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
              Deal Value
            </span>
            <span className="text-sm font-bold font-mono tabular-nums mt-0.5 block">
              {formatZarFromCents(dealValueCents)}
            </span>
          </div>
          <div>
            <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
              Win Probability
            </span>
            <span className="text-sm font-bold font-mono tabular-nums mt-0.5 block">
              {probabilityPercent}%
            </span>
          </div>
          <div>
            <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
              Weighted Value
            </span>
            <span className="text-sm font-bold font-mono tabular-nums mt-0.5 block text-emerald-600 dark:text-emerald-400">
              {formatZarFromCents(weightedDealCents)}
            </span>
          </div>
          <div>
            <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
              Requested Service
            </span>
            <span className="text-xs font-semibold mt-1 block truncate">
              {lead.serviceInterested || lead.requestedService || 'Managed Hosting'}
            </span>
          </div>
          <div>
            <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
              Assigned Owner
            </span>
            <span className="text-xs font-semibold mt-1 block truncate">
              {assignedAdminLabel}
            </span>
          </div>
          <div>
            <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
              Created
            </span>
            <span className="text-xs font-mono tabular-nums mt-1 block">
              {formatShortDate(lead.createdAt)}
            </span>
          </div>
        </div>

        {/* Interactive 7-Stage Canonical Pipeline Stepper */}
        <div className="pt-4 border-t border-inherit">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className={`text-[11px] font-semibold uppercase tracking-wider ${subtleTextCls}`}>
              Canonical Pipeline Progression
            </span>
            {currentStage === 'lost' && (
              <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                Closed as Lost — select any stage below to reopen opportunity
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {progressiveStages.map((stage, idx) => {
              const isActive = currentStage === stage.value;
              const isCompleted =
                currentStage !== 'lost' &&
                currentProgressiveIndex !== -1 &&
                idx < currentProgressiveIndex;

              return (
                <button
                  key={stage.value}
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={() => handleStageRequest(stage.value)}
                  className={`px-3 py-2 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                    isActive
                      ? isDark
                        ? 'bg-[#101827] border-[#FF5A1F] text-[#F1F4F8]'
                        : 'bg-[#FFF5F1] border-[#FF5A1F] text-[#172438]'
                      : isCompleted
                      ? isDark
                        ? 'bg-emerald-500/8 border-emerald-500/30 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : isDark
                      ? 'bg-[#101827]/50 border-[#526984]/30 text-[#AAB7C7] hover:border-[#526984]'
                      : 'bg-[#F9FAFC] border-[#DCE3EB] text-[#526984] hover:border-[#AAB7C7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-mono tabular-nums opacity-70">
                      0{stage.order}
                    </span>
                    {isCompleted ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isActive ? stage.dotClass : 'bg-slate-400/40'
                        }`}
                      />
                    )}
                  </div>
                  <div className="text-xs font-bold mt-1 truncate">{stage.label}</div>
                </button>
              );
            })}

            {/* Canonical Stage 7: Lost */}
            <button
              type="button"
              disabled={isUpdatingStatus}
              onClick={() => handleStageRequest('lost')}
              className={`px-3 py-2 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-60 ${
                currentStage === 'lost'
                  ? 'bg-rose-500/12 border-rose-500 text-rose-700 dark:text-rose-300'
                  : isDark
                  ? 'bg-[#101827]/50 border-[#526984]/30 text-[#AAB7C7] hover:border-rose-500/50'
                  : 'bg-[#F9FAFC] border-[#DCE3EB] text-[#526984] hover:border-rose-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-mono tabular-nums opacity-70">07</span>
                <Ban
                  className={`w-3.5 h-3.5 shrink-0 ${
                    currentStage === 'lost' ? 'text-rose-500' : 'opacity-45'
                  }`}
                />
              </div>
              <div className="text-xs font-bold mt-1 truncate">Lost</div>
            </button>
          </div>
        </div>
      </div>

      {/* TABS NAVIGATION */}
      <div className="flex border-b border-inherit gap-1 overflow-x-auto">
        {[
          { key: 'overview', label: 'Overview' },
          { key: 'activity', label: `Activity (${mergedTimeline.length})` },
          { key: 'followups', label: `Follow-ups (${openFollowupsCount})` },
          { key: 'quotes', label: `Quotes & Invoices (${invoices.length})` },
          { key: 'affiliate', label: 'Affiliate Attribution' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as any)}
            className={`px-4 py-2.5 text-xs font-bold transition-all border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === tab.key
                ? 'border-[#FF5A1F] text-current opacity-100'
                : `border-transparent ${mutedTextCls} hover:opacity-90`
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Primary Column */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            {/* Lost Reason Banner (when lost or lostReason exists) */}
            {(currentStage === 'lost' || lead.lostReason) && (
              <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 flex items-start gap-3">
                <Ban className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <div className="font-bold">Closed / Lost Reason</div>
                  <p className="leading-relaxed">
                    {lead.lostReason || 'Marked as Lost without a specified reason.'}
                  </p>
                </div>
              </div>
            )}

            {/* Opportunity & Ownership Panel */}
            <div className={`p-5 rounded-xl border space-y-4 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold tracking-tight">
                  Opportunity & Commercial Summary
                </h3>
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className={`text-xs font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer ${mutedTextCls}`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit Fields</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={`p-3.5 rounded-lg border ${subSurfaceCls}`}>
                  <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
                    Deal Value (ZAR)
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums mt-1 block">
                    {formatZarFromCents(dealValueCents)}
                  </span>
                </div>
                <div className={`p-3.5 rounded-lg border ${subSurfaceCls}`}>
                  <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
                    Win Probability
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums mt-1 block">
                    {probabilityPercent}%
                  </span>
                </div>
                <div className={`p-3.5 rounded-lg border ${subSurfaceCls}`}>
                  <span className={`text-[11px] font-medium block ${subtleTextCls}`}>
                    Weighted Value
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums mt-1 block text-emerald-600 dark:text-emerald-400">
                    {formatZarFromCents(weightedDealCents)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 text-xs">
                <div>
                  <label
                    htmlFor="detail-assigned-admin"
                    className={`block text-[11px] font-semibold mb-1.5 ${mutedTextCls}`}
                  >
                    Assigned Administrator
                  </label>
                  <select
                    id="detail-assigned-admin"
                    disabled={isAssigningAdmin}
                    value={assignedId}
                    onChange={(e) => handleAssignAdminChange(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Unassigned</option>
                    {admins.map((adm) => (
                      <option key={adm.id} value={adm.id}>
                        {adm.fullName} ({adm.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className={`block text-[11px] font-semibold mb-1.5 ${mutedTextCls}`}>
                      Budget Range
                    </span>
                    <div className={`px-3 py-2 rounded-lg border text-xs ${subSurfaceCls}`}>
                      {lead.budgetRange || 'Not specified'}
                    </div>
                  </div>
                  <div>
                    <span className={`block text-[11px] font-semibold mb-1.5 ${mutedTextCls}`}>
                      Portal Invitation
                    </span>
                    <div className={`px-3 py-2 rounded-lg border text-xs font-medium ${subSurfaceCls}`}>
                      {invitation
                        ? `${invitation.status} (${formatShortDate(invitation.createdAt)})`
                        : lead.invitationSentAt
                        ? `Sent ${formatShortDate(lead.invitationSentAt)}`
                        : 'Not sent'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Client Requirements */}
            <div className={`p-5 rounded-xl border space-y-3 ${cardCls}`}>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#FF5A1F]" />
                <span>Client Requirements & Submission Scope</span>
              </h3>
              <div className={`p-4 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap ${subSurfaceCls}`}>
                {lead.requirements || 'No specific requirements submitted with this enquiry.'}
              </div>
            </div>

            {/* Internal Staff Notes */}
            <div className={`p-5 rounded-xl border space-y-4 ${cardCls}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Internal Notes</h3>
                <span className={`text-[11px] ${subtleTextCls}`}>Admin Only</span>
              </div>

              <form onSubmit={handleAddNote} className="flex flex-col gap-2.5">
                <textarea
                  rows={3}
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Append a timestamped internal note, discovery finding, or call summary..."
                  className={inputCls}
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isAddingNote || !newNote.trim()}
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-[#FF5A1F] hover:bg-[#E94B16] text-[#101827] disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    {isAddingNote ? 'Saving...' : 'Post Internal Note'}
                  </button>
                </div>
              </form>

              {lead.internalNotes || lead.notes ? (
                <div className={`p-4 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap ${subSurfaceCls}`}>
                  {lead.internalNotes || lead.notes}
                </div>
              ) : (
                <p className={`text-xs italic ${subtleTextCls}`}>No internal notes recorded yet.</p>
              )}
            </div>
          </div>

          {/* Right Sidebar: Business, Contact & Metadata */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            <div className={`p-5 rounded-xl border space-y-4 ${cardCls}`}>
              <h3 className={`text-xs font-semibold uppercase tracking-wider ${subtleTextCls}`}>
                Business & Contact Details
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Full Contact Name</span>
                  <span className="font-semibold">
                    {lead.contactName || lead.fullName || 'Not provided'}
                  </span>
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Business Name</span>
                  <span className="font-semibold">{lead.businessName || 'Individual / Not provided'}</span>
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Primary Email</span>
                  {lead.email ? (
                    <a href={`mailto:${lead.email}`} className="font-mono text-[#FF5A1F] hover:underline break-all">
                      {lead.email}
                    </a>
                  ) : (
                    <span className={subtleTextCls}>Not provided</span>
                  )}
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Contact Phone</span>
                  <span className="font-mono">{lead.phone || 'Not provided'}</span>
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Preferred Contact Method</span>
                  <span className="font-medium">{lead.preferredContactMethod || 'Email'}</span>
                </div>
                {websiteHref && (
                  <div>
                    <span className={`block text-[11px] ${subtleTextCls}`}>Target Domain / Website</span>
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[#FF5A1F] hover:underline inline-flex items-center gap-1 break-all"
                    >
                      <span>{lead.websiteUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                )}
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Lead Source</span>
                  <span className="font-medium capitalize">
                    {lead.leadSource || lead.source || 'website'}
                  </span>
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Origin Page</span>
                  <span className="font-mono">{lead.sourcePage || '/'}</span>
                </div>
                <div className="pt-2 border-t border-inherit grid grid-cols-1 gap-2">
                  <div>
                    <span className={`block text-[11px] ${subtleTextCls}`}>Created On</span>
                    <span className="font-mono tabular-nums">{formatDateTime(lead.createdAt)}</span>
                  </div>
                  <div>
                    <span className={`block text-[11px] ${subtleTextCls}`}>Last Updated</span>
                    <span className="font-mono tabular-nums">{formatDateTime(lead.updatedAt)}</span>
                  </div>
                </div>
              </div>
            </div>

            {displayMetadataEntries.length > 0 && (
              <div className={`p-5 rounded-xl border space-y-3 ${cardCls}`}>
                <h3 className={`text-xs font-semibold uppercase tracking-wider ${subtleTextCls}`}>
                  Structured Metadata
                </h3>
                <div className="space-y-2 text-xs">
                  {displayMetadataEntries.map(([key, val]) => {
                    let formattedVal = '';
                    try {
                      formattedVal = typeof val === 'object' ? JSON.stringify(val) : String(val);
                    } catch {
                      formattedVal = String(val);
                    }
                    return (
                      <div key={key} className="flex items-start justify-between gap-3">
                        <span className={`font-mono text-[11px] ${subtleTextCls}`}>{key}</span>
                        <span className="font-medium text-right break-all">{formattedVal}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVITY TIMELINE & MANUAL ACTIVITY COMPOSER */}
      {activeTab === 'activity' && (
        <div className="flex flex-col gap-5">
          <div className={`p-5 rounded-xl border space-y-4 ${cardCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#FF5A1F]" />
                  <span>CRM Activity & Stage Timeline</span>
                </h3>
                <p className={`text-xs mt-0.5 ${mutedTextCls}`}>
                  Combined audit trail of stage transitions, logged activities, and CRM follow-ups.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowActivityComposer((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#E94B16] text-[#101827] text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showActivityComposer ? 'Close Form' : 'Record Activity'}</span>
              </button>
            </div>

            {showActivityComposer && (
              <form
                onSubmit={handleRecordActivity}
                className={`p-4 rounded-xl border space-y-3 ${subSurfaceCls}`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="lead-activity-action"
                      className={`block text-[11px] font-semibold mb-1 ${mutedTextCls}`}
                    >
                      Activity Type
                    </label>
                    <select
                      id="lead-activity-action"
                      value={activityAction}
                      onChange={(e) => setActivityAction(e.target.value)}
                      className={inputCls}
                    >
                      {ACTIVITY_ACTION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="lead-activity-description"
                      className={`block text-[11px] font-semibold mb-1 ${mutedTextCls}`}
                    >
                      Activity Summary *
                    </label>
                    <input
                      id="lead-activity-description"
                      type="text"
                      required
                      value={activityDescription}
                      onChange={(e) => setActivityDescription(e.target.value)}
                      placeholder="e.g. Held 20-min discovery call covering hosting migration & SLA"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowActivityComposer(false)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      isDark ? 'border-[#526984]/45' : 'border-[#DCE3EB]'
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingActivity || !activityDescription.trim()}
                    className="px-4 py-1.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E94B16] text-[#101827] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingActivity && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Activity</span>
                  </button>
                </div>
              </form>
            )}

            {/* Source Filter Bar */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {[
                { key: 'all', label: `All (${mergedTimeline.length})` },
                { key: 'stage_history', label: `Stage History (${stageHistory.length})` },
                { key: 'activity', label: `Activities (${activities.length})` },
                { key: 'followup', label: `Follow-ups (${followups.length})` },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setTimelineFilter(f.key as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    timelineFilter === f.key
                      ? 'bg-[#FF5A1F] border-[#FF5A1F] text-[#101827] font-bold'
                      : isDark
                      ? 'border-[#526984]/35 text-[#AAB7C7] hover:bg-white/5'
                      : 'border-[#DCE3EB] text-[#526984] hover:bg-[#F4F6F9]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredTimeline.length === 0 ? (
              <div className={`p-8 rounded-lg border border-dashed text-center text-xs ${mutedTextCls}`}>
                No entries recorded for this filter yet. Lead created on {formatDateTime(lead.createdAt)}.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTimeline.map((item) => {
                  const sourceLabel =
                    item.source === 'stage_history'
                      ? 'Stage Transition'
                      : item.source === 'activity'
                      ? 'Activity Log'
                      : 'Follow-up';
                  const sourceBadgeCls =
                    item.source === 'stage_history'
                      ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                      : item.source === 'activity'
                      ? 'bg-[#FF5A1F]/10 text-[#C83B0B] dark:text-[#FF8559] border-[#FF5A1F]/30'
                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-lg border flex flex-col gap-1.5 ${subSurfaceCls}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${sourceBadgeCls}`}
                          >
                            {sourceLabel}
                          </span>
                          <span className="text-xs font-bold">{item.title}</span>
                        </div>
                        <span className={`text-[11px] font-mono tabular-nums ${subtleTextCls}`}>
                          {formatDateTime(item.timestamp)}
                        </span>
                      </div>

                      {item.subtitle && (
                        <p className={`text-[11px] font-medium ${mutedTextCls}`}>{item.subtitle}</p>
                      )}
                      {item.detail && (
                        <p className={`text-xs leading-relaxed ${mutedTextCls}`}>{item.detail}</p>
                      )}
                      {item.actor && (
                        <span className={`text-[11px] ${subtleTextCls}`}>
                          By {item.actor}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: FOLLOW-UPS */}
      {activeTab === 'followups' && (
        <RecordFollowupsPanel
          recordType="lead"
          recordId={cleanLeadId}
          recordLabel={leadDisplayName}
          defaultCategory="sales"
          title="Lead Follow-ups & Reminders"
          onChanged={loadLead}
        />
      )}

      {/* TAB 4: QUOTES & INVOICES */}
      {activeTab === 'quotes' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-500" />
              <span>Issued Quotes & Billing Invoices ({invoices.length})</span>
            </h3>

            {client?.id ? (
              <button
                type="button"
                onClick={() => setShowInvoiceBuilder(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#FF5A1F] hover:bg-[#E94B16] text-[#101827] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Invoice / Quote</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConvertError(null);
                  setShowConvertModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Convert Lead to Link Client & Issue Invoices</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            {invoices.length === 0 ? (
              <div className={`p-8 rounded-xl border text-center text-xs ${mutedTextCls} ${cardCls}`}>
                No invoices or quotes currently issued for this lead or connected client account.
              </div>
            ) : (
              invoices.map((inv: any, idx: number) => {
                if (!inv) return null;
                const invNumber = inv.invoiceNumber || inv.invoice_number || 'Draft Invoice';
                const invDue = inv.dueDate || inv.due_date || null;
                const invStatus = inv.status || 'Pending';
                return (
                  <div
                    key={inv.id || idx}
                    className={`p-4 rounded-xl border flex items-center justify-between gap-4 ${cardCls}`}
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-bold font-mono">{invNumber}</span>
                      <span className={`text-[11px] ${mutedTextCls}`}>
                        Due: {formatShortDate(invDue)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold font-mono tabular-nums">
                        {formatZarFromCents(inv.totalAmountCents ?? inv.total_cents ?? 0, {
                          includeDecimals: true,
                        })}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase border ${
                          invStatus === 'Paid' || invStatus === 'paid'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                            : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                        }`}
                      >
                        {invStatus}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 5: AFFILIATE ATTRIBUTION */}
      {activeTab === 'affiliate' && (
        <div className={`p-5 rounded-xl border flex flex-col gap-5 ${cardCls}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Share2 className="w-4 h-4 text-violet-500" />
              <span>Affiliate Partner Attribution</span>
            </h3>
            <span className={`text-[11px] ${subtleTextCls}`}>Authoritative CRM Record</span>
          </div>

          {lead.source === 'affiliate' || lead.leadSource === 'affiliate' || lead.affiliateId ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border space-y-2.5 text-xs ${subSurfaceCls}`}>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-400 block">
                  Attributed Partner
                </span>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Affiliate Name</span>
                  <span className="font-bold text-sm">
                    {affiliate?.full_name || affiliate?.fullName || lead.affiliateName || 'Registered Partner'}
                  </span>
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Referral Code</span>
                  <span className="font-mono font-bold text-violet-600 dark:text-violet-400">
                    {lead.referralCode || 'Standard Link'}
                  </span>
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Partner Email</span>
                  <span className="font-mono">{affiliate?.email || 'N/A'}</span>
                </div>
              </div>

              <div className={`p-4 rounded-xl border space-y-2.5 text-xs ${subSurfaceCls}`}>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                  Commission Terms
                </span>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Commission Rate</span>
                  <span className="font-bold font-mono tabular-nums">
                    {affiliate?.commission_rate_percent ?? affiliate?.commissionRatePercent ?? 10}% Recurring
                  </span>
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Commission Status</span>
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    Eligible upon paid invoice settlement
                  </span>
                </div>
                <div>
                  <span className={`block text-[11px] ${subtleTextCls}`}>Attribution Lock</span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    Immutable (bound at enquiry submission)
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className={`p-8 rounded-xl border border-dashed text-center flex flex-col items-center gap-1.5 ${subSurfaceCls}`}>
              <span className="text-xs font-bold">Direct Enquiry — No Affiliate Attribution</span>
              <p className={`text-xs max-w-sm ${mutedTextCls}`}>
                This opportunity originated directly without an active affiliate referral link or code.
              </p>
            </div>
          )}
        </div>
      )}

      {/* EDIT LEAD MODAL */}
      {showEditModal && (
        <LeadFormModal
          mode="edit"
          initialLead={lead}
          admins={admins}
          onClose={() => setShowEditModal(false)}
          onSuccess={() => {
            setShowEditModal(false);
            setActionNotice({ type: 'success', message: 'Lead details updated.' });
            loadLead();
          }}
        />
      )}

      {/* CONVERT LEAD MODAL */}
      {showConvertModal && (
        <ConvertLeadModal
          leadName={leadDisplayName}
          email={lead.email || 'No email'}
          dealValueCents={dealValueCents}
          hasExistingClient={Boolean(connectedClientId)}
          isSubmitting={isUpdatingStatus}
          error={convertError}
          onCancel={() => {
            if (!isUpdatingStatus) {
              setShowConvertModal(false);
              setConvertError(null);
            }
          }}
          onConfirm={handleConvertToClient}
        />
      )}

      {/* LOST REASON MODAL */}
      {showLostModal && (
        <LostLeadModal
          leadName={leadDisplayName}
          isSubmitting={isUpdatingStatus}
          onCancel={() => setShowLostModal(false)}
          onConfirm={(reason) => handleStageChange('lost', reason)}
        />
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
            setActionNotice({ type: 'success', message: 'Invoice issued successfully.' });
          }}
        />
      )}

      {/* QUICK SCHEDULE FOLLOW-UP MODAL */}
      {showScheduleFollowupModal && (
        <FollowupFormModal
          mode="create"
          lockedRecord={{
            recordType: 'lead',
            recordId: cleanLeadId,
            recordLabel: leadDisplayName,
            defaultCategory: 'sales',
          }}
          onClose={() => setShowScheduleFollowupModal(false)}
          onSuccess={() => {
            setShowScheduleFollowupModal(false);
            setActiveTab('followups');
            setActionNotice({ type: 'success', message: 'Follow-up scheduled successfully.' });
            loadLead();
          }}
        />
      )}
    </div>
  );
}
