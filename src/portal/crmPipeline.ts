/**
 * AVIO CLOUD — Canonical CRM Pipeline Definition & Helpers (Single Source of Truth)
 *
 * Strictly aligned with public.management_leads.pipeline_stage in Supabase:
 * new -> contacted -> discovery -> proposal -> negotiation -> won | lost
 */

import type { ManagementLead } from './types';

export const CANONICAL_STAGE_VALUES = [
  'new',
  'contacted',
  'discovery',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;

export type CanonicalPipelineStage = typeof CANONICAL_STAGE_VALUES[number];

export interface PipelineStageDefinition {
  value: CanonicalPipelineStage;
  label: string;
  shortLabel: string;
  order: number;
  isOpen: boolean;
  isTerminal: boolean;
  defaultProbability: number;
  description: string;
  /** Subtle indicator dot color */
  dotClass: string;
  /** Restrained SaaS status badge classes (light & dark compatible) */
  badgeClass: string;
  /** Subtle top accent bar for Kanban column headers */
  columnAccentClass: string;
}

export const CANONICAL_PIPELINE_STAGES: readonly PipelineStageDefinition[] = [
  {
    value: 'new',
    label: 'New',
    shortLabel: 'New',
    order: 1,
    isOpen: true,
    isTerminal: false,
    defaultProbability: 15,
    description: 'Inbound or newly captured enquiry awaiting initial outreach.',
    dotClass: 'bg-sky-500',
    badgeClass:
      'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
    columnAccentClass: 'border-t-sky-500',
  },
  {
    value: 'contacted',
    label: 'Contacted',
    shortLabel: 'Contacted',
    order: 2,
    isOpen: true,
    isTerminal: false,
    defaultProbability: 25,
    description: 'Initial response sent or outreach call logged.',
    dotClass: 'bg-indigo-500',
    badgeClass:
      'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
    columnAccentClass: 'border-t-indigo-500',
  },
  {
    value: 'discovery',
    label: 'Discovery',
    shortLabel: 'Discovery',
    order: 3,
    isOpen: true,
    isTerminal: false,
    defaultProbability: 40,
    description: 'Scoping technical requirements, hosting stack, and timeline.',
    dotClass: 'bg-violet-500',
    badgeClass:
      'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25',
    columnAccentClass: 'border-t-violet-500',
  },
  {
    value: 'proposal',
    label: 'Proposal',
    shortLabel: 'Proposal',
    order: 4,
    isOpen: true,
    isTerminal: false,
    defaultProbability: 65,
    description: 'Commercial proposal, SLA scope, or quote presented.',
    dotClass: 'bg-[#FF5A1F]',
    badgeClass:
      'bg-[#FF5A1F]/10 text-[#C83B0B] dark:text-[#FF8559] border-[#FF5A1F]/30',
    columnAccentClass: 'border-t-[#FF5A1F]',
  },
  {
    value: 'negotiation',
    label: 'Negotiation',
    shortLabel: 'Negotiation',
    order: 5,
    isOpen: true,
    isTerminal: false,
    defaultProbability: 85,
    description: 'Finalizing commercial terms, onboarding schedule, or sign-off.',
    dotClass: 'bg-amber-500',
    badgeClass:
      'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
    columnAccentClass: 'border-t-amber-500',
  },
  {
    value: 'won',
    label: 'Won',
    shortLabel: 'Won',
    order: 6,
    isOpen: false,
    isTerminal: true,
    defaultProbability: 100,
    description: 'Lead converted to active client profile.',
    dotClass: 'bg-emerald-500',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    columnAccentClass: 'border-t-emerald-500',
  },
  {
    value: 'lost',
    label: 'Lost',
    shortLabel: 'Lost',
    order: 7,
    isOpen: false,
    isTerminal: true,
    defaultProbability: 0,
    description: 'Opportunity closed without conversion; reason preserved.',
    dotClass: 'bg-rose-500',
    badgeClass:
      'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
    columnAccentClass: 'border-t-rose-500',
  },
] as const;

export const OPEN_PIPELINE_STAGES: readonly PipelineStageDefinition[] =
  CANONICAL_PIPELINE_STAGES.filter((s) => s.isOpen);

const STAGE_MAP: Record<CanonicalPipelineStage, PipelineStageDefinition> =
  CANONICAL_PIPELINE_STAGES.reduce((acc, stage) => {
    acc[stage.value] = stage;
    return acc;
  }, {} as Record<CanonicalPipelineStage, PipelineStageDefinition>);

export function isCanonicalPipelineStage(val: unknown): val is CanonicalPipelineStage {
  return (
    typeof val === 'string' &&
    (CANONICAL_STAGE_VALUES as readonly string[]).includes(val.trim().toLowerCase())
  );
}

/**
 * Safely normalizes any incoming API/legacy stage value for display ONLY.
 * The frontend must ALWAYS submit canonical stage values back to the backend.
 */
export function normalizeStageValue(raw: string | null | undefined): CanonicalPipelineStage {
  const s = String(raw || 'new').trim().toLowerCase();
  switch (s) {
    case 'new':
      return 'new';
    case 'contacted':
    case 'in_progress':
    case 'in progress':
      return 'contacted';
    case 'discovery':
    case 'discussion':
    case 'qualified':
      return 'discovery';
    case 'proposal':
    case 'quote_sent':
    case 'awaiting_agreement':
    case 'approved':
      return 'proposal';
    case 'negotiation':
    case 'awaiting_payment':
    case 'invitation_sent':
      return 'negotiation';
    case 'won':
    case 'active_client':
    case 'converted':
      return 'won';
    case 'lost':
    case 'not_proceeding':
    case 'declined':
    case 'rejected':
      return 'lost';
    default:
      return 'new';
  }
}

export function getStageMeta(stage: string | null | undefined): PipelineStageDefinition {
  const canonical = normalizeStageValue(stage);
  return STAGE_MAP[canonical];
}

export function isOpenStage(stage: string | null | undefined): boolean {
  return getStageMeta(stage).isOpen;
}

export function resolveLeadStage(lead: Partial<ManagementLead> | null | undefined): CanonicalPipelineStage {
  if (!lead) return 'new';
  return normalizeStageValue(lead.pipelineStage ?? lead.status);
}

export function resolveLeadDealValueCents(lead: Partial<ManagementLead> | null | undefined): number {
  if (!lead) return 0;
  const raw = Number(lead.dealValueCents);
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.round(raw);
}

/**
 * Preserves legitimate 0% probability without falling back to default!
 */
export function resolveLeadProbabilityPercent(lead: Partial<ManagementLead> | null | undefined): number {
  if (!lead) return 20;
  const stage = resolveLeadStage(lead);
  if (lead.probabilityPercent === null || lead.probabilityPercent === undefined) {
    return getStageMeta(stage).defaultProbability;
  }
  const num = Number(lead.probabilityPercent);
  if (!Number.isFinite(num)) return getStageMeta(stage).defaultProbability;
  return Math.min(100, Math.max(0, Math.round(num)));
}

/**
 * Computes weighted deal value in integer cents safely.
 */
export function calculateWeightedDealCents(
  dealValueCents: number | null | undefined,
  probabilityPercent: number | null | undefined
): number {
  const rawCents = Number(dealValueCents);
  const safeCents = !Number.isFinite(rawCents) || rawCents < 0 ? 0 : Math.round(rawCents);
  const rawPct =
    probabilityPercent === null || probabilityPercent === undefined ? 0 : Number(probabilityPercent);
  const safePct = !Number.isFinite(rawPct) ? 0 : Math.min(100, Math.max(0, Math.round(rawPct)));
  return Math.round((safeCents * safePct) / 100);
}

/**
 * Converts a user-entered ZAR amount string/number into integer cents.
 */
export function parseRandsToCents(randsInput: string | number): { valid: true; cents: number } | { valid: false; error: string } {
  if (randsInput === '' || randsInput === null || randsInput === undefined) {
    return { valid: true, cents: 0 };
  }
  const cleaned = typeof randsInput === 'string' ? randsInput.replace(/[\s,R]/gi, '').trim() : String(randsInput);
  if (!cleaned) return { valid: true, cents: 0 };
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    return { valid: false, error: 'Deal value must be zero or a positive ZAR amount.' };
  }
  return { valid: true, cents: Math.round(num * 100) };
}

