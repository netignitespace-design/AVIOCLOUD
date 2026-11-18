import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useRouter } from '../../router/RouterContext';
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
} from '../../components/portal-ui';
import {
  CreditCard,
  CheckCircle2,
  Coins,
  Clock,
  Building2,
  Eye,
} from 'lucide-react';

interface PayoutItem {
  id: string;
  payoutReference: string;
  amountCents: number;
  currency: 'ZAR';
  payoutMethod?: 'EFT';
  status?: 'Completed' | 'Processing' | 'Pending' | 'Failed';
  payoutStatus?: 'Completed' | 'Pending';
  bankReference: string;
  bankName?: string;
  accountNumberMasked?: string;
  paidAt?: string;
  processedAt?: string;
  processedBy?: string;
  commissionIds?: string[];
  notes?: string;
  createdAt: string;
}

interface PayoutOverviewSummary {
  hasPayoutDetails: boolean;
  approvedEarningsCents: number;
  pendingEarningsCents: number;
  pendingClawbackCents: number;
}

const formatZar = (cents: number) =>
  `R ${(Number(cents || 0) / 100).toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getPayoutBadgeProps(pay: PayoutItem): {
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  label: string;
} {
  const status = pay.status || pay.payoutStatus || 'Completed';
  switch (status) {
    case 'Completed':
      return { tone: 'success', label: 'Completed' };
    case 'Processing':
      return { tone: 'info', label: 'Processing' };
    case 'Pending':
      return { tone: 'warning', label: 'Pending' };
    case 'Failed':
      return { tone: 'danger', label: 'Failed' };
    default:
      return { tone: 'neutral', label: status };
  }
}

export function AffiliatePayoutsView() {
  const { token } = usePortalAuth();
  const { navigate } = useRouter();
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [overviewSummary, setOverviewSummary] = useState<PayoutOverviewSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPayout, setSelectedPayout] = useState<PayoutItem | null>(null);

  const fetchPayouts = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);

      const [payoutsRes, overviewRes] = await Promise.all([
        fetch('/api/portal/affiliates/payouts', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }),
        fetch('/api/portal/affiliates/overview', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }).catch(() => null),
      ]);

      const data = await payoutsRes.json();
      if (!payoutsRes.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch payout records.');
      }

      setPayouts(Array.isArray(data.payouts) ? data.payouts : []);

      if (overviewRes && overviewRes.ok) {
        const overviewJson = await overviewRes.json();
        if (overviewJson?.success && overviewJson?.metrics) {
          setOverviewSummary({
            hasPayoutDetails: Boolean(overviewJson.hasPayoutDetails),
            approvedEarningsCents: Number(overviewJson.metrics.approvedEarningsCents || 0),
            pendingEarningsCents: Number(overviewJson.metrics.pendingEarningsCents || 0),
            pendingClawbackCents: Number(overviewJson.metrics.pendingClawbackCents || 0),
          });
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error loading payouts.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchPayouts();
  }, [fetchPayouts]);

  const totalPaidCents = useMemo(
    () => payouts.reduce((sum, p) => sum + Number(p.amountCents || 0), 0),
    [payouts]
  );

  const filteredPayouts = useMemo(() => {
    if (!searchQuery.trim()) return payouts;
    const q = searchQuery.toLowerCase().trim();
    return payouts.filter(
      (p) =>
        (p.payoutReference || '').toLowerCase().includes(q) ||
        (p.bankReference || '').toLowerCase().includes(q) ||
        (p.bankName || '').toLowerCase().includes(q)
    );
  }, [payouts, searchQuery]);

  const getPaidDate = (pay: PayoutItem) =>
    new Date(pay.paidAt || pay.processedAt || pay.createdAt).toLocaleDateString('en-ZA');

  return (
    <div className="space-y-6">
      {/* Direct EFT Settlement Notice */}
      <NoticeBanner
        tone="info"
        title="Direct SA EFT Settlement"
        message="Approved commissions are batched and transferred via manual Electronic Funds Transfer to your nominated South African bank account. Every settlement includes a verified bank reference for reconciliation."
      />

      {/* Banking Missing Prompt */}
      {overviewSummary && !overviewSummary.hasPayoutDetails && (
        <NoticeBanner
          tone="warning"
          title="Nominated Bank Account Missing"
          message="Your EFT banking profile has not been configured yet. Add your South African bank account so approved commissions can be settled."
          action={
            <Button variant="primary" size="sm" onClick={() => navigate('/affiliate/banking')}>
              Configure Banking
            </Button>
          }
        />
      )}

      {/* Payout Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Disbursed"
          value={formatZar(totalPaidCents)}
          hint={`${payouts.length} EFT ${payouts.length === 1 ? 'settlement' : 'settlements'}`}
          tone="success"
          icon={<CreditCard className="w-4 h-4" />}
        />
        <MetricCard
          label="Outstanding Approved"
          value={overviewSummary ? formatZar(overviewSummary.approvedEarningsCents) : '—'}
          hint={
            overviewSummary && overviewSummary.pendingClawbackCents > 0
              ? `Net after ${formatZar(overviewSummary.pendingClawbackCents)} clawback`
              : 'Eligible for next EFT run'
          }
          tone="info"
          icon={<Coins className="w-4 h-4" />}
          onClick={() => navigate('/affiliate/commissions')}
        />
        <MetricCard
          label="Pending Review"
          value={overviewSummary ? formatZar(overviewSummary.pendingEarningsCents) : '—'}
          hint="Awaiting admin approval"
          tone="warning"
          icon={<Clock className="w-4 h-4" />}
          onClick={() => navigate('/affiliate/commissions')}
        />
        <MetricCard
          label="EFT Destination"
          value={overviewSummary?.hasPayoutDetails ? 'Configured' : 'Action Needed'}
          hint="Manage SA bank details"
          tone={overviewSummary?.hasPayoutDetails ? 'neutral' : 'warning'}
          icon={<Building2 className="w-4 h-4" />}
          onClick={() => navigate('/affiliate/banking')}
        />
      </div>

      {/* Search Toolbar */}
      {payouts.length > 0 && (
        <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search payout or bank reference..."
            className="w-full sm:w-72"
          />
          <span className="text-xs font-mono tabular-nums text-[var(--portal-text-muted)]">
            {filteredPayouts.length} {filteredPayouts.length === 1 ? 'payout' : 'payouts'}
          </span>
        </Card>
      )}

      {/* Payouts History */}
      {isLoading ? (
        <SkeletonTable rows={4} columns={6} />
      ) : error ? (
        <ErrorBanner
          title="Unable to load payout history"
          message={error}
          onRetry={fetchPayouts}
        />
      ) : filteredPayouts.length === 0 ? (
        <Card padding="md">
          <EmptyState
            icon={<CreditCard className="w-5 h-5" />}
            title={payouts.length === 0 ? 'No payout records yet' : 'No matching payout records'}
            description={
              payouts.length === 0
                ? 'When approved commissions are disbursed to your bank account via EFT, payment records and bank references will appear here.'
                : 'Try adjusting your search query.'
            }
            action={
              payouts.length === 0 ? (
                <Button variant="secondary" size="sm" onClick={() => navigate('/affiliate/banking')}>
                  Review Banking Details
                </Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => setSearchQuery('')}>
                  Clear Search
                </Button>
              )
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
                    <th className="py-3 px-4 font-semibold">Payout Reference</th>
                    <th className="py-3 px-4 font-semibold">Amount (ZAR)</th>
                    <th className="py-3 px-4 font-semibold">Bank Reference</th>
                    <th className="py-3 px-4 font-semibold">Destination Bank</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Payment Date</th>
                    <th className="py-3 px-4 text-right font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--portal-border)] text-[var(--portal-text)]">
                  {filteredPayouts.map((pay) => {
                    const badge = getPayoutBadgeProps(pay);
                    return (
                      <tr
                        key={pay.id}
                        onClick={() => setSelectedPayout(pay)}
                        className="hover:bg-[var(--portal-surface-subtle)]/70 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 font-mono font-semibold text-xs">
                          {pay.payoutReference}
                        </td>

                        <td className="py-3.5 px-4 font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatZar(pay.amountCents)}
                        </td>

                        <td className="py-3.5 px-4 font-mono text-[11px] text-[var(--portal-text-secondary)]">
                          {pay.bankReference}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[var(--portal-text)]">
                            {pay.bankName || 'Nominated SA Bank'}
                          </div>
                          <div className="text-[11px] text-[var(--portal-text-muted)] font-mono">
                            {pay.accountNumberMasked || 'Masked on file'}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <Badge tone={badge.tone} size="sm" dot>
                            {badge.label}
                          </Badge>
                        </td>

                        <td className="py-3.5 px-4 text-[var(--portal-text-secondary)] font-mono text-[11px] tabular-nums">
                          {getPaidDate(pay)}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Eye className="w-3.5 h-3.5" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPayout(pay);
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
            {filteredPayouts.map((pay) => {
              const badge = getPayoutBadgeProps(pay);
              return (
                <Card key={pay.id} padding="sm" interactive className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-base font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatZar(pay.amountCents)}
                      </div>
                      <div className="text-xs font-mono text-[var(--portal-text)] mt-0.5">
                        {pay.payoutReference}
                      </div>
                    </div>
                    <Badge tone={badge.tone} size="sm" dot>
                      {badge.label}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--portal-border)] text-xs">
                    <div>
                      <span className="text-[11px] text-[var(--portal-text-muted)] block">
                        Bank Reference
                      </span>
                      <span className="font-mono text-[var(--portal-text)] break-all">
                        {pay.bankReference}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--portal-text-muted)] block">
                        Payment Date
                      </span>
                      <span className="font-mono tabular-nums text-[var(--portal-text)]">
                        {getPaidDate(pay)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--portal-border)]">
                    <div className="text-[11px] text-[var(--portal-text-secondary)]">
                      {pay.bankName || 'Nominated SA Bank'} ·{' '}
                      <span className="font-mono">{pay.accountNumberMasked || 'Masked'}</span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Eye className="w-3.5 h-3.5" />}
                      onClick={() => setSelectedPayout(pay)}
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

      {/* Payout Record Modal */}
      <Modal
        open={Boolean(selectedPayout)}
        onClose={() => setSelectedPayout(null)}
        size="md"
        title={selectedPayout ? `Payout ${selectedPayout.payoutReference}` : 'Payout Details'}
        description="Official Electronic Funds Transfer settlement confirmation."
        footer={
          <Button variant="primary" onClick={() => setSelectedPayout(null)}>
            Close
          </Button>
        }
      >
        {selectedPayout && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--portal-border)]">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Settled Amount
                </span>
                <div className="text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formatZar(selectedPayout.amountCents)}
                </div>
              </div>
              <Badge tone={getPayoutBadgeProps(selectedPayout).tone} size="md" dot>
                {getPayoutBadgeProps(selectedPayout).label}
              </Badge>
            </div>

            <Card padding="sm" surface="subtle" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] block">
                  Payout Reference
                </span>
                <span className="font-mono font-semibold text-[var(--portal-text)]">
                  {selectedPayout.payoutReference}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] block">
                  Bank Reference
                </span>
                <span className="font-mono font-semibold text-[var(--portal-text)]">
                  {selectedPayout.bankReference}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] block">
                  Destination Bank
                </span>
                <span className="font-medium text-[var(--portal-text)]">
                  {selectedPayout.bankName || 'Nominated SA Bank'} (
                  {selectedPayout.accountNumberMasked || 'Masked'})
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[var(--portal-text-muted)] block">
                  Payment Date
                </span>
                <span className="font-mono tabular-nums text-[var(--portal-text)]">
                  {new Date(
                    selectedPayout.paidAt || selectedPayout.processedAt || selectedPayout.createdAt
                  ).toLocaleString('en-ZA')}
                </span>
              </div>
              {selectedPayout.processedBy && (
                <div>
                  <span className="text-[11px] text-[var(--portal-text-muted)] block">
                    Processed By
                  </span>
                  <span className="text-[var(--portal-text)]">{selectedPayout.processedBy}</span>
                </div>
              )}
              {Array.isArray(selectedPayout.commissionIds) &&
                selectedPayout.commissionIds.length > 0 && (
                  <div>
                    <span className="text-[11px] text-[var(--portal-text-muted)] block">
                      Commissions Included
                    </span>
                    <span className="font-mono tabular-nums text-[var(--portal-text)]">
                      {selectedPayout.commissionIds.length} commission{' '}
                      {selectedPayout.commissionIds.length === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>
                )}
            </Card>

            {selectedPayout.notes && (
              <div className="p-3 rounded-lg border border-[var(--portal-border)] text-[var(--portal-text-secondary)] leading-relaxed">
                <span className="text-[11px] font-semibold text-[var(--portal-text)] block mb-1">
                  Settlement Notes
                </span>
                {selectedPayout.notes}
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] text-[var(--portal-text-muted)]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
              <span>Reconciled against AVIO CLOUD finance disbursement records.</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
