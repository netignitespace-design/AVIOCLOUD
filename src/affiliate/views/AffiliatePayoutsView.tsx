import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import {
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Calendar,
  Building2,
  FileCheck2,
  Info,
} from 'lucide-react';

interface PayoutItem {
  id: string;
  payoutReference: string;
  amountCents: number;
  currency: 'ZAR';
  payoutMethod: 'EFT';
  payoutStatus: 'Completed' | 'Pending';
  bankReference: string;
  bankName: string;
  accountNumberMasked: string;
  paidAt: string;
  processedBy: string;
  notes?: string;
  createdAt: string;
}

export function AffiliatePayoutsView() {
  const { token } = usePortalAuth();
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPayouts = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch('/api/portal/affiliates/payouts', {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch payout records.');
      }

      setPayouts(data.payouts || []);
    } catch (err: any) {
      setError(err.message || 'Error loading payouts.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPayouts();
  }, []);

  const totalPaidCents = payouts.reduce((sum, p) => sum + p.amountCents, 0);

  return (
    <div className="space-y-6">
      {/* Information Banner */}
      <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs flex items-center gap-3 text-xs text-[#858585] dark:text-[#737373]">
        <Info className="w-4 h-4 text-blue-500 shrink-0" />
        <span>
          <strong>Direct EFT Settlement:</strong> Approved commissions are batched and transferred directly to your nominated South African bank account. Each payment carries a verified bank reference number for simple reconciliation.
        </span>
      </div>

      {/* Summary Card */}
      <div className="p-6 rounded-3xl bg-gradient-to-br from-[#FAFAFA] to-[#F5F5F5] dark:from-[#14141A] dark:to-[#0D0D12] border border-[#E2E2E2] dark:border-white/[0.08] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase font-bold text-[#858585] dark:text-[#737373]">
            TOTAL DISBURSED TO DATE
          </span>
          <div className="text-3xl font-black text-[#171717] dark:text-[#F5F5F5] mt-1">
            R {(totalPaidCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-xs text-[#858585] dark:text-[#737373] mt-1">
            {payouts.length} successful EFT transfer{payouts.length === 1 ? '' : 's'} recorded
          </div>
        </div>

        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4" />
          <span>Manual Bank Reconciliation</span>
        </div>
      </div>

      {/* Payouts Table */}
      <div className="rounded-3xl bg-[#FFFFFF] dark:bg-[#14141A] border border-[#E2E2E2] dark:border-white/[0.08] shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-16 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-xs font-mono uppercase tracking-wider">Loading Payout History...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center flex flex-col items-center justify-center gap-2 text-red-500 text-xs">
            <AlertCircle className="w-5 h-5" />
            <span>{error}</span>
          </div>
        ) : payouts.length === 0 ? (
          <div className="p-16 text-center flex flex-col items-center justify-center gap-2 text-[#858585]">
            <CreditCard className="w-8 h-8 opacity-40 mb-1" />
            <div className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">No payout records yet</div>
            <p className="text-xs text-[#666666] dark:text-[#A3A3A3] max-w-sm">
              When approved commissions are disbursed to your bank account via EFT, the payment records and bank references will be documented here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAFAFA] dark:bg-[#1A1A22] border-b border-[#E2E2E2] dark:border-white/[0.08] text-[#858585] dark:text-[#737373] font-mono uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Payout Reference</th>
                  <th className="py-3 px-4 font-semibold">Amount (ZAR)</th>
                  <th className="py-3 px-4 font-semibold">Bank Reference</th>
                  <th className="py-3 px-4 font-semibold">Destination Bank</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 text-right font-semibold">Payment Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E2E2] dark:divide-white/[0.06] text-[#171717] dark:text-[#F5F5F5]">
                {payouts.map((pay) => (
                  <tr key={pay.id} className="hover:bg-[#FAFAFA] dark:hover:bg-[#1A1A22] transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-xs">
                      {pay.payoutReference}
                    </td>

                    <td className="py-3.5 px-4 font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                      R {(pay.amountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                    </td>

                    <td className="py-3.5 px-4 font-mono text-[11px]">
                      {pay.bankReference}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-medium">{pay.bankName}</div>
                      <div className="text-[11px] text-[#858585] dark:text-[#737373] font-mono">
                        {pay.accountNumberMasked}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <CheckCircle2 className="w-3 h-3" />
                        Completed
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right text-[#858585] dark:text-[#737373] font-mono text-[11px]">
                      {new Date(pay.paidAt).toLocaleDateString()}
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
