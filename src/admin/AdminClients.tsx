import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useRouter } from '../router/RouterContext';
import { ClientRecord } from '../portal/types';
import {
  Plus,
  Send,
  ChevronRight,
  Building2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  MetricCard,
  NoticeBanner,
  SearchInput,
  Select,
  SkeletonTable,
  cn,
} from '../components/portal-ui';
import { ClientFormModal } from './components/ClientFormModal';
import { ClientDetailView } from './pages/ClientDetailView';

export function AdminClients() {
  const { token } = usePortalAuth();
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
  const [inviteNotice, setInviteNotice] = useState<{
    tone: 'info' | 'success' | 'danger';
    message: string;
  } | null>(null);

  const loadClients = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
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
        setInviteNotice({
          tone: 'success',
          message: `Portal link generated for ${client.businessName}: ${json.inviteLink}`,
        });
        loadClients();
      } else {
        setInviteNotice({
          tone: 'danger',
          message: json.error || 'Failed to issue invitation',
        });
      }
    } catch {
      setInviteNotice({
        tone: 'danger',
        message: 'Error inviting client to portal',
      });
    }
  };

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
    <div className="flex flex-col gap-5 pb-10">
      {/* Overview Stat Cards (Clickable Quick Filters) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard
          label="Total Registered Clients"
          value={metrics.totalClients}
          hint="All directory accounts"
          onClick={() => {
            setStatusFilter('all');
            setBalanceFilter('all');
            setPage(1);
          }}
        />
        <MetricCard
          label="Active Clients"
          value={metrics.activeClients}
          tone="success"
          hint="Filter active accounts"
          onClick={() => {
            setStatusFilter('active');
            setPage(1);
          }}
        />
        <MetricCard
          label="Leads / Prospects"
          value={metrics.leadClients}
          tone="info"
          hint="Filter prospective accounts"
          onClick={() => {
            setStatusFilter('lead');
            setPage(1);
          }}
        />
        <MetricCard
          label="Total Outstanding"
          value={`R ${outstandingRands.toLocaleString('en-ZA', { maximumFractionDigits: 0 })}`}
          tone={outstandingRands > 0 ? 'warning' : 'success'}
          hint="Filter unpaid balances"
          onClick={() => {
            setBalanceFilter('with_balance');
            setPage(1);
          }}
        />
      </div>

      {inviteNotice && (
        <NoticeBanner
          tone={inviteNotice.tone}
          message={<span className="font-mono">{inviteNotice.message}</span>}
          onDismiss={() => setInviteNotice(null)}
        />
      )}

      {/* Control Bar: Search, Filters & Action */}
      <Card padding="sm">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="flex-1 min-w-[220px]">
              <SearchInput
                placeholder="Search by client name, business, email, phone..."
                value={searchQuery}
                onChange={(val) => {
                  setSearchQuery(val);
                  setPage(1);
                }}
              />
            </div>

            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="sm:w-44"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="lead">Leads / Prospects</option>
              <option value="suspended">Suspended</option>
            </Select>

            <Select
              aria-label="Filter by balance"
              value={balanceFilter}
              onChange={(e) => {
                setBalanceFilter(e.target.value);
                setPage(1);
              }}
              className="sm:w-48"
            >
              <option value="all">All Balances</option>
              <option value="with_balance">With Outstanding Balance</option>
              <option value="settled">Fully Settled</option>
            </Select>
          </div>

          <Button
            variant="primary"
            size="md"
            onClick={() => setShowCreateModal(true)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            New Client
          </Button>
        </div>
      </Card>

      {error && !isLoading && (
        <ErrorBanner
          title="Unable to load client directory"
          message={error}
          onRetry={loadClients}
        />
      )}

      {/* Directory Table */}
      {isLoading ? (
        <SkeletonTable rows={6} columns={7} />
      ) : clients.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<Building2 className="w-5 h-5" />}
            title="No clients found"
            description="No client records match your search query or filter settings."
            action={
              searchQuery || statusFilter !== 'all' || balanceFilter !== 'all' ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setBalanceFilter('all');
                    setPage(1);
                  }}
                >
                  Clear Filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setShowCreateModal(true)}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  New Client
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                  <th
                    className="py-3 px-4 cursor-pointer hover:text-[var(--portal-text)]"
                    onClick={() => {
                      setSortBy('businessName');
                      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                    }}
                  >
                    Business &amp; Primary Contact
                  </th>
                  <th className="py-3 px-4">Contact Info</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-center">Projects</th>
                  <th className="py-3 px-4 text-center">Websites</th>
                  <th
                    className="py-3 px-4 text-right cursor-pointer hover:text-[var(--portal-text)]"
                    onClick={() => {
                      setSortBy('outstandingBalance');
                      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                    }}
                  >
                    Outstanding Balance
                  </th>
                  <th
                    className="py-3 px-4 text-right cursor-pointer hover:text-[var(--portal-text)]"
                    onClick={() => {
                      setSortBy('lastActivity');
                      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                    }}
                  >
                    Last Activity
                  </th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--portal-border)]">
                {clients.map((client) => {
                  const balRands = (client.outstandingBalanceCents || 0) / 100;
                  const statusTone =
                    client.status === 'Active'
                      ? 'success'
                      : client.status === 'Lead'
                      ? 'info'
                      : 'danger';

                  return (
                    <tr
                      key={client.id}
                      onClick={() => navigate(`/admin/clients?id=${client.id}`)}
                      className="cursor-pointer transition-colors hover:bg-[var(--portal-surface-hover)]/45"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text)] font-semibold font-mono text-xs flex items-center justify-center shrink-0">
                            {client.businessName.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-semibold text-xs sm:text-sm block text-[var(--portal-text)]">
                              {client.businessName}
                            </span>
                            <span className="text-[var(--portal-text-secondary)] text-[11px] block">
                              {client.contactName}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-[var(--portal-text-secondary)]">
                        <div>{client.email}</div>
                        {client.phone && (
                          <div className="text-[var(--portal-text-muted)]">{client.phone}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <Badge tone={statusTone}>{client.status}</Badge>
                          <span className="text-[10px] font-mono text-[var(--portal-text-muted)]">
                            Portal: {client.portalStatus}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                        {client.activeProjectsCount || 0}
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono tabular-nums text-[var(--portal-text-secondary)]">
                        {client.managedWebsitesCount || 0}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <span
                          className={cn(
                            'font-semibold',
                            balRands > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          R {balRands.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono text-[11px] text-[var(--portal-text-muted)]">
                        {client.lastActivityDate
                          ? new Date(client.lastActivityDate).toLocaleDateString('en-ZA')
                          : '—'}
                      </td>

                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {client.portalStatus !== 'Active' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={(e) => handleInviteToPortal(client, e)}
                              title="Send Portal Invitation Link"
                              leftIcon={<Send className="w-3 h-3" />}
                            >
                              Invite
                            </Button>
                          )}
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => navigate(`/admin/clients?id=${client.id}`)}
                            rightIcon={<ChevronRight className="w-3 h-3" />}
                          >
                            Profile
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked List */}
          <div className="md:hidden divide-y divide-[var(--portal-border)]">
            {clients.map((client) => {
              const balRands = (client.outstandingBalanceCents || 0) / 100;
              const statusTone =
                client.status === 'Active'
                  ? 'success'
                  : client.status === 'Lead'
                  ? 'info'
                  : 'danger';

              return (
                <div
                  key={client.id}
                  onClick={() => navigate(`/admin/clients?id=${client.id}`)}
                  className="p-4 flex flex-col gap-3 cursor-pointer hover:bg-[var(--portal-surface-hover)]/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text)] font-semibold font-mono text-xs flex items-center justify-center shrink-0">
                        {client.businessName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--portal-text)] truncate">
                          {client.businessName}
                        </div>
                        <div className="text-xs text-[var(--portal-text-secondary)] truncate">
                          {client.contactName} · {client.email}
                        </div>
                      </div>
                    </div>
                    <Badge tone={statusTone}>{client.status}</Badge>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--portal-text-muted)] font-mono">
                      Projects: {client.activeProjectsCount || 0} · Sites: {client.managedWebsitesCount || 0}
                    </span>
                    <span
                      className={cn(
                        'font-mono font-semibold tabular-nums',
                        balRands > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      )}
                    >
                      R {balRands.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div
                    className="flex items-center justify-end gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {client.portalStatus !== 'Active' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={(e) => handleInviteToPortal(client, e)}
                        leftIcon={<Send className="w-3 h-3" />}
                      >
                        Invite
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => navigate(`/admin/clients?id=${client.id}`)}
                      rightIcon={<ChevronRight className="w-3 h-3" />}
                    >
                      Profile
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-[var(--portal-border)] flex items-center justify-between text-xs font-mono">
              <span className="text-[var(--portal-text-muted)]">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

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
