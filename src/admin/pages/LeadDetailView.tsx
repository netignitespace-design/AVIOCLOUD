import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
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
  Calendar,
  Share2,
  FileText,
  DollarSign,
  Plus,
  Send,
  UserCheck,
  Ban,
  Check,
  User,
  ArrowRight,
  ExternalLink,
  Pencil,
  Copy,
  RefreshCw,
  MessageSquarePlus,
  AlertCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  NoticeBanner,
  Select,
  Skeleton,
  SkeletonCard,
  Tabs,
  Textarea,
  cn,
} from '../../components/portal-ui';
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

  if (isLoading && !leadData) {
    return (
      <div className="flex flex-col gap-5 max-w-7xl mx-auto pb-12">
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            Back to Sales Pipeline
          </Button>
          <span className="text-xs font-mono text-[var(--portal-text-muted)]">
            Loading lead profile...
          </span>
        </div>
        <Card padding="lg" className="space-y-4">
          <Skeleton className="h-7 w-72 max-w-full" />
          <Skeleton className="h-4 w-96 max-w-full" />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-[var(--portal-border)]">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </Card>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SkeletonCard rows={4} />
          <SkeletonCard rows={4} />
          <SkeletonCard rows={4} />
        </div>
      </div>
    );
  }

  if (error || !lead) {
    const isNotFound = !cleanLeadId || errorStatus === 404 || !error;
    return (
      <Card padding="lg" className="max-w-xl mx-auto mt-6 text-center flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
          <AlertCircle className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-[var(--portal-text)]">
          {isNotFound ? 'Lead profile not found' : 'Failed to load lead profile'}
        </h2>
        <p className="text-xs text-[var(--portal-text-secondary)] max-w-md">
          {error || 'The requested lead could not be found.'}
        </p>
        <div className="flex items-center gap-2 pt-2">
          {Boolean(cleanLeadId) && (
            <Button variant="secondary" size="sm" onClick={loadLead}>
              Retry
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={onBack}>
            Return to Pipeline
          </Button>
        </div>
      </Card>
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
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
        >
          Back to Sales Pipeline
        </Button>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={loadLead}
            leftIcon={<RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />}
          >
            Refresh
          </Button>

          {connectedClientId && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/admin/crm/clients/${connectedClientId}`)}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              View Connected Client Profile
            </Button>
          )}
        </div>
      </div>

      {/* Action Feedback Banner */}
      {actionNotice && (
        <NoticeBanner
          tone={actionNotice.type === 'success' ? 'success' : 'danger'}
          message={actionNotice.message}
          action={
            lastInviteLink && actionNotice.type === 'success' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyInviteLink}
                leftIcon={<Copy className="w-3 h-3" />}
              >
                {copiedInvite ? 'Copied Link' : 'Copy Invite Link'}
              </Button>
            ) : undefined
          }
          onDismiss={() => setActionNotice(null)}
        />
      )}

      {/* LEAD HEADER CARD */}
      <Card padding="lg" className="flex flex-col gap-5">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          {/* Identity & Contact Summary */}
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)]">
                {leadDisplayName}
              </h1>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border',
                  currentStageMeta.badgeClass
                )}
              >
                <span className={cn('w-1.5 h-1.5 rounded-xs', currentStageMeta.dotClass)} />
                <span>{currentStageMeta.label}</span>
              </span>
              {(lead.source === 'affiliate' || lead.leadSource === 'affiliate') && (
                <Badge tone="info">Affiliate: {lead.referralCode || 'Referred'}</Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[var(--portal-text-secondary)]">
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 opacity-70" />
                <span className="font-medium text-[var(--portal-text)]">
                  {lead.contactName || lead.fullName || 'Contact'}
                </span>
              </div>
              {lead.email && (
                <div className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 opacity-70" />
                  <a href={`mailto:${lead.email}`} className="hover:underline">
                    {lead.email}
                  </a>
                </div>
              )}
              {lead.phone && (
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 opacity-70" />
                  <a href={`tel:${lead.phone}`} className="font-mono hover:underline">
                    {lead.phone}
                  </a>
                </div>
              )}
              {websiteHref && (
                <div className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 opacity-70" />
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
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowEditModal(true)}
              leftIcon={<Pencil className="w-3.5 h-3.5" />}
            >
              Edit Lead
            </Button>

            <Select
              aria-label="Change lead pipeline stage"
              disabled={isUpdatingStatus}
              value={currentStage}
              onChange={(e) => handleStageRequest(e.target.value as CanonicalPipelineStage)}
              className="w-auto min-h-[34px] py-1.5 text-xs font-medium"
            >
              {CANONICAL_PIPELINE_STAGES.map((st) => (
                <option key={st.value} value={st.value}>
                  Stage: {st.label}
                </option>
              ))}
            </Select>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setActiveTab('activity');
                setShowActivityComposer(true);
              }}
              leftIcon={<MessageSquarePlus className="w-3.5 h-3.5" />}
            >
              Record Activity
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowScheduleFollowupModal(true)}
              leftIcon={<Calendar className="w-3.5 h-3.5" />}
            >
              Schedule Follow-up
            </Button>

            {currentStage !== 'lost' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleInviteClient}
                isLoading={isInvitingClient}
                leftIcon={<Send className="w-3.5 h-3.5" />}
              >
                {invitation ? 'Resend Invite' : 'Invite Client'}
              </Button>
            )}

            {!isConverted && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setConvertError(null);
                  setShowConvertModal(true);
                }}
                disabled={isUpdatingStatus}
                leftIcon={<UserCheck className="w-3.5 h-3.5" />}
              >
                Convert Lead
              </Button>
            )}

            {currentStage !== 'lost' && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setShowLostModal(true)}
                disabled={isUpdatingStatus}
                leftIcon={<Ban className="w-3.5 h-3.5" />}
              >
                Mark as Lost
              </Button>
            )}
          </div>
        </div>

        {/* Commercial Key Specs Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-[var(--portal-border)]">
          <div>
            <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
              Deal Value
            </span>
            <span className="text-sm font-semibold font-mono tabular-nums mt-0.5 block text-[var(--portal-text)]">
              {formatZarFromCents(dealValueCents)}
            </span>
          </div>
          <div>
            <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
              Win Probability
            </span>
            <span className="text-sm font-semibold font-mono tabular-nums mt-0.5 block text-[var(--portal-text)]">
              {probabilityPercent}%
            </span>
          </div>
          <div>
            <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
              Weighted Value
            </span>
            <span className="text-sm font-semibold font-mono tabular-nums mt-0.5 block text-emerald-600 dark:text-emerald-400">
              {formatZarFromCents(weightedDealCents)}
            </span>
          </div>
          <div>
            <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
              Requested Service
            </span>
            <span className="text-xs font-semibold mt-1 block truncate text-[var(--portal-text)]">
              {lead.serviceInterested || lead.requestedService || 'Managed Hosting'}
            </span>
          </div>
          <div>
            <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
              Assigned Owner
            </span>
            <span className="text-xs font-semibold mt-1 block truncate text-[var(--portal-text)]">
              {assignedAdminLabel}
            </span>
          </div>
          <div>
            <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
              Created
            </span>
            <span className="text-xs font-mono tabular-nums mt-1 block text-[var(--portal-text-secondary)]">
              {formatShortDate(lead.createdAt)}
            </span>
          </div>
        </div>

        {/* Interactive 7-Stage Canonical Pipeline Stepper */}
        <div className="pt-4 border-t border-[var(--portal-border)]">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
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
                  className={cn(
                    'px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-60',
                    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--portal-accent)]',
                    isActive
                      ? 'bg-[var(--portal-accent-soft)] border-[var(--portal-accent)] text-[var(--portal-text)]'
                      : isCompleted
                      ? 'bg-emerald-500/8 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--portal-surface-subtle)] border-[var(--portal-border)] text-[var(--portal-text-secondary)] hover:border-[var(--portal-border-strong)]'
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider opacity-75">
                      Step {idx + 1}
                    </span>
                    {isCompleted && <Check className="w-3 h-3 shrink-0" />}
                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-xs bg-[var(--portal-accent)] shrink-0" />
                    )}
                  </div>
                  <div className="text-xs font-semibold mt-0.5 truncate">{stage.label}</div>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* TABS NAVIGATION */}
      <Tabs
        variant="underline"
        ariaLabel="Lead profile sections"
        value={activeTab}
        onChange={(val) => setActiveTab(val)}
        items={[
          { id: 'overview', label: 'Overview' },
          { id: 'activity', label: 'Activity', count: mergedTimeline.length },
          { id: 'followups', label: 'Follow-ups', count: openFollowupsCount },
          { id: 'quotes', label: 'Quotes & Invoices', count: invoices.length },
          { id: 'affiliate', label: 'Affiliate Attribution' },
        ]}
      />

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Primary Column */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            {(currentStage === 'lost' || lead.lostReason) && (
              <NoticeBanner
                tone="danger"
                title="Closed / Lost Reason"
                message={lead.lostReason || 'Marked as Lost without a specified reason.'}
              />
            )}

            {/* Opportunity & Ownership Panel */}
            <Card padding="md" className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Opportunity &amp; Commercial Summary</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowEditModal(true)}
                  leftIcon={<Pencil className="w-3 h-3" />}
                >
                  Edit Fields
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Card padding="sm" surface="subtle">
                  <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
                    Deal Value (ZAR)
                  </span>
                  <span className="text-base font-semibold font-mono tabular-nums mt-1 block text-[var(--portal-text)]">
                    {formatZarFromCents(dealValueCents)}
                  </span>
                </Card>
                <Card padding="sm" surface="subtle">
                  <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
                    Win Probability
                  </span>
                  <span className="text-base font-semibold font-mono tabular-nums mt-1 block text-[var(--portal-text)]">
                    {probabilityPercent}%
                  </span>
                </Card>
                <Card padding="sm" surface="subtle">
                  <span className="text-[11px] font-medium text-[var(--portal-text-muted)] block">
                    Weighted Value
                  </span>
                  <span className="text-base font-semibold font-mono tabular-nums mt-1 block text-emerald-600 dark:text-emerald-400">
                    {formatZarFromCents(weightedDealCents)}
                  </span>
                </Card>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <Field label="Assigned Administrator" htmlFor="detail-assigned-admin">
                  <Select
                    id="detail-assigned-admin"
                    disabled={isAssigningAdmin}
                    value={assignedId}
                    onChange={(e) => handleAssignAdminChange(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {admins.map((adm) => (
                      <option key={adm.id} value={adm.id}>
                        {adm.fullName} ({adm.role})
                      </option>
                    ))}
                  </Select>
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Budget Range">
                    <div className="min-h-[38px] px-3 py-2 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-xs text-[var(--portal-text)] flex items-center">
                      {lead.budgetRange || 'Not specified'}
                    </div>
                  </Field>
                  <Field label="Portal Invitation">
                    <div className="min-h-[38px] px-3 py-2 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-xs font-medium text-[var(--portal-text)] flex items-center">
                      {invitation
                        ? `${invitation.status} (${formatShortDate(invitation.createdAt)})`
                        : lead.invitationSentAt
                        ? `Sent ${formatShortDate(lead.invitationSentAt)}`
                        : 'Not sent'}
                    </div>
                  </Field>
                </div>
              </div>
            </Card>

            {/* Client Requirements */}
            <Card padding="md" className="space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--portal-text-muted)]" />
                <CardTitle>Client Requirements &amp; Submission Scope</CardTitle>
              </div>
              <div className="p-4 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-xs text-[var(--portal-text-secondary)] leading-relaxed whitespace-pre-wrap">
                {lead.requirements || 'No specific requirements submitted with this enquiry.'}
              </div>
            </Card>

            {/* Internal Staff Notes */}
            <Card padding="md" className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Internal Notes</CardTitle>
                <Badge tone="neutral">Admin Only</Badge>
              </div>

              <form onSubmit={handleAddNote} className="flex flex-col gap-2.5">
                <Textarea
                  rows={3}
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Append a timestamped internal note, discovery finding, or call summary..."
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={isAddingNote}
                    disabled={!newNote.trim()}
                  >
                    Post Internal Note
                  </Button>
                </div>
              </form>

              {lead.internalNotes || lead.notes ? (
                <div className="p-4 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-xs text-[var(--portal-text-secondary)] leading-relaxed whitespace-pre-wrap">
                  {lead.internalNotes || lead.notes}
                </div>
              ) : (
                <p className="text-xs italic text-[var(--portal-text-muted)]">
                  No internal notes recorded yet.
                </p>
              )}
            </Card>
          </div>

          {/* Right Sidebar: Business, Contact & Metadata */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            <Card padding="md" className="space-y-3">
              <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                Business &amp; Contact Details
              </h3>

              <div className="divide-y divide-[var(--portal-border)] text-xs">
                <div className="py-2.5 first:pt-0 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">Full Contact Name</span>
                  <span className="font-semibold text-[var(--portal-text)]">
                    {lead.contactName || lead.fullName || 'Not provided'}
                  </span>
                </div>
                <div className="py-2.5 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">Business Name</span>
                  <span className="font-semibold text-[var(--portal-text)]">
                    {lead.businessName || 'Individual / Not provided'}
                  </span>
                </div>
                <div className="py-2.5 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">Primary Email</span>
                  {lead.email ? (
                    <a
                      href={`mailto:${lead.email}`}
                      className="font-mono text-[var(--portal-accent-text)] hover:underline break-all"
                    >
                      {lead.email}
                    </a>
                  ) : (
                    <span className="text-[var(--portal-text-muted)]">Not provided</span>
                  )}
                </div>
                <div className="py-2.5 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">Contact Phone</span>
                  <span className="font-mono text-[var(--portal-text)]">
                    {lead.phone || 'Not provided'}
                  </span>
                </div>
                <div className="py-2.5 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">
                    Preferred Contact Method
                  </span>
                  <span className="font-medium text-[var(--portal-text)]">
                    {lead.preferredContactMethod || 'Email'}
                  </span>
                </div>
                {websiteHref && (
                  <div className="py-2.5 flex flex-col gap-0.5">
                    <span className="text-[11px] text-[var(--portal-text-muted)]">
                      Target Domain / Website
                    </span>
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[var(--portal-accent-text)] hover:underline inline-flex items-center gap-1 break-all"
                    >
                      <span>{lead.websiteUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                )}
                <div className="py-2.5 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">Lead Source</span>
                  <span className="font-medium capitalize text-[var(--portal-text)]">
                    {lead.leadSource || lead.source || 'website'}
                  </span>
                </div>
                <div className="py-2.5 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">Origin Page</span>
                  <span className="font-mono text-[var(--portal-text)]">
                    {lead.sourcePage || '/'}
                  </span>
                </div>
                <div className="py-2.5 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">Created On</span>
                  <span className="font-mono tabular-nums text-[var(--portal-text-secondary)]">
                    {formatDateTime(lead.createdAt)}
                  </span>
                </div>
                <div className="py-2.5 last:pb-0 flex flex-col gap-0.5">
                  <span className="text-[11px] text-[var(--portal-text-muted)]">Last Updated</span>
                  <span className="font-mono tabular-nums text-[var(--portal-text-secondary)]">
                    {formatDateTime(lead.updatedAt)}
                  </span>
                </div>
              </div>
            </Card>

            {displayMetadataEntries.length > 0 && (
              <Card padding="md" className="space-y-3">
                <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Structured Metadata
                </h3>
                <div className="divide-y divide-[var(--portal-border)] text-xs">
                  {displayMetadataEntries.map(([key, val]) => {
                    let formattedVal = '';
                    try {
                      formattedVal = typeof val === 'object' ? JSON.stringify(val) : String(val);
                    } catch {
                      formattedVal = String(val);
                    }
                    return (
                      <div key={key} className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                        <span className="font-mono text-[11px] text-[var(--portal-text-muted)]">
                          {key}
                        </span>
                        <span className="font-medium text-right break-all text-[var(--portal-text)]">
                          {formattedVal}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVITY TIMELINE & MANUAL ACTIVITY COMPOSER */}
      {activeTab === 'activity' && (
        <Card padding="md" className="space-y-4">
          <CardHeader className="mb-0 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--portal-text-muted)]" />
                <span>CRM Activity &amp; Stage Timeline</span>
              </CardTitle>
              <p className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
                Combined audit trail of stage transitions, logged activities, and CRM follow-ups.
              </p>
            </div>

            <Button
              variant={showActivityComposer ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setShowActivityComposer((v) => !v)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              {showActivityComposer ? 'Close Form' : 'Record Activity'}
            </Button>
          </CardHeader>

          {showActivityComposer && (
            <form onSubmit={handleRecordActivity}>
              <Card padding="sm" surface="subtle" className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Field label="Activity Type" htmlFor="lead-activity-action">
                    <Select
                      id="lead-activity-action"
                      value={activityAction}
                      onChange={(e) => setActivityAction(e.target.value)}
                    >
                      {ACTIVITY_ACTION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Activity Summary" htmlFor="lead-activity-description" required>
                      <Input
                        id="lead-activity-description"
                        type="text"
                        required
                        value={activityDescription}
                        onChange={(e) => setActivityDescription(e.target.value)}
                        placeholder="e.g. Held 20-min discovery call covering hosting migration & SLA"
                      />
                    </Field>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowActivityComposer(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={isSavingActivity}
                    disabled={!activityDescription.trim()}
                  >
                    Save Activity
                  </Button>
                </div>
              </Card>
            </form>
          )}

          {/* Source Filter Bar */}
          <Tabs
            variant="segmented"
            ariaLabel="Filter timeline source"
            value={timelineFilter}
            onChange={(val) => setTimelineFilter(val)}
            items={[
              { id: 'all', label: 'All', count: mergedTimeline.length },
              { id: 'stage_history', label: 'Stage History', count: stageHistory.length },
              { id: 'activity', label: 'Activities', count: activities.length },
              { id: 'followup', label: 'Follow-ups', count: followups.length },
            ]}
          />

          {filteredTimeline.length === 0 ? (
            <EmptyState
              icon={<Clock className="w-5 h-5" />}
              title="No entries for this filter"
              description={`No timeline entries recorded for this filter yet. Lead created on ${formatDateTime(lead.createdAt)}.`}
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)] border border-[var(--portal-border)] rounded-lg">
              {filteredTimeline.map((item) => {
                const sourceLabel =
                  item.source === 'stage_history'
                    ? 'Stage Transition'
                    : item.source === 'activity'
                    ? 'Activity Log'
                    : 'Follow-up';
                const sourceTone =
                  item.source === 'stage_history'
                    ? 'info'
                    : item.source === 'activity'
                    ? 'accent'
                    : 'success';

                return (
                  <div key={item.id} className="p-3.5 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge tone={sourceTone}>{sourceLabel}</Badge>
                        <span className="text-xs font-semibold text-[var(--portal-text)]">
                          {item.title}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)]">
                        {formatDateTime(item.timestamp)}
                      </span>
                    </div>

                    {item.subtitle && (
                      <p className="text-[11px] font-medium text-[var(--portal-text-secondary)]">
                        {item.subtitle}
                      </p>
                    )}
                    {item.detail && (
                      <p className="text-xs leading-relaxed text-[var(--portal-text-secondary)]">
                        {item.detail}
                      </p>
                    )}
                    {item.actor && (
                      <span className="text-[11px] text-[var(--portal-text-muted)]">
                        By {item.actor}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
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
        <Card padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-[var(--portal-text-muted)]" />
              <span>Issued Quotes &amp; Billing Invoices ({invoices.length})</span>
            </CardTitle>

            {client?.id ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowInvoiceBuilder(true)}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Create Invoice / Quote
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setConvertError(null);
                  setShowConvertModal(true);
                }}
                leftIcon={<UserCheck className="w-3.5 h-3.5" />}
              >
                Convert Lead to Link Client &amp; Issue Invoices
              </Button>
            )}
          </div>

          {invoices.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title="No invoices or quotes issued"
              description="No invoices or quotes are currently issued for this lead or connected client account."
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)] border border-[var(--portal-border)] rounded-lg">
              {invoices.map((inv: any, idx: number) => {
                if (!inv) return null;
                const invNumber = inv.invoiceNumber || inv.invoice_number || 'Draft Invoice';
                const invDue = inv.dueDate || inv.due_date || null;
                const invStatus = inv.status || 'Pending';
                const isPaid = invStatus === 'Paid' || invStatus === 'paid';

                return (
                  <div
                    key={inv.id || idx}
                    className="p-4 flex items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-semibold font-mono text-[var(--portal-text)]">
                        {invNumber}
                      </span>
                      <span className="text-[11px] text-[var(--portal-text-secondary)]">
                        Due: {formatShortDate(invDue)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold font-mono tabular-nums text-[var(--portal-text)]">
                        {formatZarFromCents(inv.totalAmountCents ?? inv.total_cents ?? 0, {
                          includeDecimals: true,
                        })}
                      </span>
                      <Badge tone={isPaid ? 'success' : 'warning'}>{invStatus}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* TAB 5: AFFILIATE ATTRIBUTION */}
      {activeTab === 'affiliate' && (
        <Card padding="md" className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[var(--portal-text-muted)]" />
              <span>Affiliate Partner Attribution</span>
            </CardTitle>
            <Badge tone="neutral">Authoritative CRM Record</Badge>
          </div>

          {lead.source === 'affiliate' || lead.leadSource === 'affiliate' || lead.affiliateId ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card padding="sm" surface="subtle" className="space-y-2.5 text-xs">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)] block">
                  Attributed Partner
                </span>
                <div>
                  <span className="block text-[11px] text-[var(--portal-text-muted)]">
                    Affiliate Name
                  </span>
                  <span className="font-semibold text-sm text-[var(--portal-text)]">
                    {affiliate?.full_name || affiliate?.fullName || lead.affiliateName || 'Registered Partner'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--portal-text-muted)]">
                    Referral Code
                  </span>
                  <span className="font-mono font-semibold text-[var(--portal-accent-text)]">
                    {lead.referralCode || 'Standard Link'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--portal-text-muted)]">
                    Partner Email
                  </span>
                  <span className="font-mono text-[var(--portal-text)]">
                    {affiliate?.email || 'N/A'}
                  </span>
                </div>
              </Card>

              <Card padding="sm" surface="subtle" className="space-y-2.5 text-xs">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)] block">
                  Commission Terms
                </span>
                <div>
                  <span className="block text-[11px] text-[var(--portal-text-muted)]">
                    Commission Rate
                  </span>
                  <span className="font-semibold font-mono tabular-nums text-[var(--portal-text)]">
                    {affiliate?.commission_rate_percent ?? affiliate?.commissionRatePercent ?? 10}% Recurring
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--portal-text-muted)]">
                    Commission Status
                  </span>
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    Eligible upon paid invoice settlement
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--portal-text-muted)]">
                    Attribution Lock
                  </span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    Immutable (bound at enquiry submission)
                  </span>
                </div>
              </Card>
            </div>
          ) : (
            <EmptyState
              icon={<Share2 className="w-5 h-5" />}
              title="Direct Enquiry — No Affiliate Attribution"
              description="This opportunity originated directly without an active affiliate referral link or code."
            />
          )}
        </Card>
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
