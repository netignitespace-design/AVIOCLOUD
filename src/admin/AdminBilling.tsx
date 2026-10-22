import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { Receipt, Loader2 } from 'lucide-react';

export function AdminBilling() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

  const [invoices, setInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!token) return;

    async function loadInvoices() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/portal/admin/invoices', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load invoices');
        const json = await res.json();
        if (json.success && Array.isArray(json.invoices)) {
          setInvoices(json.invoices);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }

    loadInvoices();
  }, [token]);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading invoices...</span>
      </div>
    );
  }

  const outstandingTotal = invoices
    .filter((i) => i.status === 'Outstanding' || i.status === 'Overdue')
    .reduce((sum, inv) => sum + inv.totalAmount, 0);

  const totalPaid = invoices
    .filter((i) => i.status === 'Paid')
    .reduce((sum, inv) => sum + inv.totalAmount, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-4">
        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Total Outstanding
          </span>
          <span className="text-xl font-bold">R {outstandingTotal.toLocaleString()}</span>
        </div>
        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Total Settled (YTD)
          </span>
          <span className="text-xl font-bold">R {totalPaid.toLocaleString()}</span>
        </div>
      </div>

      <div
        className={`rounded-2xl border overflow-hidden ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
          <h3 className="text-sm font-bold">All Client Invoices ({invoices.length})</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-70">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Issued</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-inherit">
              {invoices.map((inv) => (
                <tr
                  key={inv.id}
                  className={`transition-colors ${
                    isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                  }`}
                >
                  <td className="py-3.5 px-4 font-mono font-semibold">{inv.invoiceNumber}</td>
                  <td className="py-3.5 px-4 font-bold">{inv.clientBusiness}</td>
                  <td className="py-3.5 px-4 font-mono opacity-80">{inv.issueDate}</td>
                  <td className="py-3.5 px-4 font-mono opacity-80">{inv.dueDate}</td>
                  <td className="py-3.5 px-4 font-bold">R {inv.totalAmount.toLocaleString()}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono ${
                        inv.status === 'Paid'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {inv.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
