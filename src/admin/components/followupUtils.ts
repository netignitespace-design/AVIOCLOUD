export type FollowupCategory = 'sales' | 'client' | 'operations';
export type FollowupType = 'call' | 'email' | 'meeting' | 'task';
export type FollowupPriority = 'low' | 'normal' | 'high' | 'urgent';
export type FollowupStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export type FollowupView = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';
export type PrimaryRecordType =
  | 'lead'
  | 'client'
  | 'project'
  | 'invoice'
  | 'management_service'
  | 'affiliate';

export interface AdminUserOption {
  id: string;
  userId?: string | null;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
}

export interface HydratedFollowup {
  id: string;
  title: string;
  notes: string | null;
  category: FollowupCategory;
  followupType: FollowupType;
  priority: FollowupPriority;
  status: FollowupStatus;
  outcome: string | null;
  scheduledAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  source: 'manual' | 'automation';
  automationKey: string | null;
  reminderSentAt: string | null;
  isOverdue: boolean;
  displayStatus: FollowupStatus | 'overdue';

  recordType: PrimaryRecordType;
  recordId: string;
  recordReference: string;
  contactOrBusinessName: string;
  recordSecondaryInfo: string | null;
  navigationPath: string;

  leadId: string | null;
  clientId: string | null;
  projectId: string | null;
  invoiceId: string | null;
  managementServiceId: string | null;
  affiliateId: string | null;

  assignedTo: string | null;
  assignedAdmin: { id: string; fullName: string; email: string; role: string } | null;
  createdBy: string | null;
  createdByAdmin: { id: string; fullName: string } | null;
  completedBy: string | null;
  completedByAdmin: { id: string; fullName: string } | null;
}

export interface MetricCardState {
  status: 'ok' | 'error';
  count: number | null;
  error: string | null;
}

export interface FollowupMetrics {
  dueToday: MetricCardState;
  overdue: MetricCardState;
  upcoming: MetricCardState;
  completedThisMonth: MetricCardState;
}

export const RECORD_TYPE_LABELS: Record<PrimaryRecordType, string> = {
  lead: 'Management Lead',
  client: 'Client Account',
  project: 'Project',
  invoice: 'Invoice',
  management_service: 'Managed Service',
  affiliate: 'Affiliate Partner',
};

export const CATEGORY_LABELS: Record<FollowupCategory, string> = {
  sales: 'Sales',
  client: 'Client',
  operations: 'Operations',
};

export const CATEGORY_GUIDANCE: Record<
  FollowupCategory,
  { hint: string; recommendedTypes: PrimaryRecordType[] }
> = {
  sales: {
    hint: 'Best linked to Management Leads or prospective Client Accounts for enquiries, discovery calls, and proposals.',
    recommendedTypes: ['lead', 'client'],
  },
  client: {
    hint: 'Best linked to Client Accounts, Invoices, or Managed Services for billing follow-ups, renewals, and check-ins.',
    recommendedTypes: ['client', 'invoice', 'management_service'],
  },
  operations: {
    hint: 'Best linked to Projects, Managed Services, or Affiliate Partners for deliverables, maintenance, and reviews.',
    recommendedTypes: ['project', 'management_service', 'affiliate', 'client'],
  },
};

export const FOLLOWUP_TYPE_LABELS: Record<FollowupType, string> = {
  call: 'Phone Call',
  email: 'Email',
  meeting: 'Meeting',
  task: 'Internal Task',
};

export const PRIORITY_LABELS: Record<FollowupPriority, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
};

export const STATUS_LABELS: Record<FollowupStatus | 'overdue', string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  overdue: 'Overdue',
};

const TIME_ZONE = 'Africa/Johannesburg';

export function formatFollowupDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-ZA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatFollowupDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-ZA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function toJohannesburgDateAndTimeInputs(iso?: string | null): { date: string; time: string } {
  const target = iso ? new Date(iso) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const valid = Number.isNaN(target.getTime()) ? new Date(Date.now() + 24 * 60 * 60 * 1000) : target;

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(valid);

  const get = (t: string, fallback: string) => parts.find((p) => p.type === t)?.value || fallback;
  const hourRaw = get('hour', '09');
  const hour = hourRaw === '24' ? '00' : hourRaw;
  return {
    date: `${get('year', '2026')}-${get('month', '01')}-${get('day', '01')}`,
    time: `${hour}:${get('minute', '00')}`,
  };
}

export function getPriorityBadgeClass(priority: FollowupPriority): string {
  switch (priority) {
    case 'urgent':
      return 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30';
    case 'high':
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
    case 'normal':
      return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30';
    case 'low':
      return 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-500/30';
  }
}

export function getStatusBadgeClass(status: FollowupStatus, isOverdue: boolean): string {
  if (isOverdue) {
    return 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30';
  }
  switch (status) {
    case 'completed':
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    case 'in_progress':
      return 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30';
    case 'cancelled':
      return 'bg-zinc-500/15 text-zinc-500 dark:text-zinc-400 border-zinc-500/30';
    case 'pending':
    default:
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
  }
}
