import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import {
  Coins,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  FileText,
  CreditCard,
  Ban,
  ShieldCheck,
  Percent,
} from 'lucide-react';

interface CommissionItem {
  id: string;
  invoiceNumber: string;
  qualifyingAmountCents: number;
  commissionRate: number;
  commissionAmountCents: number;
  currency: 'ZAR';
  status: 'Pending' | 'Approved' | 'Paid' | 'Reversed' | 'Disputed';
  createdAt: string;
  approvedAt?: string;
  payoutId?: string;
}

export function AffiliateCommissionsView() {
  const { token } = usePortalAuth();
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchCommissions = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch('/api/portal/affiliates/commissions', {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch commissions.');
      }

      setCommissions(data.commissions || []);
    } catch (err: any) {
      setError(err.message || 'Error loading commissions.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCommissions();
  }, []);

  const filteredCommissions = commissions.filter((c) => {
    if (statusFilter !== 'All' && c.status !== statusFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        c.invoiceNumber.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3 h-3" />
            Paid (EFT)
          </span>
        );
      case 'Approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
            <CheckCircle2 className="w-3 h-3" />
            Approved Unpaid
          </span>
        );
      case 'Pending':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Clock className="w-3 h-3" />
            Pending Review
          </span>
        );
      case 'Reversed':
      case 'Disputed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
            <Ban className="w-3 h-3" />
            Reversed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-500/10 text-neutral-600">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Bar: Filters & Search */}
      <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'Approved', 'Pending', 'Paid', 'Reversed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === tab
                  ? 'bg-[#171717] text-white dark:bg-[#F5F5F5] dark:text-[#090909]'
                  : 'bg-[#FAFAFA] dark:bg-[#1E1E24] text-[#858585] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative flex-1 sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#858585]" />
          <input
            type="text"
            placeholder="Search invoice or reference..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E24] border border-[#E2E2E2] dark:border-white/10 text-xs text-[#171717] dark:text-[#F5F5F5] placeholder-[#858585] focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
          />
        </div>
      </div>

      {/* Commissions Ledger Table */}
      <div className="rounded-3xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-16 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-xs font-mono uppercase tracking-wider">Loading Commission Ledger...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center flex flex-col items-center justify-center gap-2 text-red-500 text-xs">
            <AlertCircle className="w-5 h-5" />
            <span>{error}</span>
          </div>
        ) : filteredCommissions.length === 0 ? (
          <div className="p-16 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
            <Coins className="w-8 h-8 opacity-40 mb-1" />
            <div className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">No commissions found</div>
            <p className="text-xs text-[#666666] dark:text-[#A3A3A3] max-w-sm">
              {searchQuery || statusFilter !== 'All'
                ? 'No commissions match your active search or filter.'
                : 'Commissions appear automatically when attributed customer payments are recorded.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAFAFA] dark:bg-[#1A1A22] border-b border-[#E2E2E2] dark:border-white/[0.08] text-[#858585] dark:text-[#737373] font-mono uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Commission Reference</th>
                  <th className="py-3 px-4 font-semibold">Invoice Number</th>
                  <th className="py-3 px-4 font-semibold">Qualifying Revenue (excl. VAT)</th>
                  <th className="py-3 px-4 font-semibold">Rate</th>
                  <th className="py-3 px-4 font-semibold">Commission (ZAR)</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Date Earned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E2E2] dark:divide-white/[0.06] text-[#171717] dark:text-[#F5F5F5]">
                {filteredCommissions.map((comm) => (
                  <tr key={comm.id} className="hover:bg-[#FAFAFA] dark:hover:bg-[#1A1A22] transition-colors">
                    <td className="py-3.5 px-4 font-mono font-medium text-[11px] text-[#858585] dark:text-[#737373]">
                      {comm.id}
                    </td>

                    <td className="py-3.5 px-4 font-semibold">
                      #{comm.invoiceNumber || 'INV'}
                    </td>

                    <td className="py-3.5 px-4 font-mono">
                      R {(comm.qualifyingAmountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                    </td>

                    <td className="py-3.5 px-4 font-mono font-semibold">
                      {Math.round(comm.commissionRate * 100)}%
                    </td>

                    <td className="py-3.5 px-4 font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                      R {(comm.commissionAmountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                    </td>

                    <td className="py-3.5 px-4">
                      {getStatusBadge(comm.status)}
                    </td>

                    <td className="py-3.5 px-4 text-right text-[#858585] dark:text-[#737373] font-mono text-[11px]">
                      {new Date(comm.createdAt).toLocaleDateString()}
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
