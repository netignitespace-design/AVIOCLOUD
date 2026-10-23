import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import { ClientRecord } from '../portal/types';
import {
  Search,
  Filter,
  Plus,
  Building2,
  Send,
  ExternalLink,
  ChevronRight,
  ArrowUpDown,
  CheckCircle2,
  AlertCircle,
  Loader2,
  User,
  Phone,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { ClientFormModal } from './components/ClientFormModal';
import { ClientDetailView } from './pages/ClientDetailView';

export function AdminClients() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { getSearchParam, navigate } = useRouter();

  const selectedClientId = getSearchParam('id');

  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [metrics, setMetrics] = useState({
    totalClients: 0,
    activeClients: 0,
    leadClients: 0,
    totalOutstandingCents: 0,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [balanceFilter, setBalanceFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('updatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);

  const loadClients = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      const params = new URLSearchParams({
        search: searchQuery,
        status: statusFilter,
        hasBalance: balanceFilter,
        sortBy,
        sortOrder,
        page: page.toString(),
        limit: '12',
      });

      const res = await fetch(`/api/portal/admin/clients?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Failed to load client directory');
      const json = await res.json();

      if (json.success) {
        setClients(json.clients || []);
        setMetrics(json.metrics || metrics);
        setTotalPages(json.totalPages || 1);
      }
    } catch (err: any) {
      setError(err.message || 'Error loading directory');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, [token, searchQuery, statusFilter, balanceFilter, sortBy, sortOrder, page]);

  const handleInviteToPortal = async (client: ClientRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!token) return;
    try {
      const res = await fetch(`/api/portal/admin/clients/${client.id}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.success) {
        setInviteNotice(`Portal link generated for ${client.businessName}: ${json.inviteLink}`);
        loadClients();
      } else {
        setInviteNotice(json.error || 'Failed to issue invitation');
      }
    } catch (err: any) {
      setInviteNotice('Error inviting client to portal');
    }
  };

  // If a specific client ID is present in URL search param, render ClientDetailView
  if (selectedClientId) {
    return (
      <ClientDetailView
        clientId={selectedClientId}
        onBack={() => navigate('/admin/clients')}
      />
    );
  }

  const outstandingRands = (metrics.totalOutstandingCents || 0) / 100;

  return (
    <div className="flex flex-col gap-6">
      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Total Registered Clients</span>
          <span className="text-2xl font-bold">{metrics.totalClients}</span>
        </div>

        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Active Clients</span>
          <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{metrics.activeClients}</span>
        </div>

        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Leads / Prospects</span>
          <span className="text-2xl font-bold text-blue-600 dark:text-blue-400">{metrics.leadClients}</span>
        </div>

        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Total Outstanding</span>
          <span className="text-2xl font-bold font-mono text-amber-500">
            R {outstandingRands.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </span>
        </div>
      </div>

      {inviteNotice && (
        <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-mono">{inviteNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setInviteNotice(null)}
            className="text-[10px] uppercase font-mono font-bold opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Control Bar: Search, Filters & Action */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              placeholder="Search by client name, business, email, phone..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs focus:outline-hidden transition-colors ${
                isDark
                  ? 'bg-[#18181B] border-[#27272A] focus:border-emerald-500'
                  : 'bg-[#FFFFFF] border-[#E4E4E7] focus:border-emerald-600'
              }`}
            />
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-hidden ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="lead">Leads / Prospects</option>
            <option value="suspended">Suspended</option>
          </select>

          {/* Balance Filter */}
          <select
            value={balanceFilter}
            onChange={(e) => {
              setBalanceFilter(e.target.value);
              setPage(1);
            }}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-hidden ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <option value="all">All Balances</option>
            <option value="with_balance">With Outstanding Balance</option>
            <option value="settled">Fully Settled</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-2 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Client</span>
        </button>
      </div>

      {/* Directory Table */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-inherit bg-neutral-500/5 font-mono text-[10px] uppercase opacity-70">
                <th className="py-3.5 px-4 cursor-pointer" onClick={() => { setSortBy('businessName'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Business & Primary Contact
                </th>
                <th className="py-3.5 px-4">Contact Info</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-center">Projects</th>
                <th className="py-3.5 px-4 text-center">Websites</th>
                <th className="py-3.5 px-4 text-right cursor-pointer" onClick={() => { setSortBy('outstandingBalance'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Outstanding Balance
                </th>
                <th className="py-3.5 px-4 text-right cursor-pointer" onClick={() => { setSortBy('lastActivity'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Last Activity
                </th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-inherit">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center opacity-60">
                    <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" />
                    <span>Loading client directory...</span>
                  </td>
                </tr>
              ) : clients.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center opacity-60">
                    No client records match your search query or filter settings.
                  </td>
                </tr>
              ) : (
                clients.map((client) => {
                  const balRands = (client.outstandingBalanceCents || 0) / 100;

                  return (
                    <tr
                      key={client.id}
                      onClick={() => navigate(`/admin/clients?id=${client.id}`)}
                      className={`cursor-pointer transition-colors ${
                        isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold font-mono text-xs flex items-center justify-center shrink-0">
                            {client.businessName.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-sm block">{client.businessName}</span>
                            <span className="opacity-70 text-[11px] block">{client.contactName}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px]">
                        <div className="opacity-80">{client.email}</div>
                        {client.phone && <div className="opacity-60">{client.phone}</div>}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                              client.status === 'Active'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : client.status === 'Lead'
                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                : 'bg-red-500/15 text-red-600 dark:text-red-400'
                            }`}
                          >
                            {client.status}
                          </span>
                          <span className="text-[9px] font-mono opacity-60">
                            Portal: {client.portalStatus}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-bold">
                        {client.activeProjectsCount || 0}
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono">
                        {client.managedWebsitesCount || 0}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono">
                        <span
                          className={`font-bold ${
                            balRands > 0 ? 'text-amber-500' : 'text-emerald-500'
                          }`}
                        >
                          R {balRands.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono text-[11px] opacity-70">
                        {client.lastActivityDate
                          ? new Date(client.lastActivityDate).toLocaleDateString('en-ZA')
                          : '-'}
                      </td>

                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {client.portalStatus !== 'Active' && (
                            <button
                              type="button"
                              onClick={(e) => handleInviteToPortal(client, e)}
                              title="Send Portal Invitation Link"
                              className="px-2 py-1 rounded text-[11px] font-semibold border border-inherit hover:bg-neutral-500/10 transition-colors flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" />
                              <span>Invite</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/clients?id=${client.id}`)}
                            className="px-2.5 py-1 rounded text-[11px] font-semibold bg-neutral-800 dark:bg-neutral-200 text-white dark:text-neutral-900 hover:opacity-90 transition-colors flex items-center gap-1"
                          >
                            <span>Profile</span>
                            <ChevronRight className="w-3 h-3" />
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

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-inherit flex items-center justify-between text-xs font-mono">
            <span className="opacity-60">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="px-3 py-1 rounded border border-inherit disabled:opacity-30 hover:bg-neutral-500/10"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
                className="px-3 py-1 rounded border border-inherit disabled:opacity-30 hover:bg-neutral-500/10"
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
            navigate(`/admin/clients?id=${newClient.id}`);
          }}
        />
      )}
    </div>
  );
}
