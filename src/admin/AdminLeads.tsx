import React, { useState, useEffect, useMemo } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import { ManagementLead, ClientRecord } from '../portal/types';
import {
  Search,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Calendar,
  Building2,
  User,
  Mail,
  ArrowRight,
  X,
  Check,
  Ban,
  Filter,
  DollarSign,
  ChevronRight,
  RotateCcw,
  ExternalLink,
} from 'lucide-react';
import { LeadDetailView } from './pages/LeadDetailView';

const STAGES = [
  { key: 'new', label: '1. New Lead', color: 'border-blue-500/30 bg-blue-500/5 text-blue-600 dark:text-blue-400' },
  { key: 'contacted', label: '2. Contacted', color: 'border-purple-500/30 bg-purple-500/5 text-purple-600 dark:text-purple-400' },
  { key: 'discussion', label: '3. Qualified', color: 'border-amber-500/30 bg-amber-500/5 text-amber-600 dark:text-amber-400' },
  { key: 'awaiting_agreement', label: '4. Proposal Sent', color: 'border-orange-500/30 bg-orange-500/5 text-orange-600 dark:text-orange-400' },
  { key: 'approved', label: '5. Awaiting Decision', color: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400' },
  { key: 'invitation_sent', label: '6. Awaiting Payment', color: 'border-indigo-500/30 bg-indigo-500/5 text-indigo-600 dark:text-indigo-400' },
  { key: 'active_client', label: '7. Won', color: 'border-green-500/30 bg-green-500/5 text-green-600 dark:text-green-400' },
  { key: 'not_proceeding', label: '8. Lost', color: 'border-zinc-500/30 bg-zinc-500/5 text-zinc-500 dark:text-zinc-400' },
];

export function AdminLeads() {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();
  const { path, getSearchParam, navigate } = useRouter();

  // Navigation mode: exactly 4 primary sections
  const initialTab = (): 'pipeline' | 'all_clients' | 'active_clients' | 'followups' => {
    if (path === '/admin/crm/active-clients') return 'active_clients';
    if (path === '/admin/crm/clients') return 'all_clients';
    if (path === '/admin/crm/followups') return 'followups';
    const tabParam = getSearchParam('tab');
    if (tabParam === 'all_clients' || tabParam === 'active_clients' || tabParam === 'followups') {
      return tabParam;
    }
    return 'pipeline';
  };

  const [activeTab, setActiveTab] = useState<'pipeline' | 'all_clients' | 'active_clients' | 'followups'>(initialTab);

  // Selected lead for detail view
  const urlLeadId = path.startsWith('/admin/crm/leads/')
    ? path.replace('/admin/crm/leads/', '').split('?')[0]
    : getSearchParam('leadId');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(urlLeadId);

  // Data states
  const [leads, setLeads] = useState<ManagementLead[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [followups, setFollowups] = useState<any[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Drag and drop state
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [leadForLostReason, setLeadForLostReason] = useState<ManagementLead | null>(null);
  const [lostReason, setLostReason] = useState('Price too high');
  const [customLostReason, setCustomLostReason] = useState('');

  // Client directory search & filters
  const [clientSearchQuery, setClientSearchQuery] = useState('');
  const [clientStatusFilter, setClientStatusFilter] = useState<string>('all');

  // Follow-up state
  const [showAddFollowup, setShowAddFollowup] = useState(false);
  const [newFollowupTitle, setNewFollowupTitle] = useState('');
  const [newFollowupType, setNewFollowupType] = useState('Call');
  const [newFollowupDate, setNewFollowupDate] = useState('');
  const [newFollowupTargetId, setNewFollowupTargetId] = useState('');
  const [newFollowupNotes, setNewFollowupNotes] = useState('');
  const [isSubmittingFollowup, setIsSubmittingFollowup] = useState(false);

  // Reschedule state
  const [reschedulingFollowup, setReschedulingFollowup] = useState<any | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');

  // Sync tab with URL
  useEffect(() => {
    if (path === '/admin/crm/active-clients') setActiveTab('active_clients');
    else if (path === '/admin/crm/clients') setActiveTab('all_clients');
    else if (path === '/admin/crm/followups') setActiveTab('followups');
    else if (path === '/admin/crm' || path === '/admin/leads') {
      const tabParam = getSearchParam('tab');
      if (tabParam === 'all_clients' || tabParam === 'active_clients' || tabParam === 'followups') {
        setActiveTab(tabParam);
      } else {
        setActiveTab('pipeline');
      }
    }
  }, [path, getSearchParam]);

  // Load Leads for Pipeline
  const loadLeads = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/portal/admin/management-leads?limit=200', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.leads) {
          setLeads(json.leads);
        }
      }
    } catch (err) {
      console.warn('Notice loading leads:', err);
    }
  };

  // Load Clients for All / Active directory
  const loadClients = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/portal/admin/clients?limit=200', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.clients) {
          setClients(json.clients);
        }
      }
    } catch (err) {
      console.warn('Notice loading clients:', err);
    }
  };

  // Load Followups
  const loadFollowups = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/portal/admin/crm/followups', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setFollowups(json.followups || json.data || []);
        }
      }
    } catch (err) {
      console.warn('Notice loading followups:', err);
    }
  };

  const loadAllData = async () => {
    setIsLoading(true);
    await Promise.all([loadLeads(), loadClients(), loadFollowups()]);
    setIsLoading(false);
  };

  useEffect(() => {
    loadAllData();
  }, [token]);

  // Handle stage change (optimistic + background persist)
  const handleUpdateLeadStatus = async (leadId: string, newStage: string, reason?: string) => {
    const targetLead = leads.find((l) => l.id === leadId);
    if (!targetLead || targetLead.status === newStage) return;

    const previousStatus = targetLead.status;

    // Optimistic UI update
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, status: newStage as any } : l))
    );

    try {
      const res = await fetch(`/api/portal/admin/management-leads/${leadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: newStage,
          reason: reason || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update stage in database');
      }

      setActionNotice({
        type: 'success',
        message: `Lead transitioned to ${STAGES.find((s) => s.key === newStage)?.label || newStage}`,
      });

      // If moved to won, refresh clients list in background
      if (newStage === 'active_client') {
        loadClients();
      }
    } catch (err: any) {
      // Revert optimistic update
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, status: previousStatus } : l))
      );
      setActionNotice({
        type: 'error',
        message: err.message || 'Stage update failed. Reverted to previous stage.',
      });
    } finally {
      setLeadForLostReason(null);
    }
  };

  const handleCardDrop = (leadId: string, newStage: string) => {
    const targetLead = leads.find((l) => l.id === leadId);
    if (!targetLead) return;

    if (newStage === 'not_proceeding') {
      setLeadForLostReason(targetLead);
      return;
    }

    handleUpdateLeadStatus(leadId, newStage);
  };

  // Follow-up actions
  const handleCreateFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      setIsSubmittingFollowup(true);
      const isClientTarget = clients.some((c) => c.id === newFollowupTargetId);
      const targetClient = clients.find((c) => c.id === newFollowupTargetId);
      const targetLead = leads.find((l) => l.id === newFollowupTargetId);
      const leadName = targetClient ? (targetClient.businessName || targetClient.contactName) : targetLead ? (targetLead.fullName || targetLead.businessName) : undefined;

      const payload: any = {
        title: `[${newFollowupType}] ${newFollowupTitle}`,
        scheduledAt: newFollowupDate,
        notes: newFollowupNotes,
        leadName,
      };
      if (isClientTarget) {
        payload.clientId = newFollowupTargetId;
      } else if (newFollowupTargetId) {
        payload.leadId = newFollowupTargetId;
      }

      const res = await fetch('/api/portal/admin/crm/followups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to schedule');

      setShowAddFollowup(false);
      setNewFollowupTitle('');
      setNewFollowupDate('');
      setNewFollowupNotes('');
      setNewFollowupTargetId('');
      setActionNotice({ type: 'success', message: 'Follow-up task created' });
      await loadFollowups();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Error scheduling task' });
    } finally {
      setIsSubmittingFollowup(false);
    }
  };

  const handleToggleFollowupComplete = async (followupId: string, currentCompleted: boolean) => {
    if (!token) return;
    // Optimistic toggle
    setFollowups((prev) =>
      prev.map((f) => (f.id === followupId ? { ...f, completed: !currentCompleted } : f))
    );

    try {
      const res = await fetch(`/api/portal/admin/crm/followups/${followupId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ completed: !currentCompleted }),
      });
      if (!res.ok) throw new Error('Failed to update follow-up');
    } catch (err) {
      // Revert
      setFollowups((prev) =>
        prev.map((f) => (f.id === followupId ? { ...f, completed: currentCompleted } : f))
      );
    }
  };

  const handleRescheduleFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !reschedulingFollowup || !rescheduleDate) return;
    try {
      const res = await fetch(`/api/portal/admin/crm/followups/${reschedulingFollowup.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ scheduledAt: rescheduleDate }),
      });
      if (res.ok) {
        setReschedulingFollowup(null);
        setRescheduleDate('');
        setActionNotice({ type: 'success', message: 'Follow-up rescheduled' });
        loadFollowups();
      }
    } catch (err) {
      console.warn('Reschedule follow-up notice:', err);
    }
  };

  // Filtered Clients for All Clients & Active Clients views
  const filteredClients = useMemo(() => {
    return clients.filter((c) => {
      // If active_clients view, strictly filter to active
      if (activeTab === 'active_clients' && c.status?.toLowerCase() !== 'active') {
        return false;
      }
      if (activeTab === 'all_clients' && clientStatusFilter !== 'all') {
        if (c.status?.toLowerCase() !== clientStatusFilter.toLowerCase()) return false;
      }
      if (clientSearchQuery) {
        const q = clientSearchQuery.toLowerCase();
        const b = (c.businessName || '').toLowerCase();
        const contact = (c.contactName || '').toLowerCase();
        const email = (c.email || '').toLowerCase();
        return b.includes(q) || contact.includes(q) || email.includes(q);
      }
      return true;
    });
  }, [clients, activeTab, clientStatusFilter, clientSearchQuery]);

  // Grouped Follow-ups for Follow-ups workspace
  const groupedFollowups = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const overdue: any[] = [];
    const dueToday: any[] = [];
    const upcoming: any[] = [];
    const completed: any[] = [];

    followups.forEach((f) => {
      if (f.completed) {
        completed.push(f);
        return;
      }
      const schedDate = new Date(f.scheduled_at || f.scheduledAt);
      const schedStr = schedDate.toISOString().split('T')[0];

      if (schedDate < now && schedStr !== todayStr) {
        overdue.push(f);
      } else if (schedStr === todayStr) {
        dueToday.push(f);
      } else {
        upcoming.push(f);
      }
    });

    return { overdue, dueToday, upcoming, completed };
  }, [followups]);

  // If a specific lead is selected, render the dedicated Lead Profile
  if (selectedLeadId) {
    return (
      <LeadDetailView
        leadId={selectedLeadId}
        onBack={() => {
          setSelectedLeadId(null);
          navigate('/admin/crm');
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* 4 PRIMARY SECTIONS NAVIGATION BAR */}
      <div className="flex items-center justify-between gap-4 flex-wrap border-b border-inherit pb-3">
        <div className="flex items-center gap-1.5 p-1 rounded-2xl border border-inherit bg-zinc-500/5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('pipeline');
              navigate('/admin/crm');
            }}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'pipeline'
                ? isDark
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'bg-zinc-900 text-white shadow-xs'
                : 'opacity-60 hover:opacity-100'
            }`}
          >
            1. Pipeline
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('all_clients');
              navigate('/admin/crm/clients');
            }}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'all_clients'
                ? isDark
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'bg-zinc-900 text-white shadow-xs'
                : 'opacity-60 hover:opacity-100'
            }`}
          >
            2. All Clients ({clients.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('active_clients');
              navigate('/admin/crm/active-clients');
            }}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'active_clients'
                ? isDark
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'bg-zinc-900 text-white shadow-xs'
                : 'opacity-60 hover:opacity-100'
            }`}
          >
            3. Active Clients ({clients.filter((c) => c.status?.toLowerCase() === 'active').length})
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('followups');
              navigate('/admin/crm/followups');
            }}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'followups'
                ? isDark
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'bg-zinc-900 text-white shadow-xs'
                : 'opacity-60 hover:opacity-100'
            }`}
          >
            4. Follow-ups ({followups.filter((f) => !f.completed).length})
          </button>
        </div>

        {activeTab === 'followups' && (
          <button
            type="button"
            onClick={() => setShowAddFollowup(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Follow-up</span>
          </button>
        )}
      </div>

      {/* ACTION NOTICE TOAST */}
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

      {/* ==================================================== */}
      {/* 1. SALES PIPELINE (KANBAN BOARD)                     */}
      {/* ==================================================== */}
      {activeTab === 'pipeline' && (
        <div className="flex flex-col gap-6">
          {/* Top Stage Volume Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {STAGES.map((st) => {
              const count = leads.filter((l) => l.status === st.key).length;
              return (
                <div
                  key={st.key}
                  className={`p-3 rounded-xl border flex flex-col gap-0.5 ${
                    isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                  }`}
                >
                  <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 truncate">
                    {st.label.replace(/^\d+\.\s*/, '')}
                  </span>
                  <span className="text-lg font-bold">{count}</span>
                </div>
              );
            })}
          </div>

          {/* Horizontal Kanban Board */}
          <div className="overflow-x-auto pb-4 pt-1">
            <div className="flex gap-4 min-w-[1550px] items-stretch">
              {STAGES.map((col) => {
                const stageLeads = leads.filter((l) => l.status === col.key);
                const isDragTarget = dragOverCol === col.key;

                return (
                  <div
                    key={col.key}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverCol !== col.key) setDragOverCol(col.key);
                    }}
                    onDragLeave={() => {
                      if (dragOverCol === col.key) setDragOverCol(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverCol(null);
                      const droppedLeadId = e.dataTransfer.getData('text/plain');
                      if (droppedLeadId) {
                        handleCardDrop(droppedLeadId, col.key);
                      }
                    }}
                    className={`w-[260px] shrink-0 rounded-2xl border p-3 flex flex-col gap-3 transition-all duration-150 ${
                      col.color
                    } ${
                      isDragTarget
                        ? 'ring-2 ring-blue-500 scale-[1.01] shadow-lg'
                        : isDark
                        ? 'bg-[#14141A]'
                        : 'bg-[#FAFAFA]'
                    }`}
                  >
                    {/* Column Header */}
                    <div className="flex items-center justify-between pb-2 border-b border-inherit">
                      <span className="text-xs font-bold tracking-tight">{col.label}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-zinc-500/10 border border-inherit">
                        {stageLeads.length}
                      </span>
                    </div>

                    {/* Cards Container */}
                    <div className="flex flex-col gap-2.5 min-h-[480px] max-h-[720px] overflow-y-auto pr-1">
                      {stageLeads.length === 0 ? (
                        <div className="py-16 text-center text-[11px] opacity-40 italic">
                          No leads in stage
                        </div>
                      ) : (
                        stageLeads.map((lead) => (
                          <div
                            key={lead.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', lead.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onClick={() => {
                              setSelectedLeadId(lead.id);
                              navigate(`/admin/crm/leads/${lead.id}`);
                            }}
                            className={`p-3.5 rounded-xl border flex flex-col gap-1 cursor-pointer transition-all duration-150 hover:shadow-md hover:scale-[1.01] active:scale-[0.99] select-none ${
                              isDark
                                ? 'bg-[#18181B] border-[#27272A] hover:border-white/20'
                                : 'bg-white border-[#E4E4E7] hover:border-slate-300'
                            }`}
                          >
                            {/* 1. Business name */}
                            <div className="font-bold text-xs tracking-tight truncate text-[#171717] dark:text-[#F5F5F5]">
                              {lead.businessName || lead.fullName || 'Direct Prospect'}
                            </div>

                            {/* 2. Customer's name */}
                            <div className="text-[11px] text-[#737373] dark:text-[#A3A3A3] truncate">
                              {lead.fullName || 'Unnamed Contact'}
                            </div>

                            {/* 3. Service required */}
                            <div className="text-[10px] font-mono font-medium text-blue-600 dark:text-blue-400 truncate pt-0.5">
                              {lead.requestedService || 'Managed Hosting'}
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
        </div>
      )}

      {/* ==================================================== */}
      {/* 2. ALL CLIENTS & 3. ACTIVE CLIENTS DIRECTORIES       */}
      {/* ==================================================== */}
      {(activeTab === 'all_clients' || activeTab === 'active_clients') && (
        <div className="flex flex-col gap-4">
          {/* Search & Filter Header */}
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-40" />
              <input
                type="text"
                value={clientSearchQuery}
                onChange={(e) => setClientSearchQuery(e.target.value)}
                placeholder="Search clients by business name, contact, or email..."
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-inherit bg-transparent focus:outline-none focus:ring-1 focus:ring-current"
              />
            </div>

            {activeTab === 'all_clients' && (
              <div className="flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 opacity-50" />
                <span className="text-[11px] font-mono opacity-60">Status:</span>
                <select
                  value={clientStatusFilter}
                  onChange={(e) => setClientStatusFilter(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-inherit bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active Only</option>
                  <option value="lead">Lead / Prospect</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            )}
          </div>

          {/* Clients Table */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-inherit bg-zinc-500/5 text-[10px] font-mono uppercase tracking-wider opacity-60">
                    <th className="py-3 px-4">Business Name</th>
                    <th className="py-3 px-4">Primary Contact</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Active Services</th>
                    <th className="py-3 px-4">Client Since</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-inherit">
                  {filteredClients.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center opacity-50 text-xs">
                        No clients matching filter.
                      </td>
                    </tr>
                  ) : (
                    filteredClients.map((client) => {
                      const isActive = client.status?.toLowerCase() === 'active';
                      return (
                        <tr
                          key={client.id}
                          onClick={() => navigate(`/admin/crm/clients/${client.id}`)}
                          className="hover:bg-zinc-500/5 cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 px-4 font-bold text-sm">
                            {client.businessName || 'N/A'}
                          </td>
                          <td className="py-3.5 px-4 font-medium opacity-90">
                            {client.contactName}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] opacity-70">
                            {client.email}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                                isActive
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-zinc-500/15 text-zinc-500'
                              }`}
                            >
                              {client.status || 'Active'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            {(client as any).activeServicesCount ?? 1} Environment(s)
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] opacity-60">
                            {new Date(client.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline">
                              <span>Profile</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* 4. FOLLOW-UPS WORKSPACE                              */}
      {/* ==================================================== */}
      {activeTab === 'followups' && (
        <div className="flex flex-col gap-6">
          {/* Overdue Section */}
          {groupedFollowups.overdue.length > 0 && (
            <div
              className={`p-5 rounded-2xl border border-red-500/40 bg-red-500/5 flex flex-col gap-3`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  <span>Overdue Tasks ({groupedFollowups.overdue.length})</span>
                </h3>
              </div>
              <div className="flex flex-col gap-2.5">
                {groupedFollowups.overdue.map((fol) => renderFollowupRow(fol, true))}
              </div>
            </div>
          )}

          {/* Today Section */}
          <div
            className={`p-5 rounded-2xl border flex flex-col gap-3 ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span>Due Today ({groupedFollowups.dueToday.length})</span>
            </h3>
            {groupedFollowups.dueToday.length === 0 ? (
              <p className="text-xs opacity-50 py-3">No tasks due today.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {groupedFollowups.dueToday.map((fol) => renderFollowupRow(fol, false))}
              </div>
            )}
          </div>

          {/* Upcoming Section */}
          <div
            className={`p-5 rounded-2xl border flex flex-col gap-3 ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              <span>Upcoming Scheduled Tasks ({groupedFollowups.upcoming.length})</span>
            </h3>
            {groupedFollowups.upcoming.length === 0 ? (
              <p className="text-xs opacity-50 py-3">No upcoming tasks scheduled.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {groupedFollowups.upcoming.map((fol) => renderFollowupRow(fol, false))}
              </div>
            )}
          </div>

          {/* Completed Section */}
          {groupedFollowups.completed.length > 0 && (
            <div
              className={`p-5 rounded-2xl border flex flex-col gap-3 opacity-60 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Completed Tasks ({groupedFollowups.completed.length})</span>
              </h3>
              <div className="flex flex-col gap-2.5">
                {groupedFollowups.completed.map((fol) => renderFollowupRow(fol, false))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* LOST REASON MODAL (DRAG-AND-DROP TO LOST) */}
      {leadForLostReason && (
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
                onClick={() => setLeadForLostReason(null)}
                className="p-1 opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs opacity-70 leading-relaxed">
              Moving <span className="font-bold text-current">{leadForLostReason.businessName || leadForLostReason.fullName}</span> to Lost. Please specify the reason for the CRM activity record.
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
                onClick={() => setLeadForLostReason(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold opacity-70 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const finalReason = lostReason === 'Other' ? customLostReason : lostReason;
                  handleUpdateLeadStatus(leadForLostReason.id, 'not_proceeding', finalReason);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 text-white hover:bg-red-700 cursor-pointer"
              >
                Confirm Mark as Lost
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD FOLLOW-UP MODAL */}
      {showAddFollowup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className={`max-w-lg w-full p-6 rounded-2xl border shadow-xl flex flex-col gap-4 ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-500" />
                <span>Schedule New Follow-up</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddFollowup(false)}
                className="p-1 opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFollowup} className="flex flex-col gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">
                  Target Lead or Client Account
                </label>
                <select
                  value={newFollowupTargetId}
                  onChange={(e) => setNewFollowupTargetId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                >
                  <option value="">General CRM Task (Unassigned)</option>
                  <optgroup label="Prospective Leads (Pipeline)">
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        [Lead] {l.businessName || l.fullName} — {l.requestedService}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Registered Clients">
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        [Client] {c.businessName} ({c.contactName})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Type</label>
                  <select
                    value={newFollowupType}
                    onChange={(e) => setNewFollowupType(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                  >
                    <option value="Call">Phone Call</option>
                    <option value="Email">Email</option>
                    <option value="Meeting">Meeting / Demo</option>
                    <option value="Review">Proposal Review</option>
                    <option value="Follow-up">General Follow-up</option>
                  </select>
                </div>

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
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Title / Objective *</label>
                <input
                  type="text"
                  required
                  value={newFollowupTitle}
                  onChange={(e) => setNewFollowupTitle(e.target.value)}
                  placeholder="e.g. Call client to verify SSL deployment and answer migration questions..."
                  className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Context Notes</label>
                <textarea
                  rows={2}
                  value={newFollowupNotes}
                  onChange={(e) => setNewFollowupNotes(e.target.value)}
                  placeholder="Optional details or preparation notes..."
                  className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddFollowup(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold opacity-70 hover:opacity-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingFollowup}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 cursor-pointer"
                >
                  {isSubmittingFollowup ? 'Saving...' : 'Schedule Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESCHEDULE MODAL */}
      {reschedulingFollowup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className={`max-w-md w-full p-6 rounded-2xl border shadow-xl flex flex-col gap-4 ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Reschedule Follow-up</h3>
              <button
                type="button"
                onClick={() => setReschedulingFollowup(null)}
                className="p-1 opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs opacity-70">
              Change scheduled time for: <span className="font-bold">{reschedulingFollowup.title}</span>
            </p>

            <form onSubmit={handleRescheduleFollowup} className="flex flex-col gap-3 text-xs">
              <input
                type="datetime-local"
                required
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-inherit bg-transparent focus:outline-none"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReschedulingFollowup(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold opacity-70 hover:opacity-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 cursor-pointer"
                >
                  Save New Time
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  // Helper row renderer for follow-ups
  function renderFollowupRow(fol: any, isOverdue: boolean) {
    const isClient = Boolean(fol.client_id || fol.clientId);
    const targetId = fol.client_id || fol.clientId || fol.lead_id || fol.leadId;

    return (
      <div
        key={fol.id}
        className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 transition-colors ${
          fol.completed
            ? 'opacity-50 line-through'
            : isOverdue
            ? 'border-red-500/40 bg-red-500/10'
            : isDark
            ? 'bg-[#14141A] border-white/10'
            : 'bg-[#F8FAFC] border-[#E2E8F0]'
        }`}
      >
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={fol.completed}
            onChange={() => handleToggleFollowupComplete(fol.id, fol.completed)}
            className="mt-1 w-4 h-4 rounded border-gray-300 cursor-pointer"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold">{fol.title}</span>
              {isOverdue && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-red-500/20 text-red-600 dark:text-red-400">
                  OVERDUE
                </span>
              )}
            </div>

            {targetId && (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isClient) navigate(`/admin/crm/clients/${targetId}`);
                    else navigate(`/admin/crm/leads/${targetId}`);
                  }}
                  className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>
                    {isClient ? 'Open Client Account' : 'Open Lead Profile'}
                  </span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 mt-1 text-[10px] font-mono opacity-50">
              <Clock className="w-3 h-3" />
              <span>{new Date(fol.scheduled_at || fol.scheduledAt).toLocaleString()}</span>
            </div>

            {fol.notes && <p className="text-xs opacity-80 mt-1">{fol.notes}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setReschedulingFollowup(fol);
              setRescheduleDate(
                new Date(fol.scheduled_at || fol.scheduledAt).toISOString().slice(0, 16)
              );
            }}
            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-inherit hover:bg-zinc-500/10 cursor-pointer"
          >
            Reschedule
          </button>
          <button
            type="button"
            onClick={() => handleToggleFollowupComplete(fol.id, fol.completed)}
            className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-zinc-500/10 hover:bg-zinc-500/20 cursor-pointer"
          >
            {fol.completed ? 'Mark Pending' : 'Done'}
          </button>
        </div>
      </div>
    );
  }
}