export function formatZarFromCents(
  cents: number | null | undefined,
  options?: { includeDecimals?: boolean; compact?: boolean }
): string {
  const raw = Number(cents);
  const safeCents = !Number.isFinite(raw) || raw < 0 ? 0 : Math.round(raw);
  const rands = safeCents / 100;

  if (options?.compact && rands >= 1_000_000) {
    return `R ${(rands / 1_000_000).toFixed(1)}M`;
  }
  if (options?.compact && rands >= 10_000) {
    return `R ${(rands / 1_000).toFixed(1)}k`;
  }

  const showDecimals = options?.includeDecimals ?? false;
  return `R ${rands.toLocaleString('en-ZA', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  })}`;
}

export interface ComputedPipelineMetrics {
  totalLeads: number;
  openOpportunitiesCount: number;
  newLeadsCount: number;
  leadsRequiringFollowupCount: number;
  openPipelineValueCents: number;
  wonDealValueCents: number;
  weightedPipelineValueCents: number;
  stageCounts: Record<CanonicalPipelineStage, number>;
  stageValueCents: Record<CanonicalPipelineStage, number>;
}

/**
 * Deterministic pipeline metric aggregation.
 * Business rules:
 * - Open opportunities & Open pipeline value exclude 'won' and 'lost'.
 * - Weighted pipeline value sums (dealValueCents * probabilityPercent / 100) over OPEN opportunities only.
 * - Won deal value sums dealValueCents over 'won' leads only.
 * - Negative deal values are rejected/clamped to 0; explicit 0% probability is honored.
 */
