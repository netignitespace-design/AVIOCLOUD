import React, { useState, useEffect, useMemo } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { SupportTicket } from '../types';
import {
  Card,
  Badge,
  Button,
  Tabs,
  Modal,
  Field,
  Input,
  Select,
  Textarea,
  SearchInput,
  NoticeBanner,
  ErrorBanner,
  EmptyState,
  SkeletonCard,
  cn,
} from '../../components/portal-ui';
import { Plus, Send, MessageSquare } from 'lucide-react';

export function PortalSupport() {
  const { token } = usePortalAuth();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');

  // New ticket modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<SupportTicket['category']>('general');
  const [newPriority, setNewPriority] = useState<SupportTicket['priority']>('medium');
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Pre-fill a support request when the client arrives from the website-management service card.
  useEffect(() => {
    const requestedService = new URLSearchParams(window.location.search).get('service');
    const cleanService = requestedService?.trim().slice(0, 120);
    if (!cleanService) return;
    setNewSubject(`Service enquiry: ${cleanService}`);
    setNewDescription(
      `I would like to discuss ${cleanService}. Please contact me with the next steps.`
    );
    setCreateModalOpen(true);
  }, []);

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [isReplying, setIsReplying] = useState(false);

  useEffect(() => {
    if (!token) return;

    async function loadTickets() {
      try {
        setIsLoading(true);
        setError(null);
        const res = await fetch('/api/portal/tickets', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load tickets');
        const json = await res.json();
        if (!json.success || !Array.isArray(json.tickets)) {
          throw new Error(json.error || 'The support desk could not load your requests.');
        }
        setTickets(json.tickets);
        setSelectedTicket((current) =>
          current && json.tickets.some((ticket: SupportTicket) => ticket.id === current.id)
            ? json.tickets.find((ticket: SupportTicket) => ticket.id === current.id) || null
            : json.tickets[0] || null
        );
      } catch (err: any) {
        setError(err.message || 'Error loading tickets');
      } finally {
        setIsLoading(false);
      }
    }

    loadTickets();
  }, [token, reloadKey]);

  const [formError, setFormError] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newSubject.trim() || !newDescription.trim()) return;

    try {
      setIsCreating(true);
      setFormError(null);
      const res = await fetch('/api/portal/tickets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          category: newCategory,
          priority: newPriority,
          subject: newSubject,
          description: newDescription,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to submit ticket');

      setTickets((previous) => [
        json.ticket,
        ...previous.filter((ticket) => ticket.id !== json.ticket.id),
      ]);
      setSelectedTicket(json.ticket);
      setStatusFilter('all');
      setSearchQuery('');
      setCreateModalOpen(false);
      setNewSubject('');
      setNewDescription('');
    } catch (err: any) {
      setFormError(err.message || 'Error creating ticket');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedTicket || !replyText.trim()) return;

    try {
      setIsReplying(true);
      setReplyError(null);
      const res = await fetch(`/api/portal/tickets/${selectedTicket.id}/reply`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: replyText }),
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

  const categoryLabel = (category: SupportTicket['category']) =>
    ({
      general: 'General Question',
      technical: 'Technical Issue',
      billing: 'Billing / Plan',
      domain: 'Email / DNS',
      urgent: 'Urgent',
    }[category]);

  const priorityLabel = (priority: SupportTicket['priority']) =>
    ({
      low: 'Low',
      medium: 'Normal',
      high: 'High',
      critical: 'Urgent',
    }[priority]);

  const statusLabel = (status: SupportTicket['status']) =>
    ({
      open: 'Open',
      in_progress: 'In Progress',
      waiting_on_client: 'Waiting for Client',
      resolved: 'Resolved',
      closed: 'Closed',
    }[status]);

  const isResolved = (status: SupportTicket['status']) =>
    status === 'resolved' || status === 'closed';

  const statusTone = (status: SupportTicket['status']) => {
    if (isResolved(status)) return 'success' as const;
    if (status === 'in_progress') return 'warning' as const;
    if (status === 'waiting_on_client') return 'accent' as const;
    return 'info' as const;
  };

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter === 'open' && isResolved(t.status)) return false;
      if (statusFilter === 'resolved' && !isResolved(t.status)) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.ticketNumber.toLowerCase().includes(q) ||
        categoryLabel(t.category).toLowerCase().includes(q)
      );
    });
  }, [tickets, searchQuery, statusFilter]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5">
          <SkeletonCard rows={5} />
        </div>
        <div className="lg:col-span-7">
          <SkeletonCard rows={6} />
        </div>
      </div>
    );
  }

  const openCount = tickets.filter((t) => !isResolved(t.status)).length;
  const resolvedCount = tickets.filter((t) => isResolved(t.status)).length;

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <ErrorBanner
          title="Unable to load support requests"
          message={error}
          onRetry={() => setReloadKey((value) => value + 1)}
          retryLabel="Try again"
        />
      )}

      {/* Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          variant="segmented"
          ariaLabel="Filter support requests"
          value={statusFilter}
          onChange={setStatusFilter}
          items={[
            { id: 'all', label: 'All requests', count: tickets.length },
            { id: 'open', label: 'Active', count: openCount },
            { id: 'resolved', label: 'Resolved', count: resolvedCount },
          ]}
        />

        <Button
          variant="primary"
          size="md"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => {
            setFormError(null);
            setCreateModalOpen(true);
          }}
        >
          New request
        </Button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ticket Navigation List */}
        <Card padding="none" className="lg:col-span-5 overflow-hidden">
          <div className="p-3.5 border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/50">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search subject or ticket #..."
              aria-label="Search support tickets"
            />
          </div>

          {filteredTickets.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="w-4 h-4" />}
              title={
                tickets.length === 0
                  ? 'No support requests yet'
                  : 'No matching requests'
              }
              description={
                tickets.length === 0
                  ? 'Open a request whenever you need updates, technical assistance, or billing help.'
                  : 'Try adjusting your search query or status filter.'
              }
              action={
                tickets.length === 0 ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCreateModalOpen(true)}
                  >
                    Create first request
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                  >
                    Reset filters
                  </Button>
                )
              }
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)] max-h-[560px] overflow-y-auto">
              {filteredTickets.map((t) => {
                const isSelected = selectedTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedTicket(t);
                      setReplyError(null);
                    }}
                    className={cn(
                      'relative w-full text-left px-4 py-3.5 flex flex-col gap-1.5 transition-colors cursor-pointer',
                      'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--portal-accent)]',
                      isSelected
                        ? 'bg-[var(--portal-surface-subtle)]'
                        : 'hover:bg-[var(--portal-surface-hover)]/50'
                    )}
                  >
                    {isSelected && (
                      <span
                        className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-r bg-[var(--portal-accent)]"
                        aria-hidden="true"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums text-[11px] text-[var(--portal-text-muted)]">
                        {t.ticketNumber}
                      </span>
                      <Badge tone={statusTone(t.status)} size="sm">
                        {statusLabel(t.status)}
                      </Badge>
                    </div>
                    <span className="text-xs sm:text-sm font-semibold text-[var(--portal-text)] truncate">
                      {t.subject}
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--portal-text-muted)] flex-wrap">
                      <span>{categoryLabel(t.category)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{priorityLabel(t.priority)} priority</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        {/* Right: Selected Ticket Conversation */}
        <Card padding="none" className="lg:col-span-7 overflow-hidden flex flex-col">
          {selectedTicket ? (
            <>
              {/* Conversation Header */}
              <div className="p-5 sm:px-6 border-b border-[var(--portal-border)] flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[var(--portal-text)]">
                      {selectedTicket.ticketNumber}
                    </span>
                    <Badge tone={statusTone(selectedTicket.status)} size="sm">
                      {statusLabel(selectedTicket.status)}
                    </Badge>
                  </div>
                  <span className="text-xs text-[var(--portal-text-muted)]">
                    Priority: {priorityLabel(selectedTicket.priority)}
                  </span>
                </div>

                <h3 className="text-base font-semibold tracking-tight text-[var(--portal-text)]">
                  {selectedTicket.subject}
                </h3>

                <div className="flex items-center gap-2 text-xs text-[var(--portal-text-secondary)] flex-wrap">
                  <span>{categoryLabel(selectedTicket.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Opened {new Date(selectedTicket.createdAt).toLocaleDateString('en-ZA')}
                  </span>
                </div>
              </div>

              {/* Messages Thread */}
              <div className="p-5 sm:px-6 flex flex-col gap-3.5 max-h-[400px] overflow-y-auto bg-[var(--portal-bg)]/40">
                {selectedTicket.messages.map((msg) => {
                  const isClient = msg.senderRole === 'client';
                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        'p-3.5 rounded-xl border text-xs sm:text-[13px] max-w-[88%] sm:max-w-[82%] flex flex-col gap-1.5',
                        isClient
                          ? 'self-end bg-[#18181B] text-[#FFFFFF] border-[#18181B] dark:bg-[#232730] dark:text-[#F4F4F5] dark:border-[#363B47]'
                          : 'self-start bg-[var(--portal-surface)] text-[var(--portal-text)] border-[var(--portal-border)]'
                      )}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span
                          className={cn(
                            'font-semibold text-[11px]',
                            isClient
                              ? 'text-zinc-200 dark:text-[#F4F4F5]'
                              : 'text-[var(--portal-text)]'
                          )}
                        >
                          {msg.senderName}{' '}
                          <span
                            className={cn(
                              'font-normal',
                              isClient
                                ? 'text-zinc-400 dark:text-[#A1A1AA]'
                                : 'text-[var(--portal-text-muted)]'
                            )}
                          >
                            {isClient ? '(You)' : '(Engineering)'}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'text-[10px] font-mono tabular-nums shrink-0',
                            isClient
                              ? 'text-zinc-400 dark:text-[#A1A1AA]'
                              : 'text-[var(--portal-text-muted)]'
                          )}
                        >
                          {new Date(msg.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap break-words">
                        {msg.message}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Reply Composer or Resolved Banner */}
              <div className="p-4 sm:px-6 border-t border-[var(--portal-border)] bg-[var(--portal-surface)]">
                {!isResolved(selectedTicket.status) ? (
                  <form onSubmit={handleSendReply} className="flex flex-col gap-3">
                    {replyError && <ErrorBanner message={replyError} />}
                    <Field label="Reply to thread" htmlFor="support-reply-input">
                      <Textarea
                        id="support-reply-input"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write a clear message or provide requested details..."
                        rows={3}
                        required
                      />
                    </Field>
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        size="md"
                        isLoading={isReplying}
                        disabled={!replyText.trim()}
                        leftIcon={<Send className="w-3.5 h-3.5" />}
                      >
                        Send reply
                      </Button>
                    </div>
                  </form>
                ) : (
                  <NoticeBanner
                    tone="success"
                    message="This request has been resolved. Open a new request if you need additional assistance."
                  />
                )}
              </div>
            </>
          ) : (
            <EmptyState
              icon={<MessageSquare className="w-5 h-5" />}
              title="Select a request"
              description="Choose a support ticket from the list to read messages and respond."
              className="py-20"
            />
          )}
        </Card>
      </div>

      {/* New Support Request Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => {
          if (!isCreating) setCreateModalOpen(false);
        }}
        title="New support request"
        description="Send a direct message to AVIO CLOUD engineering."
        size="md"
        preventClose={isCreating}
      >
        <form onSubmit={handleCreateTicket} className="flex flex-col gap-4">
          {formError && <ErrorBanner message={formError} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Category" htmlFor="new-ticket-category">
              <Select
                id="new-ticket-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as SupportTicket['category'])}
              >
                <option value="general">General Question</option>
                <option value="technical">Technical Issue</option>
                <option value="billing">Billing / Plan</option>
                <option value="domain">Email / DNS</option>
                <option value="urgent">Urgent</option>
              </Select>
            </Field>

            <Field label="Priority" htmlFor="new-ticket-priority">
              <Select
                id="new-ticket-priority"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as SupportTicket['priority'])}
              >
                <option value="low">Low</option>
                <option value="medium">Normal</option>
                <option value="high">High</option>
                <option value="critical">Urgent</option>
              </Select>
            </Field>
          </div>

          <Field label="Subject" htmlFor="new-ticket-subject" required>
            <Input
              id="new-ticket-subject"
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Concise summary of your request"
              required
            />
          </Field>

          <Field label="Details" htmlFor="new-ticket-details" required>
            <Textarea
              id="new-ticket-details"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Share clear context, URLs, or instructions so our team can assist promptly..."
              rows={4}
              required
            />
          </Field>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCreateModalOpen(false)}
              disabled={isCreating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isCreating}
              disabled={!newSubject.trim() || !newDescription.trim()}
            >
              Submit request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
