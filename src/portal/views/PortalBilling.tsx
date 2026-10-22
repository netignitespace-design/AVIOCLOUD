import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ClientInvoice, ClientDocument } from '../types';
import {
  Download,
  Building2,
  Printer,
  X,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle
} from 'lucide-react';

export function PortalBilling() {
  const { user, token } = usePortalAuth();
  const { isDark } = useTheme();

  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [documents, setDocuments] = useState<ClientDocument[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<ClientInvoice | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'invoices' | 'documents'>('invoices');

  useEffect(() => {
    if (!token) return;

    async function loadBilling() {
      try {
        setIsLoading(true);
        const [invRes, docRes] = await Promise.all([
          fetch('/api/portal/invoices', { headers: { Authorization: `Bearer ${token}` } }),
          fetch('/api/portal/documents', { headers: { Authorization: `Bearer ${token}` } }),
        ]);

        if (!invRes.ok || !docRes.ok) throw new Error('Failed to load billing records');

        const invJson = await invRes.json();
        const docJson = await docRes.json();

        if (invJson.success && Array.isArray(invJson.invoices)) {
          setInvoices(invJson.invoices);
        }
        if (docJson.success && Array.isArray(docJson.documents)) {
          setDocuments(docJson.documents);
        }
      } catch (err: any) {
        setError(err.message || 'Error loading billing data');
      } finally {
        setIsLoading(false);
      }
    }

    loadBilling();
  }, [token]);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading statements...</span>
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
      {/* Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Outstanding balance
          </span>
          <span className="text-xl font-bold">R {outstandingTotal.toLocaleString()}</span>
        </div>

        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Settled (YTD)
          </span>
          <span className="text-xl font-bold">R {totalPaid.toLocaleString()}</span>
        </div>

        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Payment method
          </span>
          <span className="text-xs font-semibold">Direct EFT (First National Bank)</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-inherit pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'invoices'
              ? isDark
                ? 'bg-[#27272A] text-[#FFFFFF]'
                : 'bg-[#F4F4F5] text-[#18181B]'
              : 'opacity-70 hover:opacity-100'
          }`}
        >
          Invoices ({invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('documents')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'documents'
              ? isDark
                ? 'bg-[#27272A] text-[#FFFFFF]'
                : 'bg-[#F4F4F5] text-[#18181B]'
              : 'opacity-70 hover:opacity-100'
          }`}
        >
          Documents ({documents.length})
        </button>
      </div>

      {/* Tab 1: Invoices Table */}
      {activeTab === 'invoices' && (
        <div
          className={`rounded-2xl border overflow-hidden ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-70">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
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
                    <td className="py-3.5 px-4 font-mono opacity-80">{inv.issueDate}</td>
                    <td className="py-3.5 px-4 font-mono opacity-80">{inv.dueDate}</td>
                    <td className="py-3.5 px-4 font-bold">R {inv.totalAmount.toLocaleString()}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono ${
                          inv.status === 'Paid'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : inv.status === 'Overdue'
                            ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedInvoice(inv)}
                        className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                          isDark
                            ? 'bg-[#1F1F23] border-[#2E2E33] hover:text-[#FFFFFF]'
                            : 'bg-[#F4F4F5] border-[#E4E4E7] hover:text-[#18181B]'
                        }`}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Documents */}
      {activeTab === 'documents' && (
        <div
          className={`rounded-2xl border divide-y divide-inherit overflow-hidden ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          {documents.map((doc) => (
            <div
              key={doc.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-inherit border flex items-center justify-center font-mono text-[10px] font-bold">
                  {doc.fileFormat}
                </span>
                <div className="flex flex-col">
                  <span className="font-semibold">{doc.title}</span>
                  <span className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                    {doc.type} · {doc.fileSize} · {doc.uploadDate}
                  </span>
                </div>
              </div>

              <a
                href={`#download-${doc.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  alert(`Downloading: ${doc.title}`);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  isDark
                    ? 'bg-[#1F1F23] border-[#2E2E33] hover:border-[#404046]'
                    : 'bg-[#F4F4F5] border-[#E4E4E7] hover:border-[#D4D4D8]'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
            </div>
          ))}
        </div>
      )}

      {/* EFT Banking Card */}
      <div
        className={`p-5 rounded-2xl border flex flex-col gap-3 text-xs ${
          isDark ? 'bg-[#141417] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
        }`}
      >
        <div className="flex items-center gap-2 font-bold">
          <Building2 className="w-4 h-4" />
          <span>EFT Settlement Details</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs pt-1">
          <div>
            <span className={`block text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>BANK</span>
            <span className="font-semibold">First National Bank (FNB)</span>
          </div>
          <div>
            <span className={`block text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>ACCOUNT</span>
            <span className="font-semibold">AVIO CLOUD (Pty) Ltd</span>
          </div>
          <div>
            <span className={`block text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>ACC NUMBER</span>
            <span className="font-mono font-semibold">6289 1044 981</span>
          </div>
          <div>
            <span className={`block text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>BRANCH</span>
            <span className="font-mono font-semibold">250655</span>
          </div>
        </div>
      </div>

      {/* Invoice Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setSelectedInvoice(null)} />
          <div
            className={`relative w-full max-w-xl p-6 sm:p-8 rounded-2xl border z-10 flex flex-col gap-5 shadow-2xl max-h-[90vh] overflow-y-auto ${
              isDark ? 'bg-[#18181B] border-[#27272A] text-[#F4F4F5]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#18181B]'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-inherit">
              <div>
                <span className="font-black text-sm tracking-tight">AVIOCLOUD</span>
                <span className="text-xs font-mono ml-2 opacity-60">INVOICE</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => window.print()} className="p-1.5 rounded-lg border hover:bg-inherit opacity-75">
                  <Printer className="w-4 h-4" />
                </button>
                <button onClick={() => setSelectedInvoice(null)} className="p-1.5 rounded-lg border hover:bg-inherit opacity-75">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[10px] font-mono opacity-60 block">BILLED TO</span>
                <span className="font-bold">{user?.businessName}</span>
                <span className="block opacity-80">{user?.fullName}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-mono opacity-60 block">INVOICE NUMBER</span>
                <span className="font-mono font-bold">{selectedInvoice.invoiceNumber}</span>
                <span className="block opacity-80">Due: {selectedInvoice.dueDate}</span>
              </div>
            </div>

            <div className="border border-inherit rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="border-b border-inherit font-mono text-[10px] uppercase opacity-70">
                  <tr>
                    <th className="p-2.5 text-left">Description</th>
                    <th className="p-2.5 text-right">Amount (ZAR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-inherit">
                  {selectedInvoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5">{item.description}</td>
                      <td className="p-2.5 text-right font-mono font-semibold">
                        R {item.total.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center text-sm font-bold pt-2 border-t border-inherit">
              <span>Total Due:</span>
              <span className="font-mono">R {selectedInvoice.totalAmount.toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
