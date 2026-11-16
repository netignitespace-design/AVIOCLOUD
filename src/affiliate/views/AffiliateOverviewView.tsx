import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useRouter } from '../../router/RouterContext';
import {
  MousePointerClick,
  Users,
  CheckCircle2,
  TrendingUp,
  Clock,
  Check,
  CreditCard,
  Copy,
  ExternalLink,
  Coins,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Sparkles,
  Info,
} from 'lucide-react';

interface OverviewData {
  affiliate: {
    id: string;
    fullName: string;
    email: string;
    referralCode: string;
    status: string;
    promotionalPlatform: string;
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

  const fetchOverview = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const [resOverview, resReferrals, resCommissions] = await Promise.all([
        fetch('/api/portal/affiliates/overview', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/portal/affiliates/referrals', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/portal/affiliates/commissions', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const [dataOverview, dataReferrals, dataCommissions] = await Promise.all([
        resOverview.json(),
        resReferrals.json(),
        resCommissions.json(),
      ]);

      if (!resOverview.ok || !dataOverview.success) {
        throw new Error(dataOverview.error || 'Failed to load affiliate overview data.');
      }

      setData(dataOverview);
      setReferrals(dataReferrals.referrals || []);
      setCommissions(dataCommissions.commissions || []);
    } catch (err: any) {
      setError(err.message || 'Error loading dashboard.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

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
      <div className="p-16 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading Partner Overview...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 text-center flex flex-col items-center justify-center gap-3 text-red-500 text-xs">
        <AlertCircle className="w-5 h-5" />
        <span>{error || 'Unable to load partner dashboard.'}</span>
        <button
          type="button"
          onClick={fetchOverview}
          className="px-4 py-2 rounded-xl border border-current text-xs font-semibold cursor-pointer"
        >
          Try Again
        </button>
      </div>
    );
  }

  const { metrics, referralCode } = data;
  const fullReferralLink = `https://www.aviocloud.space/?ref=${referralCode}`;

  const conversionRate =
    metrics.totalReferrals > 0
      ? ((metrics.convertedCustomers / metrics.totalReferrals) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-6">
      {/* Banking Details Warning Banner if not set */}
      {!data.hasPayoutDetails && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <Info className="w-4 h-4 shrink-0" />
            <span>
              <strong>EFT Banking Details Required:</strong> Please provide your South African bank account details to enable manual EFT commission payouts.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/affiliate/banking')}
            className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold uppercase tracking-wider text-[11px] transition-colors cursor-pointer shrink-0"
          >
            Add Banking Details
          </button>
        </div>
      )}

      {/* Referral Link Showcase Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#FAFAFA] to-[#F5F5F5] dark:from-[#14141A] dark:to-[#0D0D12] border border-[#E2E2E2] dark:border-white/[0.08] shadow-sm flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase font-bold text-emerald-600 dark:text-emerald-400">
              YOUR UNIQUE REFERRAL LINK
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-bold">
              30-DAY ATTRIBUTION
            </span>
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373]">
            20% commission on qualifying net revenue (excl. VAT)
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 px-4 py-3 rounded-2xl bg-[#FFFFFF] dark:bg-[#1C1C24] border border-[#E2E2E2] dark:border-white/10 font-mono text-xs sm:text-sm font-semibold truncate select-all text-[#171717] dark:text-[#F5F5F5]">
            {fullReferralLink}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyToClipboard(fullReferralLink, 'link')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#FFFFFF] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              <span>{copiedLink ? 'Copied Link' : 'Copy Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => copyToClipboard(referralCode, 'code')}
              title="Copy Code Only"
              className="p-3 rounded-2xl border border-[#E2E2E2] dark:border-white/10 bg-[#FFFFFF] dark:bg-[#1C1C24] text-[#858585] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
            >
              {copiedCode ? <Check className="w-4 h-4 text-emerald-500" /> : <span className="font-mono text-xs font-bold">{referralCode}</span>}
            </button>
          </div>
        </div>

        <p className="text-xs text-[#858585] dark:text-[#737373] leading-relaxed">
          Share this link with prospects who need web design, custom web portals, or managed cloud hosting. When they visit AVIO CLOUD via your link and submit an inquiry within 30 days, their client identity is locked to your account.
        </p>
      </div>

      {/* 8-Block Live Performance Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Metric 1: Clicks */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-[11px] font-mono uppercase font-semibold">Total Clicks</span>
            <MousePointerClick className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-[#171717] dark:text-[#F5F5F5] mt-2">
            {metrics.totalClicks.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
            Unique referral visits
          </div>
        </div>

        {/* Metric 2: Referred Inquiries */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-[11px] font-mono uppercase font-semibold">Inquiries Locked</span>
            <Users className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-black text-[#171717] dark:text-[#F5F5F5] mt-2">
            {metrics.totalReferrals.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
            Attributed client leads
          </div>
        </div>

        {/* Metric 3: Converted Customers */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-[11px] font-mono uppercase font-semibold">Conversions</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2">
            {metrics.convertedCustomers.toLocaleString()}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
            Active paying clients
          </div>
        </div>

        {/* Metric 4: Conversion Rate */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-[11px] font-mono uppercase font-semibold">Conversion Rate</span>
            <TrendingUp className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="text-2xl font-black text-[#171717] dark:text-[#F5F5F5] mt-2">
            {conversionRate}%
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
            Leads to client conversion
          </div>
        </div>

        {/* Metric 5: Pending Commission */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
            <span className="text-[11px] font-mono uppercase font-semibold">Pending Review</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 mt-2">
            R {(metrics.pendingEarningsCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
            Under admin verification
          </div>
        </div>

        {/* Metric 6: Approved Unpaid (Available Balance) */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-[11px] font-mono uppercase font-semibold">Approved Unpaid</span>
            <Coins className="w-4 h-4" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2">
            R {(metrics.approvedEarningsCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
            {(metrics.pendingClawbackCents ?? 0) > 0
              ? `Net after R ${((metrics.pendingClawbackCents ?? 0) / 100).toLocaleString('en-ZA', {
                  minimumFractionDigits: 2,
                })} clawback offset`
              : 'Ready for next EFT payout'}
          </div>
        </div>

        {/* Metric 7: Total Paid Out */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-[11px] font-mono uppercase font-semibold">Total Paid Out</span>
            <CreditCard className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#171717] dark:text-[#F5F5F5] mt-2">
            R {(metrics.paidEarningsCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
            Completed EFT transfers
          </div>
        </div>

        {/* Metric 8: Total Net Earnings */}
        <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs">
          <div className="flex items-center justify-between text-[#858585] dark:text-[#737373]">
            <span className="text-[11px] font-mono uppercase font-semibold">Total Earnings</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#171717] dark:text-[#F5F5F5] mt-2">
            R {(metrics.totalEarningsCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-[#858585] dark:text-[#737373] mt-0.5">
            Cumulative commission
          </div>
        </div>
      </div>

      {/* Two Column Section: Recent Referrals & Recent Commissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Attributed Referrals Preview */}
        <div className="p-5 sm:p-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E2E2] dark:border-white/10">
              <h3 className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                Attributed Inquiries ({referrals.length})
              </h3>
              <button
                type="button"
                onClick={() => navigate('/affiliate/referrals')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {referrals.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#858585]">
                No customer inquiries attributed to your link yet. Share your referral link to begin earning.
              </div>
            ) : (
              <div className="mt-3 divide-y divide-[#E2E2E2] dark:divide-white/[0.06] text-xs">
                {referrals.slice(0, 4).map((ref) => (
                  <div key={ref.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        {ref.maskedReference}
                      </div>
                      <div className="text-[11px] text-[#858585] dark:text-[#737373]">
                        Referred on {new Date(ref.referredAt).toLocaleDateString()}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                      {ref.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Commissions Preview */}
        <div className="p-5 sm:p-6 rounded-3xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E2E2] dark:border-white/10">
              <h3 className="font-bold text-sm text-[#171717] dark:text-[#F5F5F5]">
                Recent Commissions ({commissions.length})
              </h3>
              <button
                type="button"
                onClick={() => navigate('/affiliate/commissions')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View Ledger</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {commissions.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#858585]">
                No commissions generated yet. When your referred clients pay for services, commissions will appear here automatically.
              </div>
            ) : (
              <div className="mt-3 divide-y divide-[#E2E2E2] dark:divide-white/[0.06] text-xs">
                {commissions.slice(0, 4).map((comm) => (
                  <div key={comm.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        R {(comm.commissionAmountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                        <span className="ml-2 font-normal text-[11px] text-[#858585]">
                          (20% of R {(comm.qualifyingAmountCents / 100).toLocaleString('en-ZA')} excl. VAT)
                        </span>
                      </div>
                      <div className="text-[11px] text-[#858585] dark:text-[#737373]">
                        Invoice #{comm.invoiceNumber || 'INV'} · {new Date(comm.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        comm.status === 'Paid'
                          ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                          : comm.status === 'Approved'
                          ? 'bg-blue-500/10 text-blue-600 border-blue-500/20'
                          : comm.status === 'Pending'
                          ? 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                          : 'bg-red-500/10 text-red-600 border-red-500/20'
                      }`}
                    >
                      {comm.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
