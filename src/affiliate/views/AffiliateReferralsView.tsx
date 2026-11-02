import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import {
  Users,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  ArrowRight,
  Shield,
  Sparkles,
  ExternalLink,
} from 'lucide-react';

interface ReferralItem {
  id: string;
  maskedReference: string;
  serviceRequested: string;
  status: 'Lead' | 'In Discussion' | 'Active Client' | 'Completed' | 'Cancelled';
  referredAt: string;
  convertedAt?: string;
  totalEarnedCents: number;
  commissionsCount: number;
}

export function AffiliateReferralsView() {
  const { token } = usePortalAuth();
  const [referrals, setReferrals] = useState<ReferralItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchReferrals = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch('/api/portal/affiliates/referrals', {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch referrals.');
      }

      setReferrals(data.referrals || []);
    } catch (err: any) {
      setError(err.message || 'Error loading referrals.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReferrals();
  }, []);

  const filteredReferrals = referrals.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      r.maskedReference.toLowerCase().includes(q) ||
      (r.serviceRequested && r.serviceRequested.toLowerCase().includes(q)) ||
      r.status.toLowerCase().includes(q)
    );
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Active Client':
      case 'Completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3 h-3" />
            Active Client
          </span>
        );
      case 'In Discussion':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
            <Clock className="w-3 h-3" />
            In Discussion
          </span>
        );
      case 'Lead':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Clock className="w-3 h-3" />
            Inquiry Submitted
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Privacy Notice Banner */}
      <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs flex items-center gap-3 text-xs text-[#858585] dark:text-[#737373]">
        <Shield className="w-4 h-4 text-emerald-500 shrink-0" />
        <span>
          <strong>Data Privacy Protection:</strong> To comply with South African POPIA regulations and client privacy standards, customer business names and emails are masked. You receive commission accounting for all qualifying payments.
        </span>
      </div>

      {/* Control Bar: Search */}
      <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#858585]" />
          <input
            type="text"
            placeholder="Search by customer reference or service..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E2E2E2] dark:border-white/10 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
          />
        </div>

        <div className="text-xs font-mono text-[#858585]">
          {filteredReferrals.length} {filteredReferrals.length === 1 ? 'Record' : 'Records'}
        </div>
      </div>

      {/* Referrals List Table */}
      <div className="rounded-3xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-16 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-xs font-mono uppercase tracking-wider">Loading Referrals...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center flex flex-col items-center justify-center gap-2 text-red-500 text-xs">
            <AlertCircle className="w-5 h-5" />
            <span>{error}</span>
          </div>
        ) : filteredReferrals.length === 0 ? (
          <div className="p-16 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
            <Users className="w-8 h-8 opacity-40 mb-1" />
            <div className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">No customer referrals found</div>
            <p className="text-xs text-[#666666] dark:text-[#A3A3A3] max-w-sm">
              {searchQuery
                ? 'No referrals match your search query.'
                : 'When prospects click your referral link and submit an inquiry, they will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAFAFA] dark:bg-[#1A1A22] border-b border-[#E2E2E2] dark:border-white/[0.08] text-[#858585] dark:text-[#737373] font-mono uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Attributed Reference</th>
                  <th className="py-3 px-4 font-semibold">Service Scope</th>
                  <th className="py-3 px-4 font-semibold">Pipeline Status</th>
                  <th className="py-3 px-4 font-semibold">Referred Date</th>
                  <th className="py-3 px-4 font-semibold">Converted Date</th>
                  <th className="py-3 px-4 text-right font-semibold">Earned Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E2E2] dark:divide-white/[0.06] text-[#171717] dark:text-[#F5F5F5]">
                {filteredReferrals.map((ref) => (
                  <tr key={ref.id} className="hover:bg-[#FAFAFA] dark:hover:bg-[#1A1A22] transition-colors">
                    <td className="py-3.5 px-4 font-semibold">
                      {ref.maskedReference}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="font-medium text-[#171717] dark:text-[#F5F5F5]">
                        {ref.serviceRequested || 'Digital Service'}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      {getStatusBadge(ref.status)}
                    </td>

                    <td className="py-3.5 px-4 text-[#858585] dark:text-[#737373] font-mono text-[11px]">
                      {new Date(ref.referredAt).toLocaleDateString()}
                    </td>

                    <td className="py-3.5 px-4 text-[#858585] dark:text-[#737373] font-mono text-[11px]">
                      {ref.convertedAt ? new Date(ref.convertedAt).toLocaleDateString() : '—'}
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400">
                      {ref.totalEarnedCents > 0
                        ? `R ${(ref.totalEarnedCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