export function computePipelineMetrics(leads: ManagementLead[]): ComputedPipelineMetrics {
  const stageCounts: Record<CanonicalPipelineStage, number> = {
    new: 0,
    contacted: 0,
    discovery: 0,
    proposal: 0,
    negotiation: 0,
    won: 0,
    lost: 0,
  };
  const stageValueCents: Record<CanonicalPipelineStage, number> = {
    new: 0,
    contacted: 0,
    discovery: 0,
    proposal: 0,
    negotiation: 0,
    won: 0,
    lost: 0,
  };

  let openOpportunitiesCount = 0;
  let newLeadsCount = 0;
  let leadsRequiringFollowupCount = 0;
  let openPipelineValueCents = 0;
  let wonDealValueCents = 0;
  let weightedPipelineValueCents = 0;

  for (const lead of leads) {
    const stage = resolveLeadStage(lead);
    const dealCents = resolveLeadDealValueCents(lead);
    const prob = resolveLeadProbabilityPercent(lead);

    stageCounts[stage]++;
    stageValueCents[stage] += dealCents;

    if (stage === 'new') {
      newLeadsCount++;
    }

    if (stage === 'won') {
      wonDealValueCents += dealCents;
    } else if (stage !== 'lost') {
      openOpportunitiesCount++;
      openPipelineValueCents += dealCents;
      weightedPipelineValueCents += calculateWeightedDealCents(dealCents, prob);
      if ((lead.openFollowupsCount ?? 0) > 0 || Boolean(lead.nextFollowupAt)) {
        leadsRequiringFollowupCount++;
      }
    }
  }

  return {
    totalLeads: leads.length,
    openOpportunitiesCount,
    newLeadsCount,
    leadsRequiringFollowupCount,
    openPipelineValueCents,
    wonDealValueCents,
    weightedPipelineValueCents,
    stageCounts,
    stageValueCents,
  };
}

export interface PipelineFilterState {
  search: string;
  stage: 'all' | CanonicalPipelineStage;
  assignedAdminId: string; // 'all' | 'unassigned' | uuid
  source: string; // 'all' | specific source string
  service: string; // 'all' | specific service string
  followupStatus: 'all' | 'needs_followup' | 'overdue' | 'none';
  dateFrom: string;
  dateTo: string;
  minDealRands: string;
  maxDealRands: string;
}

export const DEFAULT_PIPELINE_FILTERS: PipelineFilterState = {
  search: '',
  stage: 'all',
  assignedAdminId: 'all',
  source: 'all',
  service: 'all',
  followupStatus: 'all',
  dateFrom: '',
  dateTo: '',
  minDealRands: '',
  maxDealRands: '',
};

