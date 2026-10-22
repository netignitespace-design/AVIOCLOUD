import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import { ClientRecord } from '../portal/types';
import {
  Users,
  Search,
  Filter,
  Plus,
  ArrowUpDown,
  Send,
  Building2,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { ClientFormModal } from './components/ClientFormModal';
import { ClientDetailView } from './pages/ClientDetailView';

export function AdminClients() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { getSearchParam, navigate } = useRouter();

  // If URL has ?clientId=... or path has client id, show dedicated client detail page
  const selectedClientIdFromQuery = getSearchParam('clientId');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(selectedClientIdFromQuery);

  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  // Filters & Search
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [balanceFilter, setBalanceFilter] = useState('all');
  const [sortBy, setSortBy] = useState('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Modals & Feedback
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  useEffect(() => {
    const qId = getSearchParam('clientId');
    if (qId) {
      setSelectedClientId(qId);
    }
  }, [getSearchParam]);

  const loadClients = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      const params = new URLSearchParams({
        search,
        status: statusFilter,
        hasBalance: balanceFilter,
        sortBy,
        sortOrder,
        page: page.toString(),
        limit: '15',
      });

      const res = await fetch(`/api/portal/admin/clients?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Failed to load clients');
      const json = await res.json();
      if (json.success) {
        setClients(json.clients || []);
        setTotalCount(json.totalCount || 0);
        setTotalPages(json.totalPages || 1);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, [token, search, statusFilter, balanceFilter, sortBy, sortOrder, page]);

  const handleInvite = async (c: ClientRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!token) return;
    try {
      setActionFeedback(`Issuing portal invitation to ${c.email}...`);
      const res = await fetch(`/api/portal/admin/clients/${c.id}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.success) {
        setActionFeedback(`Invitation link generated for ${c.contactName}: ${json.inviteLink}`);
        loadClients();
      } else {
        setActionFeedback(json.error || 'Failed to issue invite');
      }
    } catch (err: any) {
      setActionFeedback('Failed to dispatch portal invitation');
    }
  };

  // If a client is selected, render the dedicated full-page ClientDetailView!
  if (selectedClientId) {
    return (
      <ClientDetailView
        clientId={selectedClientId}
        onBack={() => {
          setSelectedClientId(null);
          navigate('/admin/clients');
          loadClients();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Controls: Search, Filters & Create */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            placeholder="Search by client name, business, email, or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className={`w-full pl-9 pr-4 py-2 rounded-xl text-xs border focus:outline-hidden transition-colors ${
              isDark
                ? 'bg-[#141416] border-[#27272A] focus:border-emerald-500'
                : 'bg-[#F8F9FA] border-[#E4E4E7] focus:border-emerald-600'
            }`}
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={`px-3 py-2 rounded-xl text-xs border focus:outline-hidden ${
              isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
            }`}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="lead">Leads Only</option>
            <option value="suspended">Suspended</option>
          </select>

          <select
            value={balanceFilter}
            onChange={(e) => {
              setBalanceFilter(e.target.value);
              setPage(1);
            }}
            className={`px-3 py-2 rounded-xl text-xs border focus:outline-hidden ${
              isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
            }`}
          >
            <option value="all">All Balances</option>
            <option value="with_balance">With Outstanding Balance</option>
            <option value="settled">Settled in Full</option>
          </select>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Client</span>
          </button>
        </div>
      </div>

      {actionFeedback && (
        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-[10px] font-mono uppercase opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Clients Table */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <span>Client Accounts Directory</span>
            <span className="font-mono text-xs opacity-60">({totalCount})</span>
          </h3>

          <div className="flex items-center gap-2 text-xs">
            <span className="opacity-60 text-[10px] font-mono uppercase">Sort By:</span>
            <button
              type="button"
              onClick={() => {
                if (sortBy === 'outstandingBalance') {
                  setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                } else {
                  setSortBy('outstandingBalance');
                  setSortOrder('desc');
                }
              }}
              className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                sortBy === 'outstandingBalance'
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500 font-semibold'
                  : 'border-inherit opacity-70 hover:opacity-100'
              }`}
            >
              Balance {sortBy === 'outstandingBalance' && (sortOrder === 'asc' ? '↑' : '↓')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (sortBy === 'businessName') {
                  setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                } else {
                  setSortBy('businessName');
                  setSortOrder('asc');
                }
              }}
              className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                sortBy === 'businessName'
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500 font-semibold'
                  : 'border-inherit opacity-70 hover:opacity-100'
              }`}
            >
              Name {sortBy === 'businessName' && (sortOrder === 'asc' ? '↑' : '↓')}
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 opacity-60">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-xs font-mono uppercase">Filtering directory...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-inherit bg-neutral-500/5 font-mono text-[10px] uppercase opacity-70">
                  <th className="py-3 px-4">Client / Business</th>
                  <th className="py-3 px-4">Primary Contact</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-center">Projects</th>
                  <th className="py-3 px-4 text-center">Websites</th>
                  <th className="py-3 px-4 text-right">Outstanding Balance</th>
                  <th className="py-3 px-4">Last Activity</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-inherit">
                {clients.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center opacity-60">
                      No client records match the selected search or filter criteria.
                    </td>
                  </tr>
                ) : (
                  clients.map((c) => {
                    const balanceRands = (c.outstandingBalanceCents || 0) / 100;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedClientId(c.id)}
                        className={`cursor-pointer transition-colors ${
                          isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <td className="py-3.5 px-4 font-bold flex items-center gap-2">
                          <Building2 className="w-3.5 h-3.5 opacity-50 shrink-0" />
                          <span>{c.businessName}</span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold">{c.contactName}</td>
                        <td className="py-3.5 px-4 font-mono opacity-80">{c.email}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                              c.status === 'Active'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : c.status === 'Lead'
                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                : 'bg-red-500/15 text-red-600 dark:text-red-400'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono">
                          {c.activeProjectsCount || c.totalProjectsCount || 0}
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono">
                          {c.managedWebsitesCount || 0}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold">
                          <span
                            className={
                              balanceRands > 0 ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            R {balanceRands.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] opacity-60">
                          {c.lastActivityDate
                            ? new Date(c.lastActivityDate).toLocaleDateString('en-ZA')
                            : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                            {c.portalStatus !== 'Active' && (
                              <button
                                type="button"
                                title="Invite to Client Portal"
                                onClick={(e) => handleInvite(c, e)}
                                className="px-2 py-1 rounded text-[10px] font-mono border border-inherit hover:bg-neutral-500/10 opacity-80 hover:opacity-100 flex items-center gap-1 transition-colors"
                              >
                                <Send className="w-3 h-3" />
                                <span>Invite</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedClientId(c.id)}
                              className="px-2.5 py-1 rounded text-[11px] font-semibold bg-neutral-500/10 hover:bg-neutral-500/20 flex items-center gap-1 transition-colors"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Profile</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-inherit flex items-center justify-between text-xs font-mono">
            <span className="opacity-60">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-inherit hover:bg-neutral-500/10 disabled:opacity-30 transition-colors"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-inherit hover:bg-neutral-500/10 disabled:opacity-30 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {showCreateModal && (
        <ClientFormModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={(newClient) => {
            setShowCreateModal(false);
            loadClients();
            setSelectedClientId(newClient.id);
          }}
        />
      )}
    </div>
  );
}
