import React, { useState, useEffect, useMemo } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { Send, MessageSquare } from 'lucide-react';
import {
  Card,
  Badge,
  Button,
  SearchInput,
  Select,
  Textarea,
  ErrorBanner,
  EmptyState,
  SkeletonCard,
  cn,
} from '../components/portal-ui';

const STATUS_LABELS: Record<string, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  waiting_on_client: 'Waiting for Client',
  resolved: 'Resolved',
  closed: 'Closed',
};

const CATEGORY_LABELS: Record<string, string> = {
  general: 'General Question',
  technical: 'Technical Issue',
  billing: 'Billing / Plan',
  domain: 'Email / DNS',
  urgent: 'Urgent',
};

export function AdminSupport() {
  const { token } = usePortalAuth();

  const [tickets, setTickets] = useState<any[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isReplying, setIsReplying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    if (!token) return;

    async function loadTickets() {
      try {
        setIsLoading(true);
        setLoadError(null);
        const res = await fetch('/api/portal/admin/tickets', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load tickets');
        const json = await res.json();
        if (!json.success || !Array.isArray(json.tickets)) {
          throw new Error(json.error || 'The support queue could not be loaded.');
        }
        setTickets(json.tickets);
        setSelectedTicket((current: any) =>
          current && json.tickets.some((ticket: any) => ticket.id === current.id)
            ? json.tickets.find((ticket: any) => ticket.id === current.id) || null
            : json.tickets[0] || null
        );
      } catch (err: any) {
        setLoadError(err.message || 'Error loading support tickets.');
      } finally {
        setIsLoading(false);
      }
    }

    loadTickets();
  }, [token, reloadKey]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const matches =
          String(t.subject || '').toLowerCase().includes(q) ||
          String(t.ticketNumber || '').toLowerCase().includes(q) ||
          String(t.clientBusiness || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [tickets, searchQuery, statusFilter]);

  const handleUpdateTicketStatus = async () => {
    if (!selectedTicket || !token || isUpdatingStatus) return;
    const nextStatus = ['resolved', 'closed'].includes(selectedTicket.status) ? 'open' : 'resolved';
    try {
      setIsUpdatingStatus(true);
      setStatusError(null);
      const response = await fetch(`/api/portal/admin/tickets/${selectedTicket.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) {
        throw new Error(json.error || 'Ticket status could not be updated.');
      }
      const updatedStatus = json.ticket?.status || nextStatus;
      setSelectedTicket((current: any) =>
        current?.id === selectedTicket.id ? { ...current, status: updatedStatus } : current
      );
      setTickets((previous) =>
        previous.map((ticket: any) =>
          ticket.id === selectedTicket.id ? { ...ticket, status: updatedStatus } : ticket
        )
      );
    } catch (error: any) {
      setStatusError(error.message || 'Ticket status update failed.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedTicket || !replyText.trim()) return;

    try {
      setIsReplying(true);
      setReplyError(null);
      const res = await fetch(`/api/portal/admin/tickets/${selectedTicket.id}/reply`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: replyText.trim() }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to send reply');

      setSelectedTicket(json.ticket);
      setTickets((prev) => prev.map((t) => (t.id === json.ticket.id ? json.ticket : t)));
      setReplyText('');
    } catch (err: any) {
      setReplyError(err.message || 'Error submitting reply');
    } finally {
      setIsReplying(false);
    }
  };

  const priorityTone = (priority: string) => {
    if (priority === 'critical' || priority === 'high') return 'danger' as const;
    if (priority === 'medium') return 'warning' as const;
    return 'neutral' as const;
  };

  const statusTone = (status: string) => {
    if (status === 'resolved' || status === 'closed') return 'success' as const;
    if (status === 'waiting_on_client') return 'warning' as const;
    if (status === 'in_progress') return 'info' as const;
    return 'neutral' as const;
  };

  const formatPriority = (priority: string) => {
    if (priority === 'critical') return 'Urgent';
    if (priority === 'medium') return 'Normal';
    return priority ? priority.charAt(0).toUpperCase() + priority.slice(1) : 'Normal';
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <SkeletonCard rows={6} />
        </div>
        <div className="lg:col-span-7">
          <SkeletonCard rows={6} />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {loadError && (
        <div className="lg:col-span-12">
          <ErrorBanner
            title="Unable to load support desk"
            message={loadError}
            onRetry={() => setReloadKey((value) => value + 1)}
            retryLabel="Try again"
          />
        </div>
      )}

      {/* Left: All Tickets List */}
      <Card padding="sm" className="lg:col-span-5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
            All Client Requests
          </span>
          <Badge tone="neutral" size="sm">
            {filteredTickets.length} / {tickets.length}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search ticket #, subject, client..."
          />
          <Select
            aria-label="Filter tickets by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_on_client">Waiting for Client</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </Select>
        </div>

        <div className="space-y-2 overflow-y-auto max-h-[560px]">
          {filteredTickets.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="w-5 h-5" />}
              title={tickets.length === 0 ? 'No support tickets recorded yet' : 'No tickets match your filter'}
              description={
                tickets.length === 0
                  ? 'Client requests opened in the Support Desk will appear here.'
                  : 'Try clearing the search query or changing the status filter.'
              }
            />
          ) : (
            filteredTickets.map((t) => {
              const isSelected = selectedTicket?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTicket(t)}
                  className={cn(
                    'w-full text-left p-3.5 rounded-lg border text-xs cursor-pointer transition-colors flex flex-col gap-1.5',
                    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--portal-accent)]',
                    isSelected
                      ? 'bg-[var(--portal-surface-subtle)] border-[var(--portal-border-strong)] border-l-2 border-l-[var(--portal-accent)]'
                      : 'bg-[var(--portal-surface)] border-[var(--portal-border)] hover:bg-[var(--portal-surface-hover)]/45'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-[var(--portal-text-muted)]">
                      {t.ticketNumber}
                    </span>
                    <Badge tone={priorityTone(t.priority)} size="sm">
                      {formatPriority(t.priority)}
                    </Badge>
                  </div>
                  <span className="font-semibold text-[var(--portal-text)] truncate">
                    {t.subject}
                  </span>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--portal-text-secondary)]">
                    <span className="truncate">{t.clientBusiness}</span>
                    <Badge tone={statusTone(t.status)} size="sm">
                      {STATUS_LABELS[t.status] || t.status}
                    </Badge>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </Card>

      {/* Right: Conversation Thread & Admin Response */}
      <Card padding="lg" className="lg:col-span-7 flex flex-col gap-5">
        {selectedTicket ? (
          <>
            <div className="flex flex-col gap-2 pb-4 border-b border-[var(--portal-border)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[var(--portal-text-muted)]">
                  {selectedTicket.ticketNumber}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge tone={statusTone(selectedTicket.status)} size="sm" dot>
                    {STATUS_LABELS[selectedTicket.status] || selectedTicket.status}
                  </Badge>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleUpdateTicketStatus}
                    isLoading={isUpdatingStatus}
                  >
                    {['resolved', 'closed'].includes(selectedTicket.status)
                      ? 'Reopen ticket'
                      : 'Mark resolved'}
                  </Button>
                </div>
              </div>

              {statusError && <ErrorBanner message={statusError} />}

              <h3 className="text-base font-semibold tracking-tight text-[var(--portal-text)]">
                {selectedTicket.subject}
              </h3>
              <span className="text-xs text-[var(--portal-text-secondary)]">
                Client: {selectedTicket.clientBusiness || 'Client'} · Category:{' '}
                {CATEGORY_LABELS[selectedTicket.category] || selectedTicket.category}
              </span>
            </div>

            <div className="flex flex-col gap-3 max-h-[380px] overflow-y-auto pr-1">
              {selectedTicket.messages.map((msg: any) => {
                const isAdmin = msg.senderRole === 'admin';
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      'p-3.5 rounded-xl border text-xs max-w-[85%] flex flex-col gap-1.5',
                      isAdmin
                        ? 'self-end bg-[#111214] text-white border-[#111214] dark:bg-[#22252C] dark:text-[#F4F4F5] dark:border-[#343842]'
                        : 'self-start bg-[var(--portal-surface-subtle)] text-[var(--portal-text)] border-[var(--portal-border)]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{msg.senderName}</span>
                      <span
                        className={cn(
                          'text-[10px] font-mono tabular-nums',
                          isAdmin ? 'text-white/70 dark:text-[#A1A1AA]' : 'text-[var(--portal-text-muted)]'
                        )}
                      >
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleSendReply}
              className="pt-4 border-t border-[var(--portal-border)] flex flex-col gap-3"
            >
              {replyError && <ErrorBanner message={replyError} />}

              <Textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Type engineering response to client..."
                rows={3}
                required
                className="resize-none"
              />

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isReplying}
                  disabled={!replyText.trim()}
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                >
                  Send to client
                </Button>
              </div>
            </form>
          </>
        ) : (
          <EmptyState
            icon={<MessageSquare className="w-5 h-5" />}
            title="Select a ticket to review"
            description="Choose a client support thread from the queue on the left to inspect messages or reply."
          />
        )}
      </Card>
    </div>
  );
}