export function countActivePipelineFilters(filters: PipelineFilterState): number {
  let count = 0;
  if (filters.search.trim()) count++;
  if (filters.stage !== 'all') count++;
  if (filters.assignedAdminId !== 'all') count++;
  if (filters.source !== 'all') count++;
  if (filters.service !== 'all') count++;
  if (filters.followupStatus !== 'all') count++;
  if (filters.dateFrom) count++;
  if (filters.dateTo) count++;
  if (filters.minDealRands.trim()) count++;
  if (filters.maxDealRands.trim()) count++;
  return count;
}

export function filterPipelineLeads(
  leads: ManagementLead[],
  filters: PipelineFilterState
): ManagementLead[] {
  const q = filters.search.trim().toLowerCase();
  const minR = filters.minDealRands.trim() ? Number(filters.minDealRands) : null;
  const maxR = filters.maxDealRands.trim() ? Number(filters.maxDealRands) : null;
  const fromMs = filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`).getTime() : null;
  const toMs = filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`).getTime() : null;

  return leads.filter((lead) => {
    const stage = resolveLeadStage(lead);
    if (filters.stage !== 'all' && stage !== filters.stage) {
      return false;
    }

    const assignedId = lead.assignedAdminId || lead.assignedTo || null;
    if (filters.assignedAdminId === 'unassigned') {
      if (assignedId) return false;
    } else if (filters.assignedAdminId !== 'all') {
      if (assignedId !== filters.assignedAdminId) return false;
    }

    const leadSource = String(lead.leadSource || lead.source || 'website').toLowerCase();
    if (filters.source !== 'all') {
      if (filters.source === 'direct') {
        if (leadSource === 'affiliate') return false;
      } else if (leadSource !== filters.source.toLowerCase()) {
        return false;
      }
    }

    const svc = String(lead.serviceInterested || lead.requestedService || '').toLowerCase();
    if (filters.service !== 'all' && svc !== filters.service.toLowerCase()) {
      return false;
    }

    const openFol = lead.openFollowupsCount ?? 0;
    const overdueFol = lead.overdueFollowupsCount ?? 0;
    if (filters.followupStatus === 'needs_followup') {
      if (openFol <= 0 && !lead.nextFollowupAt) return false;
    } else if (filters.followupStatus === 'overdue') {
      if (overdueFol <= 0) return false;
    } else if (filters.followupStatus === 'none') {
      if (openFol > 0 || Boolean(lead.nextFollowupAt)) return false;
    }

    const dealCents = resolveLeadDealValueCents(lead);
    const dealRands = dealCents / 100;
    if (minR !== null && Number.isFinite(minR) && dealRands < minR) return false;
    if (maxR !== null && Number.isFinite(maxR) && dealRands > maxR) return false;

    if (fromMs !== null && !Number.isNaN(fromMs)) {
      const createdMs = new Date(lead.createdAt).getTime();
      if (!Number.isNaN(createdMs) && createdMs < fromMs) return false;
    }
    if (toMs !== null && !Number.isNaN(toMs)) {
      const createdMs = new Date(lead.createdAt).getTime();
      if (!Number.isNaN(createdMs) && createdMs > toMs) return false;
    }

    if (q) {
      const haystack = [
        lead.businessName,
        lead.fullName,
        lead.contactName,
        lead.email,
        lead.phone,
        lead.requestedService,
        lead.serviceInterested,
        lead.leadSource,
        lead.source,
        lead.assignedAdminName,
        lead.assignedAdmin?.fullName,
        lead.internalNotes,
        lead.notes,
        lead.referralCode,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export const STANDARD_SERVICE_OPTIONS = [
  'Managed Hosting',
  'Website Care',
  'Systems Management',
  'Website Design',
  'Full-Stack Web Application',
  'Infrastructure Migration',
  'Cloud Architecture',
  'General Inquiry',
] as const;

export const STANDARD_LEAD_SOURCE_OPTIONS = [
  { value: 'website', label: 'Website' },
  { value: 'direct', label: 'Direct Enquiry' },
  { value: 'referral', label: 'Referral' },
  { value: 'affiliate', label: 'Affiliate' },
  { value: 'outbound', label: 'Outbound' },
  { value: 'partner', label: 'Partner' },
] as const;

export const LOST_REASON_PRESETS = [
  'Price too high / Budget mismatch',
  'Went with competitor',
  'Project cancelled / Postponed indefinitely',
  'No response / Contact unresponsive',
  'Requirements out of scope',
  'Timeline mismatch',
] as const;
