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
  Coins,
  CheckCircle2,
  Clock,
  Ban,
  Eye,
  Calculator,
} from 'lucide-react';

interface CommissionItem {
  id: string;
  invoiceNumber: string;
  paymentAmountCents?: number;
  vatRatePercent?: number;
  qualifyingAmountCents: number;
  commissionRate: number;
  commissionRatePercent?: number;
  commissionAmountCents: number;
  currency: 'ZAR';
  status: 'Pending' | 'Approved' | 'Paid' | 'Reversed' | 'Disputed';
  createdAt: string;
  approvedAt?: string;
  payoutId?: string;
  hasClawback?: boolean;
  clawbackAmountCents?: number;
  reversalReason?: string | null;
}

type CommissionFilter = 'All' | 'Approved' | 'Pending' | 'Paid' | 'Reversed';

const formatZar = (cents: number) =>
  `R ${(Number(cents || 0) / 100).toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getCommissionBadgeProps(status: string): {
  tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral';
  label: string;
} {
  switch (status) {
    case 'Paid':
      return { tone: 'success', label: 'Paid (EFT)' };
    case 'Approved':
      return { tone: 'info', label: 'Approved Unpaid' };
    case 'Pending':
      return { tone: 'warning', label: 'Pending Review' };
    case 'Reversed':
      return { tone: 'danger', label: 'Reversed' };
    case 'Disputed':
      return { tone: 'danger', label: 'Disputed' };
    default:
      return { tone: 'neutral', label: status };
  }
}

export function AffiliateCommissionsView() {
  const { token } = usePortalAuth();
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<CommissionFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCommission, setSelectedCommission] = useState<CommissionItem | null>(null);

  const fetchCommissions = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch('/api/portal/affiliates/commissions', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch commissions.');
      }

      setCommissions(Array.isArray(data.commissions) ? data.commissions : []);
    } catch (err: any) {
      setError(err.message || 'Error loading commissions.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchCommissions();
  }, [fetchCommissions]);

  const summary = useMemo(() => {
    let pendingCents = 0;
    let approvedCents = 0;
    let paidCents = 0;
    let reversedCents = 0;
    let pendingCount = 0;
    let approvedCount = 0;
    let paidCount = 0;
    let reversedCount = 0;

    for (const c of commissions) {
      const amt = Number(c.commissionAmountCents || 0);
      if (c.status === 'Pending') {
        pendingCents += amt;
        pendingCount++;
      } else if (c.status === 'Approved') {
        approvedCents += amt;
        approvedCount++;
      } else if (c.status === 'Paid') {
        paidCents += amt;
        paidCount++;
      } else if (c.status === 'Reversed' || c.status === 'Disputed') {
        reversedCents += Number(c.clawbackAmountCents || amt);
        reversedCount++;
      }
    }

    return {
      pendingCents,
      approvedCents,
      paidCents,
      reversedCents,
      pendingCount,
      approvedCount,
      paidCount,
      reversedCount,
    };
  }, [commissions]);

  const filteredCommissions = useMemo(() => {
    return commissions.filter((c) => {
      if (statusFilter === 'Reversed') {
        if (c.status !== 'Reversed' && c.status !== 'Disputed') return false;
      } else if (statusFilter !== 'All' && c.status !== statusFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          (c.invoiceNumber || '').toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          (c.payoutId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [commissions, statusFilter, searchQuery]);

  const getRatePercent = (comm: CommissionItem) =>
    typeof comm.commissionRatePercent === 'number'
      ? comm.commissionRatePercent
      : Math.round((Number(comm.commissionRate) || 0.2) * 100);

  return (
    <div className="space-y-6">
      {/* Commission Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Pending Review"
          value={formatZar(summary.pendingCents)}
          hint={`${summary.pendingCount} ${summary.pendingCount === 1 ? 'entry' : 'entries'} awaiting verification`}
          tone="warning"
          icon={<Clock className="w-4 h-4" />}
          onClick={() => setStatusFilter('Pending')}
        />
        <MetricCard
          label="Approved Unpaid"
          value={formatZar(summary.approvedCents)}
          hint={`${summary.approvedCount} ${summary.approvedCount === 1 ? 'entry' : 'entries'} queued for EFT`}
          tone="info"
          icon={<CheckCircle2 className="w-4 h-4" />}
          onClick={() => setStatusFilter('Approved')}
        />
        <MetricCard
          label="Paid Commissions"
          value={formatZar(summary.paidCents)}
          hint={`${summary.paidCount} settled via EFT`}
          tone="success"
          icon={<Coins className="w-4 h-4" />}
          onClick={() => setStatusFilter('Paid')}
        />
        <MetricCard
          label="Reversed / Disputed"
          value={formatZar(summary.reversedCents)}
          hint={`${summary.reversedCount} refunded or adjusted`}
          tone={summary.reversedCount > 0 ? 'danger' : 'neutral'}
          icon={<Ban className="w-4 h-4" />}
          onClick={() => setStatusFilter('Reversed')}
        />
      </div>

      {/* Calculation & VAT Treatment Explanation */}
      <NoticeBanner
        tone="info"
        title="Commission & VAT Calculation Basis"
        message="Partner commissions are calculated at 20% of qualifying client revenue excluding VAT. Any VAT charged on an invoice is deducted first before applying the commission rate. Refunded or chargeback payments trigger an automatic ledger reversal."
      />

      {/* Control Bar: Filters & Search */}
      <Card padding="sm" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs<CommissionFilter>
          variant="segmented"
          ariaLabel="Filter commissions by status"
          value={statusFilter}
          onChange={setStatusFilter}
          items={[
            { id: 'All', label: 'All', count: commissions.length },
            { id: 'Approved', label: 'Approved', count: summary.approvedCount },
            { id: 'Pending', label: 'Pending', count: summary.pendingCount },
            { id: 'Paid', label: 'Paid', count: summary.paidCount },
            { id: 'Reversed', label: 'Reversed', count: summary.reversedCount },
          ]}
        />

        <div className="flex items-center gap-3">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search invoice # or reference..."
            className="w-full sm:w-64"
          />
          <span className="text-xs font-mono tabular-nums text-[var(--portal-text-muted)] whitespace-nowrap">
            {filteredCommissions.length} {filteredCommissions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>
      </Card>

      {/* Commissions Ledger */}
      {isLoading ? (
        <SkeletonTable rows={5} columns={7} />
      ) : error ? (
        <ErrorBanner
          title="Unable to load commission ledger"
          message={error}
          onRetry={fetchCommissions}
        />
      ) : filteredCommissions.length === 0 ? (
        <Card padding="md">
          <EmptyState
            icon={<Coins className="w-5 h-5" />}
            title="No commissions found"
            description={
              searchQuery || statusFilter !== 'All'
                ? 'No commissions match your active search query or status filter.'
                : 'Commissions appear automatically when attributed customer payments are recorded.'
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
                    <th className="py-3 px-4 font-semibold">Reference</th>
                    <th className="py-3 px-4 font-semibold">Invoice</th>
                    <th className="py-3 px-4 font-semibold">Qualifying Net (excl. VAT)</th>
                    <th className="py-3 px-4 font-semibold">Rate</th>
                    <th className="py-3 px-4 font-semibold">Commission</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Date Earned</th>
                    <th className="py-3 px-4 text-right font-semibold">Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--portal-border)] text-[var(--portal-text)]">
                  {filteredCommissions.map((comm) => {
                    const badge = getCommissionBadgeProps(comm.status);
                    return (
                      <tr
                        key={comm.id}
                        onClick={() => setSelectedCommission(comm)}
                        className="hover:bg-[var(--portal-surface-subtle)]/70 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 font-mono text-[11px] text-[var(--portal-text-secondary)]">
                          <span className="truncate block max-w-[140px]" title={comm.id}>
                            {comm.id}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 font-semibold">
                          #{comm.invoiceNumber || 'INV'}
                        </td>

                        <td className="py-3.5 px-4 font-mono tabular-nums">
                          {formatZar(comm.qualifyingAmountCents)}
                        </td>

                        <td className="py-3.5 px-4 font-mono font-semibold tabular-nums">
                          {getRatePercent(comm)}%
                        </td>

                        <td className="py-3.5 px-4 font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatZar(comm.commissionAmountCents)}
                        </td>

                        <td className="py-3.5 px-4">
                          <Badge tone={badge.tone} size="sm" dot>
                            {badge.label}
                          </Badge>
                        </td>

                        <td className="py-3.5 px-4 text-[var(--portal-text-secondary)] font-mono text-[11px] tabular-nums">
                          {new Date(comm.createdAt).toLocaleDateString('en-ZA')}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Eye className="w-3.5 h-3.5" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedCommission(comm);
                            }}
                          >
                            View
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
            {filteredCommissions.map((comm) => {
              const badge = getCommissionBadgeProps(comm.status);
              return (
                <Card key={comm.id} padding="sm" interactive className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-base font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatZar(comm.commissionAmountCents)}
                      </div>
                      <div className="text-xs font-medium text-[var(--portal-text)] mt-0.5">
                        Invoice #{comm.invoiceNumber || 'INV'} · {getRatePercent(comm)}% rate
                      </div>
                    </div>
                    <Badge tone={badge.tone} size="sm" dot>
                      {badge.label}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--portal-border)] text-xs">
                    <div>
                      <span className="text-[11px] text-[var(--portal-text-muted)] block">
                        Qualifying Net
                      </span>
                      <span className="font-mono tabular-nums text-[var(--portal-text)]">
                        {formatZar(comm.qualifyingAmountCents)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--portal-text-muted)] block">
                        Earned Date
                      </span>
                      <span className="font-mono tabular-nums text-[var(--portal-text)]">
                        {new Date(comm.createdAt).toLocaleDateString('en-ZA')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--portal-border)]">
                    <span className="text-[11px] font-mono text-[var(--portal-text-muted)] truncate max-w-[160px]">
                      {comm.id}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Eye className="w-3.5 h-3.5" />}
                      onClick={() => setSelectedCommission(comm)}
                    >
                      Breakdown
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Commission Breakdown Modal */}
      <Modal
        open={Boolean(selectedCommission)}
        onClose={() => setSelectedCommission(null)}
        size="md"
        title={
          selectedCommission
            ? `Commission #${selectedCommission.invoiceNumber || 'INV'}`
            : 'Commission Breakdown'
        }
        description="Itemised ex-VAT calculation and settlement status."
        footer={
          <Button variant="primary" onClick={() => setSelectedCommission(null)}>
            Close
          </Button>
        }
      >
        {selectedCommission && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--portal-border)]">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Commission Amount
                </span>
                <div className="text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formatZar(selectedCommission.commissionAmountCents)}
                </div>
              </div>
              <Badge tone={getCommissionBadgeProps(selectedCommission.status).tone} size="md" dot>
                {getCommissionBadgeProps(selectedCommission.status).label}
              </Badge>
            </div>

            <Card padding="sm" surface="subtle" className="space-y-2.5">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--portal-text)]">
                <Calculator className="w-3.5 h-3.5 text-[var(--portal-text-muted)]" aria-hidden="true" />
                <span>Calculation Summary</span>
              </div>

              <div className="space-y-1.5 pt-1">
                {typeof selectedCommission.paymentAmountCents === 'number' &&
                  selectedCommission.paymentAmountCents > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--portal-text-secondary)]">
                        Gross Client Payment
                        {typeof selectedCommission.vatRatePercent === 'number'
                          ? ` (${selectedCommission.vatRatePercent}% VAT applied)`
                          : ''}
                      </span>
                      <span className="font-mono tabular-nums text-[var(--portal-text)]">
                        {formatZar(selectedCommission.paymentAmountCents)}
                      </span>
                    </div>
                  )}

                <div className="flex items-center justify-between">
                  <span className="text-[var(--portal-text-secondary)]">
                    Qualifying Revenue (excl. VAT)
                  </span>
                  <span className="font-mono tabular-nums font-medium text-[var(--portal-text)]">
                    {formatZar(selectedCommission.qualifyingAmountCents)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[var(--portal-text-secondary)]">Commission Rate</span>
                  <span className="font-mono tabular-nums font-medium text-[var(--portal-text)]">
                    {getRatePercent(selectedCommission)}%
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--portal-border)] font-semibold">
                  <span className="text-[var(--portal-text)]">Commission Credited (ZAR)</span>
                  <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatZar(selectedCommission.commissionAmountCents)}
                  </span>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] block">
                  Commission ID
                </span>
                <span className="font-mono text-[11px] text-[var(--portal-text)] break-all">
                  {selectedCommission.id}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] block">
                  Date Earned
                </span>
                <span className="font-mono tabular-nums text-[var(--portal-text)]">
                  {new Date(selectedCommission.createdAt).toLocaleString('en-ZA')}
                </span>
              </div>
              {selectedCommission.payoutId && (
                <div className="sm:col-span-2">
                  <span className="text-[11px] text-[var(--portal-text-muted)] block">
                    Settlement Payout ID
                  </span>
                  <span className="font-mono text-[11px] text-[var(--portal-text)] break-all">
                    {selectedCommission.payoutId}
                  </span>
                </div>
              )}
            </div>

            {(selectedCommission.hasClawback || selectedCommission.reversalReason) && (
              <NoticeBanner
                tone="danger"
                title="Reversal / Clawback Applied"
                message={
                  selectedCommission.reversalReason ||
                  `A reversal of ${formatZar(selectedCommission.clawbackAmountCents || selectedCommission.commissionAmountCents)} was recorded for this commission.`
                }
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
