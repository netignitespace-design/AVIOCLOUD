import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  MetricCard,
  Modal,
  NoticeBanner,
  SearchInput,
  SkeletonTable,
  Tabs,
} from '../../components/portal-ui';
import {
  Users,
  CheckCircle2,
  Clock,
  TrendingUp,
  Shield,
  Calendar,
  Eye,
} from 'lucide-react';

interface ReferralItem {
  id: string;
  maskedReference?: string;
  maskedClient?: string;
  serviceRequested: string;
  status: 'Lead' | 'In Discussion' | 'Active Client' | 'Completed' | 'Cancelled';
  referredAt: string;
  convertedAt?: string;
  totalEarnedCents?: number;
  commissionsCount?: number;
}

type ReferralFilter = 'All' | 'Active Client' | 'In Discussion' | 'Lead';

const formatZar = (cents: number) =>
  `R ${(Number(cents || 0) / 100).toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getReferralBadgeProps(status: string): {
  tone: 'success' | 'info' | 'warning' | 'neutral';
  label: string;
} {
  switch (status) {
    case 'Active Client':
    case 'Completed':
      return { tone: 'success', label: 'Active Client' };
    case 'In Discussion':
      return { tone: 'info', label: 'In Discussion' };
    case 'Cancelled':
      return { tone: 'neutral', label: 'Cancelled' };
    case 'Lead':
    default:
      return { tone: 'warning', label: 'Inquiry Submitted' };
  }
}

export function AffiliateReferralsView() {
  const { token } = usePortalAuth();
  const [referrals, setReferrals] = useState<ReferralItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ReferralFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReferral, setSelectedReferral] = useState<ReferralItem | null>(null);

  const fetchReferrals = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch('/api/portal/affiliates/referrals', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch referrals.');
      }

      setReferrals(Array.isArray(data.referrals) ? data.referrals : []);
    } catch (err: any) {
      setError(err.message || 'Error loading referrals.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchReferrals();
  }, [fetchReferrals]);

  const summary = useMemo(() => {
    const total = referrals.length;
    const converted = referrals.filter(
      (r) => r.status === 'Active Client' || r.status === 'Completed'
    ).length;
    const activeDiscussion = referrals.filter(
      (r) => r.status === 'In Discussion' || r.status === 'Lead'
    ).length;
    const conversionRate = total > 0 ? ((converted / total) * 100).toFixed(1) : '0.0';
    return { total, converted, activeDiscussion, conversionRate };
  }, [referrals]);

  const counts = useMemo(() => {
    return {
      All: referrals.length,
      'Active Client': referrals.filter(
        (r) => r.status === 'Active Client' || r.status === 'Completed'
      ).length,
      'In Discussion': referrals.filter((r) => r.status === 'In Discussion').length,
      Lead: referrals.filter((r) => r.status === 'Lead').length,
    };
  }, [referrals]);

  const filteredReferrals = useMemo(() => {
    return referrals.filter((r) => {
      if (statusFilter === 'Active Client') {
        if (r.status !== 'Active Client' && r.status !== 'Completed') return false;
      } else if (statusFilter !== 'All' && r.status !== statusFilter) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const label = (r.maskedReference || r.maskedClient || '').toLowerCase();
      return (
        label.includes(q) ||
        (r.serviceRequested && r.serviceRequested.toLowerCase().includes(q)) ||
        r.status.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [referrals, statusFilter, searchQuery]);

  const getReferenceLabel = (ref: ReferralItem) =>
    ref.maskedReference || ref.maskedClient || 'Attributed Client';

  return (
    <div className="space-y-6">
      {/* Privacy & 30-Day Attribution Notice */}
      <NoticeBanner
        tone="info"
        title="POPIA Data Privacy & 30-Day Attribution Lock"
        message="To comply with South African POPIA regulations, client business names and personal contact details are masked. Prospects who inquire within 30 days of visiting your link remain locked to your partner account."
      />

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Attributed"
          value={summary.total.toLocaleString()}
          hint="Inquiries locked to your code"
          icon={<Users className="w-4 h-4" />}
        />
        <MetricCard
          label="Active Clients"
          value={summary.converted.toLocaleString()}
          hint="Converted paying accounts"
          tone="success"
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
        <MetricCard
          label="Open Pipeline"
          value={summary.activeDiscussion.toLocaleString()}
          hint="Inquiries & active discussions"
          tone="warning"
          icon={<Clock className="w-4 h-4" />}
        />
        <MetricCard
          label="Conversion Rate"
          value={`${summary.conversionRate}%`}
          hint="Attributed lead conversion"
          icon={<TrendingUp className="w-4 h-4" />}
        />
      </div>

      {/* Control Bar: Status Filter & Search */}
      <Card padding="sm" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs<ReferralFilter>
          variant="segmented"
          ariaLabel="Filter referrals by status"
          value={statusFilter}
          onChange={setStatusFilter}
          items={[
            { id: 'All', label: 'All', count: counts.All },
            { id: 'Active Client', label: 'Active Clients', count: counts['Active Client'] },
            { id: 'In Discussion', label: 'In Discussion', count: counts['In Discussion'] },
            { id: 'Lead', label: 'Submitted', count: counts.Lead },
          ]}
        />

        <div className="flex items-center gap-3">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search reference or service..."
            className="w-full sm:w-64"
          />
          <span className="text-xs font-mono tabular-nums text-[var(--portal-text-muted)] whitespace-nowrap">
            {filteredReferrals.length} {filteredReferrals.length === 1 ? 'record' : 'records'}
          </span>
        </div>
      </Card>

      {/* Referrals List */}
      {isLoading ? (
        <SkeletonTable rows={5} columns={6} />
      ) : error ? (
        <ErrorBanner
          title="Unable to load attributed leads"
          message={error}
          onRetry={fetchReferrals}
        />
      ) : filteredReferrals.length === 0 ? (
        <Card padding="md">
          <EmptyState
            icon={<Users className="w-5 h-5" />}
            title="No attributed referrals found"
            description={
              searchQuery || statusFilter !== 'All'
                ? 'No referrals match your active search query or status filter.'
                : 'When prospects click your referral link and submit an inquiry within 30 days, they will appear here.'
            }
            action={
              searchQuery || statusFilter !== 'All' ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('All');
                  }}
                >
                  Clear Filters
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <Card padding="none" className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--portal-surface-subtle)] border-b border-[var(--portal-border)] text-[var(--portal-text-muted)] font-mono uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Attributed Reference</th>
                    <th className="py-3 px-4 font-semibold">Service Scope</th>
                    <th className="py-3 px-4 font-semibold">Pipeline Status</th>
                    <th className="py-3 px-4 font-semibold">Referred Date</th>
                    <th className="py-3 px-4 font-semibold">Converted Date</th>
                    <th className="py-3 px-4 text-right font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--portal-border)] text-[var(--portal-text)]">
                  {filteredReferrals.map((ref) => {
                    const badge = getReferralBadgeProps(ref.status);
                    return (
                      <tr
                        key={ref.id}
                        onClick={() => setSelectedReferral(ref)}
                        className="hover:bg-[var(--portal-surface-subtle)]/70 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 font-semibold">
                          <div>{getReferenceLabel(ref)}</div>
                          {typeof ref.totalEarnedCents === 'number' && ref.totalEarnedCents > 0 && (
                            <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                              Earned: {formatZar(ref.totalEarnedCents)}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-[var(--portal-text-secondary)]">
                          {ref.serviceRequested || 'Digital Service'}
                        </td>

                        <td className="py-3.5 px-4">
                          <Badge tone={badge.tone} size="sm" dot>
                            {badge.label}
                          </Badge>
                        </td>

                        <td className="py-3.5 px-4 text-[var(--portal-text-secondary)] font-mono text-[11px] tabular-nums">
                          {new Date(ref.referredAt).toLocaleDateString('en-ZA')}
                        </td>

                        <td className="py-3.5 px-4 text-[var(--portal-text-secondary)] font-mono text-[11px] tabular-nums">
                          {ref.convertedAt ? new Date(ref.convertedAt).toLocaleDateString('en-ZA') : '—'}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Eye className="w-3.5 h-3.5" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedReferral(ref);
                            }}
                          >
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {filteredReferrals.map((ref) => {
              const badge = getReferralBadgeProps(ref.status);
              return (
                <Card key={ref.id} padding="sm" interactive className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--portal-text)] truncate">
                        {getReferenceLabel(ref)}
                      </div>
                      <div className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
                        {ref.serviceRequested || 'Digital Service'}
                      </div>
                    </div>
                    <Badge tone={badge.tone} size="sm" dot>
                      {badge.label}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--portal-border)] text-xs">
                    <div>
                      <span className="text-[11px] text-[var(--portal-text-muted)] block">Referred</span>
                      <span className="font-mono tabular-nums text-[var(--portal-text)]">
                        {new Date(ref.referredAt).toLocaleDateString('en-ZA')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--portal-text-muted)] block">Converted</span>
                      <span className="font-mono tabular-nums text-[var(--portal-text)]">
                        {ref.convertedAt ? new Date(ref.convertedAt).toLocaleDateString('en-ZA') : 'Pending'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--portal-border)]">
                    <span className="text-xs font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                      {typeof ref.totalEarnedCents === 'number' && ref.totalEarnedCents > 0
                        ? `Earned: ${formatZar(ref.totalEarnedCents)}`
                        : 'Awaiting invoice settlement'}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Eye className="w-3.5 h-3.5" />}
                      onClick={() => setSelectedReferral(ref)}
                    >
                      Details
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Referral Dossier Modal */}
      <Modal
        open={Boolean(selectedReferral)}
        onClose={() => setSelectedReferral(null)}
        size="md"
        title={selectedReferral ? getReferenceLabel(selectedReferral) : 'Referral Details'}
        description="POPIA-masked attribution record locked to your partner referral code."
        footer={
          <Button variant="primary" onClick={() => setSelectedReferral(null)}>
            Close
          </Button>
        }
      >
        {selectedReferral && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--portal-border)]">
              <div className="space-y-0.5">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Attribution Status
                </span>
                <div className="text-sm font-semibold text-[var(--portal-text)]">
                  {selectedReferral.serviceRequested || 'Digital Service'}
                </div>
              </div>
              <Badge tone={getReferralBadgeProps(selectedReferral.status).tone} size="md" dot>
                {getReferralBadgeProps(selectedReferral.status).label}
              </Badge>
            </div>

            <Card padding="sm" surface="subtle" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] flex items-center gap-1">
                  <Calendar className="w-3 h-3" aria-hidden="true" />
                  Referred Date
                </span>
                <span className="font-mono font-medium text-[var(--portal-text)] mt-0.5 block tabular-nums">
                  {new Date(selectedReferral.referredAt).toLocaleString('en-ZA')}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  Converted Date
                </span>
                <span className="font-mono font-medium text-[var(--portal-text)] mt-0.5 block tabular-nums">
                  {selectedReferral.convertedAt
                    ? new Date(selectedReferral.convertedAt).toLocaleString('en-ZA')
                    : 'Not yet converted'}
                </span>
              </div>
              {typeof selectedReferral.totalEarnedCents === 'number' && (
                <div>
                  <span className="text-[11px] text-[var(--portal-text-muted)] block">
                    Attributed Commission Earned
                  </span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 block tabular-nums">
                    {formatZar(selectedReferral.totalEarnedCents)}
                  </span>
                </div>
              )}
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] block">
                  Record Identifier
                </span>
                <span className="font-mono text-[11px] text-[var(--portal-text-secondary)] mt-0.5 block break-all">
                  {selectedReferral.id}
                </span>
              </div>
            </Card>

            <div className="flex items-start gap-2.5 p-3 rounded-lg border border-[var(--portal-border)] text-[11px] text-[var(--portal-text-secondary)] leading-relaxed">
              <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                30-day attribution locks an inquiry to your partner profile when submitted within 30 days of clicking your referral link. Client contact identifiers stay masked for POPIA compliance.
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
