import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useRouter } from '../../router/RouterContext';
import { SupportTicket } from '../types';
import { Plus, Send, Loader2, X, MessageSquare, AlertCircle } from 'lucide-react';

export function PortalSupport() {
  const { user, token } = usePortalAuth();
  const { isDark } = useTheme();
  const { getSearchParam } = useRouter();
  const requestedService = getSearchParam('service');

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New ticket modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<SupportTicket['category']>('Website Update');
  const [newPriority, setNewPriority] = useState<SupportTicket['priority']>('Normal');
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Reply state
  const [replyText, setReplyText] = useState('');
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
        if (!json.success || !Array.isArray(json.tickets)) throw new Error(json.error || 'Unable to load support requests.');
        setTickets(json.tickets);
        setSelectedTicket(json.tickets[0] || null);
      } catch (err: any) {
        setError(err.message || 'Error loading tickets');
      } finally {
        setIsLoading(false);
      }
    }

    loadTickets();
  }, [token]);

  const [formError, setFormError] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);

  useEffect(() => {
    const service = String(requestedService || '').trim().slice(0, 100);
    if (!service) return;
    setNewCategory('General Question');
    setNewSubject(`Service enquiry: ${service}`);
    setNewDescription(`I would like to enquire about ${service}. Please contact me with the next steps.`);
    setCreateModalOpen(true);
  }, [requestedService]);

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

      if (!json.ticket) throw new Error('The request was not returned by the server. Please refresh and check your requests.');
      setTickets((current) => [json.ticket, ...current]);
      setSelectedTicket(json.ticket);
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

      if (!json.ticket) throw new Error('The reply was sent but the updated conversation could not be loaded. Refresh the ticket to confirm.');
      setSelectedTicket(json.ticket);
      setTickets((prev) => prev.map((t) => (t.id === json.ticket.id ? json.ticket : t)));
      setReplyText('');
    } catch (err: any) {
      setReplyError(err.message || 'Error submitting reply');
    } finally {
      setIsReplying(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading support...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <div role="alert" className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => window.location.reload()} className="font-bold underline shrink-0">Retry</button>
        </div>
      )}

      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <span className={`text-xs font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
          Help Desk ({tickets.length} requests)
        </span>
        <button
          type="button"
          onClick={() => setCreateModalOpen(true)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow-xs ${
            isDark ? 'bg-[#FFFFFF] hover:bg-[#E4E4E7] text-[#0A0A0A]' : 'bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF]'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New request</span>
        </button>
      </div>

      {/* Main Grid: Ticket List (Left) & Ticket Detail (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: List */}
        <div
          className={`lg:col-span-5 rounded-2xl border overflow-hidden p-3 transition-colors ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          {tickets.length === 0 ? (
            <div className="p-8 text-center text-xs opacity-60">No support requests.</div>
          ) : (
            <div className="space-y-1.5 overflow-y-auto max-h-[560px]">
              {tickets.map((t) => {
                const isSelected = selectedTicket?.id === t.id;
                return (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => setSelectedTicket(t)}
                    aria-pressed={isSelected}
                    className={`w-full text-left p-3 rounded-xl border text-xs cursor-pointer transition-colors flex flex-col gap-1 ${
                      isSelected
                        ? isDark
                          ? 'bg-[#27272A] border-[#3F3F46]'
                          : 'bg-[#F4F4F5] border-[#D4D4D8]'
                        : isDark
                        ? 'bg-[#141417] border-[#222226] hover:border-[#2E2E33]'
                        : 'bg-[#F8F9FA] border-[#ECECEF] hover:border-[#D4D4D8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] opacity-75">{t.ticketNumber}</span>
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.2 rounded ${
                          t.status === 'Completed'
                            ? 'bg-[#10B981]/15 text-[#10B981]'
                            : t.status === 'In Progress'
                            ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                            : 'opacity-75'
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <span className="font-semibold truncate">{t.subject}</span>
                    <span className={`text-[10px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                      {t.category} · {t.priority}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Ticket Detail & Messages */}
        <div
          className={`lg:col-span-7 rounded-2xl border p-5 sm:p-6 flex flex-col gap-5 transition-colors ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          {selectedTicket ? (
            <>
              {/* Header */}
              <div className="flex flex-col gap-1.5 pb-4 border-b border-inherit">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold">{selectedTicket.ticketNumber}</span>
                  <span className="text-[10px] font-mono opacity-70">
                    Priority: {selectedTicket.priority}
                  </span>
                </div>
                <h3 className="text-base font-bold">{selectedTicket.subject}</h3>
                <span className={`text-xs ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                  Category: {selectedTicket.category} · Opened {new Date(selectedTicket.createdAt).toLocaleDateString('en-ZA')}
                </span>
              </div>

              {/* Messages Thread */}
              <div className="flex flex-col gap-3 max-h-[360px] overflow-y-auto pr-1">
                {selectedTicket.messages.map((msg) => {
                  const isClient = msg.senderRole === 'client';
                  return (
                    <div
                      key={msg.id}
                      className={`p-3.5 rounded-xl border text-xs max-w-[85%] flex flex-col gap-1 ${
                        isClient
                          ? 'self-end bg-[#18181B] dark:bg-[#27272A] border-inherit'
                          : 'self-start bg-[#F4F4F5] dark:bg-[#141417] border-inherit'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-bold">
                          {msg.senderName} {isClient ? '(You)' : '(Engineer)'}
                        </span>
                        <span className="text-[10px] opacity-60 font-mono">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                    </div>
                  );
                })}
              </div>

              {/* Reply Box */}
              {selectedTicket.status !== 'Completed' ? (
                <form onSubmit={handleSendReply} className="pt-3 border-t border-inherit flex flex-col gap-2.5">
                  {replyError && (
                    <div className="p-2.5 rounded-lg text-xs bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{replyError}</span>
                    </div>
                  )}
                  <textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type your response..."
                    rows={3}
                    required
                    className={`w-full p-3 rounded-xl border text-xs focus:outline-none focus:ring-2 resize-none ${
                      isDark
                        ? 'bg-[#121214] border-[#2E2E33] text-[#F4F4F5] focus:ring-[#FFFFFF]/20'
                        : 'bg-[#FFFFFF] border-[#D4D4D8] text-[#18181B] focus:ring-[#18181B]/15'
                    }`}
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isReplying || !replyText.trim()}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
                        isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                      }`}
                    >
                      {isReplying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>Reply</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 text-center">
                  This request has been resolved.
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-center text-xs opacity-60">Select a request to view conversation.</div>
          )}
        </div>
      </div>

      {/* Modal: New Ticket */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setCreateModalOpen(false)} />
          <div
            className={`relative w-full max-w-md p-6 rounded-2xl border z-10 flex flex-col gap-4 shadow-xl ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">New support request</h3>
              <button type="button" onClick={() => setCreateModalOpen(false)} aria-label="Close new support request" className="opacity-70 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="flex flex-col gap-3">
              {formError && (
                <div className="p-2.5 rounded-lg text-xs bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold opacity-80">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as any)}
                    className={`px-3 py-2 rounded-lg border text-xs ${
                      isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                    }`}
                  >
                    <option value="Website Update">Website Update</option>
                    <option value="Technical Issue">Technical Issue</option>
                    <option value="Email / DNS">Email / DNS</option>
                    <option value="Billing / Plan">Billing / Plan</option>
                    <option value="General Question">General Question</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold opacity-80">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as any)}
                    className={`px-3 py-2 rounded-lg border text-xs ${
                      isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                    }`}
                  >
                    <option value="Low">Low</option>
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold opacity-80">Subject</label>
                <input
                  type="text"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Summary of request"
                  required
                  className={`w-full px-3.5 py-2 rounded-lg border text-xs ${
                    isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold opacity-80">Details</label>
                <textarea
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Provide precise details or instructions..."
                  rows={4}
                  required
                  className={`w-full p-3 rounded-lg border text-xs resize-none ${
                    isDark ? 'bg-[#121214] border-[#2E2E33]' : 'bg-[#FFFFFF] border-[#D4D4D8]'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium opacity-70 hover:opacity-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !newSubject.trim() || !newDescription.trim()}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed ${
                    isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                  }`}
                >
                  {isCreating ? 'Submitting...' : 'Submit request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
