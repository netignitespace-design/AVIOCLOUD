import React, { useState, useEffect, useCallback } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useRouter } from '../../router/RouterContext';
import { fetchSessionDashboard, clearSessionDashboardCache } from '../../lib/sessionDashboardCache';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  MetricCard,
  NoticeBanner,
  SkeletonCard,
} from '../../components/portal-ui';
import {
  MousePointerClick,
  Users,
  CheckCircle2,
  TrendingUp,
  Clock,
  Check,
  CreditCard,
  Copy,
  Coins,
  ArrowRight,
  Link2,
  Wallet,
} from 'lucide-react';

interface OverviewData {
  affiliate: {
    id: string;
    fullName: string;
    email: string;
    referralCode: string;
    status: string;
    promotionalPlatform?: string;
  };
  metrics: {
    totalClicks: number;
    totalReferrals: number;
    convertedCustomers: number;
    pendingEarningsCents: number;
    approvedEarningsCents: number;
    rawApprovedEarningsCents?: number;
    pendingClawbackCents?: number;
    availableBalanceCents?: number;
    paidEarningsCents: number;
    totalEarningsCents: number;
  };
  referralCode: string;
  hasPayoutDetails: boolean;
}

const formatZar = (cents: number) =>
  `R ${(Number(cents || 0) / 100).toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getReferralStatusTone(status: string): 'success' | 'info' | 'warning' | 'neutral' {
  switch (status) {
    case 'Active Client':
    case 'Completed':
      return 'success';
    case 'In Discussion':
      return 'info';
    case 'Cancelled':
      return 'neutral';
    default:
      return 'warning';
  }
}

function getCommissionStatusTone(status: string): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'Paid':
      return 'success';
    case 'Approved':
      return 'info';
    case 'Pending':
      return 'warning';
    case 'Reversed':
    case 'Disputed':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function AffiliateOverviewView() {
  const { token } = usePortalAuth();
  const { navigate } = useRouter();

  const [data, setData] = useState<OverviewData | null>(null);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [commissions, setCommissions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchOverview = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
      const payload = await fetchSessionDashboard('affiliate-dashboard-bootstrap', token, async () => {
        const response = await fetch('/api/portal/affiliates/dashboard/bootstrap', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const json = await response.json();
        if (!response.ok || !json.success) {
          throw new Error(json.error || 'Failed to load affiliate dashboard data.');
        }
        return json;
      });
      setData(payload);
      setReferrals(Array.isArray(payload.referrals) ? payload.referrals : []);
      setCommissions(Array.isArray(payload.commissions) ? payload.commissions : []);
    } catch (err: any) {
      setError(err.message || 'Error loading dashboard.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const copyToClipboard = (text: string, type: 'link' | 'code') => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      if (type === 'link') {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      } else {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      }
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard rows={3} />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard rows={4} />
          <SkeletonCard rows={4} />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorBanner
        title="Unable to load partner overview"
        message={error || 'Unable to load partner dashboard.'}
        onRetry={() => {
          clearSessionDashboardCache(token || undefined, 'affiliate-dashboard-bootstrap');
          fetchOverview();
        }}
      />
    );
  }

  const { metrics, referralCode } = data;
  const fullReferralLink = `https://www.aviocloud.space/?ref=${referralCode}`;

  const conversionRate =
    metrics.totalReferrals > 0
      ? ((metrics.convertedCustomers / metrics.totalReferrals) * 100).toFixed(1)
      : '0.0';

  const pendingClawbackCents = Number(metrics.pendingClawbackCents ?? 0);

  return (
    <div className="space-y-6">
      {/* Important Notices */}
      {!data.hasPayoutDetails && (
        <NoticeBanner
          tone="warning"
          title="EFT Banking Details Required"
          message="Provide your South African bank account details so approved commissions can be included in manual EFT payouts."
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/affiliate/banking')}
            >
              Add Banking Details
            </Button>
          }
        />
      )}

      {pendingClawbackCents > 0 && (
        <NoticeBanner
          tone="info"
          title="Active Clawback Offset Applied"
          message={`A reversal offset of ${formatZar(pendingClawbackCents)} from a refunded or disputed client payment is currently deducted from your approved payout balance.`}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/affiliate/commissions')}
            >
              Inspect Ledger
            </Button>
          }
        />
      )}

      {/* Referral Link Showcase Card */}
      <Card padding="md" className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--portal-text)]">
              <Link2 className="w-3.5 h-3.5 text-[var(--portal-accent)]" aria-hidden="true" />
              <span>Your Unique Referral Link</span>
            </span>
            <Badge tone="accent" size="sm">
              30-Day Attribution Lock
            </Badge>
          </div>
          <span className="text-xs text-[var(--portal-text-secondary)]">
            20% commission on qualifying net revenue (excl. VAT)
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[var(--portal-surface-subtle)] border border-[var(--portal-border)] font-mono text-xs sm:text-sm font-medium truncate select-all text-[var(--portal-text)]">
            {fullReferralLink}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="md"
              leftIcon={copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              onClick={() => copyToClipboard(fullReferralLink, 'link')}
              className="flex-1 sm:flex-none"
            >
              {copiedLink ? 'Copied Link' : 'Copy Link'}
            </Button>

            <Button
              variant="secondary"
              size="md"
              title="Copy Referral Code Only"
              leftIcon={copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : undefined}
              onClick={() => copyToClipboard(referralCode, 'code')}
              className="font-mono"
            >
              {copiedCode ? 'Copied' : referralCode}
            </Button>
          </div>
        </div>

        <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
          Share this link with prospects who need web design, custom web portals, or managed cloud hosting. When they visit AVIO CLOUD via your link and submit an inquiry within 30 days, their client identity is locked to your account.
        </p>
      </Card>

      {/* Live Performance Metrics — Funnel & Attribution */}
      <section aria-label="Referral performance metrics" className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Total Clicks"
            value={metrics.totalClicks.toLocaleString()}
            hint="Unique referral visits"
            icon={<MousePointerClick className="w-4 h-4" />}
          />

          <MetricCard
            label="Inquiries Locked"
            value={metrics.totalReferrals.toLocaleString()}
            hint="View attributed leads"
            icon={<Users className="w-4 h-4" />}
            onClick={() => navigate('/affiliate/referrals')}
          />

          <MetricCard
            label="Converted Clients"
            value={metrics.convertedCustomers.toLocaleString()}
            hint="Active paying clients"
            tone="success"
            icon={<CheckCircle2 className="w-4 h-4" />}
            onClick={() => navigate('/affiliate/referrals')}
          />

          <MetricCard
            label="Conversion Rate"
            value={`${conversionRate}%`}
            hint="Inquiries converted"
            icon={<TrendingUp className="w-4 h-4" />}
            onClick={() => navigate('/affiliate/referrals')}
          />
        </div>

        {/* Live Commission & Settlement Accounting */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Pending Review"
            value={formatZar(metrics.pendingEarningsCents)}
            hint="Under admin verification"
            tone="warning"
            icon={<Clock className="w-4 h-4" />}
            onClick={() => navigate('/affiliate/commissions')}
          />

          <MetricCard
            label="Approved Unpaid"
            value={formatZar(metrics.approvedEarningsCents)}
            hint={
              pendingClawbackCents > 0
                ? `Net after ${formatZar(pendingClawbackCents)} clawback offset`
                : 'Ready for next EFT payout'
            }
            tone="success"
            icon={<Coins className="w-4 h-4" />}
            onClick={() => navigate('/affiliate/commissions')}
          />

          <MetricCard
            label="Total Paid Out"
            value={formatZar(metrics.paidEarningsCents)}
            hint="Completed EFT transfers"
            icon={<CreditCard className="w-4 h-4" />}
            onClick={() => navigate('/affiliate/payouts')}
          />

          <MetricCard
            label="Total Net Earnings"
            value={formatZar(metrics.totalEarningsCents)}
            hint="Cumulative net commission"
            icon={<Wallet className="w-4 h-4" />}
            onClick={() => navigate('/affiliate/commissions')}
          />
        </div>
      </section>

      {/* Two Column Section: Recent Referrals & Recent Commissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Attributed Referrals Preview */}
        <Card padding="md" className="flex flex-col">
          <CardHeader>
            <CardTitle>Attributed Inquiries ({referrals.length})</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              onClick={() => navigate('/affiliate/referrals')}
            >
              View All
            </Button>
          </CardHeader>

          {referrals.length === 0 ? (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="No attributed inquiries yet"
              description="Share your unique referral link with prospects. Inquiries submitted within the 30-day attribution window appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)] text-xs">
              {referrals.slice(0, 5).map((ref) => (
                <div
                  key={ref.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--portal-text)] truncate">
                      {ref.maskedReference || ref.maskedClient || 'Attributed Inquiry'}
                    </div>
                    <div className="text-[11px] text-[var(--portal-text-muted)] mt-0.5 tabular-nums">
                      {ref.serviceRequested ? `${ref.serviceRequested} · ` : ''}
                      Referred {new Date(ref.referredAt).toLocaleDateString('en-ZA')}
                    </div>
                  </div>
                  <Badge tone={getReferralStatusTone(ref.status)} size="sm" dot>
                    {ref.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Commissions Preview */}
        <Card padding="md" className="flex flex-col">
          <CardHeader>
            <CardTitle>Recent Commissions ({commissions.length})</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              onClick={() => navigate('/affiliate/commissions')}
            >
              View Ledger
            </Button>
          </CardHeader>

          {commissions.length === 0 ? (
            <EmptyState
              icon={<Coins className="w-5 h-5" />}
              title="No commissions recorded yet"
              description="When your attributed clients settle qualifying invoices, 20% ex-VAT commissions appear here automatically."
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)] text-xs">
              {commissions.slice(0, 5).map((comm) => (
                <div
                  key={comm.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-mono font-semibold text-[var(--portal-text)] tabular-nums">
                        {formatZar(comm.commissionAmountCents)}
                      </span>
                      <span className="text-[11px] text-[var(--portal-text-muted)] tabular-nums">
                        ({Math.round((Number(comm.commissionRate) || 0.2) * 100)}% of{' '}
                        {formatZar(comm.qualifyingAmountCents)} excl. VAT)
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--portal-text-muted)] mt-0.5 tabular-nums">
                      Invoice #{comm.invoiceNumber || 'INV'} ·{' '}
                      {new Date(comm.createdAt).toLocaleDateString('en-ZA')}
                    </div>
                  </div>
                  <Badge tone={getCommissionStatusTone(comm.status)} size="sm" dot>
                    {comm.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
