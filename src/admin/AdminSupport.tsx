import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { Send, Loader2, MessageSquare, AlertCircle } from 'lucide-react';

export function AdminSupport() {
  const { user, token } = usePortalAuth();
  const { isDark } = useTheme();

  const [tickets, setTickets] = useState<any[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isReplying, setIsReplying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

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
        if (!json.success || !Array.isArray(json.tickets)) throw new Error(json.error || 'The support queue could not be loaded.');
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

  const [replyError, setReplyError] = useState<string | null>(null);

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
      if (!response.ok || !json.success) throw new Error(json.error || 'Ticket status could not be updated.');
      const updatedStatus = json.ticket?.status || nextStatus;
      setSelectedTicket((current: any) => current?.id === selectedTicket.id ? { ...current, status: updatedStatus } : current);
      setTickets((previous) => previous.map((ticket: any) => ticket.id === selectedTicket.id ? { ...ticket, status: updatedStatus } : ticket));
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

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading tickets...</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {loadError && (
        <div className="lg:col-span-12 p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button type="button" onClick={() => setReloadKey((value) => value + 1)} className="font-semibold underline underline-offset-2">Try again</button>
        </div>
      )}
      {/* Left: All Tickets List */}
      <div
        className={`lg:col-span-5 rounded-2xl border p-3 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <span className={`text-[10px] font-mono uppercase tracking-wider px-2 py-1 block ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
          All Client Requests ({tickets.length})
        </span>

        <div className="space-y-1.5 overflow-y-auto max-h-[600px] mt-2">
          {tickets.length === 0 ? (
            <p className="text-xs opacity-60 text-center py-8">No support tickets recorded yet.</p>
          ) : (
            tickets.map((t) => {
              const isSelected = selectedTicket?.id === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedTicket(t)}
                  className={`p-3 rounded-xl border text-xs cursor-pointer transition-colors flex flex-col gap-1 ${
                    isSelected
                      ? isDark
                        ? 'bg-[#27272A] border-[#3F3F46]'
                        : 'bg-[#F4F4F5] border-[#D4D4D8]'
                      : isDark
                      ? 'bg-[#141417] border-[#222226]'
                      : 'bg-[#F8F9FA] border-[#ECECEF]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] opacity-70">{t.ticketNumber}</span>
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-semibold ${
                        t.priority === 'critical'
                          ? 'bg-red-500/20 text-red-500'
                          : 'opacity-70'
                      }`}
                    >
                      {t.priority === 'critical' ? 'Urgent' : t.priority === 'medium' ? 'Normal' : t.priority.charAt(0).toUpperCase() + t.priority.slice(1)}
                    </span>
                  </div>
                  <span className="font-semibold truncate">{t.subject}</span>
                  <span className={`text-[10px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                    {t.clientBusiness} · {({ open: 'Open', in_progress: 'In Progress', waiting_on_client: 'Waiting for Client', resolved: 'Resolved', closed: 'Closed' } as Record<string, string>)[t.status] || t.status}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Conversation Thread & Admin Response */}
      <div
        className={`lg:col-span-7 rounded-2xl border p-5 sm:p-6 flex flex-col gap-5 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        {selectedTicket ? (
          <>
            <div className="flex flex-col gap-1 pb-4 border-b border-inherit">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold">{selectedTicket.ticketNumber}</span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono opacity-80">{({ open: 'Open', in_progress: 'In Progress', waiting_on_client: 'Waiting for Client', resolved: 'Resolved', closed: 'Closed' } as Record<string, string>)[selectedTicket.status] || selectedTicket.status}</span>
                  <button type="button" onClick={handleUpdateTicketStatus} disabled={isUpdatingStatus} className={`px-2.5 py-1.5 rounded-lg text-[10px] font-semibold border disabled:opacity-50 ${isDark ? 'border-[#3F3F46] hover:bg-white/5' : 'border-[#D4D4D8] hover:bg-black/5'}`}>
                    {isUpdatingStatus ? 'Updating...' : ['resolved', 'closed'].includes(selectedTicket.status) ? 'Reopen ticket' : 'Mark resolved'}
                  </button>
                </div>
              </div>
              {statusError && <p className="text-[11px] text-red-500">{statusError}</p>}
              <h3 className="text-base font-bold">{selectedTicket.subject}</h3>
              <span className={`text-xs ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                Client: {selectedTicket.clientBusiness || 'Client'} · Category: {({ general: 'General Question', technical: 'Technical Issue', billing: 'Billing / Plan', domain: 'Email / DNS', urgent: 'Urgent' } as Record<string, string>)[selectedTicket.category] || selectedTicket.category}
              </span>
            </div>

            <div className="flex flex-col gap-3 max-h-[360px] overflow-y-auto pr-1">
              {selectedTicket.messages.map((msg: any) => {
                const isAdmin = msg.senderRole === 'admin';
                return (
                  <div
                    key={msg.id}
                    className={`p-3.5 rounded-xl border text-xs max-w-[85%] flex flex-col gap-1 ${
                      isAdmin
                        ? 'self-end bg-[#18181B] dark:bg-[#27272A] border-inherit'
                        : 'self-start bg-[#F4F4F5] dark:bg-[#141417] border-inherit'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-bold">{msg.senderName}</span>
                      <span className="text-[10px] opacity-60 font-mono">
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                  </div>
                );
              })}
            </div>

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
                placeholder="Type engineering response to client..."
                rows={3}
                required
                className={`w-full p-3 rounded-xl border text-xs resize-none ${
                  isDark ? 'bg-[#121214] border-[#2E2E33] text-[#F4F4F5]' : 'bg-[#FFFFFF] border-[#D4D4D8] text-[#18181B]'
                }`}
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isReplying || !replyText.trim()}
                  className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                    isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                  }`}
                >
                  {isReplying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <Send className="w-3.5 h-3.5" />
                  <span>Send to client</span>
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="py-20 text-center text-xs opacity-60">Select a ticket to review.</div>
        )}
      </div>
    </div>
  );
}
